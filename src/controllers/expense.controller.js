const mongoose = require('mongoose');
const Expense = require('../models/Expense');
const RentRecord = require('../models/RentRecord');
const Property = require('../models/Property');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getExpenses = asyncHandler(async (req, res) => {
  const ownerProps = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  const ownerPropIds = ownerProps.map((p) => p._id);

  const filter = { property: { $in: ownerPropIds } };
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    filter.$or = [{ title: re }, { category: re }, { description: re }];
  }
  if (req.query.month && req.query.year) {
    const start = new Date(req.query.year, Number(req.query.month) - 1, 1);
    const end = new Date(req.query.year, Number(req.query.month), 1);
    filter.date = { $gte: start, $lt: end };
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, expenses] = await Promise.all([
    Expense.countDocuments(filter),
    Expense.find(filter).sort({ date: -1 }).skip(skip).limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: expenses.length,
    data: { expenses },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.getProfitAndLoss = asyncHandler(async (req, res, next) => {
  const { propertyId, month, year } = req.query;
  if (!propertyId || !month || !year) return next(new AppError('Property, month and year are required', 400));

  const propertyObjId = new mongoose.Types.ObjectId(propertyId);
  const start = new Date(year, Number(month) - 1, 1);
  const end = new Date(year, Number(month), 1);

  const [expenseAgg, rentAgg] = await Promise.all([
    Expense.aggregate([
      { $match: { property: propertyObjId, date: { $gte: start, $lt: end } } },
      { $group: { _id: '$category', total: { $sum: '$amount' } } },
      { $sort: { total: -1 } },
    ]),
    RentRecord.aggregate([
      { $match: { property: propertyObjId, month: Number(month), year: Number(year), status: { $in: ['paid', 'partial'] } } },
      { $group: { _id: null, total: { $sum: '$paidAmount' } } },
    ]),
  ]);

  const totalExpenses = expenseAgg.reduce((s, e) => s + e.total, 0);
  const totalRevenue = rentAgg[0]?.total || 0;

  res.status(200).json({
    status: 'success',
    data: {
      totalRevenue,
      totalExpenses,
      netProfit: totalRevenue - totalExpenses,
      expenseBreakdown: expenseAgg,
    },
  });
});

exports.createExpense = asyncHandler(async (req, res, next) => {
  const { property, category, amount, date } = req.body;
  if (!property || !category || !amount || !date)
    return next(new AppError('Property, category, amount and date are required', 400));
  if (amount <= 0) return next(new AppError('Amount must be greater than 0', 400));

  const expense = await Expense.create(req.body);
  res.status(201).json({ status: 'success', data: { expense } });
});

exports.updateExpense = asyncHandler(async (req, res, next) => {
  const expense = await Expense.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!expense) return next(new AppError('Expense not found', 404));
  res.status(200).json({ status: 'success', data: { expense } });
});

exports.deleteExpense = asyncHandler(async (req, res, next) => {
  const expense = await Expense.findByIdAndDelete(req.params.id);
  if (!expense) return next(new AppError('Expense not found', 404));
  res.status(200).json({ status: 'success', message: 'Expense deleted successfully' });
});
