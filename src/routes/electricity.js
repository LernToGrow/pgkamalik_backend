const router = require('express').Router();
const electricityController = require('../controllers/electricity.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(electricityController.getBills).post(electricityController.createBill);
router.route('/:id').put(electricityController.updateBill).delete(electricityController.deleteBill);

module.exports = router;
