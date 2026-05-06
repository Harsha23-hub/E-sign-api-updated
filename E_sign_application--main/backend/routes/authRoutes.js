const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

const auth = require('../middleware/auth');

router.post('/login', authController.login);
router.post('/request-otp', authController.requestOTP);
router.post('/reset-password', authController.resetPassword);

// Admin onboarding
router.post('/admin/users', auth, authController.adminCreateUser);

router.get('/profile', auth, authController.getProfile);
router.put('/profile', auth, authController.updateProfile);
router.put('/password', auth, authController.changePassword);

module.exports = router;
