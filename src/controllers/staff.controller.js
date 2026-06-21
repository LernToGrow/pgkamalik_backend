const Staff = require('../models/Staff');
const Property = require('../models/Property');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getAllStaff = asyncHandler(async (req, res) => {
  const ownerProps = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  const ownerPropIds = ownerProps.map((p) => p._id);

  const filter = { isActive: true, property: { $in: ownerPropIds } };
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.role) filter.role = req.query.role;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    filter.$or = [{ name: re }, { mobile: re }];
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, staff] = await Promise.all([
    Staff.countDocuments(filter),
    Staff.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: staff.length,
    data: { staff },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.getStaffMember = asyncHandler(async (req, res, next) => {
  const member = await Staff.findById(req.params.id);
  if (!member) return next(new AppError('Staff member not found', 404));
  res.status(200).json({ status: 'success', data: { member } });
});

exports.createStaff = asyncHandler(async (req, res, next) => {
  const { property, name, mobile, role, salary, joinDate } = req.body;
  if (!property || !name || !mobile || !role || !salary || !joinDate)
    return next(new AppError('Property, name, mobile, role, salary and join date are required', 400));
  if (salary <= 0) return next(new AppError('Salary must be greater than 0', 400));

  const member = await Staff.create(req.body);
  res.status(201).json({ status: 'success', data: { member } });
});

exports.updateStaff = asyncHandler(async (req, res, next) => {
  const member = await Staff.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!member) return next(new AppError('Staff member not found', 404));
  res.status(200).json({ status: 'success', data: { member } });
});

exports.markAttendance = asyncHandler(async (req, res, next) => {
  const { date, status } = req.body;
  if (!date) return next(new AppError('Date is required', 400));

  const validStatuses = ['present', 'absent', 'half_day'];
  if (status && !validStatuses.includes(status))
    return next(new AppError(`Status must be one of: ${validStatuses.join(', ')}`, 400));

  const member = await Staff.findById(req.params.id);
  if (!member) return next(new AppError('Staff member not found', 404));

  const attendanceDate = new Date(date);
  attendanceDate.setHours(0, 0, 0, 0);

  // prevent duplicate entry for same day
  const alreadyMarked = member.attendance.some((a) => {
    const d = new Date(a.date);
    d.setHours(0, 0, 0, 0);
    return d.getTime() === attendanceDate.getTime();
  });
  if (alreadyMarked) return next(new AppError('Attendance already marked for this date', 409));

  member.attendance.push({ date: attendanceDate, status: status || 'present' });
  await member.save();

  res.status(200).json({ status: 'success', data: { member } });
});

exports.recordSalaryPayment = asyncHandler(async (req, res, next) => {
  const { month, year, amount, paidDate } = req.body;
  if (!month || !year || !amount) return next(new AppError('Month, year and amount are required', 400));

  const member = await Staff.findById(req.params.id);
  if (!member) return next(new AppError('Staff member not found', 404));

  const alreadyPaid = member.salaryPayments.some((p) => p.month === Number(month) && p.year === Number(year));
  if (alreadyPaid) return next(new AppError('Salary already recorded for this month', 409));

  member.salaryPayments.push({ month: Number(month), year: Number(year), amount, paidDate: paidDate ? new Date(paidDate) : new Date() });
  await member.save();

  res.status(200).json({ status: 'success', data: { member } });
});

exports.removeStaff = asyncHandler(async (req, res, next) => {
  const member = await Staff.findByIdAndUpdate(req.params.id, { isActive: false }, { returnDocument: 'after' });
  if (!member) return next(new AppError('Staff member not found', 404));
  res.status(200).json({ status: 'success', message: 'Staff member removed successfully' });
});
