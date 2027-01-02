const multer = require('multer');

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB per photo
const MAX_PHOTOS_PER_MEMORY = 10;

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Only JPEG, PNG, WebP, and GIF images are allowed.');
    err.statusCode = 400;
    cb(err, false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_PHOTOS_PER_MEMORY,
  },
});

// Accepts up to 10 photos via "images" (multi-photo) or 1 via legacy "image" field
const uploadMemoryImages = upload.fields([
  { name: 'images', maxCount: MAX_PHOTOS_PER_MEMORY },
  { name: 'image', maxCount: 1 },
]);

module.exports = {
  upload,
  uploadMemoryImages,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_PHOTOS_PER_MEMORY,
};
