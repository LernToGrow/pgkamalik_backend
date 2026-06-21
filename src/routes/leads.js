const router = require('express').Router();
const auth = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const Property = require('../models/Property');
const TenantLead = require('../models/TenantLead');

router.use(auth);

// GET /api/leads — all leads for owner's properties
router.get('/', asyncHandler(async (req, res) => {
  const properties = await Property.find({ owner: req.user.id }).select('_id');
  const propertyIds = properties.map((p) => p._id);

  const filter = { property: { $in: propertyIds } };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    filter.$or = [{ name: re }, { mobile: re }, { message: re }];
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, leads] = await Promise.all([
    TenantLead.countDocuments(filter),
    TenantLead.find(filter)
      .populate('property', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: leads.length,
    data: { leads },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
}));

// PATCH /api/leads/:id — update status
router.patch('/:id', asyncHandler(async (req, res, next) => {
  const lead = await TenantLead.findByIdAndUpdate(req.params.id, { status: req.body.status }, { returnDocument: 'after', runValidators: true });
  if (!lead) return next(new AppError('Lead not found', 404));
  res.status(200).json({ status: 'success', data: { lead } });
}));

// DELETE /api/leads/:id
router.delete('/:id', asyncHandler(async (req, res, next) => {
  const lead = await TenantLead.findByIdAndDelete(req.params.id);
  if (!lead) return next(new AppError('Lead not found', 404));
  res.status(204).send();
}));

module.exports = router;
