const mongoose = require('mongoose');

const visitorSchema = new mongoose.Schema({
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  visitorName: { type: String, required: true },
  visitorMobile: { type: String },
  purpose: { type: String },
  inTime: { type: Date, required: true },
  outTime: { type: Date },
}, { timestamps: true });

module.exports = mongoose.model('Visitor', visitorSchema);
