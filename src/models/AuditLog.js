const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true },
  actorRole: { type: String, enum: ['owner', 'staff', 'superadmin'], required: true },
  action: { type: String, enum: ['CREATE', 'UPDATE', 'DELETE', 'SUSPEND', 'UNSUSPEND', 'FREEZE', 'ASSIGN_PLAN'], required: true },
  resource: { type: String, required: true },
  resourceId: { type: mongoose.Schema.Types.ObjectId },
  details: { type: String, default: '' },
  ip: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('AuditLog', auditLogSchema);
