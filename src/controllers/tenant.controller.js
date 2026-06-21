const Tenant = require('../models/Tenant');
const Room = require('../models/Room');
const Property = require('../models/Property');
const RentRecord = require('../models/RentRecord');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getAllTenants = asyncHandler(async (req, res) => {
  const ownerProps = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  const ownerPropIds = ownerProps.map((p) => p._id);

  const filter = { property: { $in: ownerPropIds } };
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    filter.$or = [{ name: re }, { mobile: re }];
  }

  // overdue filter — tenants with unpaid rent past due date
  if (req.query.overdue === 'true') {
    const overdueRecords = await RentRecord.find({
      property: { $in: ownerPropIds },
      status: { $in: ['pending', 'partial', 'overdue'] },
      dueDate: { $lt: new Date() },
    }).distinct('tenant');
    filter._id = { $in: overdueRecords };
    filter.status = 'active';
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, tenants] = await Promise.all([
    Tenant.countDocuments(filter),
    Tenant.find(filter)
      .populate('room', 'roomNumber floor')
      .populate('property', 'name')
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: tenants.length,
    data: { tenants },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.getTenant = asyncHandler(async (req, res, next) => {
  const tenant = await Tenant.findById(req.params.id)
    .populate('room')
    .populate('property', 'name');
  if (!tenant) return next(new AppError('Tenant not found', 404));
  res.status(200).json({ status: 'success', data: { tenant } });
});

exports.createTenant = asyncHandler(async (req, res, next) => {
  const { roomId, bedId, name, mobile, checkInDate, property, securityDeposit, ...rest } = req.body;

  if (!roomId || !bedId || !name || !mobile || !checkInDate || !property)
    return next(new AppError('Room, bed, name, mobile, check-in date and property are required', 400));

  const room = await Room.findById(roomId);
  if (!room) return next(new AppError('Room not found', 404));

  const bed = room.beds.id(bedId);
  if (!bed) return next(new AppError('Bed not found', 404));
  if (bed.status !== 'vacant') return next(new AppError(`Bed ${bed.label} is not vacant`, 400));

  const tenant = await Tenant.create({
    ...rest,
    name,
    mobile,
    checkInDate,
    property,
    securityDeposit: securityDeposit || 0,
    room: roomId,
    bedId,
    bedLabel: bed.label,
  });

  bed.status = 'occupied';
  bed.tenant = tenant._id;
  await room.save();

  res.status(201).json({ status: 'success', data: { tenant } });
});

exports.updateTenant = asyncHandler(async (req, res, next) => {
  // prevent changing room/bed via update — use dedicated moveout flow
  const { room, bedId, bedLabel, ...safeUpdate } = req.body;

  const tenant = await Tenant.findByIdAndUpdate(req.params.id, safeUpdate, {
    new: true,
    runValidators: true,
  });
  if (!tenant) return next(new AppError('Tenant not found', 404));
  res.status(200).json({ status: 'success', data: { tenant } });
});

exports.moveOut = asyncHandler(async (req, res, next) => {
  const tenant = await Tenant.findById(req.params.id);
  if (!tenant) return next(new AppError('Tenant not found', 404));
  if (tenant.status === 'moved_out') return next(new AppError('Tenant has already moved out', 400));

  tenant.status = 'moved_out';
  tenant.actualCheckOut = req.body.actualCheckOut ? new Date(req.body.actualCheckOut) : new Date();
  await tenant.save();

  const room = await Room.findById(tenant.room);
  if (room) {
    const bed = room.beds.id(tenant.bedId);
    if (bed) {
      bed.status = 'vacant';
      bed.tenant = null;
    }
    await room.save();
  }

  res.status(200).json({ status: 'success', message: 'Tenant moved out successfully', data: { tenant } });
});

exports.recordNotice = asyncHandler(async (req, res, next) => {
  const { noticeGivenDate } = req.body;
  if (!noticeGivenDate) return next(new AppError('noticeGivenDate is required', 400));

  const tenant = await Tenant.findById(req.params.id);
  if (!tenant) return next(new AppError('Tenant not found', 404));
  if (tenant.status === 'moved_out') return next(new AppError('Tenant has already moved out', 400));

  const givenDate = new Date(noticeGivenDate);
  const intendedMoveOutDate = new Date(givenDate);
  intendedMoveOutDate.setDate(intendedMoveOutDate.getDate() + 30);

  tenant.noticeGivenDate = givenDate;
  tenant.intendedMoveOutDate = intendedMoveOutDate;
  await tenant.save();

  res.status(200).json({ status: 'success', message: 'Notice recorded. Move-out due in 30 days.', data: { tenant } });
});

exports.cancelNotice = asyncHandler(async (req, res, next) => {
  const tenant = await Tenant.findById(req.params.id);
  if (!tenant) return next(new AppError('Tenant not found', 404));

  tenant.noticeGivenDate = null;
  tenant.intendedMoveOutDate = null;
  await tenant.save();

  res.status(200).json({ status: 'success', message: 'Notice cancelled', data: { tenant } });
});
