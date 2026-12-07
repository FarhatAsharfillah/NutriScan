const PIKSEL_SATU_PORSI = 80000; // Angka kalibrasi porsi standar

function hitungLuasArea(x1, y1, x2, y2) {
  return Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
}

/**
 * @param {Array} hasilDeteksiAI - Array dari RunPod: [{ class_name: 'kentang balado', box: [x1, y1, x2, y2] }, ...]
 * @param {Array} dbTkpi - Array hasil query MySQL: SELECT * FROM tabel_nutrisi
 */
function kalkulasiNutrisi(hasilDeteksiAI, dbTkpi) {
  if (!hasilDeteksiAI || hasilDeteksiAI.length === 0) {
    return {
      items: [],
      total_kalori: 0,
      total_protein: 0,
      total_karbo: 0,
      total_lemak: 0,
      pesan: "Tidak ada makanan yang terdeteksi oleh AI."
    };
  }
  const luasPerMakanan = {};

  // 1. Gabungkan luas piksel untuk lauk yang namanya sama (solusi lauk terpecah)
  hasilDeteksiAI.forEach((deteksi) => {
    const nama = String(deteksi.class_name || '').trim().toLowerCase();
    if (!nama) return;

    const [x1, y1, x2, y2] = deteksi.box || [0, 0, 0, 0];
    const luas = hitungLuasArea(x1, y1, x2, y2);

    if (!luasPerMakanan[nama]) luasPerMakanan[nama] = 0;
    luasPerMakanan[nama] += luas > 0 ? luas : PIKSEL_SATU_PORSI;
  });

  const hasilAkhir = [];
  let totalKalori = 0;
  let totalProtein = 0;
  let totalKarbo = 0;
  let totalLemak = 0;

  // 2. Konversi luas menjadi gram, lalu hitung nutrisi
  for (const [namaLauk, totalLuas] of Object.entries(luasPerMakanan)) {
    const rasioPorsi = totalLuas / PIKSEL_SATU_PORSI;

    // Cari referensi makanan ini di data MySQL
    const nutrisiKemenkes = dbTkpi.find(
      (item) => String(item.nama_kelas).trim().toLowerCase() === namaLauk
    );

    if (nutrisiKemenkes) {
      const estimasiGram = rasioPorsi * nutrisiKemenkes.default_gram;
      const pengaliNutrisi = estimasiGram / 100; // Karena data TKPI per 100 gram

      const kaloriItem = nutrisiKemenkes.energi_kkal * pengaliNutrisi;
      const proteinItem = nutrisiKemenkes.protein_g * pengaliNutrisi;
      const karboItem = nutrisiKemenkes.karbohidrat_g * pengaliNutrisi;
      const lemakItem = nutrisiKemenkes.lemak_g * pengaliNutrisi;

      totalKalori += kaloriItem;
      totalProtein += proteinItem;
      totalKarbo += karboItem;
      totalLemak += lemakItem;

      hasilAkhir.push({
        makanan: namaLauk,
        kode_tkpi: nutrisiKemenkes.kode_tkpi,
        nama_tkpi: nutrisiKemenkes.nama_tkpi,
        estimasi_berat_g: parseFloat(estimasiGram.toFixed(1)),
        kalori_kkal: parseFloat(kaloriItem.toFixed(2)),
        protein_g: parseFloat(proteinItem.toFixed(2)),
        karbo_g: parseFloat(karboItem.toFixed(2)),
        lemak_g: parseFloat(lemakItem.toFixed(2))
      });
    }
  }

  return {
    items: hasilAkhir,
    total_kalori: parseFloat(totalKalori.toFixed(2)),
    total_protein: parseFloat(totalProtein.toFixed(2)),
    total_karbo: parseFloat(totalKarbo.toFixed(2)),
    total_lemak: parseFloat(totalLemak.toFixed(2))
  };
}

module.exports = { kalkulasiNutrisi };