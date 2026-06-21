const mongoose = require('mongoose');

const rentRecordSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  month: { type: Number, required: true },
  year: { type: Number, required: true },
  rentAmount: { type: Number, required: true },
  electricityAmount: { type: Number, default: 0 },
  lateFee: { type: Number, default: 0 },
  totalAmount: { type: Number, required: true },
  dueDate: { type: Date, required: true },
  paidDate: { type: Date },
  paidAmount: { type: Number, default: 0 },
  status: { type: String, enum: ['pending', 'paid', 'partial', 'overdue'], default: 'pending' },
  paymentMode: { type: String, enum: ['cash', 'upi', 'bank_transfer', 'other'], default: 'cash' },
  notes: { type: String },
  receiptUrl: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('RentRecord', rentRecordSchema);
