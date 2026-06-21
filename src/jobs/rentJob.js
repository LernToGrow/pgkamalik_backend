const cron = require('node-cron');
const Property = require('../models/Property');
const Tenant = require('../models/Tenant');
const RentRecord = require('../models/RentRecord');

// Runs on the 1st of every month at 06:00 AM — generates rent for all active tenants
const autoGenerateRent = async () => {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  console.log(`[rentJob] Running auto rent generation for ${month}/${year}`);

  try {
    const properties = await Property.find({ isActive: true }).select('_id rentDueDay');

    let totalCreated = 0;

    for (const property of properties) {
      const dueDate = new Date(year, month - 1, property.rentDueDay || 10);
      const tenants = await Tenant.find({ property: property._id, status: 'active' }).populate('room', 'rent');
      if (tenants.length === 0) continue;

      const existing = await RentRecord.find({ property: property._id, month, year });
      const existingIds = new Set(existing.map((r) => r.tenant.toString()));

      const toCreate = tenants
        .filter((t) => !existingIds.has(t._id.toString()))
        .map((t) => ({
          tenant: t._id,
          property: property._id,
          month,
          year,
          rentAmount: t.room?.rent || 0,
          electricityAmount: 0,
          lateFee: 0,
          totalAmount: t.room?.rent || 0,
          dueDate,
          status: 'pending',
        }));

      if (toCreate.length > 0) {
        await RentRecord.insertMany(toCreate);
        totalCreated += toCreate.length;
      }
    }

    console.log(`[rentJob] Auto rent generation complete — ${totalCreated} records created`);
  } catch (err) {
    console.error('[rentJob] Error during auto rent generation:', err.message);
  }
};

// Runs every day at 07:00 AM — marks overdue any unpaid records past due date
const autoMarkOverdue = async () => {
  const now = new Date();
  try {
    const result = await RentRecord.updateMany(
      { status: { $in: ['pending', 'partial'] }, dueDate: { $lt: now } },
      { $set: { status: 'overdue' } }
    );
    if (result.modifiedCount > 0)
      console.log(`[rentJob] Marked ${result.modifiedCount} records as overdue`);
  } catch (err) {
    console.error('[rentJob] Error marking overdue records:', err.message);
  }
};

const startRentJobs = () => {
  // 1st of every month at 06:00 AM
  cron.schedule('0 6 1 * *', autoGenerateRent, { timezone: 'Asia/Kolkata' });

  // Every day at 07:00 AM
  cron.schedule('0 7 * * *', autoMarkOverdue, { timezone: 'Asia/Kolkata' });

  console.log('[rentJob] Rent cron jobs scheduled');
};

module.exports = { startRentJobs, autoGenerateRent, autoMarkOverdue };
