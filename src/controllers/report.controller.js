const mongoose = require('mongoose');

function getMonthsInRange(start, end) {
  const months = [];
  const cur = new Date(start.getFullYear(), start.getMonth(), 1);
  const last = new Date(end.getFullYear(), end.getMonth(), 1);
  while (cur <= last) {
    months.push({ m: cur.getMonth() + 1, y: cur.getFullYear() });
    cur.setMonth(cur.getMonth() + 1);
  }
  return months;
}
const RentRecord = require('../models/RentRecord');
const Tenant = require('../models/Tenant');
const Room = require('../models/Room');
const SecurityDeposit = require('../models/SecurityDeposit');
const Expense = require('../models/Expense');
const ElectricityBill = require('../models/ElectricityBill');
const Property = require('../models/Property');
const Owner = require('../models/Owner');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.revenueReport = asyncHandler(async (req, res, next) => {
  const { propertyId, year } = req.query;
  if (!propertyId || !year) return next(new AppError('Property and year are required', 400));

  const data = await RentRecord.aggregate([
    { $match: { property: new mongoose.Types.ObjectId(propertyId), year: Number(year) } },
    {
      $group: {
        _id: '$month',
        collected: { $sum: { $cond: [{ $in: ['$status', ['paid', 'partial']] }, '$paidAmount', 0] } },
        pending: { $sum: { $cond: [{ $nin: ['$status', ['paid']] }, { $subtract: ['$totalAmount', '$paidAmount'] }, 0] } },
        total: { $sum: '$totalAmount' },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  res.status(200).json({ status: 'success', data: { year: Number(year), monthly: data } });
});

exports.occupancyReport = asyncHandler(async (req, res, next) => {
  const { propertyId } = req.query;
  if (!propertyId) return next(new AppError('Property is required', 400));

  const rooms = await Room.find({ property: propertyId, isActive: true });
  let total = 0, occupied = 0, vacant = 0, reserved = 0, maintenance = 0;

  rooms.forEach((r) => {
    r.beds.forEach((b) => {
      total++;
      if (b.status === 'occupied') occupied++;
      else if (b.status === 'vacant') vacant++;
      else if (b.status === 'reserved') reserved++;
      else if (b.status === 'maintenance') maintenance++;
    });
  });

  res.status(200).json({
    status: 'success',
    data: {
      totalRooms: rooms.length,
      total,
      occupied,
      vacant,
      reserved,
      maintenance,
      occupancyRate: total ? parseFloat(((occupied / total) * 100).toFixed(1)) : 0,
    },
  });
});

exports.defaultersReport = asyncHandler(async (req, res, next) => {
  const { propertyId, month, year } = req.query;
  if (!propertyId || !month || !year) return next(new AppError('Property, month and year are required', 400));

  const records = await RentRecord.find({
    property: propertyId,
    month: Number(month),
    year: Number(year),
    status: { $in: ['pending', 'overdue', 'partial'] },
  })
    .populate('tenant', 'name mobile bedLabel')
    .sort({ status: 1 });

  res.status(200).json({ status: 'success', results: records.length, data: { records } });
});

exports.pendingDepositsReport = asyncHandler(async (req, res, next) => {
  const { propertyId } = req.query;
  if (!propertyId) return next(new AppError('Property is required', 400));

  const deposits = await SecurityDeposit.find({
    property: propertyId,
    refundStatus: { $in: ['pending', 'partial'] },
  }).populate('tenant', 'name mobile status actualCheckOut');

  res.status(200).json({ status: 'success', results: deposits.length, data: { deposits } });
});

exports.checkInsTodayReport = asyncHandler(async (req, res, next) => {
  const { propertyId } = req.query;
  if (!propertyId) return next(new AppError('Property is required', 400));

  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(); end.setHours(23, 59, 59, 999);

  const tenants = await Tenant.find({ property: propertyId, checkInDate: { $gte: start, $lte: end } })
    .populate('room', 'roomNumber');

  res.status(200).json({ status: 'success', results: tenants.length, data: { tenants } });
});

exports.checkOutsTodayReport = asyncHandler(async (req, res, next) => {
  const { propertyId } = req.query;
  if (!propertyId) return next(new AppError('Property is required', 400));

  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(); end.setHours(23, 59, 59, 999);

  const tenants = await Tenant.find({ property: propertyId, actualCheckOut: { $gte: start, $lte: end } })
    .populate('room', 'roomNumber');

  res.status(200).json({ status: 'success', results: tenants.length, data: { tenants } });
});

exports.monthlyReport = asyncHandler(async (req, res, next) => {
  const { month, year, propertyId, startDate, endDate } = req.query;

  const query = { owner: req.user.id, isActive: true };
  if (propertyId) query._id = propertyId;
  const properties = await Property.find(query).select('_id');
  if (properties.length === 0) return next(new AppError('No properties found', 404));
  const propertyIds = properties.map((p) => p._id);

  let rentFilter, expenseStart, expenseEnd;

  if (startDate && endDate) {
    expenseStart = new Date(startDate);
    expenseEnd = new Date(endDate);
    expenseEnd.setHours(23, 59, 59, 999);
    const months = getMonthsInRange(expenseStart, expenseEnd);
    rentFilter = { property: { $in: propertyIds }, $or: months.map(({ m, y }) => ({ month: m, year: y })) };
  } else {
    if (!month || !year) return next(new AppError('month and year are required', 400));
    const m = Number(month);
    const y = Number(year);
    expenseStart = new Date(y, m - 1, 1);
    expenseEnd = new Date(y, m, 1);
    rentFilter = { property: { $in: propertyIds }, month: m, year: y };
  }

  const rentRecords = await RentRecord.find(rentFilter);
  const totalRentCollected = rentRecords.filter((r) => ['paid', 'partial'].includes(r.status)).reduce((s, r) => s + r.paidAmount, 0);
  const pendingRent = rentRecords.filter((r) => r.status !== 'paid').reduce((s, r) => s + (r.totalAmount - r.paidAmount), 0);

  const expenseAgg = await Expense.aggregate([
    { $match: { property: { $in: propertyIds }, date: { $gte: expenseStart, $lte: expenseEnd } } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const totalExpenses = expenseAgg[0]?.total || 0;

  const newTenants = await Tenant.countDocuments({ property: { $in: propertyIds }, checkInDate: { $gte: expenseStart, $lte: expenseEnd } });
  const moveOuts = await Tenant.countDocuments({ property: { $in: propertyIds }, actualCheckOut: { $gte: expenseStart, $lte: expenseEnd } });

  res.status(200).json({
    status: 'success',
    data: { totalRentCollected, pendingRent, totalExpenses, netIncome: totalRentCollected - totalExpenses, newTenants, moveOuts },
  });
});

exports.downloadReport = asyncHandler(async (req, res, next) => {
  const { month, year, propertyId } = req.query;
  if (!month || !year) return next(new AppError('month and year are required', 400));

  const PDFDocument = require('pdfkit');
  const { MONTHS } = require('../jobs/reportJob');

  const owner = await Owner.findById(req.user.id).select('name email');
  const propQuery = { owner: req.user.id, isActive: true };
  if (propertyId) propQuery._id = propertyId;
  const properties = await Property.find(propQuery).select('_id name');
  if (properties.length === 0) return next(new AppError('No properties found', 404));
  const propertyIds = properties.map((p) => p._id);

  const m = Number(month);
  const y = Number(year);
  const monthName = MONTHS[m - 1];
  const monthStart = new Date(y, m - 1, 1);
  const monthEnd   = new Date(y, m, 1);

  // ── Fetch all data ──
  const rentRecords = await RentRecord.find({ property: { $in: propertyIds }, month: m, year: y })
    .populate({ path: 'tenant', select: 'name mobile bedLabel room', populate: { path: 'room', select: 'roomNumber' } })
    .lean();

  const rentCollected  = rentRecords.filter((r) => ['paid', 'partial'].includes(r.status)).reduce((s, r) => s + r.paidAmount, 0);
  const rentPending    = rentRecords.filter((r) => r.status !== 'paid').reduce((s, r) => s + (r.totalAmount - r.paidAmount), 0);
  const rentTotal      = rentRecords.reduce((s, r) => s + r.totalAmount, 0);
  const defaulterCount = rentRecords.filter((r) => ['pending', 'overdue', 'partial'].includes(r.status)).length;
  const collectionEff  = rentTotal > 0 ? ((rentCollected / rentTotal) * 100).toFixed(1) : 0;

  // Room-wise breakdown
  const roomMap = {};
  for (const r of rentRecords) {
    const rn = r.tenant?.room?.roomNumber || 'Unknown';
    if (!roomMap[rn]) roomMap[rn] = { roomNumber: rn, tenants: [] };
    roomMap[rn].tenants.push({
      name: r.tenant?.name || '—',
      bedLabel: r.tenant?.bedLabel || '',
      totalAmount: r.totalAmount,
      paidAmount: r.paidAmount,
      status: r.status,
    });
  }
  const rentBreakdown = Object.values(roomMap).sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }));

  // Expenses by category
  const expenseCats = await Expense.aggregate([
    { $match: { property: { $in: propertyIds }, date: { $gte: monthStart, $lt: monthEnd } } },
    { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
    { $sort: { total: -1 } },
  ]);
  const totalExpenses = expenseCats.reduce((s, e) => s + e.total, 0);

  const elecAgg = await ElectricityBill.aggregate([
    { $match: { property: { $in: propertyIds }, month: m, year: y } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const electricityTotal = elecAgg[0]?.total || 0;

  const newTenants   = await Tenant.countDocuments({ property: { $in: propertyIds }, checkInDate: { $gte: monthStart, $lt: monthEnd } });
  const moveOuts     = await Tenant.countDocuments({ property: { $in: propertyIds }, actualCheckOut: { $gte: monthStart, $lt: monthEnd } });
  const activeTenants = await Tenant.countDocuments({ property: { $in: propertyIds }, status: 'active' });
  const roomDocs = await Room.find({ property: { $in: propertyIds }, isActive: true });
  let totalBeds = 0, occupiedBeds = 0;
  roomDocs.forEach((r) => r.beds.forEach((b) => { totalBeds++; if (b.status === 'occupied') occupiedBeds++; }));
  const occupancyRate = totalBeds ? parseFloat(((occupiedBeds / totalBeds) * 100).toFixed(1)) : 0;
  const netIncome = rentCollected - totalExpenses;

  const defaulters = rentRecords
    .filter((r) => ['pending', 'overdue', 'partial'].includes(r.status))
    .map((r) => ({
      name: r.tenant?.name || '—',
      room: r.tenant?.room?.roomNumber || '?',
      bedLabel: r.tenant?.bedLabel || '',
      totalAmount: r.totalAmount,
      paidAmount: r.paidAmount,
      balance: r.totalAmount - r.paidAmount,
      status: r.status,
      dueDate: r.dueDate ? new Date(r.dueDate).toLocaleDateString('en-IN') : '—',
    }))
    .sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true }));

  // ── Build PDF ──
  const doc = new PDFDocument({ margin: 50, size: 'A4', autoFirstPage: true });
  const filename = `pg-report-${monthName.toLowerCase()}-${y}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);

  const PRIMARY = '#4f46e5';
  const GRAY    = '#64748b';
  const L = 50, R = 545, W = R - L;

  const addPageHeader = () => {
    doc.rect(0, 0, 595, 70).fill(PRIMARY);
    doc.fillColor('#ffffff').fontSize(18).font('Helvetica-Bold').text('PG Admin', L, 18);
    doc.fontSize(10).font('Helvetica').text(`Monthly Report — ${monthName} ${y}`, L, 42);
    doc.fillColor('#000000');
    doc.moveDown(3.5);
  };

  const sectionTitle = (title) => {
    if (doc.y > 720) { doc.addPage(); addPageHeader(); }
    doc.moveDown(0.6);
    doc.rect(L, doc.y, W, 18).fill('#f1f5f9');
    doc.fillColor('#4f46e5').fontSize(9).font('Helvetica-Bold')
      .text(title.toUpperCase(), L + 6, doc.y - 15, { characterSpacing: 0.8 });
    doc.fillColor('#000000').font('Helvetica');
    doc.moveDown(0.4);
  };

  const kv = (label, value, color) => {
    if (doc.y > 750) { doc.addPage(); addPageHeader(); }
    const yy = doc.y;
    doc.fontSize(10).fillColor('#374151').font('Helvetica').text(label, L, yy, { width: W * 0.65 });
    doc.fontSize(10).fillColor(color || '#0f172a').font('Helvetica-Bold').text(value, L, yy, { width: W, align: 'right' });
    doc.moveDown(0.45);
    doc.strokeColor('#e2e8f0').lineWidth(0.4).moveTo(L, doc.y).lineTo(R, doc.y).stroke();
    doc.moveDown(0.15);
  };

  const tableRow = (cols, widths, colors, isHeader) => {
    if (doc.y > 750) { doc.addPage(); addPageHeader(); }
    const yy = doc.y;
    if (isHeader) doc.rect(L, yy - 2, W, 16).fill('#f8fafc');
    let x = L;
    cols.forEach((col, i) => {
      const align = i >= 2 ? 'right' : 'left';
      doc.fontSize(isHeader ? 8 : 9)
        .fillColor(isHeader ? '#94a3b8' : (colors?.[i] || '#374151'))
        .font(isHeader ? 'Helvetica-Bold' : (i === 0 ? 'Helvetica-Bold' : 'Helvetica'))
        .text(String(col), x, yy, { width: widths[i], align });
      x += widths[i];
    });
    doc.moveDown(isHeader ? 0.5 : 0.45);
    if (!isHeader) {
      doc.strokeColor('#f1f5f9').lineWidth(0.3).moveTo(L, doc.y).lineTo(R, doc.y).stroke();
      doc.moveDown(0.1);
    }
  };

  // ── Page 1: Header ──
  addPageHeader();
  doc.fontSize(9).fillColor(GRAY).text(`Prepared for: ${owner.name}   |   Generated: ${new Date().toLocaleDateString('en-IN')}`, { align: 'right' });

  // ── Section 1: Financial Summary ──
  sectionTitle('Financial Summary');
  kv('Total Rent Collected',    `Rs. ${rentCollected.toLocaleString('en-IN')}`,   '#059669');
  kv('Pending Rent',            `Rs. ${rentPending.toLocaleString('en-IN')}`,     '#dc2626');
  kv('Total Expenses',          `Rs. ${totalExpenses.toLocaleString('en-IN')}`,   '#d97706');
  kv('Electricity Bills',       `Rs. ${electricityTotal.toLocaleString('en-IN')}`);
  kv('Net Income',              `Rs. ${netIncome.toLocaleString('en-IN')}`,       netIncome >= 0 ? '#059669' : '#dc2626');
  kv('Collection Efficiency',   `${collectionEff}%`,                               Number(collectionEff) >= 80 ? '#059669' : '#d97706');

  // ── Section 2: Occupancy & Tenants ──
  sectionTitle('Occupancy & Tenants');
  kv('Active Tenants',          String(activeTenants));
  kv('New Check-ins',           String(newTenants));
  kv('Move Outs',               String(moveOuts));
  kv('Occupied Beds',           `${occupiedBeds} / ${totalBeds}`);
  kv('Occupancy Rate',          `${occupancyRate}%`);
  kv('Defaulters (unpaid)',     String(defaulterCount), defaulterCount > 0 ? '#dc2626' : '#059669');

  // ── Section 3: Rent Breakdown by Room ──
  sectionTitle('Rent Breakdown by Room');
  const rentCols   = ['Tenant', 'Bed', 'Rent Due', 'Paid', 'Balance', 'Status'];
  const rentWidths = [130, 55, 75, 75, 75, 85];
  tableRow(rentCols, rentWidths, null, true);

  for (const room of rentBreakdown) {
    if (doc.y > 740) { doc.addPage(); addPageHeader(); tableRow(rentCols, rentWidths, null, true); }
    const yy = doc.y;
    doc.rect(L, yy - 1, W, 14).fill('#eff6ff');
    doc.fontSize(8).fillColor('#3730a3').font('Helvetica-Bold')
      .text(`Room ${room.roomNumber}`, L + 4, yy + 1);
    doc.moveDown(0.5);

    for (const t of room.tenants) {
      const bal = t.totalAmount - t.paidAmount;
      const sc  = t.status === 'paid' ? '#059669' : t.status === 'partial' ? '#d97706' : '#dc2626';
      tableRow(
        [t.name, t.bedLabel, `Rs.${t.totalAmount.toLocaleString('en-IN')}`, `Rs.${t.paidAmount.toLocaleString('en-IN')}`, bal > 0 ? `Rs.${bal.toLocaleString('en-IN')}` : '—', t.status],
        rentWidths,
        [null, '#64748b', '#0f172a', '#059669', bal > 0 ? '#dc2626' : '#94a3b8', sc],
        false,
      );
    }
  }

  // ── Section 4: Expense Breakdown by Category ──
  sectionTitle('Expense Breakdown by Category');
  if (!expenseCats.length) {
    doc.fontSize(9).fillColor(GRAY).text('No expenses recorded this month.', L);
  } else {
    const expCols   = ['Category', 'Entries', 'Amount'];
    const expWidths = [300, 80, 115];
    tableRow(expCols, expWidths, null, true);
    for (const e of expenseCats) {
      tableRow(
        [e._id.replace(/_/g, ' '), String(e.count), `Rs. ${e.total.toLocaleString('en-IN')}`],
        expWidths, [null, '#94a3b8', '#d97706'], false,
      );
    }
    // Total row
    const yy = doc.y;
    doc.rect(L, yy - 1, W, 16).fill('#f1f5f9');
    doc.fontSize(9).fillColor('#0f172a').font('Helvetica-Bold')
      .text('Total', L + 4, yy + 2, { width: 300 });
    doc.fontSize(9).fillColor('#4f46e5').font('Helvetica-Bold')
      .text(`Rs. ${totalExpenses.toLocaleString('en-IN')}`, L, yy + 2, { width: W, align: 'right' });
    doc.moveDown(0.8);
  }

  // ── Section 5: Defaulters List ──
  sectionTitle(`Defaulters (${defaulters.length})`);
  if (!defaulters.length) {
    doc.fontSize(9).fillColor('#059669').font('Helvetica-Bold').text('All tenants have paid for this month!', L);
  } else {
    const defCols   = ['Tenant', 'Room/Bed', 'Due', 'Paid', 'Balance', 'Status'];
    const defWidths = [130, 80, 70, 70, 80, 65];
    tableRow(defCols, defWidths, null, true);
    for (const t of defaulters) {
      const sc = t.status === 'overdue' ? '#dc2626' : t.status === 'partial' ? '#d97706' : '#64748b';
      tableRow(
        [t.name, `Rm ${t.room}/${t.bedLabel}`, `Rs.${t.totalAmount.toLocaleString('en-IN')}`, `Rs.${t.paidAmount.toLocaleString('en-IN')}`, `Rs.${t.balance.toLocaleString('en-IN')}`, t.status],
        defWidths,
        [null, '#64748b', '#0f172a', '#059669', '#dc2626', sc],
        false,
      );
    }
  }

  // ── Footer on last page ──
  doc.fontSize(7).fillColor('#94a3b8').font('Helvetica')
    .text('Generated by PG Admin', L, doc.page.height - 35, { align: 'center', width: W });

  doc.end();
});

exports.detailedReport = asyncHandler(async (req, res, next) => {
  const { month, year, propertyId, startDate, endDate } = req.query;

  const query = { owner: req.user.id, isActive: true };
  if (propertyId) query._id = propertyId;
  const properties = await Property.find(query).select('_id');
  if (properties.length === 0) return next(new AppError('No properties found', 404));
  const propertyIds = properties.map((p) => p._id);

  let rentFilter, monthStart, monthEnd, m, y;

  if (startDate && endDate) {
    monthStart = new Date(startDate);
    monthEnd = new Date(endDate);
    monthEnd.setHours(23, 59, 59, 999);
    const months = getMonthsInRange(monthStart, monthEnd);
    rentFilter = { property: { $in: propertyIds }, $or: months.map(({ m: mm, y: yy }) => ({ month: mm, year: yy })) };
    m = monthStart.getMonth() + 1;
    y = monthStart.getFullYear();
  } else {
    if (!month || !year) return next(new AppError('month and year are required', 400));
    m = Number(month);
    y = Number(year);
    monthStart = new Date(y, m - 1, 1);
    monthEnd = new Date(y, m, 1);
    rentFilter = { property: { $in: propertyIds }, month: m, year: y };
  }

  // Rent breakdown per room
  const rentRecords = await RentRecord.find(rentFilter)
    .populate({ path: 'tenant', select: 'name mobile bedLabel room', populate: { path: 'room', select: 'roomNumber' } })
    .lean();

  const roomMap = {};
  for (const r of rentRecords) {
    const roomNum = r.tenant?.room?.roomNumber || 'Unknown';
    if (!roomMap[roomNum]) roomMap[roomNum] = { roomNumber: roomNum, tenants: [], collected: 0, pending: 0, total: 0 };
    const isPaid = ['paid', 'partial'].includes(r.status);
    roomMap[roomNum].tenants.push({
      name: r.tenant?.name || '—',
      mobile: r.tenant?.mobile || '',
      bedLabel: r.tenant?.bedLabel || '',
      totalAmount: r.totalAmount,
      paidAmount: r.paidAmount,
      status: r.status,
      dueDate: r.dueDate,
      paidDate: r.paidDate,
    });
    roomMap[roomNum].collected += isPaid ? r.paidAmount : 0;
    roomMap[roomNum].pending += r.status !== 'paid' ? (r.totalAmount - r.paidAmount) : 0;
    roomMap[roomNum].total += r.totalAmount;
  }
  const rentBreakdown = Object.values(roomMap).sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }));

  // Expenses by category
  const expenseCats = await Expense.aggregate([
    { $match: { property: { $in: propertyIds }, date: { $gte: monthStart, $lte: monthEnd } } },
    { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
    { $sort: { total: -1 } },
  ]);
  const expensesByCategory = expenseCats.map((e) => ({ category: e._id, total: e.total, count: e.count }));

  // Collection efficiency
  const totalExpected = rentRecords.reduce((s, r) => s + r.totalAmount, 0);
  const totalCollected = rentRecords.filter((r) => ['paid', 'partial'].includes(r.status)).reduce((s, r) => s + r.paidAmount, 0);
  const collectionEfficiency = totalExpected > 0 ? parseFloat(((totalCollected / totalExpected) * 100).toFixed(1)) : 0;

  // Occupancy
  const rooms = await Room.find({ property: { $in: propertyIds }, isActive: true });
  let totalBeds = 0, occupiedBeds = 0, vacantBeds = 0, reservedBeds = 0, maintenanceBeds = 0;
  rooms.forEach((r) => r.beds.forEach((b) => {
    totalBeds++;
    if (b.status === 'occupied') occupiedBeds++;
    else if (b.status === 'vacant') vacantBeds++;
    else if (b.status === 'reserved') reservedBeds++;
    else if (b.status === 'maintenance') maintenanceBeds++;
  }));
  const occupancyRate = totalBeds ? parseFloat(((occupiedBeds / totalBeds) * 100).toFixed(1)) : 0;

  // Overdue aging (pending/overdue/partial records)
  const now = new Date();
  const defaulters = rentRecords.filter((r) => ['pending', 'overdue', 'partial'].includes(r.status));
  const aging = { notDue: 0, days1to7: 0, days8to30: 0, days30plus: 0 };
  for (const r of defaulters) {
    if (!r.dueDate) { aging.notDue++; continue; }
    const diffDays = Math.floor((now - new Date(r.dueDate)) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) aging.notDue++;
    else if (diffDays <= 7) aging.days1to7++;
    else if (diffDays <= 30) aging.days8to30++;
    else aging.days30plus++;
  }

  // Month-over-month (previous month)
  const pm = m === 1 ? 12 : m - 1;
  const py = m === 1 ? y - 1 : y;
  const prevRecs = await RentRecord.find({ property: { $in: propertyIds }, month: pm, year: py });
  const prevCollected = prevRecs.filter((r) => ['paid', 'partial'].includes(r.status)).reduce((s, r) => s + r.paidAmount, 0);
  const prevPending = prevRecs.filter((r) => r.status !== 'paid').reduce((s, r) => s + (r.totalAmount - r.paidAmount), 0);
  const prevExpAgg = await Expense.aggregate([
    { $match: { property: { $in: propertyIds }, date: { $gte: new Date(py, pm - 1, 1), $lt: new Date(py, pm, 1) } } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const prevExpenses = prevExpAgg[0]?.total || 0;

  res.status(200).json({
    status: 'success',
    data: {
      rentBreakdown,
      expensesByCategory,
      collectionEfficiency,
      occupancy: { totalBeds, occupiedBeds, vacantBeds, reservedBeds, maintenanceBeds, occupancyRate },
      aging,
      prevMonth: { collected: prevCollected, pending: prevPending, expenses: prevExpenses },
    },
  });
});

exports.sendReportEmail = asyncHandler(async (req, res, next) => {
  const { month, year } = req.body;
  if (!month || !year) return next(new AppError('month and year are required', 400));

  const { buildReportHtml, MONTHS } = require('../jobs/reportJob');
  const { sendMail } = require('../utils/mailer');

  const owner = await Owner.findById(req.user.id).select('name email');
  if (!owner?.email) return next(new AppError('No email on your account', 400));

  const properties = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  if (properties.length === 0) return next(new AppError('No properties found', 404));
  const propertyIds = properties.map((p) => p._id);

  const m = Number(month);
  const y = Number(year);

  const rentRecords = await RentRecord.find({ property: { $in: propertyIds }, month: m, year: y });
  const rentCollected = rentRecords.filter((r) => ['paid', 'partial'].includes(r.status)).reduce((s, r) => s + r.paidAmount, 0);
  const rentPending = rentRecords.filter((r) => r.status !== 'paid').reduce((s, r) => s + (r.totalAmount - r.paidAmount), 0);
  const rentTotal = rentRecords.reduce((s, r) => s + r.totalAmount, 0);
  const defaulterCount = rentRecords.filter((r) => ['pending', 'overdue', 'partial'].includes(r.status)).length;

  const expenseAgg = await Expense.aggregate([
    { $match: { property: { $in: propertyIds }, date: { $gte: new Date(y, m - 1, 1), $lt: new Date(y, m, 1) } } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const expenses = expenseAgg[0]?.total || 0;

  const elecAgg = await ElectricityBill.aggregate([
    { $match: { property: { $in: propertyIds }, month: m, year: y } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const electricityTotal = elecAgg[0]?.total || 0;

  const activeTenants = await Tenant.countDocuments({ property: { $in: propertyIds }, status: 'active' });
  const rooms = await Room.find({ property: { $in: propertyIds }, isActive: true });
  let totalBeds = 0, occupiedBeds = 0;
  rooms.forEach((r) => r.beds.forEach((b) => { totalBeds++; if (b.status === 'occupied') occupiedBeds++; }));
  const vacantBeds = totalBeds - occupiedBeds;
  const occupancyRate = totalBeds ? parseFloat(((occupiedBeds / totalBeds) * 100).toFixed(1)) : 0;

  const html = buildReportHtml({
    ownerName: owner.name, month: m, year: y,
    stats: { rentCollected, rentPending, rentTotal, expenses, electricityTotal, activeTenants, vacantBeds, totalBeds, occupancyRate, defaulterCount },
  });

  await sendMail({ to: owner.email, subject: `📊 Your PG Report — ${MONTHS[m - 1]} ${y}`, html });

  res.status(200).json({ status: 'success', message: `Report sent to ${owner.email}` });
});
