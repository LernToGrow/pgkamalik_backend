const Notice = require('../models/Notice');
const Property = require('../models/Property');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getNotices = asyncHandler(async (req, res) => {
  const ownerProps = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  const ownerPropIds = ownerProps.map((p) => p._id);

  const filter = { property: { $in: ownerPropIds } };
  if (req.query.propertyId) filter.property = req.query.propertyId;

  const notices = await Notice.find(filter).sort({ createdAt: -1 });
  res.status(200).json({ status: 'success', results: notices.length, data: { notices } });
});

exports.createNotice = asyncHandler(async (req, res, next) => {
  const { property, title, message } = req.body;
  if (!property || !title || !message)
    return next(new AppError('Property, title and message are required', 400));

  const notice = await Notice.create({ ...req.body, sentAt: new Date() });
  res.status(201).json({ status: 'success', data: { notice } });
});

exports.updateNotice = asyncHandler(async (req, res, next) => {
  const notice = await Notice.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!notice) return next(new AppError('Notice not found', 404));
  res.status(200).json({ status: 'success', data: { notice } });
});

exports.deleteNotice = asyncHandler(async (req, res, next) => {
  const notice = await Notice.findByIdAndDelete(req.params.id);
  if (!notice) return next(new AppError('Notice not found', 404));
  res.status(200).json({ status: 'success', message: 'Notice deleted successfully' });
});
