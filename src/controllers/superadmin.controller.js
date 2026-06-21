const Owner = require('../models/Owner');
const Property = require('../models/Property');
const Tenant = require('../models/Tenant');
const Room = require('../models/Room');
const RentRecord = require('../models/RentRecord');
const Complaint = require('../models/Complaint');
const AuditLog = require('../models/AuditLog');
const Subscription = require('../models/Subscription');
const AppSettings = require('../models/AppSettings');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

const log = (req, action, resource, resourceId, details) =>
  AuditLog.create({
    actor: req.user.id,
    actorRole: req.user.role,
    action,
    resource,
    resourceId,
    details,
    ip: req.ip,
  });

// ── Owner / Admin Management ──────────────────────────────────────────────────

exports.getAllOwners = asyncHandler(async (req, res) => {
  const owners = await Owner.find({ role: { $ne: 'superadmin' } })
    .select('-password -resetToken -resetTokenExpiry')
    .lean();

  const ownerIds = owners.map((o) => o._id);
  const subs = await Subscription.find({ owner: { $in: ownerIds } }).lean();
  const subMap = Object.fromEntries(subs.map((s) => [s.owner.toString(), s]));

  const data = owners.map((o) => ({ ...o, subscription: subMap[o._id.toString()] || null }));
  res.status(200).json({ status: 'success', results: data.length, data: { owners: data } });
});

exports.suspendOwner = asyncHandler(async (req, res, next) => {
  const owner = await Owner.findById(req.params.id);
  if (!owner || owner.role === 'superadmin') return next(new AppError('Owner not found', 404));

  owner.isSuspended = true;
  await owner.save({ validateBeforeSave: false });
  await log(req, 'SUSPEND', 'Owner', owner._id, `Suspended owner ${owner.email}`);

  res.status(200).json({ status: 'success', message: 'Owner suspended' });
});

exports.unsuspendOwner = asyncHandler(async (req, res, next) => {
  const owner = await Owner.findById(req.params.id);
  if (!owner || owner.role === 'superadmin') return next(new AppError('Owner not found', 404));

  owner.isSuspended = false;
  await owner.save({ validateBeforeSave: false });
  await log(req, 'UNSUSPEND', 'Owner', owner._id, `Unsuspended owner ${owner.email}`);

  res.status(200).json({ status: 'success', message: 'Owner unsuspended' });
});

exports.deleteOwner = asyncHandler(async (req, res, next) => {
  const owner = await Owner.findById(req.params.id);
  if (!owner || owner.role === 'superadmin') return next(new AppError('Owner not found', 404));

  await log(req, 'DELETE', 'Owner', owner._id, `Deleted owner ${owner.email}`);
  await Owner.findByIdAndDelete(req.params.id);

  res.status(200).json({ status: 'success', message: 'Owner deleted' });
});

// ── Platform Dashboard Stats ──────────────────────────────────────────────────

exports.getPlatformStats = asyncHandler(async (req, res) => {
  const [owners, properties, rooms, tenants, rentStats] = await Promise.all([
    Owner.countDocuments({ role: { $ne: 'superadmin' } }),
    Property.countDocuments(),
    Room.countDocuments(),
    Tenant.countDocuments({ status: 'active' }),
    RentRecord.aggregate([
      {
        $group: {
          _id: '$status',
          total: { $sum: '$totalAmount' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const rent = { pending: 0, collected: 0, overdue: 0, partial: 0 };
  rentStats.forEach((r) => { rent[r._id] = r.total; });

  res.status(200).json({
    status: 'success',
    data: { owners, properties, rooms, activeTenants: tenants, rent },
  });
});

// ── Subscription Management ───────────────────────────────────────────────────

const PLAN_LIMITS = {
  free: { properties: 1, rooms: 20, tenants: 20 },
  pro: { properties: 5, rooms: 100, tenants: 100 },
  enterprise: { properties: 999, rooms: 9999, tenants: 9999 },
};

exports.getAllSubscriptions = asyncHandler(async (req, res) => {
  const subs = await Subscription.find().populate('owner', 'name email').lean();
  res.status(200).json({ status: 'success', results: subs.length, data: { subscriptions: subs } });
});

exports.assignPlan = asyncHandler(async (req, res, next) => {
  const { plan, expiryDate } = req.body;
  if (!plan || !PLAN_LIMITS[plan]) return next(new AppError('Valid plan (free/pro/enterprise) is required', 400));

  const owner = await Owner.findById(req.params.ownerId);
  if (!owner || owner.role === 'superadmin') return next(new AppError('Owner not found', 404));

  const sub = await Subscription.findOneAndUpdate(
    { owner: req.params.ownerId },
    { plan, limits: PLAN_LIMITS[plan], startDate: new Date(), expiryDate: expiryDate || null, isActive: true },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  await log(req, 'ASSIGN_PLAN', 'Subscription', sub._id, `Assigned ${plan} plan to ${owner.email}`);
  res.status(200).json({ status: 'success', data: { subscription: sub } });
});

// ── Property & Tenant Oversight ───────────────────────────────────────────────

exports.getAllProperties = asyncHandler(async (req, res) => {
  const properties = await Property.find().populate('owner', 'name email').lean();
  res.status(200).json({ status: 'success', results: properties.length, data: { properties } });
});

exports.freezeProperty = asyncHandler(async (req, res, next) => {
  const property = await Property.findById(req.params.id);
  if (!property) return next(new AppError('Property not found', 404));

  property.isActive = false;
  await property.save({ validateBeforeSave: false });
  await log(req, 'FREEZE', 'Property', property._id, `Froze property ${property.name}`);

  res.status(200).json({ status: 'success', message: 'Property frozen' });
});

exports.getAllTenants = asyncHandler(async (req, res) => {
  const tenants = await Tenant.find().populate('property', 'name').populate('room', 'roomNumber').lean();
  res.status(200).json({ status: 'success', results: tenants.length, data: { tenants } });
});

exports.getAllRentRecords = asyncHandler(async (req, res) => {
  const { month, year } = req.query;
  const filter = {};
  if (month) filter.month = Number(month);
  if (year) filter.year = Number(year);

  const records = await RentRecord.find(filter)
    .populate('tenant', 'name')
    .populate('property', 'name')
    .lean();
  res.status(200).json({ status: 'success', results: records.length, data: { rentRecords: records } });
});

// ── App Settings ──────────────────────────────────────────────────────────────

const getOrCreateSettings = () =>
  AppSettings.findOneAndUpdate(
    { _key: 'singleton' },
    { $setOnInsert: { _key: 'singleton' } },
    { upsert: true, new: true }
  );

exports.getSettings = asyncHandler(async (req, res) => {
  const settings = await getOrCreateSettings();
  res.status(200).json({ status: 'success', data: { settings } });
});

exports.updateSettings = asyncHandler(async (req, res) => {
  const { lateFeePercent, rentDueDay, gracePeriodDays, announcementBanner } = req.body;
  const settings = await AppSettings.findOneAndUpdate(
    { _key: 'singleton' },
    { lateFeePercent, rentDueDay, gracePeriodDays, announcementBanner },
    { upsert: true, new: true, runValidators: true }
  );
  await log(req, 'UPDATE', 'AppSettings', settings._id, 'Updated global settings');
  res.status(200).json({ status: 'success', data: { settings } });
});

exports.updatePrivacyPolicy = asyncHandler(async (req, res, next) => {
  const { privacyPolicy } = req.body;
  if (!privacyPolicy) return next(new AppError('privacyPolicy text is required', 400));

  const settings = await AppSettings.findOneAndUpdate(
    { _key: 'singleton' },
    { privacyPolicy },
    { upsert: true, new: true }
  );
  await log(req, 'UPDATE', 'AppSettings', settings._id, 'Updated privacy policy');
  res.status(200).json({ status: 'success', data: { settings } });
});

exports.updateTerms = asyncHandler(async (req, res, next) => {
  const { termsAndConditions } = req.body;
  if (!termsAndConditions) return next(new AppError('termsAndConditions text is required', 400));

  const settings = await AppSettings.findOneAndUpdate(
    { _key: 'singleton' },
    { termsAndConditions },
    { upsert: true, new: true }
  );
  await log(req, 'UPDATE', 'AppSettings', settings._id, 'Updated terms and conditions');
  res.status(200).json({ status: 'success', data: { settings } });
});

// ── Audit Logs ────────────────────────────────────────────────────────────────

exports.getAuditLogs = asyncHandler(async (req, res) => {
  const { actor, action, resource, page = 1, limit = 50 } = req.query;
  const filter = {};
  if (actor) filter.actor = actor;
  if (action) filter.action = action;
  if (resource) filter.resource = resource;

  const skip = (Number(page) - 1) * Number(limit);
  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actor', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  res.status(200).json({ status: 'success', total, page: Number(page), data: { logs } });
});

// ── Complaints (platform-wide) ────────────────────────────────────────────────

exports.getAllComplaints = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = status ? { status } : {};
  const complaints = await Complaint.find(filter)
    .populate('tenant', 'name')
    .populate('property', 'name')
    .sort({ createdAt: -1 })
    .lean();
  res.status(200).json({ status: 'success', results: complaints.length, data: { complaints } });
});
