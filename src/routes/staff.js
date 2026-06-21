const router = require('express').Router();
const staffController = require('../controllers/staff.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(staffController.getAllStaff).post(staffController.createStaff);
router.route('/:id').get(staffController.getStaffMember).put(staffController.updateStaff).delete(staffController.removeStaff);
router.patch('/:id/attendance', staffController.markAttendance);
router.patch('/:id/salary', staffController.recordSalaryPayment);

module.exports = router;
