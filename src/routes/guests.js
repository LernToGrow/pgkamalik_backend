const router = require('express').Router();
const guestController = require('../controllers/guest.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(guestController.getGuests).post(guestController.createGuest);
router.route('/:id').get(guestController.getGuest).put(guestController.updateGuest);
router.patch('/:id/checkout', guestController.checkOut);

module.exports = router;
