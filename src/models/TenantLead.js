const mongoose = require('mongoose');

const tenantLeadSchema = new mongoose.Schema({
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  name: { type: String, required: true, trim: true },
  mobile: { type: String, required: true },
  email: { type: String, lowercase: true },
  message: { type: String },
  status: { type: String, enum: ['new', 'contacted', 'converted', 'rejected'], default: 'new' },
}, { timestamps: true });

module.exports = mongoose.model('TenantLead', tenantLeadSchema);
