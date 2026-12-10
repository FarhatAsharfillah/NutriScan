const db = require('../config/db');
const { deteksiMakananRunpod } = require('../services/runpodService');

const PIKSEL_SATU_PORSI = 80000;

function toTitleCase(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : ''))
    .join(' ');
}

function hitungLuasArea(box) {
  if (!Array.isArray(box) || box.length < 4) return 0;
  const [x1, y1, x2, y2] = box.map(Number);
  return Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
}

function mapFoodRow(row) {
  return {
    id: row.id,
    nama_makanan: toTitleCase(row.nama_kelas) || row.nama_tkpi,
    nama_kelas: row.nama_kelas,
    kode_tkpi: row.kode_tkpi,
    nama_tkpi: row.nama_tkpi,
    kalori_per_100g: Number(row.energi_kkal) || 0,
    protein_per_100g: Number(row.protein_g) || 0,
    karbohidrat_per_100g: Number(row.karbohidrat_g) || 0,
    lemak_per_100g: Number(row.lemak_g) || 0,
    default_gram: Number(row.default_gram) || 100,
    warning_tags: row.warning_tags || ''
  };
}

// GET /api/makanan/foods & GET /api/makanan
async function getAllFoods(req, res) {
  try {
    const [rows] = await db.query('SELECT * FROM tabel_nutrisi ORDER BY nama_kelas ASC');
    return res.status(200).json({
      success: true,
      data: rows.map(mapFoodRow)
    });
  } catch (error) {
    console.error('Error getAllFoods:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil daftar makanan.',
      error: error.message
    });
  }
}

// POST /api/makanan/scan
async function scanMakananForFrontend(req, res) {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'File gambar wajib diunggah pada field "image".'
    });
  }

  try {
    const hasilDeteksiAI = await deteksiMakananRunpod(req.file.buffer);
    const [dbTkpi] = await db.query('SELECT * FROM tabel_nutrisi');

    const tkpiMap = new Map(
      dbTkpi.map((row) => [String(row.nama_kelas).trim().toLowerCase(), row])
    );

    const detectedItems = (Array.isArray(hasilDeteksiAI) ? hasilDeteksiAI : [])
      .map((deteksi) => {
        const key = String(deteksi.class_name || '').trim().toLowerCase();
        const ref = tkpiMap.get(key);
        if (!ref) return null;

        const luas = hitungLuasArea(deteksi.box);
        const defaultGram = Number(ref.default_gram) || 100;
        const rawGram = luas > 0 ? (luas / PIKSEL_SATU_PORSI) * defaultGram : defaultGram;
        const maxGram = Math.min(600, Math.max(50, Math.round(defaultGram * 3)));
        const estimasiGram = Math.max(10, Math.min(maxGram, Math.round(rawGram)));

        return {
          makanan_id: ref.id,
          id: ref.id,
          nama_makanan: toTitleCase(ref.nama_kelas) || ref.nama_tkpi,
          kode_tkpi: ref.kode_tkpi,
          kalori_per_100g: Number(ref.energi_kkal) || 0,
          protein_per_100g: Number(ref.protein_g) || 0,
          karbohidrat_per_100g: Number(ref.karbohidrat_g) || 0,
          lemak_per_100g: Number(ref.lemak_g) || 0,
          warning_tags: ref.warning_tags || '',
          estimasi_berat_g: estimasiGram,
          confidence: Number(deteksi.confidence) || 0,
          bbox: Array.isArray(deteksi.box) ? deteksi.box : null
        };
      })
      .filter(Boolean);

    return res.status(200).json({
      success: true,
      data: detectedItems
    });
  } catch (error) {
    console.error('Error scanMakananForFrontend:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memproses pemindaian makanan.',
      error: error.message
    });
  }
}

module.exports = {
  getAllFoods,
  scanMakananForFrontend
};