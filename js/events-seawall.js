// Kejadian skenario "Tanggul Laut Teluk Jakarta". Struktur sama dengan kejadian gedung (lihat events.js).

const hasRisk = (s, id) => s.plan.risks.includes(id);
const active = (s, id) => { const a = s.acts.find((x) => x.id === id); return a && a.started && a.progress < 1; };
const cover = (s, mat) => ({ rendah: 0, sedang: 1, tinggi: 2 })[s.plan.buffers[mat]];
const bim = (s) => !!s.plan.bim && s.plan.bim !== 'tanpa';

export const SEAWALL_EVENTS = [
  {
    id: 'sw_nelayan', title: 'Nelayan keberatan alur kapalnya tertutup', from: 'Humas proyek', to: ['pm', 'pelaksana'],
    week: [1, 4], when: (s) => active(s, 'S1') || active(s, 'S2'),
    text: () => 'Tongkang dan dermaga kerja menutup alur keluar masuk perahu nelayan Kampung Muara. Puluhan nelayan mendatangi direksi keet.',
    options: [
      { label: 'Buka alur kapal dan jalankan kompensasi yang disepakati', requires: { risk: 'r_nelayan' }, effect: () => ({ cost: 30, owner: 5 }),
        feedback: 'Alur kapal dan kompensasi sudah dibahas dengan nelayan sejak awal, jadi keberatan cepat selesai.', materi: 'risiko' },
      { label: 'Pindahkan tongkang dan pasang rambu alur sementara', effect: () => ({ cost: 60, mods: [{ acts: ['S2'], factor: 0.85, weeks: 2 }] }),
        feedback: 'Nelayan bisa melaut lagi. Ada biaya dan pekerjaan sedikit melambat karena tongkang dipindah.', materi: 'kontrak' },
      { label: 'Kerja malam saat nelayan tidak melaut', effect: () => ({ fatigue: 2, cost: 20, mods: [{ acts: 'all', factor: 0.9, weeks: 2 }] }),
        feedback: 'Konflik dihindari, tetapi kerja malam di laut menurunkan produktivitas dan menambah kelelahan.', materi: 'k3' },
      { label: 'Abaikan, proyek strategis nasional', effect: () => ({ owner: -20, morale: -5, chain: { id: 'sw_blokade', in: 2 } }),
        feedback: 'Proyek pantai sangat bergantung pada dukungan warga pesisir. Mengabaikan nelayan biasanya berbalik ke proyek.', materi: 'kontrak' },
    ],
  },
  {
    id: 'sw_blokade', title: 'Puluhan perahu nelayan memblokade lokasi', from: 'Syahbandar', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Puluhan perahu nelayan berjajar mengepung ponton pemancangan. Syahbandar meminta semua kegiatan di laut dihentikan sementara.',
    options: [
      { label: 'Musyawarah dengan mediasi Pemprov dan HNSI', effect: () => ({ cost: 80, owner: -5, mods: [{ acts: 'all', factor: 0.7, weeks: 1 }] }),
        feedback: 'Konflik mereda lewat dialog, dengan biaya dan waktu yang semestinya bisa dihindari.', materi: 'kontrak' },
      { label: 'Minta polisi air membubarkan', effect: () => ({ owner: -15, morale: -5, mods: [{ acts: 'all', factor: 0.5, weeks: 1 }] }),
        feedback: 'Laut terbuka lagi, tetapi konflik makin dalam dan diberitakan luas.', materi: 'kontrak' },
    ],
  },
  {
    id: 'sw_gelombang', title: 'Angin barat, gelombang 2,5 m menghantam ponton', from: 'BMKG Maritim', to: ['pelaksana', 'pm'],
    week: [4, 9], when: (s) => active(s, 'S2') || active(s, 'S3'),
    text: () => 'Musim angin barat datang. Prakiraan gelombang 2,5 m selama tiga hari. Ponton alat dan tongkang pasir masih di lokasi kerja.',
    options: [
      { label: 'Tarik ponton ke tempat berlindung sesuai rencana', requires: { risk: 'r_gelombang' }, effect: () => ({ cost: 25, mods: [{ acts: ['S2', 'S3'], factor: 0.85, weeks: 1 }] }),
        feedback: 'Jendela cuaca dan kapal tunda sudah disiapkan. Alat aman dan pekerjaan hanya berhenti sebentar.', materi: 'risiko' },
      { label: 'Sewa kapal tunda darurat dan tarik ke pelabuhan', effect: () => ({ cost: 110, mods: [{ acts: ['S2', 'S3'], factor: 0.6, weeks: 1 }] }),
        feedback: 'Alat selamat, tetapi kapal tunda mendadak mahal dan perjalanan ke pelabuhan memakan waktu.', materi: 'risiko' },
      { label: 'Ikat ponton dengan jangkar tambahan dan tetap di lokasi', effect: () => ({ cost: 15, chain: { id: 'sw_kandas', in: 1 } }),
        feedback: 'Murah, tetapi jangkar ponton jarang cukup menahan gelombang badai.', materi: 'k3' },
    ],
  },
  {
    id: 'sw_kandas', title: 'Ponton pancang terseret dan kandas', from: 'Supervisor', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Jangkar ponton terlepas saat badai. Ponton dengan alat pancang terseret 300 m dan kandas di perairan dangkal. Alat pancang miring dan rusak.',
    options: [
      { label: 'Evakuasi ponton dan perbaiki alat pancang', effect: () => ({ cost: 420, morale: -5, mods: [{ acts: ['S3'], factor: 0.5, weeks: 2 }] }),
        feedback: 'Pemulihan yang benar, tetapi biayanya jauh di atas biaya berlindung sebelum badai.', materi: 'risiko' },
      { label: 'Sewa ponton dan alat pancang pengganti', effect: () => ({ cost: 300, mods: [{ acts: ['S3'], factor: 0.75, weeks: 1 }] }),
        feedback: 'Pekerjaan cepat jalan lagi dengan alat sewa, tetapi biaya sewa mendadak besar.', materi: 'material' },
    ],
  },
  {
    id: 'sw_settlement', title: 'Penurunan tanah 40 persen lebih besar dari desain', from: 'Tim geoteknik', to: ['pm', 'pelaksana'],
    week: [6, 10], when: (s) => active(s, 'S2'),
    text: () => 'Pelat settlement menunjukkan lempung laut turun 40 persen lebih besar dan lebih lambat dari prediksi. Konsolidasi belum cukup untuk mulai memancang.',
    options: [
      { label: 'Tambah preloading sesuai rencana instrumentasi', requires: { risk: 'r_tanah' }, effect: () => ({ cost: 90, mods: [{ acts: ['S2'], factor: 0.85, weeks: 1 }] }),
        feedback: 'Batas tindakan sudah ditetapkan di rencana instrumentasi, jadi pasir tambahan segera dihampar.', materi: 'risiko' },
      { label: 'Ajukan RFI, rapatkan PVD dan tambah timbunan', effect: () => ({ cost: 220, mods: [{ acts: ['S2'], factor: 0.65, weeks: 2 }] }),
        feedback: 'Langkah teknis yang benar, tetapi desain perbaikan dibuat saat pekerjaan berjalan sehingga lebih lama.', materi: 'mutu' },
      { label: 'Lanjutkan pemancangan sesuai jadwal', effect: () => ({ quality: -18, chain: { id: 'sw_retak', in: 14 } }),
        feedback: 'Jadwal aman, tetapi tanah yang belum selesai turun akan menarik dinding tanggul.', materi: 'mutu' },
    ],
  },
  {
    id: 'sw_retak', title: 'Dinding tanggul retak akibat penurunan tidak seragam', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Retak vertikal muncul di beberapa sambungan dinding tanggul. Elevasi puncak turun 12 cm di segmen tengah, di bawah elevasi rencana banjir rob.',
    options: [
      { label: 'Grouting kompaksi dan tinggikan puncak dinding', effect: () => ({ cost: 380, quality: 8, mods: [{ acts: ['S7', 'S8'], factor: 0.6, weeks: 2 }] }),
        feedback: 'Masalah ditangani dengan benar, tetapi jauh lebih mahal daripada menunggu konsolidasi selesai.', materi: 'mutu' },
      { label: 'Tutup retak dengan sealant', effect: () => ({ cost: 25, quality: -20, owner: -15 }),
        feedback: 'Penurunan akan berlanjut karena penyebabnya tidak ditangani. Owner menilainya cacat serius.', materi: 'mutu' },
    ],
  },
  {
    id: 'sw_kekeruhan', title: 'Kekeruhan laut melebihi baku mutu', from: 'Dinas Lingkungan Hidup', to: ['pm', 'pelaksana'],
    week: [5, 12], when: (s) => active(s, 'S2') || active(s, 'S5'),
    text: () => 'Pemantauan menunjukkan kekeruhan di sekitar lokasi tiga kali baku mutu. Pembudidaya kerang hijau mengeluh dan dinas memberi teguran tertulis.',
    options: [
      { label: 'Pasang silt curtain dan perketat pemantauan', requires: { risk: 'r_lingkungan' }, effect: () => ({ cost: 20 }),
        feedback: 'Silt curtain dan titik pantau sudah disiapkan, jadi kekeruhan cepat turun dan teguran ditutup.', materi: 'risiko' },
      { label: 'Kurangi laju penimbunan dan beli silt curtain', effect: () => ({ cost: 70, mods: [{ acts: ['S2', 'S5'], factor: 0.8, weeks: 2 }] }),
        feedback: 'Baku mutu terpenuhi, tetapi pengadaan mendadak dan laju kerja turun.', materi: 'k3' },
      { label: 'Abaikan teguran pertama', effect: () => ({ owner: -20, quality: -5, mods: [{ acts: 'all', factor: 0.8, weeks: 1 }] }),
        feedback: 'Dinas menghentikan sementara pekerjaan di laut. Owner tidak ingin proyeknya disorot soal lingkungan.', materi: 'kontrak' },
    ],
  },
  {
    id: 'sw_tiang_telat', title: 'Tiang pancang telat 2 minggu dari pabrik', from: 'Pabrik tiang pancang', to: ['gudang', 'pm', 'pelaksana'],
    week: [10, 14], when: (s) => active(s, 'S3') || active(s, 'S2'),
    text: (s) => {
      const c = cover(s, 'tiang');
      return 'Tongkang pengangkut tiang dari pabrik tertahan cuaca dan antrean pelabuhan. Kiriman berikutnya datang 2 minggu lagi. ' +
        (c >= 2 ? 'Stok tiang di dermaga kerja cukup untuk 2 minggu pemancangan.' : c === 1 ? 'Stok tiang di dermaga hanya cukup untuk 1 minggu.' : 'Tidak ada stok tiang di dermaga.');
    },
    options: [
      { label: 'Pakai stok tiang di dermaga dan tunggu kiriman', requires: { test: (s) => cover(s, 'tiang') >= 2, reason: 'Butuh stok pengaman tiang tinggi' },
        effect: () => ({}),
        feedback: 'Stok pengaman tiang menutup seluruh keterlambatan. Pemancangan tetap jalan.', materi: 'material' },
      { label: 'Ambil dari stok pabrik yang sudah dikontrak', requires: { risk: 'r_tiang' },
        effect: () => ({ cost: 50 }),
        feedback: 'Kontrak dengan stok cadangan membuat tiang hanya telat beberapa hari.', materi: 'risiko' },
      { label: 'Beli tiang dari pabrik lain lewat jalan darat', effect: () => ({ cost: 290, quality: -3 }),
        feedback: 'Pemancangan tidak berhenti, tetapi harga premium dan biaya angkut darat sangat mahal.', materi: 'material' },
      { label: 'Tunggu kiriman',
        effect: (s) => { const short = Math.max(0, 2 - cover(s, 'tiang')); return short ? { cost: 90 * short, stockout: short, mods: [{ acts: ['S3'], factor: 0, weeks: short }] } : {}; },
        feedback: 'Ponton, alat pancang, dan kapal tunda menganggur di jalur kritis (biaya idle Rp90 jt per minggu).', materi: 'material' },
    ],
  },
  {
    id: 'sw_tiang_patah', title: 'Tiang tertahan lapisan keras dan retak di kepala', from: 'Kepala Lapangan', to: ['pelaksana', 'pm'],
    week: [11, 15], when: (s) => active(s, 'S3'),
    text: () => 'Tiga tiang berhenti 4 m di atas kedalaman rencana karena lapisan pasir padat. Kepala salah satu tiang retak karena terus dipukul.',
    options: [
      { label: 'Hentikan, lakukan PDA dan analisis daya dukung', effect: () => ({ cost: 40, mods: [{ acts: ['S3'], factor: 0.8, weeks: 1 }] }),
        feedback: 'Langkah yang benar. Uji PDA sering menunjukkan tiang sudah cukup kuat walau belum mencapai kedalaman rencana.', materi: 'mutu' },
      { label: 'Pre-boring lalu pancang ulang dengan tiang baru', effect: () => ({ cost: 140, mods: [{ acts: ['S3'], factor: 0.75, weeks: 1 }] }),
        feedback: 'Tiang pasti mencapai kedalaman, dengan biaya alat bor tambahan.', materi: 'mutu' },
      { label: 'Potong kepala tiang dan lanjutkan', effect: () => ({ quality: -15, owner: -5 }),
        feedback: 'Cepat, tetapi tiang retak tanpa uji daya dukung adalah cacat struktur di tanggul penahan banjir.', materi: 'mutu' },
    ],
  },
  {
    id: 'sw_clash', title: 'Pipa outlet pompa menembus dinding tanpa detail sambungan', from: 'Engineering', to: ['pm', 'pelaksana'],
    week: [5, 9], when: (s) => active(s, 'S6'),
    text: () => 'Pipa outlet stasiun pompa ternyata harus menembus dinding tanggul, tetapi gambar dinding tidak punya bukaan dan detail kedap air. Gambar pompa dan tanggul dibuat tim berbeda.',
    options: [
      { label: 'Selesaikan dari model BIM terfederasi', requires: { test: bim, reason: 'Butuh model BIM stasiun pompa dan tanggul yang terkoordinasi' },
        effect: () => ({ cost: 10 }),
        feedback: 'Model BIM terfederasi sudah menunjukkan tabrakan ini, jadi bukaan dan water stop tinggal mengikuti model.', materi: 'bim' },
      { label: 'Ajukan RFI dan revisi gambar dinding', effect: () => ({ cost: 80, mods: [{ acts: ['S6'], factor: 0.7, weeks: 1 }] }),
        feedback: 'Prosedur benar, tetapi koordinasi manual antartim desain memakan waktu.', materi: 'bim' },
      { label: 'Bobok dinding nanti saat pemasangan pipa', effect: () => ({ quality: -15, cost: 30 }),
        feedback: 'Membobok dinding penahan air laut tanpa detail kedap air adalah titik lemah tanggul.', materi: 'mutu' },
    ],
  },
  {
    id: 'sw_rob', title: 'Banjir rob merendam area stasiun pompa', from: 'BMKG Maritim', to: ['pelaksana', 'pm', 'gudang'],
    week: [12, 17], when: (s) => s.acts.some((a) => a.started && a.progress < 1),
    text: () => 'Pasang purnama bersamaan dengan angin kencang. Air laut masuk lewat celah tanggul yang belum tersambung dan merendam galian stasiun pompa serta gudang semen.',
    options: [
      { label: 'Tutup celah dengan tanggul sementara dan pompa portabel', requires: { risk: 'r_rob' }, effect: () => ({ cost: 20, mods: [{ acts: ['S6'], factor: 0.9, weeks: 1 }] }),
        feedback: 'Tanggul sementara dan pompa portabel sudah disiapkan, jadi genangan cepat surut.', materi: 'risiko' },
      { label: 'Sewa pompa darurat dan pindahkan material', effect: () => ({ cost: 90, mods: [{ acts: ['S6', 'S4'], factor: 0.75, weeks: 1 }] }),
        feedback: 'Area kerja dikeringkan, tetapi sewa mendadak mahal dan sebagian semen rusak.', materi: 'material' },
      { label: 'Tunggu air surut sendiri', effect: () => ({ mods: [{ acts: ['S6'], factor: 0.4, weeks: 2 }] }),
        feedback: 'Tanpa biaya, tetapi galian stasiun pompa terendam dua kali siklus pasang.', materi: 'jadwal' },
      { label: 'Cor dinding pompa walau masih tergenang', effect: () => ({ quality: -15, chain: { id: 'sw_korosi', in: 10 } }),
        feedback: 'Jadwal aman, tetapi beton yang dicor di air asin tanpa perlindungan mutunya turun.', materi: 'mutu' },
    ],
  },
  {
    id: 'sw_korosi', title: 'Selimut beton kurang dan bercak karat di zona pasang surut', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Uji covermeter menunjukkan selimut beton di zona pasang surut hanya 30 mm dari syarat 75 mm. Bercak karat mulai terlihat.',
    options: [
      { label: 'Bongkar lapisan, tambah selimut, pasang proteksi katodik', effect: () => ({ cost: 300, quality: 10, mods: [{ acts: ['S8'], factor: 0.6, weeks: 1 }] }),
        feedback: 'Umur rencana 50 tahun terselamatkan, dengan biaya jauh di atas pengecoran yang benar sejak awal.', materi: 'mutu' },
      { label: 'Lapisi cat epoxy', effect: () => ({ cost: 40, quality: -15, owner: -10 }),
        feedback: 'Cat menunda karat beberapa tahun saja. Owner mencatat cacat mutu di struktur pantai.', materi: 'mutu' },
    ],
  },
  {
    id: 'sw_armor', title: 'Tongkang batu armor tertahan cuaca', from: 'Pemasok batu', to: ['gudang', 'pm', 'pelaksana'],
    week: [10, 15], when: (s) => active(s, 'S5'),
    text: (s) => {
      const c = cover(s, 'armor');
      return 'Tongkang batu armor dari Banten tertahan cuaca di pelabuhan muat. Kiriman mundur 2 minggu. ' +
        (c >= 2 ? 'Stockpile batu di dermaga cukup untuk 2 minggu.' : c === 1 ? 'Stockpile batu hanya cukup untuk 1 minggu.' : 'Tidak ada stockpile batu di dermaga.');
    },
    options: [
      { label: 'Pakai stockpile batu di dermaga', requires: { test: (s) => cover(s, 'armor') >= 2, reason: 'Butuh stok pengaman batu armor tinggi' },
        effect: () => ({}),
        feedback: 'Stok pengaman batu menutup keterlambatan. Revetment tetap terpasang sebelum musim gelombang berikutnya.', materi: 'material' },
      { label: 'Ganti sementara dengan geobag pasir', effect: () => ({ cost: 120, quality: -5 }),
        feedback: 'Lereng terlindungi sementara, tetapi geobag nanti harus dibongkar.', materi: 'material' },
      { label: 'Tunggu tongkang',
        effect: (s) => { const short = Math.max(0, 2 - cover(s, 'armor')); return short ? { cost: 60 * short, stockout: short, mods: [{ acts: ['S5'], factor: 0, weeks: short }] } : {}; },
        feedback: 'Regu dan crane revetment menganggur. Revetment punya sedikit float, tetapi float itu ikut habis.', materi: 'material' },
    ],
  },
  {
    id: 'sw_change_order', title: 'Pemprov minta jalur pejalan kaki di atas tanggul', from: 'Owner', to: ['pm'],
    week: [15, 19], when: () => true,
    text: () => 'Pemprov meminta jalur pejalan kaki, pagar, dan lampu taman di atas tanggul agar bisa menjadi ruang publik. Estimasi biaya tambahan Rp800 jt dan 2 minggu pekerjaan tambah.',
    options: [
      { label: 'Terima dengan addendum biaya dan waktu', requires: { role: 'pm' },
        effect: () => ({ cost: 800, contract: 900, deadline: 2, owner: -3, mods: [{ acts: ['S7', 'S8'], factor: 0.85, weeks: 3 }] }),
        feedback: 'Langkah kontrak yang benar: pekerjaan tambah dituangkan dalam addendum sebelum dikerjakan.', materi: 'kontrak' },
      { label: 'Terima tanpa addendum demi hubungan baik',
        effect: () => ({ cost: 800, owner: 15, mods: [{ acts: ['S7', 'S8'], factor: 0.85, weeks: 3 }] }),
        feedback: 'Owner senang, tetapi biaya dan tambahan waktu ditanggung kontraktor, termasuk risiko denda.', materi: 'kontrak' },
      { label: 'Eskalasi ke Project Manager', requires: { notRole: 'pm' },
        effect: () => ({ cost: 800, contract: 900, deadline: 2, owner: -3, morale: -3, mods: [{ acts: ['S7', 'S8'], factor: 0.85, weeks: 3 }] }),
        feedback: 'Keputusan kontrak memang wewenang PM. PM menyetujui dengan addendum.', materi: 'kontrak' },
      { label: 'Tolak permintaan owner', effect: () => ({ owner: -20 }),
        feedback: 'Lingkup terlindungi, tetapi owner kecewa. Change order sebaiknya dinegosiasikan.', materi: 'kontrak' },
    ],
  },
  {
    id: 'sw_kecelakaan', title: 'Pekerja tercebur ke laut dari ponton', from: 'HSE Officer', to: ['pelaksana', 'pm'],
    when: (s) => s.fatigue >= (hasRisk(s, 'r_k3') ? 5 : 3) && !s.flags.kecelakaan,
    text: () => 'Setelah beberapa minggu lembur, seorang pekerja tergelincir dari ponton dan tercebur ke laut. Ia diselamatkan rekannya dan dirawat di rumah sakit.',
    options: [
      { label: 'Stop work, investigasi, atur ulang shift', effect: () => ({ cost: 50, incidents: 1, fatigue: -4, morale: 5, flags: { kecelakaan: true }, mods: [{ acts: 'all', factor: 0.5, weeks: 1 }] }),
        feedback: 'Langkah K3 yang benar. Progres hilang setengah minggu, tetapi akar masalah (kelelahan) ditangani.', materi: 'k3' },
      { label: 'Lanjutkan dengan safety briefing', effect: () => ({ cost: 50, incidents: 1, morale: -10, flags: { kecelakaan: true } }),
        feedback: 'Jadwal aman, tetapi akar masalah tidak ditangani dan risiko kecelakaan tetap tinggi.', materi: 'k3' },
    ],
  },
  {
    id: 'sw_termin', title: 'Pembayaran termin 3 terlambat', from: 'Bagian keuangan', to: ['pm'],
    week: [18, 21], when: () => true,
    text: () => 'Pencairan termin 3 sebesar Rp7,8 miliar tertunda karena revisi DIPA. Kas proyek hanya cukup 2 minggu.',
    options: [
      { label: 'Cairkan fasilitas kredit modal kerja', requires: { risk: 'r_kas' }, effect: () => ({ cost: 50 }),
        feedback: 'Fasilitas kredit yang disiapkan sejak awal menutup kekurangan kas dengan bunga kecil.', materi: 'kas' },
      { label: 'Pinjaman jangka pendek mendadak', effect: () => ({ cost: 190 }),
        feedback: 'Proyek tetap jalan, tetapi bunga pinjaman mendadak tinggi.', materi: 'kas' },
      { label: 'Perlambat pekerjaan sampai termin cair', effect: () => ({ mods: [{ acts: 'all', factor: 0.6, weeks: 2 }], morale: -5 }),
        feedback: 'Kas aman, tetapi progres turun dan risiko denda naik.', materi: 'kas' },
    ],
  },
  {
    id: 'sw_uji', title: 'Pompa trip saat uji operasi pasang tertinggi', from: 'Tim commissioning', to: ['pm', 'pelaksana'],
    when: (s) => active(s, 'S9') && !s.flags.uji,
    text: (s) => 'Saat uji di pasang tertinggi, dua dari empat pompa trip karena panel kepanasan. Air dari kali di belakang tanggul mulai naik.' + (s.quality < 70 ? ' Pengawas mengaitkannya dengan catatan mutu sebelumnya.' : ''),
    options: [
      { label: 'Perbaiki ventilasi panel dan uji ulang', effect: (s) => ({ cost: 40, flags: { uji: true }, mods: [{ acts: ['S9'], factor: s.quality < 70 ? 0.4 : 0.75, weeks: 1 }] }),
        feedback: 'Langkah teknis yang benar. Bila mutu pekerjaan baik, uji ulang biasanya langsung lulus.', materi: 'mutu' },
      { label: 'Tambah pompa cadangan dan genset', effect: () => ({ cost: 280, quality: 8, owner: 5, flags: { uji: true }, mods: [{ acts: ['S9'], factor: 0.6, weeks: 1 }] }),
        feedback: 'Kapasitas pasti cukup, tetapi mahal dan mungkin berlebihan tanpa analisis.', materi: 'mutu' },
      { label: 'Serahkan dulu, perbaiki di masa pemeliharaan', effect: () => ({ owner: -20, quality: -10, flags: { uji: true } }),
        feedback: 'Owner tidak mau menerima stasiun pompa penahan banjir yang belum lulus uji. Kepercayaannya turun.', materi: 'kontrak' },
    ],
  },
];
