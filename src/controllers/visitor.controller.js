const Visitor = require('../models/Visitor');
const Property = require('../models/Property');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getVisitors = asyncHandler(async (req, res) => {
  const ownerProps = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  const ownerPropIds = ownerProps.map((p) => p._id);

  const filter = { property: { $in: ownerPropIds } };
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.tenantId) filter.tenant = req.query.tenantId;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    filter.$or = [{ visitorName: re }, { visitorMobile: re }, { purpose: re }];
  }
  if (req.query.date) {
    const start = new Date(req.query.date);
    const end = new Date(req.query.date);
    end.setDate(end.getDate() + 1);
    filter.inTime = { $gte: start, $lt: end };
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, visitors] = await Promise.all([
    Visitor.countDocuments(filter),
    Visitor.find(filter)
      .populate('tenant', 'name room bedLabel')
      .sort({ inTime: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: visitors.length,
    data: { visitors },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.logEntry = asyncHandler(async (req, res, next) => {
  const { property, tenant, visitorName } = req.body;
  if (!property || !tenant || !visitorName)
    return next(new AppError('Property, tenant and visitor name are required', 400));

  const visitor = await Visitor.create({ ...req.body, inTime: new Date() });
  res.status(201).json({ status: 'success', data: { visitor } });
});

exports.logExit = asyncHandler(async (req, res, next) => {
  const visitor = await Visitor.findById(req.params.id);
  if (!visitor) return next(new AppError('Visitor record not found', 404));
  if (visitor.outTime) return next(new AppError('Exit already logged for this visitor', 400));

  visitor.outTime = new Date();
  await visitor.save();

  res.status(200).json({ status: 'success', data: { visitor } });
});
