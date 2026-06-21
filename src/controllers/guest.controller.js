const Guest = require('../models/Guest');
const Room = require('../models/Room');
const Property = require('../models/Property');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getGuests = asyncHandler(async (req, res) => {
  const ownerProps = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  const ownerPropIds = ownerProps.map((p) => p._id);

  const filter = { property: { $in: ownerPropIds } };
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    filter.$or = [{ name: re }, { mobile: re }, { idNumber: re }];
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, guests] = await Promise.all([
    Guest.countDocuments(filter),
    Guest.find(filter)
      .populate('room', 'roomNumber floor')
      .populate('property', 'name')
      .sort({ checkInDate: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: guests.length,
    data: { guests },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.getGuest = asyncHandler(async (req, res, next) => {
  const guest = await Guest.findById(req.params.id)
    .populate('room', 'roomNumber floor beds')
    .populate('property', 'name');
  if (!guest) return next(new AppError('Guest not found', 404));
  res.status(200).json({ status: 'success', data: { guest } });
});

exports.createGuest = asyncHandler(async (req, res, next) => {
  const { property, room, bedLabel, name, mobile, checkInDate, checkOutDate, dailyRate } = req.body;
  if (!property || !room || !bedLabel || !name || !mobile || !checkInDate || !checkOutDate || !dailyRate)
    return next(new AppError('property, room, bedLabel, name, mobile, checkInDate, checkOutDate and dailyRate are required', 400));

  const roomDoc = await Room.findById(room);
  if (!roomDoc) return next(new AppError('Room not found', 404));

  const bed = roomDoc.beds.find((b) => b.label === bedLabel);
  if (!bed) return next(new AppError('Bed not found in this room', 404));
  if (bed.status !== 'vacant') return next(new AppError(`Bed is currently ${bed.status}`, 400));

  const guest = await Guest.create({ ...req.body, status: 'active' });

  bed.status = 'guest';
  bed.guest = guest._id;
  await roomDoc.save();

  res.status(201).json({ status: 'success', data: { guest } });
});

exports.updateGuest = asyncHandler(async (req, res, next) => {
  const guest = await Guest.findById(req.params.id);
  if (!guest) return next(new AppError('Guest not found', 404));
  if (guest.status === 'checked_out') return next(new AppError('Cannot edit a checked-out guest', 400));

  // Recalculate payment status based on amountPaid vs total
  const checkIn = new Date(req.body.checkInDate || guest.checkInDate);
  const checkOut = new Date(req.body.checkOutDate || guest.checkOutDate);
  const days = Math.max(1, Math.ceil((checkOut - checkIn) / (1000 * 60 * 60 * 24)));
  const total = (req.body.dailyRate || guest.dailyRate) * days;
  const paid = req.body.amountPaid !== undefined ? req.body.amountPaid : guest.amountPaid;
  req.body.paymentStatus = paid >= total ? 'paid' : paid > 0 ? 'partial' : 'pending';

  const updated = await Guest.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  res.status(200).json({ status: 'success', data: { guest: updated } });
});

exports.checkOut = asyncHandler(async (req, res, next) => {
  const guest = await Guest.findById(req.params.id);
  if (!guest) return next(new AppError('Guest not found', 404));
  if (guest.status === 'checked_out') return next(new AppError('Guest already checked out', 400));

  const checkIn = new Date(guest.checkInDate);
  const checkOut = new Date();
  const days = Math.max(1, Math.ceil((checkOut - checkIn) / (1000 * 60 * 60 * 24)));
  const total = guest.dailyRate * days;
  const paid = req.body.amountPaid !== undefined ? req.body.amountPaid : guest.amountPaid;

  guest.status = 'checked_out';
  guest.checkOutDate = checkOut;
  if (req.body.amountPaid !== undefined) guest.amountPaid = paid;
  if (req.body.paymentMode) guest.paymentMode = req.body.paymentMode;
  guest.paymentStatus = paid >= total ? 'paid' : paid > 0 ? 'partial' : 'pending';
  await guest.save();

  // free the bed
  const roomDoc = await Room.findById(guest.room);
  if (roomDoc) {
    const bed = roomDoc.beds.find((b) => b.label === guest.bedLabel);
    if (bed) { bed.status = 'vacant'; bed.guest = null; }
    await roomDoc.save();
  }

  res.status(200).json({ status: 'success', data: { guest } });
});
