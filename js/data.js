// Data skenario "Gedung Kantor 4 Lantai". Semua angka biaya dalam juta rupiah (Rp jt), waktu dalam minggu.
// Angka ini usulan awal untuk prototipe dan akan diseimbangkan setelah uji main.

export const SCENARIO = {
  id: 'gedung-kantor-4-lantai',
  title: 'Gedung Kantor 4 Lantai',
  location: 'Bekasi, Jawa Barat',
  owner: 'PT Sentosa Properti',
  contract: 12000, // nilai kontrak Rp12 miliar
  deadline: 24, // minggu
  penaltyPerWeek: 84, // denda keterlambatan 1 permil per hari x 7 hari
  brief: [
    'Gedung kantor 4 lantai struktur beton bertulang, luas sekitar 2.400 m2.',
    'Nilai kontrak Rp12 miliar, durasi 24 minggu. Denda keterlambatan 1 permil nilai kontrak per hari.',
    'Biaya langsung rencana awal sekitar Rp11,2 miliar. Sisanya dipakai untuk stok pengaman, kontingensi, dan keuntungan.',
    'Owner ingin gedung dipakai tepat waktu untuk kantor cabang baru.',
  ],
};

export const ROLES = {
  pm: {
    id: 'pm', name: 'Project Manager',
    desc: 'Bertanggung jawab atas biaya, mutu, dan waktu, serta hubungan dengan owner. Menyusun seluruh rencana.',
    plans: ['jadwal', 'material', 'risiko', 'kontingensi'],
    weights: { waktu: 25, biaya: 25, mutu: 15, k3: 15, logistik: 5, stakeholder: 15 },
  },
  pelaksana: {
    id: 'pelaksana', name: 'Pelaksana (Site Manager)',
    desc: 'Menjalankan pekerjaan harian sesuai jadwal: urutan kerja, regu, lembur, dan produktivitas lapangan.',
    plans: ['jadwal', 'risiko'],
    weights: { waktu: 30, biaya: 15, mutu: 20, k3: 20, logistik: 5, stakeholder: 10 },
  },
  gudang: {
    id: 'gudang', name: 'Manajer Gudang (Logistik)',
    desc: 'Mengatur pemesanan, stok, penyimpanan, dan distribusi material agar pekerjaan tidak berhenti.',
    plans: ['material', 'risiko'],
    weights: { waktu: 15, biaya: 20, mutu: 10, k3: 10, logistik: 35, stakeholder: 10 },
  },
};

// Aktivitas jadwal induk. dur dan cost = mode "normal". deps = pendahulu (Finish to Start).
export const ACTIVITIES = [
  { id: 'A1', name: 'Persiapan dan pondasi', dur: 4, cost: 1500, deps: [] },
  { id: 'A2', name: 'Struktur lantai 1 dan 2', dur: 4, cost: 2400, deps: ['A1'] },
  { id: 'A3', name: 'Struktur lantai 3 dan 4', dur: 4, cost: 2400, deps: ['A2'] },
  { id: 'A4', name: 'Struktur atap', dur: 2, cost: 800, deps: ['A3'] },
  { id: 'A5', name: 'Dinding dan plester', dur: 4, cost: 1300, deps: ['A4'] },
  { id: 'A6', name: 'Mekanikal, elektrikal, plambing', dur: 4, cost: 1500, deps: ['A4'] },
  { id: 'A7', name: 'Finishing', dur: 3, cost: 1100, deps: ['A5', 'A6'] },
  { id: 'A8', name: 'Testing dan serah terima', dur: 1, cost: 200, deps: ['A7'] },
];

export const MODES = {
  hemat: { label: 'Hemat (regu sedikit)', durF: 1.25, costF: 0.95 },
  normal: { label: 'Normal', durF: 1, costF: 1 },
  cepat: { label: 'Dipercepat (regu tambahan)', durF: 0.75, costF: 1.08 },
};

// Stok pengaman material: biaya simpan (Rp jt) dan berapa minggu kekurangan yang bisa ditutup.
export const MATERIALS = [
  { id: 'besi', name: 'Besi beton (D10 sampai D19)', usedBy: ['A2', 'A3'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 40, cover: 1 }, tinggi: { cost: 90, cover: 2 } } },
  { id: 'semen', name: 'Semen dan agregat', usedBy: ['A1', 'A2', 'A3', 'A4', 'A5'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 15, cover: 1 }, tinggi: { cost: 35, cover: 2 } } },
  { id: 'finishing', name: 'Keramik dan material finishing', usedBy: ['A7'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 20, cover: 1 }, tinggi: { cost: 45, cover: 2 } } },
];

// Risk register: pemain memilih maksimal 4. Risiko yang direncanakan membuka opsi yang lebih murah saat kejadian muncul.
export const RISKS = [
  { id: 'r_besi', name: 'Keterlambatan pasokan besi', response: 'Kontrak pemasok cadangan' },
  { id: 'r_tanah', name: 'Kondisi tanah berbeda dari data', response: 'Soil test tambahan sebelum pondasi' },
  { id: 'r_cuaca', name: 'Hujan deras di puncak musim hujan', response: 'Sediakan tenda dan terpal cor' },
  { id: 'r_k3', name: 'Kecelakaan kerja di ketinggian', response: 'Inspeksi perancah harian dan safety talk' },
  { id: 'r_bim', name: 'Clash antara MEP dan struktur', response: 'Koordinasi model BIM sebelum pemasangan' },
  { id: 'r_tenaga', name: 'Kekurangan tenaga kerja', response: 'Daftar subkon cadangan' },
  { id: 'r_kas', name: 'Pembayaran termin terlambat', response: 'Fasilitas kredit modal kerja' },
  { id: 'r_gempa', name: 'Gempa bumi besar', response: 'Asuransi CAR' },
];
export const MAX_RISKS = 4;

export const DEFAULT_PLAN = {
  modes: { A1: 'normal', A2: 'normal', A3: 'normal', A4: 'normal', A5: 'normal', A6: 'normal', A7: 'normal', A8: 'normal' },
  buffers: { besi: 'sedang', semen: 'sedang', finishing: 'sedang' },
  risks: [],
  contingencyPct: 5,
};

const B = 'https://octonaut.id/belajar/';
export const MATERI = {
  jadwal: { name: 'Jadwal proyek dan jalur kritis', url: B + 'jadwal-proyek-dan-jalur-kritis/' },
  evm: { name: 'Kurva S, progres, dan earned value', url: B + 'kurva-s-dan-progres-proyek/' },
  risiko: { name: 'Risiko dan peluang proyek', url: B + 'risiko-dan-peluang-proyek/' },
  material: { name: 'Sumber daya proyek: tenaga, alat, material', url: B + 'sumber-daya-proyek/' },
  k3: { name: 'Keselamatan konstruksi (SMKK)', url: B + 'keselamatan-konstruksi-smkk/' },
  mutu: { name: 'Mutu proyek konstruksi', url: B + 'mutu-proyek-konstruksi/' },
  kontrak: { name: 'Manajemen kontrak dan change order', url: B + 'manajemen-kontrak-konstruksi/' },
  sdm: { name: 'Sumber daya manusia proyek', url: B + 'sumber-daya-proyek/' },
  bim: { name: 'Clash detection dan BCF', url: B + 'clash-detection-dan-bcf/' },
  kas: { name: 'Keuangan proyek dan arus kas', url: B + 'keuangan-proyek-dan-arus-kas/' },
};
export const MATERI_HUB = 'https://octonaut.id/project-manajemen/';
