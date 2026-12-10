const express = require('express');
const multer = require('multer');
const router = express.Router();
const {
  getAllFoods,
  scanMakananForFrontend
} = require('../controllers/makananController');

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // maks 10MB
});

router.get('/', getAllFoods);
router.get('/foods', getAllFoods);
router.post('/scan', uploadImage.single('image'), scanMakananForFrontend);

module.exports = router;