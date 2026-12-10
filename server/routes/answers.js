const express = require('express');
const router = express.Router({ mergeParams: true }); // Important for nested routes
const controller = require('../controllers/answerController');
const { protect, optionalProtect, blockDemoWrites } = require('../middleware/authMiddleware');

// Nested under /api/doubts/:doubtId/answers (or ?doubtId=...)
router.get('/', optionalProtect, controller.list);
router.post('/', protect, blockDemoWrites, controller.create);

// Direct routes /api/answers/:id
router.post('/:id/upvote', protect, blockDemoWrites, controller.upvote);
router.post('/:id/downvote', protect, blockDemoWrites, controller.downvote);
router.delete('/:id', protect, blockDemoWrites, controller.deleteAnswer);

module.exports = router;

