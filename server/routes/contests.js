const router = require('express').Router();
const controller = require('../controllers/contestController');
const { protect, optionalProtect, authorize, blockDemoWrites } = require('../middleware/authMiddleware');
const { aiLimiter } = require('../middleware/rateLimiter');

router.get('/', controller.list);
router.get('/coding-leaderboard', optionalProtect, controller.getCodingLeaderboard);
router.post('/coding-profile/sync', protect, blockDemoWrites, aiLimiter, controller.syncCodingProfile);
router.get('/:id/leaderboard', controller.getLeaderboard);
router.post('/:id/submit', protect, blockDemoWrites, aiLimiter, controller.submitSolution);
router.post('/:id/run', protect, blockDemoWrites, aiLimiter, controller.runCode);
router.get('/:id', controller.get);
router.post('/', protect, blockDemoWrites, authorize('moderator', 'admin'), controller.create);

module.exports = router;

