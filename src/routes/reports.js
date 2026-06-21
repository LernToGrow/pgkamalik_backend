const router = require('express').Router();
const reportController = require('../controllers/report.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.get('/revenue', reportController.revenueReport);
router.get('/occupancy', reportController.occupancyReport);
router.get('/defaulters', reportController.defaultersReport);
router.get('/deposits-pending', reportController.pendingDepositsReport);
router.get('/checkins-today', reportController.checkInsTodayReport);
router.get('/checkouts-today', reportController.checkOutsTodayReport);
router.get('/monthly', reportController.monthlyReport);
router.get('/details', reportController.detailedReport);
router.get('/download', reportController.downloadReport);
router.post('/send-email', reportController.sendReportEmail);

module.exports = router;
