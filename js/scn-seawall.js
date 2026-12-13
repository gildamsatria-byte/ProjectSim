// Data skenario "Tanggul Laut Teluk Jakarta" (giant sea wall). Semua angka biaya dalam juta rupiah (Rp jt), waktu dalam minggu.
// Konsepnya sama dengan skenario lain: paket pekerjaan berurutan, stok pengaman material, risk register,
// hambatan lean, dan clash yang hanya terlihat lewat koordinasi model BIM.
// Skala dipadatkan agar bisa dimainkan: satu segmen tanggul pantai 1,2 km dengan stasiun pompa dan pintu air muara.

const scenario = {
  id: 'tanggul-laut-teluk-jakarta', key: 'seawall',
  short: 'Giant sea wall',
  tagline: 'Segmen tanggul laut 1,2 km di Teluk Jakarta: perbaikan tanah lunak, dinding beton di atas tiang, revetment batu, dan stasiun pompa.',
  title: 'Tanggul Laut Teluk Jakarta',
  location: 'Teluk Jakarta, DKI Jakarta',
  owner: 'Kementerian PUPR (program pengamanan pantai)',
  contract: 51900, // nilai kontrak Rp51,9 miliar
  deadline: 31, // minggu
  penaltyPerWeek: 363, // 1 permil per hari x 7 hari
  brief: [
    'Segmen tanggul laut 1,2 km: perbaikan tanah dasar laut, tiang pancang dan sheet pile, dinding beton, revetment batu di sisi laut, serta stasiun pompa dan pintu air muara.',
    'Nilai kontrak Rp51,9 miliar, durasi 31 minggu. Denda keterlambatan 1 permil nilai kontrak per hari.',
    'Biaya langsung rencana awal sekitar Rp48,4 miliar. Sisanya untuk stok pengaman, kontingensi, BIM, dan keuntungan.',
    'Jalur kritis: perbaikan tanah lunak, tiang pancang, dinding tanggul, timbunan belakang, lalu uji operasi. Stasiun pompa dan revetment dikerjakan paralel. Pekerjaan di laut bergantung pada cuaca dan pasang surut.',
  ],
};

const activities = [
  { id: 'S1', name: 'Mobilisasi, dermaga kerja, dan survei batimetri', dur: 3, cost: 2000, deps: [] },
  { id: 'S2', name: 'Perbaikan tanah lunak (PVD dan preloading)', dur: 7, cost: 7800, deps: ['S1'] },
  { id: 'S3', name: 'Tiang pancang dan sheet pile', dur: 5, cost: 8600, deps: ['S2'] },
  { id: 'S4', name: 'Pile cap dan dinding tanggul beton', dur: 6, cost: 10200, deps: ['S3'] },
  { id: 'S5', name: 'Revetment batu dan armor sisi laut', dur: 5, cost: 7400, deps: ['S2'] },
  { id: 'S6', name: 'Stasiun pompa dan pintu air muara', dur: 5, cost: 5600, deps: ['S1'] },
  { id: 'S7', name: 'Timbunan belakang dan jalan inspeksi', dur: 3, cost: 3000, deps: ['S4', 'S5'] },
  { id: 'S8', name: 'Pemasangan pompa, pintu, dan panel kendali', dur: 3, cost: 2400, deps: ['S6', 'S7'] },
  { id: 'S9', name: 'Uji operasi saat rob, serah terima', dur: 2, cost: 1400, deps: ['S8'] },
];

const materials = [
  { id: 'tiang', name: 'Tiang pancang beton dan sheet pile', usedBy: ['S3'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 120, cover: 1 }, tinggi: { cost: 260, cover: 2 } } },
  { id: 'armor', name: 'Batu armor dan geotekstil', usedBy: ['S5', 'S7'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 80, cover: 1 }, tinggi: { cost: 180, cover: 2 } } },
  { id: 'beton', name: 'Beton tahan air laut dan besi', usedBy: ['S4', 'S6'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 70, cover: 1 }, tinggi: { cost: 160, cover: 2 } } },
];

const risks = [
  { id: 'r_gelombang', name: 'Gelombang tinggi dan angin barat', response: 'Jendela cuaca laut, tempat berlindung tongkang, dan kapal tunda siaga' },
  { id: 'r_tanah', name: 'Penurunan tanah lunak lebih besar dari desain', response: 'Instrumentasi settlement dan preloading tambahan' },
  { id: 'r_tiang', name: 'Keterlambatan tiang pancang dari pabrik', response: 'Kontrak pabrik dengan stok di dermaga kerja' },
  { id: 'r_nelayan', name: 'Keberatan nelayan atas alur kapal', response: 'Alur kapal nelayan dan kompensasi yang disepakati sejak awal' },
  { id: 'r_lingkungan', name: 'Kekeruhan laut melebihi baku mutu', response: 'Silt curtain dan pemantauan kualitas air' },
  { id: 'r_k3', name: 'Kecelakaan kerja di atas air', response: 'Rencana K3 kerja di air, pelampung, dan kapal penyelamat' },
  { id: 'r_rob', name: 'Banjir rob merendam area kerja', response: 'Tanggul sementara dan pompa portabel' },
  { id: 'r_kas', name: 'Pembayaran termin terlambat', response: 'Fasilitas kredit modal kerja' },
];

const defaultPlan = {
  modes: Object.fromEntries(activities.map((a) => [a.id, 'normal'])),
  buffers: { tiang: 'sedang', armor: 'sedang', beton: 'sedang' },
  risks: [],
  contingencyPct: 5,
  bim: 'tanpa',
};

const constraints = {
  S1: [{ type: 'izin', name: 'Izin pemanfaatan ruang laut (KKPRL) dan AMDAL terbit' }, { type: 'alat', name: 'Tongkang, kapal tunda, dan alat survei batimetri siap' }],
  S2: [{ type: 'material', name: 'PVD dan pasir preloading tersedia di dermaga' }, { type: 'gambar', name: 'Desain perbaikan tanah dari hasil sondir disetujui' }],
  S3: [{ type: 'alat', name: 'Ponton dan alat pancang hidrolik di lokasi' }, { type: 'inspeksi', name: 'Data settlement menunjukkan konsolidasi cukup' }],
  S4: [{ type: 'gambar', name: 'Shop drawing pile cap dan dinding disetujui' }, { type: 'material', name: 'Beton tahan sulfat dan bekisting tiba' }],
  S5: [{ type: 'material', name: 'Batu armor lolos uji berat dan kekerasan' }, { type: 'izin', name: 'Izin lingkungan untuk pemasangan silt curtain' }],
  S6: [{ type: 'gambar', name: 'Desain hidrolik stasiun pompa disetujui' }, { type: 'area', name: 'Lahan stasiun pompa dibebaskan dari bangunan liar' }],
  S7: [{ type: 'material', name: 'Material timbunan dan geotekstil tiba' }, { type: 'inspeksi', name: 'Dinding tanggul lolos inspeksi elevasi' }],
  S8: [{ type: 'material', name: 'Pompa dan pintu lolos uji pabrik' }, { type: 'alat', name: 'Sambungan listrik PLN tegangan menengah siap' }],
  S9: [{ type: 'inspeksi', name: 'Jadwal uji saat pasang tertinggi disepakati' }, { type: 'gambar', name: 'Manual operasi dan pemeliharaan siap' }],
};

/** Clash yang hanya terlihat lewat koordinasi model BIM. Tanpa BIM, clash baru ketahuan di lapangan saat pekerjaan berjalan. */
const clashes = [
  { act: 'S3', name: 'Jalur sheet pile memotong pipa gas bawah laut', pos: [18, 0, -3] },
  { act: 'S4', name: 'Pile cap menabrak kabel listrik bawah laut', pos: [-20, 2, 0] },
  { act: 'S6', name: 'Pipa outlet pompa menembus dinding tanggul tanpa sambungan', pos: [-40, 3, -1] },
  { act: 'S8', name: 'Elevasi ambang pintu air tidak cocok dengan dinding', pos: [-40, 5, 0] },
];

export const SEAWALL = { scenario, activities, materials, risks, defaultPlan, constraints, clashes };
