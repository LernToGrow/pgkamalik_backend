const router = require('express').Router();
const complaintController = require('../controllers/complaint.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(complaintController.getAllComplaints).post(complaintController.createComplaint);
router.route('/:id').get(complaintController.getComplaint).delete(complaintController.deleteComplaint);
router.patch('/:id/status', complaintController.updateComplaintStatus);

module.exports = router;
