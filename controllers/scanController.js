const db = require('../config/db');
const { deteksiMakananRunpod } = require('../services/runpodService');
const { kalkulasiNutrisi } = require('../services/kalkulasinutrisi');
// Perhatikan: const fs = require('fs') sudah dihapus karena kita tidak butuh akses folder

// POST /api/scan (upload foto -> RunPod -> hitung nutrisi dari MySQL)
async function scanMakanan(req, res) {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'File gambar wajib diunggah pada field "image".'
    });
  }

  // Ambil data file langsung dari RAM (buffer)
  const imageBuffer = req.file.buffer;

  try {
    // 1. Deteksi objek makanan via RunPod
    const hasilDeteksiAI = await deteksiMakananRunpod(imageBuffer);

    // 2. Ambil seluruh referensi nutrisi TKPI dari MySQL
    const [dbTkpi] = await db.query('SELECT * FROM tabel_nutrisi');

    // 3. Hitung nutrisi berdasarkan hasil deteksi + tabel_nutrisi
    const hasilNutrisi = kalkulasiNutrisi(hasilDeteksiAI, dbTkpi);

    return res.status(200).json({
      success: true,
      detections: hasilDeteksiAI,
      nutrition: hasilNutrisi
    });
  } catch (error) {
    console.error('Error scanMakanan:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memproses pemindaian makanan.',
      error: error.message
    });
  }
}

// POST /api/scan/manual (uji kalkulasi tanpa RunPod, kirim JSON detections langsung)
async function hitungManual(req, res) {
  try {
    const { detections } = req.body;
    if (!Array.isArray(detections) || detections.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Body harus berisi array "detections", contoh: [{ "class_name": "nasi putih", "box": [0,0,280,285] }]'
      });
    }

    const [dbTkpi] = await db.query('SELECT * FROM tabel_nutrisi');
    const hasilNutrisi = kalkulasiNutrisi(detections, dbTkpi);

    return res.status(200).json({
      success: true,
      nutrition: hasilNutrisi
    });
  } catch (error) {
    console.error('Error hitungManual:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menghitung nutrisi.',
      error: error.message
    });
  }
}

// GET /api/scan/tkpi (cek daftar makanan di MySQL)
async function getDaftarTkpi(req, res) {
  try {
    const [rows] = await db.query('SELECT * FROM tabel_nutrisi ORDER BY nama_kelas ASC');
    return res.status(200).json({
      success: true,
      total: rows.length,
      data: rows
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data tabel_nutrisi.',
      error: error.message
    });
  }
}

module.exports = {
  scanMakanan,
  hitungManual,
  getDaftarTkpi
};