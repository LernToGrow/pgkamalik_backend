const Room = require('../models/Room');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getAllRooms = asyncHandler(async (req, res) => {
  const filter = { isActive: true };
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    filter.$or = [{ roomNumber: re }, { type: re }];
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(500, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, rooms] = await Promise.all([
    Room.countDocuments(filter),
    Room.find(filter)
      .populate('beds.tenant', 'name mobile intendedMoveOutDate')
      .sort({ roomNumber: 1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: rooms.length,
    data: { rooms },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.getRoom = asyncHandler(async (req, res, next) => {
  const room = await Room.findById(req.params.id).populate('beds.tenant', 'name mobile intendedMoveOutDate');
  if (!room) return next(new AppError('Room not found', 404));
  res.status(200).json({ status: 'success', data: { room } });
});

exports.createRoom = asyncHandler(async (req, res, next) => {
  const { propertyId, roomNumber, floor, type, rent, attachedBath, hasAC, bedLabels } = req.body;

  if (!propertyId || !roomNumber || !type || !rent)
    return next(new AppError('Property, room number, type and rent are required', 400));

  const existing = await Room.findOne({ property: propertyId, roomNumber, isActive: true });
  if (existing) return next(new AppError(`Room ${roomNumber} already exists in this property`, 409));

  const beds = (bedLabels && bedLabels.length > 0 ? bedLabels : ['A']).map((label) => ({
    label,
    status: 'vacant',
    tenant: null,
  }));

  const room = await Room.create({ property: propertyId, roomNumber, floor, type, rent, attachedBath, hasAC, beds });
  res.status(201).json({ status: 'success', data: { room } });
});

exports.updateRoom = asyncHandler(async (req, res, next) => {
  const room = await Room.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!room) return next(new AppError('Room not found', 404));
  res.status(200).json({ status: 'success', data: { room } });
});

exports.updateBedStatus = asyncHandler(async (req, res, next) => {
  const room = await Room.findById(req.params.id);
  if (!room) return next(new AppError('Room not found', 404));

  const bed = room.beds.id(req.params.bedId);
  if (!bed) return next(new AppError('Bed not found', 404));

  const allowedStatuses = ['vacant', 'occupied', 'reserved', 'maintenance'];
  if (req.body.status && !allowedStatuses.includes(req.body.status))
    return next(new AppError(`Status must be one of: ${allowedStatuses.join(', ')}`, 400));

  Object.assign(bed, req.body);
  await room.save();

  res.status(200).json({ status: 'success', data: { room } });
});

exports.deleteRoom = asyncHandler(async (req, res, next) => {
  const room = await Room.findById(req.params.id);
  if (!room) return next(new AppError('Room not found', 404));

  const hasOccupiedBed = room.beds.some((b) => b.status === 'occupied');
  if (hasOccupiedBed) return next(new AppError('Cannot delete a room that has occupied beds', 400));

  await Room.findByIdAndUpdate(req.params.id, { isActive: false });
  res.status(200).json({ status: 'success', message: 'Room deleted successfully' });
});
