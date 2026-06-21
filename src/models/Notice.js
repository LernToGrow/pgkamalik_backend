const mongoose = require('mongoose');

const noticeSchema = new mongoose.Schema({
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  image: { type: String },
  sentVia: [{ type: String, enum: ['sms', 'app'] }],
  sentAt: { type: Date },
  expiresAt: { type: Date },
}, { timestamps: true });

module.exports = mongoose.model('Notice', noticeSchema);
