import { JALAN } from './scn-jalan.js';
import { BENDUNGAN } from './scn-bendungan.js';
import { SEAWALL } from './scn-seawall.js';
import { TOWERS, TOWER_LEVELS } from './scn-tower.js';
import { BRIDGES, BRIDGE_LEVELS } from './scn-jembatan.js';
import { DAMS, DAM_LEVELS } from './scn-air.js';
import { ERECTIONS, ERECTION_LEVELS } from './scn-erection.js';
import { SITES, SITE_LEVELS } from './scn-site.js';

// Data skenario "Gedung Kantor 4 Lantai". Semua angka biaya dalam juta rupiah (Rp jt), waktu dalam minggu.
// Angka ini usulan awal untuk prototipe dan akan diseimbangkan setelah uji main.

const G_SCENARIO = {
  id: 'gedung-kantor-4-lantai', key: 'gedung',
  short: 'Gedung kantor',
  tagline: 'Struktur beton 4 lantai, MEP, dan finishing di tengah kota.',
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
    id: 'pm', name: 'Project Manager', short: 'Project Manager',
    desc: 'Bertanggung jawab atas biaya, mutu, dan waktu, serta hubungan dengan owner. Menyusun seluruh rencana.',
    plans: ['jadwal', 'material', 'risiko', 'kontingensi', 'bim', 'angkat'],
    weights: { waktu: 25, biaya: 25, mutu: 15, k3: 15, logistik: 5, stakeholder: 15 },
  },
  pelaksana: {
    id: 'pelaksana', name: 'Kepala Lapangan (Site Manager)', short: 'Site Manager',
    desc: 'Menjalankan pekerjaan harian sesuai jadwal: urutan kerja, regu, lembur, dan produktivitas lapangan.',
    plans: ['jadwal', 'risiko', 'bim', 'angkat'],
    weights: { waktu: 30, biaya: 15, mutu: 20, k3: 20, logistik: 5, stakeholder: 10 },
  },
  gudang: {
    id: 'gudang', name: 'Manajer Gudang (Logistik)', short: 'Logistik',
    desc: 'Mengatur pemesanan, stok, penyimpanan, dan distribusi material agar pekerjaan tidak berhenti.',
    plans: ['material', 'risiko', 'bim'],
    weights: { waktu: 15, biaya: 20, mutu: 10, k3: 10, logistik: 35, stakeholder: 10 },
  },
};

// Aktivitas jadwal induk. dur dan cost = mode "normal". deps = pendahulu (Finish to Start).
const G_ACTIVITIES = [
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
const G_MATERIALS = [
  { id: 'besi', name: 'Besi beton (D10 sampai D19)', usedBy: ['A2', 'A3'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 40, cover: 1 }, tinggi: { cost: 90, cover: 2 } } },
  { id: 'semen', name: 'Semen dan agregat', usedBy: ['A1', 'A2', 'A3', 'A4', 'A5'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 15, cover: 1 }, tinggi: { cost: 35, cover: 2 } } },
  { id: 'finishing', name: 'Keramik dan material finishing', usedBy: ['A7'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 20, cover: 1 }, tinggi: { cost: 45, cover: 2 } } },
];

// Risk register: pemain memilih maksimal 4. Risiko yang direncanakan membuka opsi yang lebih murah saat kejadian muncul.
const G_RISKS = [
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

const G_DEFAULT_PLAN = {
  modes: { A1: 'normal', A2: 'normal', A3: 'normal', A4: 'normal', A5: 'normal', A6: 'normal', A7: 'normal', A8: 'normal' },
  buffers: { besi: 'sedang', semen: 'sedang', finishing: 'sedang' },
  risks: [],
  contingencyPct: 5,
  bim: 'tanpa',
};

const B = 'https://octonaut.id/belajar/';
export const MATERI = {
  jadwal: { name: 'Jadwal proyek dan jalur kritis', url: B + 'jadwal-proyek-dan-jalur-kritis/' },
  evm: { name: 'Kurva S, progres, dan earned value', url: B + 'kurva-s-dan-progres-proyek/' },
  risiko: { name: 'Risiko dan peluang proyek', url: B + 'risiko-dan-peluang-proyek/' },
  material: { name: 'Sumber daya proyek: tenaga, alat, material', url: B + 'sumber-daya-proyek/' },
  k3: { name: 'Keselamatan konstruksi (SMKK)', url: B + 'keselamatan-konstruksi-smkk/' },
  angkat: { name: 'Keselamatan konstruksi (SMKK): pekerjaan angkat', url: B + 'keselamatan-konstruksi-smkk/' },
  tata: { name: 'Sumber daya proyek: site facility dan logistik lapangan', url: B + 'sumber-daya-proyek/' },
  mutu: { name: 'Mutu proyek konstruksi', url: B + 'mutu-proyek-konstruksi/' },
  kontrak: { name: 'Manajemen kontrak dan change order', url: B + 'manajemen-kontrak-konstruksi/' },
  sdm: { name: 'Sumber daya manusia proyek', url: B + 'sumber-daya-proyek/' },
  bim: { name: 'Clash detection dan BCF', url: B + 'clash-detection-dan-bcf/' },
  kas: { name: 'Keuangan proyek dan arus kas', url: B + 'keuangan-proyek-dan-arus-kas/' },
};
export const MATERI_HUB = 'https://octonaut.id/project-manajemen/';

/* ---------------- lean construction: Last Planner System ---------------- */

/** Jenis hambatan (constraint) yang harus dibereskan sebelum pekerjaan siap dikerjakan. */
export const CONSTRAINT_TYPES = {
  izin: 'Izin dan dokumen',
  alat: 'Peralatan',
  gambar: 'Gambar dan informasi desain',
  material: 'Material',
  tenaga: 'Tenaga kerja',
  inspeksi: 'Inspeksi dan persetujuan',
  area: 'Area kerja',
  clash: 'Clash desain (BIM)',
};

/** Hambatan tiap paket pekerjaan, muncul di look-ahead 3 minggu sebelum pekerjaan dimulai. */
const G_CONSTRAINTS = {
  A1: [{ type: 'izin', name: 'Izin kerja galian dan rencana K3 disetujui' }, { type: 'alat', name: 'Mobilisasi excavator dan alat pancang' }],
  A2: [{ type: 'gambar', name: 'Shop drawing pembesian lantai 1 dan 2 disetujui' }, { type: 'material', name: 'Besi dan bekisting siap di lokasi' }],
  A3: [{ type: 'alat', name: 'Jadwal tower crane dan concrete pump dikunci' }, { type: 'tenaga', name: 'Regu tukang besi tambahan dipastikan' }],
  A4: [{ type: 'gambar', name: 'RFI detail sambungan atap terjawab' }, { type: 'material', name: 'Rangka dan penutup atap dikirim' }],
  A5: [{ type: 'material', name: 'Bata ringan dan mortar dipesan' }, { type: 'inspeksi', name: 'Inspeksi struktur sebelum pasang dinding ditandatangani' }],
  A6: [{ type: 'gambar', name: 'Gambar MEP terkoordinasi, bebas clash' }, { type: 'tenaga', name: 'Subkontraktor MEP dimobilisasi' }],
  A7: [{ type: 'material', name: 'Sampel keramik dan cat disetujui owner' }, { type: 'area', name: 'Area finishing bebas dari pekerjaan MEP' }],
  A8: [{ type: 'inspeksi', name: 'Jadwal uji fungsi dan commissioning disepakati' }, { type: 'izin', name: 'Dokumen SLF dan as-built siap' }],
};

/** Clash desain gedung: hanya terlihat bila memakai koordinasi model BIM. */
const G_CLASHES = [
  { act: 'A2', name: 'Sleeve pipa air kotor belum ada di balok lantai 2', pos: [-4, 4.4, 0] },
  { act: 'A5', name: 'Bukaan shaft MEP bergeser dari gambar arsitektur', pos: [-9, 1.5, -3.5] },
  { act: 'A6', name: 'Ducting AC lantai 3 menabrak balok anak', pos: [6, 11.4, 0] },
  { act: 'A7', name: 'Plafon koridor menabrak jalur sprinkler', pos: [0, 15, 2] },
];

/** Tingkat pemakaian BIM. Biaya dalam persen biaya langsung. */
export const BIM_LEVELS = {
  tanpa: { label: 'Tanpa BIM (gambar 2D)', costPct: 0, desc: 'Tidak ada biaya. Clash desain baru ketahuan di lapangan dan harus dibongkar-pasang.' },
  koordinasi: { label: 'BIM 3D: koordinasi dan clash detection', costPct: 0.8, desc: 'Model terfederasi struktur, arsitektur, MEP, dan utilitas. Clash terlihat sejak awal dan bisa dibereskan sebelum pekerjaan dimulai.' },
  '4d5d': { label: 'BIM 4D/5D: + simulasi jadwal dan quantity take-off', costPct: 1.6, desc: 'Semua manfaat koordinasi, ditambah simulasi 4D (look-ahead 5 minggu, kapasitas make-ready +1) dan volume dari model (biaya langsung -1,5% karena sisa material berkurang).', lookahead: 2, capacity: 1, directF: 0.985 },
};

export const LEAN = {
  lookahead: 3, // minggu ke depan yang ditampilkan
  capacity: 2, // hambatan yang bisa dibereskan per minggu (make-ready)
  blockedF: 0.7, // produktivitas saat masih ada hambatan terbuka
  unplannedF: 0.75, // produktivitas pekerjaan yang tidak masuk rencana mingguan
  reactiveCost: 15, // Rp jt untuk membereskan hambatan secara mendadak
  doneRatio: 0.85, // komitmen dianggap tuntas bila progres >= 85 persen target minggu itu
};

/* ---------------- registri skenario ---------------- */

export const SCENARIOS = {
  gedung: { scenario: G_SCENARIO, activities: G_ACTIVITIES, materials: G_MATERIALS, risks: G_RISKS, defaultPlan: G_DEFAULT_PLAN, constraints: G_CONSTRAINTS, clashes: G_CLASHES },
  jalan: JALAN,
  bendungan: BENDUNGAN,
  seawall: SEAWALL,
  ...TOWERS,
  ...BRIDGES,
  ...DAMS,
  ...ERECTIONS,
  ...SITES,
};

/** Jalur Project Sim berdasarkan tipe proyek. Tiap jalur berisi skenario berurutan sebagai level. */
export const PATHS = [
  { id: 'gedung', name: 'Gedung Tinggi', desc: 'Dari gedung 4 lantai sampai menara 36 lantai dengan 4 basement metode top-down. Naik level dengan skor minimal 80.', scns: ['gedung', ...TOWER_LEVELS], next: null },
  { id: 'jalan', name: 'Jalan & Jembatan', desc: 'Dari jalan layang sederhana sampai jembatan cable-stayed bentang 450 m di atas laut. Naik level dengan skor minimal 80.', scns: ['jalan', ...BRIDGE_LEVELS], next: null },
  { id: 'air', name: 'Bendungan & Tanggul Air', desc: 'Dari bendungan irigasi dan tanggul laut sampai bendungan beton RCC 120 m dengan PLTA. Naik level dengan skor minimal 80.', scns: ['bendungan', 'seawall', ...DAM_LEVELS], next: null },
  { id: 'erection', name: 'Erection Girder', desc: 'Dari I-girder 22 t di jembatan desa sampai box girder full span 880 t dengan launching gantry dan jembatan balance cantilever 100 m. Hitung beban, kapasitas crane, tanah, angin, dan keseimbangan. Naik level dengan skor minimal 80.', scns: ERECTION_LEVELS, next: null },
  { id: 'site', name: 'Penataan Site Facility', desc: 'Dari sekolah 3 lantai sampai kantor kementerian di IKN. Geser gerbang, kantor, gudang, stockyard besi, mess, tangki BBM, cuci roda, batching plant, sampai dua tower crane di denah tapak, lalu tekan Periksa. Penilaian per kriteria seperti ArsitekSim: akses, genangan, jarak aman BBM, debu, urutan pekerjaan, dan jarak angkut material. Naik level dengan skor minimal 80.', scns: SITE_LEVELS, next: null },
];
export const pathOf = (key) => {
  const p = PATHS.find((x) => x.scns.includes(key)) || PATHS[0];
  return { path: p, level: p.scns.indexOf(key) + 1 };
};

// Binding hidup: modul lain selalu membaca skenario yang sedang aktif.
/** LIFT = data Rencana Angkat level aktif (null bila skenario tidak punya pekerjaan erection). SITE = data tapak jalur Penataan Site Facility. */
export let SCENARIO, ACTIVITIES, MATERIALS, RISKS, DEFAULT_PLAN, CONSTRAINTS, CLASHES, LIFT, SITE;

export function setScenario(key) {
  const sc = SCENARIOS[key] || SCENARIOS.gedung;
  SCENARIO = sc.scenario; ACTIVITIES = sc.activities; MATERIALS = sc.materials;
  RISKS = sc.risks; DEFAULT_PLAN = sc.defaultPlan; CONSTRAINTS = sc.constraints; CLASHES = sc.clashes || []; LIFT = sc.lift || null; SITE = sc.site || null;
  return SCENARIO;
}
setScenario('gedung');
