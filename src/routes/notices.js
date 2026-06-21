const router = require('express').Router();
const noticeController = require('../controllers/notice.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(noticeController.getNotices).post(noticeController.createNotice);
router.route('/:id').put(noticeController.updateNotice).delete(noticeController.deleteNotice);

module.exports = router;
