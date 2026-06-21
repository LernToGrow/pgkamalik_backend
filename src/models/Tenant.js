const mongoose = require('mongoose');

const tenantSchema = new mongoose.Schema({
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  bedId: { type: mongoose.Schema.Types.ObjectId, required: true },
  bedLabel: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  mobile: { type: String, required: true },
  email: { type: String, lowercase: true },
  aadhaar: { type: String },
  permanentAddress: { type: String },
  companyOrCollege: { type: String },
  emergencyContact: {
    name: String,
    phone: String,
    relation: String,
  },
  checkInDate: { type: Date, required: true },
  expectedCheckOut: { type: Date },
  actualCheckOut: { type: Date },
  noticeGivenDate: { type: Date, default: null },
  intendedMoveOutDate: { type: Date, default: null },
  status: { type: String, enum: ['active', 'moved_out'], default: 'active' },
  documents: {
    aadhaar: String,
    pan: String,
    photo: String,
    agreement: String,
  },
  securityDeposit: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('Tenant', tenantSchema);
