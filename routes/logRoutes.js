const express = require('express');
const multer = require('multer');
const router = express.Router();
const { verifyToken, optionalAuth } = require('../middlewares/authMiddleware');
const {
  createLog,
  getDailyLogs,
  getLogsByRange,
  deleteLog
} = require('../controllers/logController');

const uploadFoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

router.post('/', optionalAuth, uploadFoto.single('foto'), createLog);
router.get('/daily', verifyToken, getDailyLogs);
router.get('/range', verifyToken, getLogsByRange);
router.delete('/:id', verifyToken, deleteLog);

module.exports = router;