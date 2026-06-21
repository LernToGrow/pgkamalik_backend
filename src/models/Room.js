const mongoose = require('mongoose');

const bedSchema = new mongoose.Schema({
  label: { type: String, required: true },
  status: { type: String, enum: ['vacant', 'occupied', 'reserved', 'maintenance', 'guest'], default: 'vacant' },
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', default: null },
  guest: { type: mongoose.Schema.Types.ObjectId, ref: 'Guest', default: null },
});

const roomSchema = new mongoose.Schema({
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  roomNumber: { type: String, required: true },
  floor: { type: Number, default: 1 },
  type: { type: String, enum: ['single', 'double', 'triple', 'dormitory'], required: true },
  rent: { type: Number, required: true },
  attachedBath: { type: Boolean, default: false },
  hasAC: { type: Boolean, default: false },
  beds: [bedSchema],
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('Room', roomSchema);
