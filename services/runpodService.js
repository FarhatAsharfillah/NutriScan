const axios = require('axios');
require('dotenv').config(); // fs sudah dihapus karena tidak perlu akses folder fisik lagi

/**
- Mengirim gambar (buffer) ke endpoint RunPod dan menormalisasi hasil deteksi
- menjadi format: [{ class_name: '...', box: [x1, y1, x2, y2], confidence: 0.9 }, ...]
 */
async function deteksiMakananRunpod(imageBuffer) {
  const apiUrl = process.env.RUNPOD_API_URL;
  const apiKey = process.env.RUNPOD_API_KEY;

  if (!apiUrl || !apiKey) {
    throw new Error('RUNPOD_API_URL atau RUNPOD_API_KEY belum diatur di file .env');
  }

  // Langsung ubah buffer dari memori ke format base64
  const imageBase64 = imageBuffer.toString('base64');

  // Request axios.post sekarang sudah aman berada DI DALAM fungsi async
  const response = await axios.post(
    apiUrl,
    {
      input: {
        gambar_base64: imageBase64
      }
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      timeout: 180000
    }
  );

  console.log('RAW RUNPOD RESPONSE:', JSON.stringify(response.data, null, 2));

  const output = response.data?.output || response.data;

  if (response.data?.status === 'FAILED' || output?.error) {
    throw new Error(response.data?.error || output?.error || 'RunPod inference failed');
  }

  const rawDetections = Array.isArray(output)
    ? output
    : output?.deteksi || output?.detections || output?.predictions || [];

  return rawDetections
    .filter((item) => (item.confidence ?? item.score ?? 1.0) >= 0.45)
    .map((item) => ({
      class_name: String(item.class_name || item.label || item.class || '').trim().toLowerCase(),
      box: item.box || item.bbox || [0, 0, 0, 0],
      confidence: item.confidence ?? item.score ?? 1.0
    }));
} // <--- Kurung kurawal penutupnya dipindah ke sini

module.exports = { deteksiMakananRunpod };