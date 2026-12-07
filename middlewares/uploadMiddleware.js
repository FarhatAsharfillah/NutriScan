const multer = require('multer');

// Ide temanmu: Daftar MIME type yang didukung (termasuk HEIC/HEIF)
const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif'
};

// KITA TETAP GUNAKAN memoryStorage agar aman di Render dan kompatibel dengan scanController
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  // Validasi berdasarkan daftar MIME dari temanmu
  if (Object.prototype.hasOwnProperty.call(MIME_TO_EXT, file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error('Format file tidak didukung. Gunakan JPG, PNG, WEBP, atau HEIC/HEIF.'),
      false
    );
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // Maksimal 10MB
});

module.exports = upload;