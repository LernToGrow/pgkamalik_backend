const ElectricityBill = require('../models/ElectricityBill');
const Property = require('../models/Property');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getBills = asyncHandler(async (req, res) => {
  const ownerProps = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  const ownerPropIds = ownerProps.map((p) => p._id);

  const filter = { property: { $in: ownerPropIds } };
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.tenantId) filter.tenant = req.query.tenantId;
  if (req.query.month) filter.month = Number(req.query.month);
  if (req.query.year) filter.year = Number(req.query.year);
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    const matchingTenants = await require('../models/Tenant').find({ $or: [{ name: re }, { mobile: re }] }).select('_id');
    filter.tenant = { $in: matchingTenants.map((t) => t._id) };
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, bills] = await Promise.all([
    ElectricityBill.countDocuments(filter),
    ElectricityBill.find(filter)
      .populate('tenant', 'name mobile')
      .populate('room', 'roomNumber')
      .sort({ year: -1, month: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: bills.length,
    data: { bills },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.createBill = asyncHandler(async (req, res, next) => {
  const { tenant, property, room, month, year, mode } = req.body;

  if (!tenant || !property || !room || !month || !year || !mode)
    return next(new AppError('Tenant, property, room, month, year and mode are required', 400));

  const data = { ...req.body };

  if (mode === 'meter') {
    const { previousReading, currentReading, ratePerUnit } = data;
    if (previousReading == null || currentReading == null || !ratePerUnit)
      return next(new AppError('Previous reading, current reading and rate per unit are required for meter mode', 400));
    if (currentReading < previousReading)
      return next(new AppError('Current reading cannot be less than previous reading', 400));

    data.unitsConsumed = currentReading - previousReading;
    data.amount = parseFloat((data.unitsConsumed * ratePerUnit).toFixed(2));
  } else {
    if (!data.fixedCharge && data.fixedCharge !== 0)
      return next(new AppError('Fixed charge is required for fixed mode', 400));
    data.amount = data.fixedCharge;
  }

  const bill = await ElectricityBill.create(data);
  res.status(201).json({ status: 'success', data: { bill } });
});

exports.updateBill = asyncHandler(async (req, res, next) => {
  const bill = await ElectricityBill.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!bill) return next(new AppError('Electricity bill not found', 404));
  res.status(200).json({ status: 'success', data: { bill } });
});

exports.deleteBill = asyncHandler(async (req, res, next) => {
  const bill = await ElectricityBill.findByIdAndDelete(req.params.id);
  if (!bill) return next(new AppError('Electricity bill not found', 404));
  res.status(200).json({ status: 'success', message: 'Bill deleted successfully' });
});
