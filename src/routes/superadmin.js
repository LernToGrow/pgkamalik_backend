const router = require('express').Router();
const auth = require('../middleware/auth');
const requireSuperadmin = require('../middleware/requireSuperadmin');
const ctrl = require('../controllers/superadmin.controller');

router.use(auth, requireSuperadmin);

// Owner management
router.get('/superadmin/owners', ctrl.getAllOwners);
router.patch('/superadmin/owners/:id/suspend', ctrl.suspendOwner);
router.patch('/superadmin/owners/:id/unsuspend', ctrl.unsuspendOwner);
router.delete('/superadmin/owners/:id', ctrl.deleteOwner);

// Platform stats
router.get('/superadmin/stats', ctrl.getPlatformStats);

// Subscriptions
router.get('/superadmin/subscriptions', ctrl.getAllSubscriptions);
router.post('/superadmin/subscriptions/:ownerId', ctrl.assignPlan);

// Property & tenant oversight
router.get('/superadmin/properties', ctrl.getAllProperties);
router.patch('/superadmin/properties/:id/freeze', ctrl.freezeProperty);
router.get('/superadmin/tenants', ctrl.getAllTenants);
router.get('/superadmin/rent-records', ctrl.getAllRentRecords);

// App settings
router.get('/superadmin/settings', ctrl.getSettings);
router.patch('/superadmin/settings', ctrl.updateSettings);
router.patch('/superadmin/settings/privacy-policy', ctrl.updatePrivacyPolicy);
router.patch('/superadmin/settings/terms', ctrl.updateTerms);

// Audit logs
router.get('/superadmin/audit-logs', ctrl.getAuditLogs);

// Complaints
router.get('/superadmin/complaints', ctrl.getAllComplaints);

module.exports = router;
