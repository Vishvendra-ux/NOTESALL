const router = require('express').Router();
const collegeController = require('../controllers/collegeController');
const communityController = require('../controllers/collegeCommunityController');
const { protect, optionalProtect, authorize, blockDemoWrites } = require('../middleware/authMiddleware');

// Standard College routes
router.get('/', collegeController.list);

// College Community Specific Routes
router.get('/community/:slugOrId', communityController.getCollegeDetails);
router.get('/community/:slugOrId/posts', optionalProtect, communityController.getCollegePosts);
router.post('/community/:slugOrId/posts', protect, blockDemoWrites, communityController.createCollegePost);
router.post('/community/posts/:postId/upvote', protect, blockDemoWrites, communityController.upvotePost);
router.delete('/community/posts/:postId', protect, blockDemoWrites, communityController.deleteCollegePost);
router.get('/community/:slugOrId/events', communityController.getCollegeEvents);
router.get('/community/:slugOrId/leaderboard', communityController.getCollegeLeaderboard);

// Fallback GET by ID
router.get('/:id', collegeController.get);
router.post('/', protect, blockDemoWrites, authorize('admin'), collegeController.create);

module.exports = router;
