const mongoose = require('mongoose');

const subscriptionSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true, unique: true },
  plan: { type: String, enum: ['free', 'pro', 'enterprise'], default: 'free' },
  limits: {
    properties: { type: Number, default: 1 },
    rooms: { type: Number, default: 20 },
    tenants: { type: Number, default: 20 },
  },
  startDate: { type: Date, default: Date.now },
  expiryDate: { type: Date, default: null },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('Subscription', subscriptionSchema);
