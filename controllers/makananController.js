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

function normalizeBox(box) {
  if (!Array.isArray(box) || box.length < 4) return null;
  const nums = box.slice(0, 4).map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const [x1, y1, x2, y2] = nums;
  return [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)];
}

function hitungLuasArea(box) {
  const clean = normalizeBox(box);
  if (!clean) return 0;
  return Math.max(0, clean[2] - clean[0]) * Math.max(0, clean[3] - clean[1]);
}

function hitungIntersection(boxA, boxB) {
  const a = normalizeBox(boxA);
  const b = normalizeBox(boxB);
  if (!a || !b) return 0;
  const ix1 = Math.max(a[0], b[0]);
  const iy1 = Math.max(a[1], b[1]);
  const ix2 = Math.min(a[2], b[2]);
  const iy2 = Math.min(a[3], b[3]);
  return Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1);
}

function isSameObjectOverlap(boxA, boxB) {
  const areaA = hitungLuasArea(boxA);
  const areaB = hitungLuasArea(boxB);
  if (areaA <= 0 || areaB <= 0) return false;

  const inter = hitungIntersection(boxA, boxB);
  if (inter <= 0) return false;

  const union = areaA + areaB - inter;
  const iou = union > 0 ? inter / union : 0;
  const containment = inter / Math.min(areaA, areaB);

  return iou >= 0.45 || containment >= 0.65;
}

function mergeBoundingBoxes(boxes) {
  const valid = boxes.map(normalizeBox).filter(Boolean);
  if (valid.length === 0) return null;
  return [
    Math.min(...valid.map((b) => b[0])),
    Math.min(...valid.map((b) => b[1])),
    Math.max(...valid.map((b) => b[2])),
    Math.max(...valid.map((b) => b[3]))
  ];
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

    // 1. Cocokkan deteksi AI dengan TKPI & urutkan dari confidence tertinggi
    const matchedDetections = (Array.isArray(hasilDeteksiAI) ? hasilDeteksiAI : [])
      .map((deteksi) => {
        const key = String(deteksi.class_name || '').trim().toLowerCase();
        const ref = tkpiMap.get(key);
        if (!ref) return null;

        const cleanBox = normalizeBox(deteksi.box);
        return {
          ref,
          box: cleanBox,
          luas: hitungLuasArea(cleanBox),
          confidence: Number(deteksi.confidence) || 0
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.confidence - a.confidence);

    // 2. Kelompokkan per jenis makanan + buang kotak ganda yang saling tumpang tindih/bersarang
    const groupedByFood = new Map();

    for (const det of matchedDetections) {
      const foodId = det.ref.id;
      if (!groupedByFood.has(foodId)) {
        groupedByFood.set(foodId, {
          ref: det.ref,
          detections: [det]
        });
        continue;
      }

      const group = groupedByFood.get(foodId);
      const isDuplicateBox =
        det.box &&
        group.detections.some((existing) => existing.box && isSameObjectOverlap(existing.box, det.box));

      if (!isDuplicateBox) {
        group.detections.push(det);
      }
    }

    // 3. Kembalikan 1 item kartu per kelas, dengan array bboxes terpisah untuk tiap objek
    const detectedItems = Array.from(groupedByFood.values()).map(({ ref, detections }) => {
      const defaultGram = Number(ref.default_gram) || 100;
      const totalLuas = detections.reduce((sum, item) => sum + item.luas, 0);
      const rawGram =
        totalLuas > 0
          ? (totalLuas / PIKSEL_SATU_PORSI) * defaultGram
          : defaultGram * detections.length;
      const maxGram = Math.min(600, Math.max(50, Math.round(defaultGram * 3)));
      const estimasiGram = Math.max(10, Math.min(maxGram, Math.round(rawGram)));

      const allBoxes = detections.map((d) => d.box).filter(Boolean);
      const unionBox = mergeBoundingBoxes(allBoxes);
      const bestConfidence = Math.max(...detections.map((d) => d.confidence));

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
        jumlah_terdeteksi: detections.length,
        confidence: bestConfidence,
        bbox: unionBox,
        bboxes: allBoxes
      };
    });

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