const mongoose = require('mongoose');

const appSettingsSchema = new mongoose.Schema({
  _key: { type: String, default: 'singleton', unique: true },
  lateFeePercent: { type: Number, default: 5 },
  rentDueDay: { type: Number, default: 10 },
  gracePeriodDays: { type: Number, default: 3 },
  announcementBanner: { type: String, default: '' },
  privacyPolicy: { type: String, default: '' },
  termsAndConditions: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('AppSettings', appSettingsSchema);
