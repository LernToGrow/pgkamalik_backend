const router = require('express').Router();
const visitorController = require('../controllers/visitor.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(visitorController.getVisitors).post(visitorController.logEntry);
router.patch('/:id/checkout', visitorController.logExit);

module.exports = router;
