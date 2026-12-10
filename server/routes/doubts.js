const router = require('express').Router();
const controller = require('../controllers/doubtController');
const answerController = require('../controllers/answerController');
const { protect, optionalProtect, blockDemoWrites } = require('../middleware/authMiddleware');
const { aiLimiter } = require('../middleware/rateLimiter');

// Public / with user context
router.get('/', optionalProtect, controller.list);
router.get('/stats', controller.stats);
router.get('/:id', optionalProtect, controller.get);

// Protected doubt actions (read-only blocked for One-Time Demo accounts)
router.post('/', protect, blockDemoWrites, aiLimiter, controller.create);
router.delete('/:id', protect, blockDemoWrites, controller.deleteDoubt);
router.post('/:id/upvote', protect, blockDemoWrites, controller.upvote);
router.post('/:id/downvote', protect, blockDemoWrites, controller.downvote);
router.post('/:id/bookmark', protect, blockDemoWrites, controller.toggleBookmark);
router.post('/:id/accept/:answerId', protect, blockDemoWrites, controller.acceptAnswer);
router.post('/:id/ai-answer', protect, blockDemoWrites, aiLimiter, controller.generateAiAnswer);

// Nested answer routes
router.get('/:doubtId/answers', optionalProtect, answerController.list);
router.post('/:doubtId/answers', protect, blockDemoWrites, answerController.create);

module.exports = router;
