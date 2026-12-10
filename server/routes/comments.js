const express = require('express');
const router = express.Router();
const controller = require('../controllers/commentController');
const { protect, blockDemoWrites } = require('../middleware/authMiddleware');

router.get('/', controller.list);
router.post('/', protect, blockDemoWrites, controller.create);

module.exports = router;

