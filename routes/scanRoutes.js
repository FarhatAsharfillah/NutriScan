const express = require('express');
const router = express.Router();
const upload = require('../middlewares/uploadMiddleware');
const {
  scanMakanan,
  hitungManual,
  getDaftarTkpi
} = require('../controllers/scanController');

router.post('/', upload.single('image'), scanMakanan);
router.post('/manual', hitungManual);
router.get('/tkpi', getDaftarTkpi);

module.exports = router;