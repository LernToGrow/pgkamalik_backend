const mongoose = require('mongoose');

const guestSchema = new mongoose.Schema({
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  bedLabel: { type: String, required: true },
  name: { type: String, required: true },
  mobile: { type: String, required: true },
  idType: { type: String, enum: ['aadhar', 'passport', 'driving_license', 'voter_id'], default: 'aadhar' },
  idNumber: { type: String },
  checkInDate: { type: Date, required: true },
  checkOutDate: { type: Date, required: true },
  dailyRate: { type: Number, required: true },
  amountPaid: { type: Number, default: 0 },
  paymentMode: { type: String, enum: ['cash', 'upi', 'bank_transfer', 'cheque'], default: 'cash' },
  paymentStatus: { type: String, enum: ['pending', 'partial', 'paid'], default: 'pending' },
  status: { type: String, enum: ['active', 'checked_out'], default: 'active' },
  purpose: { type: String },
  notes: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('Guest', guestSchema);
