const db = require('../config/db');

function getTodayWib() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function isValidDateString(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(str || ''));
}

function round2(val) {
  return parseFloat((Number(val) || 0).toFixed(2));
}

function toTitleCase(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : ''))
    .join(' ');
}

// POST /api/log-konsumsi (optionalAuth: mendukung user login & mode tamu)
async function createLog(req, res) {
  try {
    const makananId = Number(req.body.makanan_id);
    const rawPorsi = Number(req.body.ukuran_porsi);

    if (!Number.isInteger(makananId) || makananId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'makanan_id tidak valid.'
      });
    }

    const ukuranPorsi = Math.min(
      10000,
      Math.max(1, Math.round(Number.isFinite(rawPorsi) && rawPorsi > 0 ? rawPorsi : 100))
    );

    const [foodRows] = await db.query('SELECT * FROM tabel_nutrisi WHERE id = ?', [makananId]);
    if (foodRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Makanan tidak ditemukan di database.'
      });
    }

    const food = foodRows[0];
    const rasio = ukuranPorsi / 100;
    const namaMakanan = toTitleCase(food.nama_kelas) || food.nama_tkpi;
    const totalKalori = round2((Number(food.energi_kkal) || 0) * rasio);
    const totalProtein = round2((Number(food.protein_g) || 0) * rasio);
    const totalKarbohidrat = round2((Number(food.karbohidrat_g) || 0) * rasio);
    const totalLemak = round2((Number(food.lemak_g) || 0) * rasio);

    const userId = req.user?.id || null;

    const [result] = await db.query(
      `INSERT INTO log_konsumsi
        (user_id, makanan_id, nama_makanan, ukuran_porsi, total_kalori, total_protein, total_karbohidrat, total_lemak)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        makananId,
        namaMakanan,
        ukuranPorsi,
        totalKalori,
        totalProtein,
        totalKarbohidrat,
        totalLemak
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Catatan konsumsi berhasil disimpan.',
      log_id: result.insertId,
      data: {
        id: result.insertId,
        user_id: userId,
        makanan_id: makananId,
        nama_makanan: namaMakanan,
        ukuran_porsi: ukuranPorsi,
        total_kalori: totalKalori,
        total_protein: totalProtein,
        total_karbohidrat: totalKarbohidrat,
        total_lemak: totalLemak
      }
    });
  } catch (error) {
    console.error('Error createLog:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menyimpan catatan konsumsi.',
      error: error.message
    });
  }
}

// GET /api/log-konsumsi/daily?date=YYYY-MM-DD
async function getDailyLogs(req, res) {
  try {
    const targetDate = isValidDateString(req.query.date) ? req.query.date : getTodayWib();

    const [rows] = await db.query(
      `SELECT id, user_id, makanan_id, nama_makanan, ukuran_porsi,
              total_kalori, total_protein, total_karbohidrat, total_lemak, created_at
       FROM log_konsumsi
       WHERE user_id = ?
         AND DATE(DATE_ADD(created_at, INTERVAL 7 HOUR)) = ?
       ORDER BY created_at DESC`,
      [req.user.id, targetDate]
    );

    const totals = rows.reduce(
      (acc, item) => ({
        total_kalori: acc.total_kalori + (Number(item.total_kalori) || 0),
        total_protein: acc.total_protein + (Number(item.total_protein) || 0),
        total_karbohidrat: acc.total_karbohidrat + (Number(item.total_karbohidrat) || 0),
        total_lemak: acc.total_lemak + (Number(item.total_lemak) || 0)
      }),
      { total_kalori: 0, total_protein: 0, total_karbohidrat: 0, total_lemak: 0 }
    );

    const summary = {
      total_kalori: round2(totals.total_kalori),
      total_protein: round2(totals.total_protein),
      total_karbohidrat: round2(totals.total_karbohidrat),
      total_lemak: round2(totals.total_lemak)
    };

    return res.status(200).json({
      success: true,
      date: targetDate,
      summary,
      ...summary,
      logs: rows
    });
  } catch (error) {
    console.error('Error getDailyLogs:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil catatan konsumsi harian.',
      error: error.message
    });
  }
}

// GET /api/log-konsumsi/range?from=YYYY-MM-DD&to=YYYY-MM-DD
async function getLogsByRange(req, res) {
  try {
    const from = isValidDateString(req.query.from) ? req.query.from : getTodayWib();
    const to = isValidDateString(req.query.to) ? req.query.to : from;

    const [rows] = await db.query(
      `SELECT id, user_id, makanan_id, nama_makanan, ukuran_porsi,
              total_kalori, total_protein, total_karbohidrat, total_lemak, created_at
       FROM log_konsumsi
       WHERE user_id = ?
         AND DATE(DATE_ADD(created_at, INTERVAL 7 HOUR)) BETWEEN ? AND ?
       ORDER BY created_at DESC`,
      [req.user.id, from, to]
    );

    return res.status(200).json({
      success: true,
      from,
      to,
      logs: rows
    });
  } catch (error) {
    console.error('Error getLogsByRange:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil riwayat konsumsi.',
      error: error.message
    });
  }
}

// DELETE /api/log-konsumsi (hapus seluruh riwayat user yang login)
async function deleteAllLogs(req, res) {
  try {
    const [result] = await db.query(
      'DELETE FROM log_konsumsi WHERE user_id = ?',
      [req.user.id]
    );

    return res.status(200).json({
      success: true,
      deleted: result.affectedRows,
      message: 'Seluruh riwayat konsumsi berhasil dihapus.'
    });
  } catch (error) {
    console.error('Error deleteAllLogs:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menghapus seluruh riwayat konsumsi.',
      error: error.message
    });
  }
}

// DELETE /api/log-konsumsi/:id
async function deleteLog(req, res) {
  try {
    const logId = Number(req.params.id);
    if (!Number.isInteger(logId) || logId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID catatan tidak valid.'
      });
    }

    const [result] = await db.query(
      'DELETE FROM log_konsumsi WHERE id = ? AND user_id = ?',
      [logId, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Catatan konsumsi tidak ditemukan.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Catatan konsumsi berhasil dihapus.'
    });
  } catch (error) {
    console.error('Error deleteLog:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menghapus catatan konsumsi.',
      error: error.message
    });
  }
}

module.exports = {
  createLog,
  getDailyLogs,
  getLogsByRange,
  deleteAllLogs,
  deleteLog
};