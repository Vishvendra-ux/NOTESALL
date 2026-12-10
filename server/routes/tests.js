const router = require('express').Router();
const controller = require('../controllers/testController');
const { protect, authorize, blockDemoWrites } = require('../middleware/authMiddleware');

router.use(protect);
router.get('/', controller.list);
router.post('/', blockDemoWrites, authorize('admin', 'moderator'), controller.create);
router.post('/custom', blockDemoWrites, controller.customize);
router.get('/:id', controller.get);
router.post('/:id/submit', blockDemoWrites, controller.submit);

module.exports = router;
