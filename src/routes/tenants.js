const router = require('express').Router();
const tenantController = require('../controllers/tenant.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(tenantController.getAllTenants).post(tenantController.createTenant);
router.route('/:id').get(tenantController.getTenant).put(tenantController.updateTenant);
router.patch('/:id/moveout', tenantController.moveOut);
router.patch('/:id/notice', tenantController.recordNotice);
router.patch('/:id/notice/cancel', tenantController.cancelNotice);

module.exports = router;
