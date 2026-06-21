const mongoose = require('mongoose');

const propertySchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true },
  name: { type: String, required: true, trim: true },
  address: { type: String, required: true },
  city: { type: String, required: true },
  totalFloors: { type: Number, default: 1 },
  amenities: [{ type: String }],
  photos: [{ type: String }],
  electricityMode: { type: String, enum: ['fixed', 'meter'], default: 'fixed' },
  fixedElectricityCharge: { type: Number, default: 0 },
  electricityRatePerUnit: { type: Number, default: 0 },
  rentDueDay: { type: Number, default: 10, min: 1, max: 28 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('Property', propertySchema);
