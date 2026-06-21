const router = require('express').Router();
const dashboardController = require('../controllers/dashboard.controller');
const auth = require('../middleware/auth');

router.get('/', auth, dashboardController.getDashboardStats);
router.get('/alerts', auth, dashboardController.getAlerts);
router.get('/activity', auth, dashboardController.getRecentActivity);
router.get('/revenue-trend', auth, dashboardController.getRevenueTrend);
router.get('/property-revenue', auth, dashboardController.getPropertyRevenue);

module.exports = router;
