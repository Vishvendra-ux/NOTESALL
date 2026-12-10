const express = require('express');
const router = express.Router();
const { register, login, googleLogin, demoLogin, completeStudentOnboarding, getMe } = require('../controllers/authController');
const { protect, blockDemoWrites } = require('../middleware/authMiddleware');
const { authLimiter, aiLimiter } = require('../middleware/rateLimiter');

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/google', authLimiter, googleLogin);
router.post('/demo', authLimiter, demoLogin);
router.put('/onboarding', protect, blockDemoWrites, aiLimiter, completeStudentOnboarding);
router.get('/me', protect, getMe);

module.exports = router;
