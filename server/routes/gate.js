const router = require('express').Router();
const { protect, authorize, blockDemoWrites } = require('../middleware/authMiddleware');
const progressController = require('../controllers/gateProgressController');
const questionController = require('../controllers/gateQuestionController');

// Public or optional protect if you want non-logged in users to practice
router.get('/questions', questionController.getQuestions);
router.get('/catalog', questionController.getCatalog);

// Admin-only bulk import of GATE questions
router.post('/questions/import', protect, authorize('admin'), questionController.importQuestions);

router.use(protect);
router.get('/progress', progressController.getProgress);
router.post('/topics/:topicId/start', blockDemoWrites, progressController.startTopic);
router.post('/topics/:topicId/complete', blockDemoWrites, progressController.completeTopic);
router.post('/topics/:topicId/reopen', blockDemoWrites, progressController.reopenTopic);

module.exports = router;
