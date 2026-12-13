// Data skenario "Bendungan Irigasi". Semua angka biaya dalam juta rupiah (Rp jt), waktu dalam minggu.
// Konsepnya sama dengan skenario gedung dan jalan: paket pekerjaan berurutan, stok pengaman material,
// risk register, hambatan lean, dan clash yang hanya terlihat lewat koordinasi model BIM.
// Skala dipadatkan agar bisa dimainkan: bendungan urugan kecil dengan inti tanah lempung.

const scenario = {
  id: 'bendungan-irigasi', key: 'bendungan',
  short: 'Bendungan irigasi',
  tagline: 'Bendungan urugan inti tanah setinggi 24 m dengan pelimpah beton dan bangunan pengambilan untuk irigasi.',
  title: 'Bendungan Irigasi',
  location: 'Kuningan, Jawa Barat',
  owner: 'Balai Besar Wilayah Sungai',
  contract: 45900, // nilai kontrak Rp45,9 miliar
  deadline: 30, // minggu
  penaltyPerWeek: 321, // 1 permil per hari x 7 hari
  brief: [
    'Bendungan urugan inti tanah setinggi 24 m dan panjang puncak 210 m, dengan pelimpah beton, terowongan pengelak, dan bangunan pengambilan irigasi.',
    'Nilai kontrak Rp45,9 miliar, durasi 30 minggu. Denda keterlambatan 1 permil nilai kontrak per hari.',
    'Biaya langsung rencana awal sekitar Rp42,8 miliar. Sisanya untuk stok pengaman, kontingensi, BIM, dan keuntungan.',
    'Jalur kritis: pengelak sungai, pondasi dan grouting, timbunan tubuh bendungan, lalu penutupan pengelak dan pengisian awal. Pelimpah dan pintu air dikerjakan paralel.',
  ],
};

const activities = [
  { id: 'D1', name: 'Mobilisasi, jalan kerja, dan cofferdam', dur: 3, cost: 1800, deps: [] },
  { id: 'D2', name: 'Terowongan pengelak sungai', dur: 5, cost: 5400, deps: ['D1'] },
  { id: 'D3', name: 'Galian pondasi dan grouting tirai', dur: 5, cost: 6200, deps: ['D2'] },
  { id: 'D4', name: 'Timbunan inti, filter, dan batu', dur: 7, cost: 11000, deps: ['D3'] },
  { id: 'D5', name: 'Pelimpah (spillway) beton', dur: 6, cost: 7000, deps: ['D1'] },
  { id: 'D6', name: 'Bangunan pengambilan dan pintu air', dur: 4, cost: 4200, deps: ['D5'] },
  { id: 'D7', name: 'Puncak, rip-rap, dan instrumentasi', dur: 3, cost: 3600, deps: ['D4'] },
  { id: 'D8', name: 'Penutupan pengelak dan pengisian awal', dur: 3, cost: 2200, deps: ['D6', 'D7'] },
  { id: 'D9', name: 'Uji pintu, sertifikasi keamanan, serah terima', dur: 2, cost: 1400, deps: ['D8'] },
];

const materials = [
  { id: 'timbunan', name: 'Material timbunan (lempung inti, filter, batu)', usedBy: ['D4', 'D7'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 90, cover: 1 }, tinggi: { cost: 200, cover: 2 } } },
  { id: 'semen', name: 'Semen grouting dan beton', usedBy: ['D3', 'D5'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 60, cover: 1 }, tinggi: { cost: 140, cover: 2 } } },
  { id: 'pintu', name: 'Pintu air dan peralatan hidromekanikal', usedBy: ['D6'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 70, cover: 1 }, tinggi: { cost: 160, cover: 2 } } },
];

const risks = [
  { id: 'r_banjir', name: 'Banjir melimpasi cofferdam', response: 'Cofferdam dengan tinggi jagaan cukup dan rencana tanggap banjir' },
  { id: 'r_geologi', name: 'Kondisi geologi pondasi lebih buruk', response: 'Penyelidikan geoteknik tambahan dan volume grouting cadangan' },
  { id: 'r_borrow', name: 'Material borrow area tidak memenuhi syarat', response: 'Borrow area cadangan yang sudah diuji' },
  { id: 'r_pintu', name: 'Keterlambatan pintu air dari pabrik', response: 'Kontrak pabrikan dengan jadwal uji pabrik (FAT) yang ketat' },
  { id: 'r_k3', name: 'Kecelakaan alat berat dan galian', response: 'Rencana K3 galian dan pemisahan jalur alat berat' },
  { id: 'r_sosial', name: 'Keluhan petani hilir soal air irigasi', response: 'Sosialisasi dan jadwal pengaliran air untuk petani' },
  { id: 'r_kas', name: 'Pembayaran termin terlambat', response: 'Fasilitas kredit modal kerja' },
  { id: 'r_cuaca', name: 'Hujan deras dan timbunan basah', response: 'Penutup terpal, drainase timbunan, dan jadwal musim hujan' },
];

const defaultPlan = {
  modes: Object.fromEntries(activities.map((a) => [a.id, 'normal'])),
  buffers: { timbunan: 'sedang', semen: 'sedang', pintu: 'sedang' },
  risks: [],
  contingencyPct: 5,
  bim: 'tanpa',
};

const constraints = {
  D1: [{ type: 'izin', name: 'Izin pelaksanaan konstruksi bendungan dari Komisi Keamanan Bendungan' }, { type: 'alat', name: 'Excavator, dump truck, dan pompa dimobilisasi' }],
  D2: [{ type: 'gambar', name: 'Gambar terowongan pengelak dan penyangga disetujui' }, { type: 'alat', name: 'Alat bor dan peledakan terkendali siap' }],
  D3: [{ type: 'inspeksi', name: 'Pemetaan geologi galian pondasi disetujui konsultan' }, { type: 'material', name: 'Semen grouting dan mesin grout tersedia' }],
  D4: [{ type: 'inspeksi', name: 'Uji timbunan percobaan (trial embankment) lulus' }, { type: 'area', name: 'Borrow area dan jalan angkut siap dipakai' }],
  D5: [{ type: 'gambar', name: 'Uji model hidrolik pelimpah disetujui' }, { type: 'material', name: 'Bekisting dan besi pelimpah tiba' }],
  D6: [{ type: 'material', name: 'Pintu air lolos uji pabrik (FAT) dan dikirim' }, { type: 'gambar', name: 'Shop drawing bangunan pengambilan disetujui' }],
  D7: [{ type: 'material', name: 'Piezometer dan patok geser tersedia' }, { type: 'inspeksi', name: 'Elevasi puncak timbunan diukur dan diterima' }],
  D8: [{ type: 'izin', name: 'Izin pengisian awal waduk dari Komisi Keamanan Bendungan' }, { type: 'area', name: 'Warga di area genangan sudah direlokasi' }],
  D9: [{ type: 'inspeksi', name: 'Jadwal uji fungsi pintu disepakati' }, { type: 'gambar', name: 'Rencana tindak darurat dan manual O&P siap' }],
};

/** Clash yang hanya terlihat lewat koordinasi model BIM. Tanpa BIM, clash baru ketahuan di lapangan saat pekerjaan berjalan. */
const clashes = [
  { act: 'D3', name: 'Lubang grouting menembus jalur terowongan pengelak', pos: [-34, 2, 0] },
  { act: 'D5', name: 'Ambang pelimpah tidak cocok dengan elevasi puncak timbunan', pos: [45, 13, 2] },
  { act: 'D6', name: 'Pipa pesat intake menabrak galeri inspeksi', pos: [-24, 1, -10] },
  { act: 'D7', name: 'Jalur kabel instrumentasi menabrak lapisan filter', pos: [0, 10, 6] },
];

export const BENDUNGAN = { scenario, activities, materials, risks, defaultPlan, constraints, clashes };
