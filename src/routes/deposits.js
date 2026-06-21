const router = require('express').Router();
const depositController = require('../controllers/deposit.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(depositController.getAllDeposits).post(depositController.createDeposit);
router.get('/tenant/:tenantId', depositController.getDepositByTenant);
router.patch('/:id/deduction', depositController.addDeduction);
router.patch('/:id/refund', depositController.processRefund);

module.exports = router;
