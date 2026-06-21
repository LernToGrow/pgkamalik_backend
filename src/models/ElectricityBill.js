const mongoose = require('mongoose');

const electricityBillSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  month: { type: Number, required: true },
  year: { type: Number, required: true },
  mode: { type: String, enum: ['fixed', 'meter'], required: true },
  fixedCharge: { type: Number, default: 0 },
  previousReading: { type: Number },
  currentReading: { type: Number },
  unitsConsumed: { type: Number },
  ratePerUnit: { type: Number },
  amount: { type: Number, required: true },
  dueDate: { type: Date },
  meterPhoto: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('ElectricityBill', electricityBillSchema);
