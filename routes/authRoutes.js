const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middlewares/authMiddleware');
const {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
  syncGuestData
} = require('../controllers/authController');

router.post('/register', register);
router.post('/login', login);
router.get('/me', verifyToken, getMe);
router.put('/profile', verifyToken, updateProfile);
router.put('/password', verifyToken, changePassword);
router.post('/sync-guest-data', verifyToken, syncGuestData);

module.exports = router;