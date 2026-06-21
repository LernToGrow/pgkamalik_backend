const router = require('express').Router();
const rentController = require('../controllers/rent.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.get('/', rentController.getRentRecords);
router.post('/', rentController.createRentRecord);
router.post('/generate', rentController.generateMonthlyRent);
router.get('/:id/receipt', rentController.downloadReceipt);
router.get('/:id', rentController.getRentRecord);
router.put('/:id', rentController.updateRentRecord);
router.patch('/:id/pay', rentController.markRentPaid);
router.patch('/:id/late-fee', rentController.applyLateFee);

module.exports = router;
