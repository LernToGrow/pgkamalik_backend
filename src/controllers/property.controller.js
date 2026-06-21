const Property = require('../models/Property');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getAllProperties = asyncHandler(async (req, res) => {
  const filter = { owner: req.user.id, isActive: true };
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    filter.$or = [{ name: re }, { city: re }];
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, properties] = await Promise.all([
    Property.countDocuments(filter),
    Property.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: properties.length,
    data: { properties },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.getProperty = asyncHandler(async (req, res, next) => {
  const property = await Property.findOne({ _id: req.params.id, owner: req.user.id });
  if (!property) return next(new AppError('Property not found', 404));
  res.status(200).json({ status: 'success', data: { property } });
});

exports.createProperty = asyncHandler(async (req, res, next) => {
  const { name, address, city } = req.body;
  if (!name || !address || !city) return next(new AppError('Name, address and city are required', 400));

  const property = await Property.create({ ...req.body, owner: req.user.id });
  res.status(201).json({ status: 'success', data: { property } });
});

exports.updateProperty = asyncHandler(async (req, res, next) => {
  const property = await Property.findOneAndUpdate(
    { _id: req.params.id, owner: req.user.id },
    req.body,
    { returnDocument: 'after', runValidators: true }
  );
  if (!property) return next(new AppError('Property not found', 404));
  res.status(200).json({ status: 'success', data: { property } });
});

exports.deleteProperty = asyncHandler(async (req, res, next) => {
  const property = await Property.findOneAndUpdate(
    { _id: req.params.id, owner: req.user.id },
    { isActive: false },
    { returnDocument: 'after' }
  );
  if (!property) return next(new AppError('Property not found', 404));
  res.status(200).json({ status: 'success', message: 'Property deleted successfully' });
});
