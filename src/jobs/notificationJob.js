const cron = require('node-cron');
const https = require('https');
const Owner = require('../models/Owner');
const Property = require('../models/Property');
const Tenant = require('../models/Tenant');
const RentRecord = require('../models/RentRecord');
const Complaint = require('../models/Complaint');

const sendExpoPush = (tokens, title, body) => {
  const messages = tokens
    .filter((t) => t && t.startsWith('ExponentPushToken['))
    .map((to) => ({ to, sound: 'default', title, body }));

  if (messages.length === 0) return;

  const payload = JSON.stringify(messages);
  const options = {
    hostname: 'exp.host',
    path: '/--/api/v2/push/send',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
    },
  };

  const req = https.request(options);
  req.on('error', (e) => console.error('[notificationJob] Push error:', e.message));
  req.write(payload);
  req.end();
};

const getOwnerTokens = async (propertyIds) => {
  const properties = await Property.find({ _id: { $in: propertyIds } }).select('owner');
  const ownerIds = [...new Set(properties.map((p) => p.owner.toString()))];
  const owners = await Owner.find({ _id: { $in: ownerIds }, expoPushToken: { $ne: null } }).select('expoPushToken');
  return owners.map((o) => o.expoPushToken);
};

// Every day at 08:00 AM — rent due in 3 days reminder to owner
const rentDueReminder = async () => {
  const now = new Date();
  const in3Days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const in4Days = new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000);

  try {
    const upcoming = await RentRecord.find({
      status: { $in: ['pending', 'partial'] },
      dueDate: { $gte: in3Days, $lt: in4Days },
    }).populate('property', 'owner name');

    const grouped = {};
    for (const r of upcoming) {
      const ownerId = r.property?.owner?.toString();
      if (!ownerId) continue;
      grouped[ownerId] = grouped[ownerId] || { propertyIds: [], count: 0 };
      grouped[ownerId].propertyIds.push(r.property._id);
      grouped[ownerId].count++;
    }

    for (const [, { propertyIds, count }] of Object.entries(grouped)) {
      const tokens = await getOwnerTokens(propertyIds);
      sendExpoPush(tokens, '⏰ Rent Due in 3 Days', `${count} tenant${count > 1 ? 's have' : ' has'} rent due in 3 days`);
    }
  } catch (err) {
    console.error('[notificationJob] rentDueReminder error:', err.message);
  }
};

// Every day at 09:00 AM — rent overdue alert
const rentOverdueAlert = async () => {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  try {
    const overdue = await RentRecord.find({
      status: 'overdue',
      dueDate: { $gte: yesterday, $lt: now },
    }).populate('property', 'owner name');

    const grouped = {};
    for (const r of overdue) {
      const ownerId = r.property?.owner?.toString();
      if (!ownerId) continue;
      grouped[ownerId] = grouped[ownerId] || { propertyIds: [], count: 0 };
      grouped[ownerId].propertyIds.push(r.property._id);
      grouped[ownerId].count++;
    }

    for (const [, { propertyIds, count }] of Object.entries(grouped)) {
      const tokens = await getOwnerTokens(propertyIds);
      sendExpoPush(tokens, '🔴 Rent Overdue', `${count} tenant${count > 1 ? 's have' : ' has'} not paid rent — due date passed`);
    }
  } catch (err) {
    console.error('[notificationJob] rentOverdueAlert error:', err.message);
  }
};

// Every day at 10:00 AM — complaints unresolved > 48 hours
const staleComplaintAlert = async () => {
  const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);

  try {
    const complaints = await Complaint.find({
      status: { $ne: 'resolved' },
      createdAt: { $lt: cutoff },
    }).populate('property', 'owner');

    const grouped = {};
    for (const c of complaints) {
      const ownerId = c.property?.owner?.toString();
      if (!ownerId) continue;
      grouped[ownerId] = grouped[ownerId] || { propertyIds: [], count: 0 };
      grouped[ownerId].propertyIds.push(c.property._id);
      grouped[ownerId].count++;
    }

    for (const [, { propertyIds, count }] of Object.entries(grouped)) {
      const tokens = await getOwnerTokens(propertyIds);
      sendExpoPush(tokens, '⚠️ Complaints Pending', `${count} complaint${count > 1 ? 's' : ''} unresolved for 48+ hours`);
    }
  } catch (err) {
    console.error('[notificationJob] staleComplaintAlert error:', err.message);
  }
};

// Every day at 07:00 AM — tenant checking out in 3 days
const checkoutReminder = async () => {
  const now = new Date();
  const in3Days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const in4Days = new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000);

  try {
    const tenants = await Tenant.find({
      status: 'active',
      expectedCheckOut: { $gte: in3Days, $lt: in4Days },
    }).populate('property', 'owner name');

    const grouped = {};
    for (const t of tenants) {
      const ownerId = t.property?.owner?.toString();
      if (!ownerId) continue;
      grouped[ownerId] = grouped[ownerId] || { propertyIds: [], names: [] };
      grouped[ownerId].propertyIds.push(t.property._id);
      grouped[ownerId].names.push(t.name);
    }

    for (const [, { propertyIds, names }] of Object.entries(grouped)) {
      const tokens = await getOwnerTokens(propertyIds);
      const preview = names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2} more` : '');
      sendExpoPush(tokens, '📦 Checkout in 3 Days', `${preview} checking out soon`);
    }
  } catch (err) {
    console.error('[notificationJob] checkoutReminder error:', err.message);
  }
};

const startNotificationJobs = () => {
  cron.schedule('0 7 * * *', checkoutReminder,    { timezone: 'Asia/Kolkata' });
  cron.schedule('0 8 * * *', rentDueReminder,     { timezone: 'Asia/Kolkata' });
  cron.schedule('0 9 * * *', rentOverdueAlert,    { timezone: 'Asia/Kolkata' });
  cron.schedule('0 10 * * *', staleComplaintAlert, { timezone: 'Asia/Kolkata' });

  console.log('[notificationJob] Notification cron jobs scheduled');
};

module.exports = { startNotificationJobs };
