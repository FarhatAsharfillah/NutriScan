const express = require('express');
const cors = require('cors');
require('dotenv').config();

const db = require('./config/db');
const scanRoutes = require('./routes/scanRoutes');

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