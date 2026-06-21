const router = require('express').Router();
const roomController = require('../controllers/room.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(roomController.getAllRooms).post(roomController.createRoom);
router.route('/:id').get(roomController.getRoom).put(roomController.updateRoom).delete(roomController.deleteRoom);
router.patch('/:id/beds/:bedId', roomController.updateBedStatus);

module.exports = router;
