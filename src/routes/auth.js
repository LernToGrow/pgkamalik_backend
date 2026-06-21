const router = require('express').Router();
const authController = require('../controllers/auth.controller');
const auth = require('../middleware/auth');

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password/:token', authController.resetPassword);
router.get('/me', auth, authController.getMe);
router.patch('/me', auth, authController.updateMe);
router.patch('/change-password', auth, authController.changePassword);
router.delete('/me', auth, authController.deleteMe);
router.patch('/push-token', auth, authController.savePushToken);

module.exports = router;
