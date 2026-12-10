const express = require('express');
const cors = require('cors');
require('dotenv').config();

const db = require('./config/db');
const scanRoutes = require('./routes/scanRoutes');
const authRoutes = require('./routes/authRoutes');
const makananRoutes = require('./routes/makananRoutes');
const logRoutes = require('./routes/logRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check & cek koneksi MySQL
app.get('/', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({
      status: 'OK',
      message: 'NutriScan Backend berjalan & terhubung ke MySQL'
    });
  } catch (err) {
    res.status(500).json({
      status: 'ERROR',
      message: 'Server berjalan, tetapi gagal terhubung ke MySQL',
      error: err.message
    });
  }
});

app.use('/api/scan', scanRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/makanan', makananRoutes);
app.use('/api/log-konsumsi', logRoutes);

// Error handler untuk multer / general error
app.use((err, req, res, next) => {
  res.status(400).json({
    success: false,
    message: err.message || 'Terjadi kesalahan pada server'
  });
});

app.listen(PORT, () => {
  console.log(`Server NutriScan berjalan di http://localhost:${PORT}`);
});