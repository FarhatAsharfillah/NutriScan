const axios = require('axios');
const fs = require('fs');
require('dotenv').config();

/**
 * Mengirim gambar (base64) ke endpoint RunPod dan menormalisasi hasil deteksi
 * menjadi format: [{ class_name: '...', box: [x1, y1, x2, y2], confidence: 0.9 }, ...]
 */
// Di runpodService.js
// Ubah fungsi agar menerima file buffer, BUKAN imagePath
async function deteksiMakananRunpod(imageBuffer) {
  const apiUrl = process.env.RUNPOD_API_URL;
  const apiKey = process.env.RUNPOD_API_KEY;

  if (!apiUrl || !apiKey) {
    throw new Error('RUNPOD_API_URL atau RUNPOD_API_KEY belum diatur di file .env');
  }

  // Langsung ubah buffer ke base64 (tidak perlu fs.readFileSync)
  const imageBase64 = imageBuffer.toString('base64');
  // ... lanjut axios.post ...
}

  const response = await axios.post(
    apiUrl,
    {
      input: {
        image: imageBase64
      }
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      timeout: 60000
    }
  );

  const output = response.data?.output || response.data;
  const rawDetections = Array.isArray(output)
    ? output
    : output?.detections || output?.predictions || [];

  return rawDetections.map((item) => ({
    class_name: String(item.class_name || item.label || item.class || '').trim().toLowerCase(),
    box: item.box || item.bbox || [0, 0, 0, 0],
    confidence: item.confidence ?? item.score ?? 1.0
  }));

module.exports = { deteksiMakananRunpod };