const SecurityDeposit = require('../models/SecurityDeposit');
const Property = require('../models/Property');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const calcRefundable = (deposit) => {
  const totalDeductions = deposit.deductions.reduce((sum, d) => sum + d.amount, 0);
  return Math.max(0, deposit.depositAmount - totalDeductions);
};

exports.getAllDeposits = asyncHandler(async (req, res) => {
  const ownerProps = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  const ownerPropIds = ownerProps.map((p) => p._id);

  const filter = { property: { $in: ownerPropIds } };
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.refundStatus) filter.refundStatus = req.query.refundStatus;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    const matchingTenants = await require('../models/Tenant').find({ $or: [{ name: re }, { mobile: re }] }).select('_id');
    filter.tenant = { $in: matchingTenants.map((t) => t._id) };
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, deposits] = await Promise.all([
    SecurityDeposit.countDocuments(filter),
    SecurityDeposit.find(filter)
      .populate('tenant', 'name mobile status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: deposits.length,
    data: { deposits },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.getDepositByTenant = asyncHandler(async (req, res, next) => {
  const deposit = await SecurityDeposit.findOne({ tenant: req.params.tenantId }).populate('tenant', 'name mobile');
  if (!deposit) return next(new AppError('Deposit record not found for this tenant', 404));
  res.status(200).json({ status: 'success', data: { deposit } });
});

exports.createDeposit = asyncHandler(async (req, res, next) => {
  const { tenant, property, depositAmount, depositDate } = req.body;
  if (!tenant || !property || !depositAmount || !depositDate)
    return next(new AppError('Tenant, property, deposit amount and date are required', 400));
  if (depositAmount <= 0) return next(new AppError('Deposit amount must be greater than 0', 400));

  const existing = await SecurityDeposit.findOne({ tenant });
  if (existing) return next(new AppError('A deposit record already exists for this tenant', 409));

  const deposit = await SecurityDeposit.create({ ...req.body, refundAmount: depositAmount });
  res.status(201).json({ status: 'success', data: { deposit } });
});

exports.addDeduction = asyncHandler(async (req, res, next) => {
  const { category, amount, reason } = req.body;
  if (!category || !amount) return next(new AppError('Category and amount are required for a deduction', 400));
  if (amount <= 0) return next(new AppError('Deduction amount must be greater than 0', 400));

  const deposit = await SecurityDeposit.findById(req.params.id);
  if (!deposit) return next(new AppError('Deposit record not found', 404));
  if (deposit.refundStatus === 'refunded') return next(new AppError('Cannot add deduction to an already refunded deposit', 400));

  deposit.deductions.push({ category, amount, reason });
  deposit.refundAmount = calcRefundable(deposit);
  await deposit.save();

  res.status(200).json({ status: 'success', data: { deposit } });
});

exports.processRefund = asyncHandler(async (req, res, next) => {
  const deposit = await SecurityDeposit.findById(req.params.id);
  if (!deposit) return next(new AppError('Deposit record not found', 404));
  if (deposit.refundStatus === 'refunded') return next(new AppError('Deposit has already been refunded', 400));

  const refundAmount = req.body.refundAmount ?? calcRefundable(deposit);
  deposit.refundAmount = refundAmount;
  deposit.refundDate = req.body.refundDate ? new Date(req.body.refundDate) : new Date();
  deposit.refundStatus = refundAmount >= calcRefundable(deposit) ? 'refunded' : 'partial';
  await deposit.save();

  res.status(200).json({ status: 'success', data: { deposit } });
});
