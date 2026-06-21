const Complaint = require('../models/Complaint');
const Property = require('../models/Property');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const VALID_STATUSES = ['open', 'assigned', 'in_progress', 'resolved'];

exports.getAllComplaints = asyncHandler(async (req, res) => {
  const ownerProps = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  const ownerPropIds = ownerProps.map((p) => p._id);

  const filter = { property: { $in: ownerPropIds } };
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.tenantId) filter.tenant = req.query.tenantId;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    filter.$or = [{ category: re }, { description: re }];
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, complaints] = await Promise.all([
    Complaint.countDocuments(filter),
    Complaint.find(filter)
      .populate('tenant', 'name mobile')
      .populate('room', 'roomNumber')
      .populate('assignedTo', 'name role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: complaints.length,
    data: { complaints },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.getComplaint = asyncHandler(async (req, res, next) => {
  const complaint = await Complaint.findById(req.params.id)
    .populate('tenant', 'name mobile')
    .populate('room', 'roomNumber')
    .populate('assignedTo', 'name role');
  if (!complaint) return next(new AppError('Complaint not found', 404));
  res.status(200).json({ status: 'success', data: { complaint } });
});

exports.createComplaint = asyncHandler(async (req, res, next) => {
  const { tenant, property, room, category, description } = req.body;
  if (!tenant || !property || !room || !category || !description)
    return next(new AppError('Tenant, property, room, category and description are required', 400));

  const complaint = await Complaint.create(req.body);
  res.status(201).json({ status: 'success', data: { complaint } });
});

exports.updateComplaintStatus = asyncHandler(async (req, res, next) => {
  const { status, assignedTo, resolutionNotes } = req.body;

  if (!status) return next(new AppError('Status is required', 400));
  if (!VALID_STATUSES.includes(status))
    return next(new AppError(`Status must be one of: ${VALID_STATUSES.join(', ')}`, 400));

  // business rules
  if (status === 'assigned' && !assignedTo)
    return next(new AppError('Staff member must be assigned when setting status to assigned', 400));
  if (status === 'resolved' && !resolutionNotes)
    return next(new AppError('Resolution notes are required when resolving a complaint', 400));

  const update = { status };
  if (assignedTo) update.assignedTo = assignedTo;
  if (resolutionNotes) update.resolutionNotes = resolutionNotes;
  if (status === 'resolved') update.resolvedAt = new Date();

  const complaint = await Complaint.findByIdAndUpdate(req.params.id, update, { returnDocument: 'after', runValidators: true });
  if (!complaint) return next(new AppError('Complaint not found', 404));

  res.status(200).json({ status: 'success', data: { complaint } });
});

exports.deleteComplaint = asyncHandler(async (req, res, next) => {
  const complaint = await Complaint.findByIdAndDelete(req.params.id);
  if (!complaint) return next(new AppError('Complaint not found', 404));
  res.status(200).json({ status: 'success', message: 'Complaint deleted successfully' });
});
