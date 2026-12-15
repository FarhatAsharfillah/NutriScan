const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'nutriscan-dev-secret';

function parseKondisiMedis(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return String(raw)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

function formatUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    nama: row.nama,
    email: row.email,
    target_kalori: row.target_kalori ?? 2000,
    berat_badan: row.berat_badan,
    tinggi_badan: row.tinggi_badan,
    umur: row.umur,
    jenis_kelamin: row.jenis_kelamin || 'laki-laki',
    kondisi_medis: parseKondisiMedis(row.kondisi_medis),
    created_at: row.created_at
  };
}

function toPositiveNumberOrNull(val) {
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function validatePasswordFormat(password) {
  const str = String(password || '');
  if (str.length < 6) {
    return 'Kata sandi minimal 6 karakter.';
  }
  if (!/[A-Za-z]/.test(str) || !/\d/.test(str)) {
    return 'Kata sandi harus mengandung kombinasi huruf dan angka (tidak boleh hanya simbol).';
  }
  return null;
}

// POST /api/auth/register
async function register(req, res) {
  try {
    const {
      nama,
      email,
      password,
      target_kalori,
      berat_badan,
      tinggi_badan,
      umur,
      jenis_kelamin
    } = req.body;

    if (!nama || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Nama, email, dan password wajib diisi.'
      });
    }

    const passwordError = validatePasswordFormat(password);
    if (passwordError) {
      return res.status(400).json({
        success: false,
        message: passwordError
      });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.'
      });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const safeTarget = toPositiveNumberOrNull(target_kalori) || 2000;
    const safeBerat = toPositiveNumberOrNull(berat_badan);
    const safeTinggi = toPositiveNumberOrNull(tinggi_badan);
    const safeUmur = toPositiveNumberOrNull(umur);
    const safeGender = jenis_kelamin || 'laki-laki';

    const [result] = await db.query(
      `INSERT INTO users (nama, email, password, target_kalori, berat_badan, tinggi_badan, umur, jenis_kelamin, kondisi_medis)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(nama).trim(),
        cleanEmail,
        hashedPassword,
        safeTarget,
        safeBerat,
        safeTinggi,
        safeUmur,
        safeGender,
        JSON.stringify([])
      ]
    );

    const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [result.insertId]);

    return res.status(201).json({
      success: true,
      message: 'Registrasi berhasil.',
      user: formatUser(rows[0])
    });
  } catch (error) {
    console.error('Error register:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mendaftarkan akun.',
      error: error.message
    });
  }
}

// POST /api/auth/login
async function login(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email dan password wajib diisi.'
      });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [cleanEmail]);
    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        code: 'EMAIL_NOT_FOUND',
        message: 'Email belum terdaftar.'
      });
    }

    const userRow = rows[0];
    const isMatch = await bcrypt.compare(String(password), userRow.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_PASSWORD',
        message: 'Password yang Anda masukkan salah.'
      });
    }

    const token = jwt.sign(
      { id: userRow.id, email: userRow.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.status(200).json({
      success: true,
      token,
      user: formatUser(userRow)
    });
  } catch (error) {
    console.error('Error login:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal melakukan login.',
      error: error.message
    });
  }
}

// GET /api/auth/me
async function getMe(req, res) {
  try {
    const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan.'
      });
    }

    return res.status(200).json({
      success: true,
      user: formatUser(rows[0])
    });
  } catch (error) {
    console.error('Error getMe:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil profil pengguna.',
      error: error.message
    });
  }
}

// PUT /api/auth/profile
async function updateProfile(req, res) {
  try {
    const {
      nama,
      target_kalori,
      berat_badan,
      tinggi_badan,
      umur,
      jenis_kelamin,
      kondisi_medis
    } = req.body;

    const updates = [];
    const values = [];

    if (nama !== undefined && String(nama).trim()) {
      updates.push('nama = ?');
      values.push(String(nama).trim());
    }
    if (target_kalori !== undefined) {
      const val = toPositiveNumberOrNull(target_kalori);
      if (val) {
        updates.push('target_kalori = ?');
        values.push(val);
      }
    }
    if (berat_badan !== undefined) {
      updates.push('berat_badan = ?');
      values.push(toPositiveNumberOrNull(berat_badan));
    }
    if (tinggi_badan !== undefined) {
      updates.push('tinggi_badan = ?');
      values.push(toPositiveNumberOrNull(tinggi_badan));
    }
    if (umur !== undefined) {
      updates.push('umur = ?');
      values.push(toPositiveNumberOrNull(umur));
    }
    if (jenis_kelamin !== undefined) {
      updates.push('jenis_kelamin = ?');
      values.push(String(jenis_kelamin).trim());
    }
    if (kondisi_medis !== undefined) {
      const normalized = parseKondisiMedis(kondisi_medis);
      updates.push('kondisi_medis = ?');
      values.push(JSON.stringify(normalized));
    }

    if (updates.length > 0) {
      values.push(req.user.id);
      await db.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);
    }

    const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [req.user.id]);

    return res.status(200).json({
      success: true,
      message: 'Profil berhasil diperbarui.',
      user: formatUser(rows[0])
    });
  } catch (error) {
    console.error('Error updateProfile:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui profil.',
      error: error.message
    });
  }
}

// PUT /api/auth/password
async function changePassword(req, res) {
  try {
    const oldPassword = req.body.oldPassword ?? req.body.old_password ?? '';
    const newPassword = req.body.newPassword ?? req.body.new_password ?? '';

    if (!oldPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi lama dan kata sandi baru wajib diisi.'
      });
    }

    const passwordError = validatePasswordFormat(newPassword);
    if (passwordError) {
      return res.status(400).json({
        success: false,
        message: passwordError
      });
    }

    const [rows] = await db.query('SELECT id, password FROM users WHERE id = ?', [req.user.id]);
    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan.'
      });
    }

    const userRow = rows[0];
    const isOldMatch = await bcrypt.compare(String(oldPassword), userRow.password);
    if (!isOldMatch) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi lama tidak sesuai.'
      });
    }

    const isSameAsOld =
      String(oldPassword) === String(newPassword) ||
      (await bcrypt.compare(String(newPassword), userRow.password));
    if (isSameAsOld) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi baru tidak boleh sama dengan kata sandi lama.'
      });
    }

    const hashedNewPassword = await bcrypt.hash(String(newPassword), 10);
    await db.query('UPDATE users SET password = ? WHERE id = ?', [hashedNewPassword, req.user.id]);

    return res.status(200).json({
      success: true,
      message: 'Kata sandi berhasil diperbarui.'
    });
  } catch (error) {
    console.error('Error changePassword:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui kata sandi.',
      error: error.message
    });
  }
}

// POST /api/auth/sync-guest-data
async function syncGuestData(req, res) {
  try {
    const { logIds } = req.body;
    const validIds = Array.isArray(logIds)
      ? [...new Set(logIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))]
      : [];

    if (validIds.length === 0) {
      return res.status(200).json({
        success: true,
        synced: 0,
        message: 'Tidak ada data tamu untuk disinkronkan.'
      });
    }

    const placeholders = validIds.map(() => '?').join(', ');
    const [result] = await db.query(
      `UPDATE log_konsumsi SET user_id = ? WHERE id IN (${placeholders}) AND user_id IS NULL`,
      [req.user.id, ...validIds]
    );

    return res.status(200).json({
      success: true,
      synced: result.affectedRows,
      message: 'Data tamu berhasil disinkronkan.'
    });
  } catch (error) {
    console.error('Error syncGuestData:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menyinkronkan data tamu.',
      error: error.message
    });
  }
}

module.exports = {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
  syncGuestData
};