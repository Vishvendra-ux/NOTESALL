const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const controller = require('../controllers/userController');
const { protect, authorize, blockDemoWrites } = require('../middleware/authMiddleware');
const { uploadLimiter } = require('../middleware/rateLimiter');

const { getStorage } = require('../middleware/uploadMiddleware');

const ALLOWED_RESUME_EXTS = ['.pdf', '.doc', '.docx'];
const ALLOWED_RESUME_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
];

const storage = getStorage('resumes');

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB limit
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_RESUME_EXTS.includes(ext) && ALLOWED_RESUME_MIMES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      const err = new Error('Only valid PDF, DOC, or DOCX documents are allowed as resumes.');
      err.statusCode = 400;
      cb(err, false);
    }
  }
});

router.get('/me', protect, controller.me);
router.put('/profile', protect, blockDemoWrites, controller.updateProfile);
router.put('/me', protect, blockDemoWrites, controller.updateProfile);
router.post('/resume', protect, blockDemoWrites, uploadLimiter, upload.single('resume'), controller.uploadResume);
router.delete('/resume', protect, blockDemoWrites, controller.deleteResume);
// Pro status changes are restricted to admins (automated upgrades happen via verified payment webhooks)
router.post('/upgrade-pro', protect, authorize('admin'), controller.togglePro);
router.get('/:username', controller.profile);

module.exports = router;
