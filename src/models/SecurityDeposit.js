const mongoose = require('mongoose');

const deductionSchema = new mongoose.Schema({
  category: { type: String, enum: ['cleaning', 'damage', 'other'], required: true },
  amount: { type: Number, required: true },
  reason: { type: String },
});

const securityDepositSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  depositAmount: { type: Number, required: true },
  depositDate: { type: Date, required: true },
  paymentMode: { type: String, enum: ['cash', 'upi', 'bank_transfer', 'cheque'], default: 'cash' },
  notes: { type: String },
  deductions: [deductionSchema],
  refundAmount: { type: Number, default: 0 },
  refundDate: { type: Date },
  refundStatus: { type: String, enum: ['pending', 'refunded', 'partial'], default: 'pending' },
}, { timestamps: true });

module.exports = mongoose.model('SecurityDeposit', securityDepositSchema);
