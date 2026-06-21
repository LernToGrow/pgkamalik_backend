const Property = require('../models/Property');
const Room = require('../models/Room');
const Tenant = require('../models/Tenant');
const RentRecord = require('../models/RentRecord');
const Complaint = require('../models/Complaint');
const ElectricityBill = require('../models/ElectricityBill');
const Expense = require('../models/Expense');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getDashboardStats = asyncHandler(async (req, res, next) => {
  const propertiesFilter = { owner: req.user.id, isActive: true };
  if (req.query.propertyId) propertiesFilter._id = req.query.propertyId;

  const properties = await Property.find(propertiesFilter).select('_id');
  if (properties.length === 0) return next(new AppError('No properties found', 404));

  const propertyIds = properties.map((p) => p._id);

  const rooms = await Room.find({ property: { $in: propertyIds }, isActive: true });
  let totalBeds = 0, occupiedBeds = 0, vacantBeds = 0, reservedBeds = 0;
  rooms.forEach((r) => {
    r.beds.forEach((b) => {
      totalBeds++;
      if (b.status === 'occupied') occupiedBeds++;
      else if (b.status === 'vacant') vacantBeds++;
      else if (b.status === 'reserved') reservedBeds++;
    });
  });

  const now = new Date();

  // Build date range — use query params if provided, else current month
  let periodStart, periodEnd, rentFilter;
  if (req.query.startDate && req.query.endDate) {
    periodStart = new Date(req.query.startDate);
    periodEnd = new Date(req.query.endDate);
    periodEnd.setHours(23, 59, 59, 999);
    // Collect all month/year combos in range for RentRecord queries
    const monthCombos = [];
    const cur = new Date(periodStart.getFullYear(), periodStart.getMonth(), 1);
    const last = new Date(periodEnd.getFullYear(), periodEnd.getMonth(), 1);
    while (cur <= last) {
      monthCombos.push({ month: cur.getMonth() + 1, year: cur.getFullYear() });
      cur.setMonth(cur.getMonth() + 1);
    }
    rentFilter = { property: { $in: propertyIds }, $or: monthCombos.map(({ month, year }) => ({ month, year })) };
  } else {
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    periodStart = new Date(year, month - 1, 1);
    periodEnd = new Date(year, month, 0, 23, 59, 59, 999);
    rentFilter = { property: { $in: propertyIds }, month, year };
  }

  const rentRecords = await RentRecord.find(rentFilter);
  const revenueThisMonth = rentRecords
    .filter((r) => r.status === 'paid')
    .reduce((s, r) => s + r.paidAmount, 0);
  const pendingRent = rentRecords
    .filter((r) => r.status !== 'paid')
    .reduce((s, r) => s + (r.totalAmount - r.paidAmount), 0);
  const expectedThisMonth = rentRecords.reduce((s, r) => s + r.totalAmount, 0);
  const collectionRate = expectedThisMonth > 0
    ? parseFloat(((revenueThisMonth / expectedThisMonth) * 100).toFixed(1))
    : 0;

  // Previous period for growth (same duration, shifted back)
  const periodDays = Math.round((periodEnd - periodStart) / 86400000);
  const prevEnd = new Date(periodStart.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - periodDays * 86400000);
  const prevMonthCombos = [];
  const prevCur = new Date(prevStart.getFullYear(), prevStart.getMonth(), 1);
  const prevLast = new Date(prevEnd.getFullYear(), prevEnd.getMonth(), 1);
  while (prevCur <= prevLast) {
    prevMonthCombos.push({ month: prevCur.getMonth() + 1, year: prevCur.getFullYear() });
    prevCur.setMonth(prevCur.getMonth() + 1);
  }
  const prevRentFilter = prevMonthCombos.length > 0
    ? { property: { $in: propertyIds }, $or: prevMonthCombos.map(({ month, year }) => ({ month, year })) }
    : { property: { $in: propertyIds }, month: -1 };
  const prevRentRecords = await RentRecord.find(prevRentFilter);
  const revenueLastMonth = prevRentRecords.filter((r) => r.status === 'paid').reduce((s, r) => s + r.paidAmount, 0);
  const revenueGrowth = revenueLastMonth > 0
    ? parseFloat((((revenueThisMonth - revenueLastMonth) / revenueLastMonth) * 100).toFixed(1))
    : null;

  const expenseAgg = await Expense.aggregate([
    { $match: { property: { $in: propertyIds }, date: { $gte: periodStart, $lte: periodEnd } } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const expensesThisMonth = expenseAgg[0]?.total || 0;
  const netIncome = revenueThisMonth - expensesThisMonth;

  const overdueRentRecords = await RentRecord.find({
    property: { $in: propertyIds },
    status: { $in: ['pending', 'partial', 'overdue'] },
    dueDate: { $gte: periodStart, $lte: periodEnd },
  });
  const overdueCount = overdueRentRecords.length;
  const overdueAmount = overdueRentRecords.reduce((s, r) => s + (r.totalAmount - r.paidAmount), 0);

  const openComplaints = await Complaint.countDocuments({
    property: { $in: propertyIds },
    status: { $ne: 'resolved' },
  });

  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);

  const [checkInsToday, checkOutsToday] = await Promise.all([
    Tenant.countDocuments({ property: { $in: propertyIds }, checkInDate: { $gte: todayStart, $lte: todayEnd } }),
    Tenant.countDocuments({ property: { $in: propertyIds }, actualCheckOut: { $gte: todayStart, $lte: todayEnd } }),
  ]);

  res.status(200).json({
    status: 'success',
    data: {
      totalProperties: properties.length,
      totalRooms: rooms.length,
      totalBeds,
      occupiedBeds,
      vacantBeds,
      reservedBeds,
      occupancyRate: totalBeds ? parseFloat(((occupiedBeds / totalBeds) * 100).toFixed(1)) : 0,
      revenueThisMonth,
      revenueLastMonth,
      revenueGrowth,
      expectedThisMonth,
      collectionRate,
      pendingRent,
      expensesThisMonth,
      netIncome,
      overdueCount,
      overdueAmount,
      openComplaints,
      checkInsToday,
      checkOutsToday,
    },
  });
});

exports.getAlerts = asyncHandler(async (req, res) => {
  const filter = { owner: req.user.id, isActive: true };
  if (req.query.propertyId) filter._id = req.query.propertyId;
  const properties = await Property.find(filter).select('_id');
  const propertyIds = properties.map((p) => p._id);

  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  const alerts = [];

  // 1. Overdue rent — unpaid past due date
  const overdueRent = await RentRecord.find({
    property: { $in: propertyIds },
    status: { $in: ['pending', 'partial', 'overdue'] },
    dueDate: { $lt: now },
  }).populate('tenant', 'name');
  if (overdueRent.length > 0) {
    const total = overdueRent.reduce((s, r) => s + (r.totalAmount - r.paidAmount), 0);
    alerts.push({
      type: 'overdue_rent',
      severity: 'high',
      icon: 'wallet-outline',
      color: '#e11d48',
      bg: '#fff1f2',
      message: `${overdueRent.length} tenant${overdueRent.length > 1 ? 's' : ''} overdue — ₹${total.toLocaleString('en-IN')} pending`,
    });
  }

  // 2. Complaints unresolved > 48 hours
  const cutoff48h = new Date(now - 48 * 60 * 60 * 1000);
  const staleComplaints = await Complaint.countDocuments({
    property: { $in: propertyIds },
    status: { $ne: 'resolved' },
    createdAt: { $lt: cutoff48h },
  });
  if (staleComplaints > 0) {
    alerts.push({
      type: 'stale_complaints',
      severity: 'medium',
      icon: 'chatbubble-ellipses-outline',
      color: '#ea580c',
      bg: '#fff7ed',
      message: `${staleComplaints} complaint${staleComplaints > 1 ? 's' : ''} unresolved for 48+ hours`,
    });
  }

  // 3. Electricity bill not entered this month for active tenants
  const activeTenants = await Tenant.find({ property: { $in: propertyIds }, status: 'active' }).select('_id');
  const activeTenantIds = activeTenants.map((t) => t._id);
  const electricityEnteredCount = await ElectricityBill.countDocuments({
    property: { $in: propertyIds },
    tenant: { $in: activeTenantIds },
    month,
    year,
  });
  const missingElectricity = activeTenants.length - electricityEnteredCount;
  if (missingElectricity > 0) {
    alerts.push({
      type: 'missing_electricity',
      severity: 'low',
      icon: 'flash-outline',
      color: '#ca8a04',
      bg: '#fefce8',
      message: `Electricity bill not entered for ${missingElectricity} tenant${missingElectricity > 1 ? 's' : ''} this month`,
    });
  }

  // 4. Tenants on notice — leaving within 7 days
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const leavingSoon = await Tenant.countDocuments({
    property: { $in: propertyIds },
    status: 'active',
    intendedMoveOutDate: { $gte: now, $lte: in7Days },
  });
  if (leavingSoon > 0) {
    alerts.push({
      type: 'leaving_soon',
      severity: 'medium',
      icon: 'calendar-outline',
      color: '#ea580c',
      bg: '#fff7ed',
      message: `${leavingSoon} tenant${leavingSoon > 1 ? 's' : ''} on notice — leaving within 7 days`,
    });
  }

  // Tenants checking out in next 7 days (expectedCheckOut)
  const upcomingCheckouts = await Tenant.countDocuments({
    property: { $in: propertyIds },
    status: 'active',
    expectedCheckOut: { $gte: now, $lte: in7Days },
  });
  if (upcomingCheckouts > 0) {
    alerts.push({
      type: 'upcoming_checkouts',
      severity: 'low',
      icon: 'exit-outline',
      color: '#7c3aed',
      bg: '#faf5ff',
      message: `${upcomingCheckouts} tenant${upcomingCheckouts > 1 ? 's' : ''} checking out within 7 days`,
    });
  }

  // 5. Vacant beds
  const rooms = await Room.find({ property: { $in: propertyIds }, isActive: true });
  let vacantBeds = 0;
  rooms.forEach((r) => r.beds.forEach((b) => { if (b.status === 'vacant') vacantBeds++; }));
  if (vacantBeds > 0) {
    alerts.push({
      type: 'vacant_beds',
      severity: 'info',
      icon: 'home-outline',
      color: '#2563eb',
      bg: '#eff6ff',
      message: `${vacantBeds} bed${vacantBeds > 1 ? 's' : ''} currently vacant`,
    });
  }

  res.status(200).json({ status: 'success', data: alerts });
});

exports.getPropertyRevenue = asyncHandler(async (req, res) => {
  const filter = { owner: req.user.id, isActive: true };
  if (req.query.propertyId) filter._id = req.query.propertyId;
  const properties = await Property.find(filter).select('_id name');
  const propertyIds = properties.map((p) => p._id);

  const now = new Date();
  let rentMatch;
  if (req.query.startDate && req.query.endDate) {
    const start = new Date(req.query.startDate);
    const end = new Date(req.query.endDate);
    end.setHours(23, 59, 59, 999);
    const combos = [];
    const cur = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cur <= end) {
      combos.push({ month: cur.getMonth() + 1, year: cur.getFullYear() });
      cur.setMonth(cur.getMonth() + 1);
    }
    rentMatch = { property: { $in: propertyIds }, $or: combos.map(({ month, year }) => ({ month, year })) };
  } else {
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    rentMatch = { property: { $in: propertyIds }, month, year };
  }

  const rentAgg = await RentRecord.aggregate([
    { $match: rentMatch },
    { $group: { _id: '$property', collected: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$paidAmount', 0] } }, expected: { $sum: '$totalAmount' } } },
  ]);

  const map = Object.fromEntries(rentAgg.map((r) => [r._id.toString(), r]));

  const data = properties.map((p) => {
    const row = map[p._id.toString()] || { collected: 0, expected: 0 };
    return {
      id: p._id,
      name: p.name,
      collected: row.collected,
      expected: row.expected,
      rate: row.expected > 0 ? parseFloat(((row.collected / row.expected) * 100).toFixed(1)) : 0,
    };
  }).sort((a, b) => b.collected - a.collected);

  res.status(200).json({ status: 'success', data });
});

exports.getRevenueTrend = asyncHandler(async (req, res) => {
  const filter = { owner: req.user.id, isActive: true };
  if (req.query.propertyId) filter._id = req.query.propertyId;
  const properties = await Property.find(filter).select('_id');
  const propertyIds = properties.map((p) => p._id);

  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  const months = [];

  if (req.query.startDate && req.query.endDate) {
    // Build months from the given date range
    const cur = new Date(new Date(req.query.startDate).getFullYear(), new Date(req.query.startDate).getMonth(), 1);
    const last = new Date(new Date(req.query.endDate).getFullYear(), new Date(req.query.endDate).getMonth(), 1);
    while (cur <= last) {
      months.push({ month: cur.getMonth() + 1, year: cur.getFullYear(), label: MONTH_NAMES[cur.getMonth()] });
      cur.setMonth(cur.getMonth() + 1);
    }
  } else {
    const rangeMonths = Math.min(24, Math.max(1, parseInt(req.query.months) || 6));
    for (let i = rangeMonths - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ month: d.getMonth() + 1, year: d.getFullYear(), label: MONTH_NAMES[d.getMonth()] });
    }
  }

  const results = await Promise.all(
    months.map(async ({ month, year, label }) => {
      const monthStart = new Date(year, month - 1, 1);
      const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);

      const [rentAgg, expenseAgg] = await Promise.all([
        RentRecord.aggregate([
          { $match: { property: { $in: propertyIds }, month, year, status: 'paid' } },
          { $group: { _id: null, total: { $sum: '$paidAmount' } } },
        ]),
        Expense.aggregate([
          { $match: { property: { $in: propertyIds }, date: { $gte: monthStart, $lte: monthEnd } } },
          { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
      ]);

      return {
        label,
        revenue: rentAgg[0]?.total || 0,
        expenses: expenseAgg[0]?.total || 0,
      };
    })
  );

  res.status(200).json({ status: 'success', data: results });
});

exports.getRecentActivity = asyncHandler(async (req, res) => {
  const filter = { owner: req.user.id, isActive: true };
  if (req.query.propertyId) filter._id = req.query.propertyId;
  const properties = await Property.find(filter).select('_id name');
  const propertyIds = properties.map((p) => p._id);
  const limit = 50;

  const [rentPaid, checkIns, checkOuts, complaints, expenses] = await Promise.all([
    RentRecord.find({ property: { $in: propertyIds }, status: 'paid' })
      .sort({ updatedAt: -1 }).limit(limit)
      .populate('tenant', 'name').populate('property', 'name'),
    Tenant.find({ property: { $in: propertyIds }, checkInDate: { $ne: null } })
      .sort({ checkInDate: -1 }).limit(limit)
      .populate('property', 'name').select('name checkInDate property'),
    Tenant.find({ property: { $in: propertyIds }, actualCheckOut: { $ne: null } })
      .sort({ actualCheckOut: -1 }).limit(limit)
      .populate('property', 'name').select('name actualCheckOut property'),
    Complaint.find({ property: { $in: propertyIds } })
      .sort({ createdAt: -1 }).limit(limit)
      .populate('property', 'name').select('title status createdAt property'),
    Expense.find({ property: { $in: propertyIds } })
      .sort({ date: -1 }).limit(limit)
      .populate('property', 'name').select('category amount date property'),
  ]);

  const events = [
    ...rentPaid.map((r) => ({
      type: 'rent',
      title: 'Rent Received',
      sub: `${r.property?.name || ''} · ${r.tenant?.name || ''}`,
      amount: `₹${r.paidAmount?.toLocaleString('en-IN')}`,
      time: r.updatedAt,
    })),
    ...checkIns.map((t) => ({
      type: 'checkin',
      title: 'Tenant Check-In',
      sub: `${t.name} · ${t.property?.name || ''}`,
      time: t.checkInDate,
    })),
    ...checkOuts.map((t) => ({
      type: 'checkout',
      title: 'Tenant Check-Out',
      sub: `${t.name} · ${t.property?.name || ''}`,
      time: t.actualCheckOut,
    })),
    ...complaints.map((c) => ({
      type: 'complaint',
      title: 'Complaint ' + (c.status === 'resolved' ? 'Resolved' : 'Raised'),
      sub: `${c.title} · ${c.property?.name || ''}`,
      time: c.createdAt,
    })),
    ...expenses.map((e) => ({
      type: 'expense',
      title: 'Expense Added',
      sub: `${e.category} · ${e.property?.name || ''}`,
      amount: `₹${e.amount?.toLocaleString('en-IN')}`,
      time: e.date,
    })),
  ];

  events.sort((a, b) => new Date(b.time) - new Date(a.time));

  res.status(200).json({ status: 'success', data: events.slice(0, 100) });
});
