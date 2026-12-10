const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const controller = require('../controllers/noteController');
const { protect, optionalProtect, blockDemoWrites } = require('../middleware/authMiddleware');
const { uploadLimiter } = require('../middleware/rateLimiter');

const { getStorage } = require('../middleware/uploadMiddleware');

// Multer Storage Configuration
const storage = getStorage('notes');

const ALLOWED_NOTE_EXTENSIONS = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.jpg', '.jpeg', '.png'];
const ALLOWED_NOTE_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png',
]);

// Strict File Security Filter (Validate both extension and MIME type; reject executables)
const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();

  const blacklisted = ['.exe', '.bat', '.sh', '.js', '.cmd', '.vbs', '.msi', '.com', '.php', '.html', '.htm', '.svg'];
  if (blacklisted.includes(ext)) {
    const err = new Error('Executable or script files are strictly prohibited.');
    err.statusCode = 400;
    return cb(err, false);
  }

  if (ALLOWED_NOTE_EXTENSIONS.includes(ext) && ALLOWED_NOTE_MIMES.has(file.mimetype)) {
    return cb(null, true);
  }

  const err = new Error('Invalid file type. Only PDF, Word (.doc, .docx), PowerPoint (.ppt, .pptx), and PNG/JPG images are allowed.');
  err.statusCode = 400;
  return cb(err, false);
};

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB limit
  fileFilter
});

// ── Specific sub-routes first to avoid :id collisions ──
router.get('/user/bookmarks', protect, controller.getUserBookmarks);
router.get('/contributors/:id', controller.getContributorProfile);

// ── Notes List & Single Note ──
router.get('/', controller.list);
router.get('/:id', controller.get);

// ── Upload Note ──
router.post('/', protect, blockDemoWrites, uploadLimiter, upload.single('file'), controller.create);

// ── Interactions: Download, Bookmark, Report, Reviews ──
router.post('/:id/download', optionalProtect, controller.download);
router.post('/:id/bookmark', protect, blockDemoWrites, controller.toggleBookmark);
router.post('/:id/report', protect, blockDemoWrites, controller.report);

router.get('/:id/reviews', controller.getReviews);
router.post('/:id/reviews', protect, blockDemoWrites, controller.addOrUpdateReview);
router.post('/:id/reviews/:reviewId/helpful', protect, blockDemoWrites, controller.toggleHelpfulReview);

module.exports = router;
