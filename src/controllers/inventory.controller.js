const Inventory = require('../models/Inventory');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getInventory = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.roomId) filter.room = req.query.roomId;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    const matchingRooms = await require('../models/Room').find({ roomNumber: re }).select('_id');
    filter.room = { $in: matchingRooms.map((r) => r._id) };
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, inventory] = await Promise.all([
    Inventory.countDocuments(filter),
    Inventory.find(filter).populate('room', 'roomNumber floor').skip(skip).limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: inventory.length,
    data: { inventory },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.createInventory = asyncHandler(async (req, res, next) => {
  const { property, room } = req.body;
  if (!property || !room) return next(new AppError('Property and room are required', 400));

  const existing = await Inventory.findOne({ room });
  if (existing) return next(new AppError('Inventory record already exists for this room. Use update instead.', 409));

  const inventory = await Inventory.create(req.body);
  res.status(201).json({ status: 'success', data: { inventory } });
});

exports.upsertAsset = asyncHandler(async (req, res, next) => {
  const { name, quantity, condition } = req.body;
  if (!name) return next(new AppError('Asset name is required', 400));

  const inventory = await Inventory.findById(req.params.id);
  if (!inventory) return next(new AppError('Inventory record not found', 404));

  const existing = inventory.assets.find((a) => a.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    if (quantity != null) existing.quantity = quantity;
    if (condition) existing.condition = condition;
  } else {
    inventory.assets.push({ name, quantity: quantity ?? 1, condition: condition || 'good' });
  }

  await inventory.save();
  res.status(200).json({ status: 'success', data: { inventory } });
});

exports.removeAsset = asyncHandler(async (req, res, next) => {
  const inventory = await Inventory.findById(req.params.id);
  if (!inventory) return next(new AppError('Inventory record not found', 404));

  const asset = inventory.assets.id(req.params.assetId);
  if (!asset) return next(new AppError('Asset not found', 404));

  asset.deleteOne();
  await inventory.save();

  res.status(200).json({ status: 'success', data: { inventory } });
});
