// Data skenario "Jalan Akses dan Jalan Layang". Semua angka biaya dalam juta rupiah (Rp jt), waktu dalam minggu.
// Konsepnya sama dengan skenario gedung: paket pekerjaan berurutan, stok pengaman material, risk register, dan hambatan lean.

const scenario = {
  id: 'jalan-akses-dan-jalan-layang', key: 'jalan',
  short: 'Jalan dan jembatan layang',
  tagline: 'Jalan akses 800 m disambung jembatan layang 360 m di atas persimpangan yang tetap dilalui kendaraan.',
  title: 'Jalan Akses dan Jalan Layang',
  location: 'Karawang, Jawa Barat',
  owner: 'Dinas PUPR Provinsi',
  contract: 35400, // nilai kontrak Rp35,4 miliar
  deadline: 27, // minggu
  penaltyPerWeek: 248, // 1 permil per hari x 7 hari
  brief: [
    'Jalan akses perkerasan aspal 800 m, lalu jembatan layang 360 m (5 bentang, girder beton pracetak) di atas persimpangan yang tetap dilalui kendaraan.',
    'Nilai kontrak Rp35,4 miliar, durasi 27 minggu. Denda keterlambatan 1 permil nilai kontrak per hari.',
    'Biaya langsung rencana awal sekitar Rp33 miliar. Sisanya untuk stok pengaman, kontingensi, BIM, dan keuntungan.',
    'Jalur kritis ada di jembatan layang: bored pile, pier, erection girder, lalu pelat lantai dan oprit. Jalan akses dikerjakan paralel.',
  ],
};

const activities = [
  { id: 'R1', name: 'Mobilisasi, survei, dan pembersihan lahan', dur: 3, cost: 1200, deps: [] },
  { id: 'R2', name: 'Pondasi bored pile jembatan', dur: 5, cost: 5200, deps: ['R1'] },
  { id: 'R3', name: 'Pier dan pierhead', dur: 5, cost: 4800, deps: ['R2'] },
  { id: 'R4', name: 'Erection girder pracetak', dur: 3, cost: 5600, deps: ['R3'] },
  { id: 'R5', name: 'Pelat lantai jembatan dan oprit', dur: 4, cost: 4200, deps: ['R4'] },
  { id: 'R6', name: 'Tanah dasar dan drainase jalan', dur: 5, cost: 3600, deps: ['R1'] },
  { id: 'R7', name: 'Lapis pondasi agregat jalan', dur: 4, cost: 3000, deps: ['R6'] },
  { id: 'R8', name: 'Pengaspalan dan expansion joint', dur: 3, cost: 4000, deps: ['R5', 'R7'] },
  { id: 'R9', name: 'Marka, PJU, uji beban, serah terima', dur: 2, cost: 1400, deps: ['R8'] },
];

const materials = [
  { id: 'girder', name: 'Girder beton pracetak (PCI)', usedBy: ['R4'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 110, cover: 1 }, tinggi: { cost: 240, cover: 2 } } },
  { id: 'beton', name: 'Beton ready-mix dan besi', usedBy: ['R2', 'R3', 'R5'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 60, cover: 1 }, tinggi: { cost: 140, cover: 2 } } },
  { id: 'aspal', name: 'Aspal hotmix dan agregat', usedBy: ['R7', 'R8'], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: 50, cover: 1 }, tinggi: { cost: 115, cover: 2 } } },
];

const risks = [
  { id: 'r_lahan', name: 'Sisa lahan belum bebas', response: 'Tim percepatan bersama Pemda dan BPN' },
  { id: 'r_utilitas', name: 'Utilitas bawah tanah tak terpetakan', response: 'Survei georadar dan koordinasi PLN, PDAM, Telkom' },
  { id: 'r_girder', name: 'Keterlambatan girder pracetak', response: 'Slot produksi cadangan di pabrik girder' },
  { id: 'r_cuaca', name: 'Hujan deras dan genangan', response: 'Pompa, terpal, dan drainase sementara' },
  { id: 'r_k3', name: 'Kecelakaan saat pengangkatan girder', response: 'Lifting plan dan inspeksi crane harian' },
  { id: 'r_lalin', name: 'Gangguan lalu lintas dan keluhan warga', response: 'Manajemen lalu lintas dan sosialisasi warga' },
  { id: 'r_kas', name: 'Pembayaran termin terlambat', response: 'Fasilitas kredit modal kerja' },
  { id: 'r_aspal', name: 'Mutu dan suhu hotmix tidak memenuhi', response: 'Kontrak AMP cadangan dekat lokasi' },
];

const defaultPlan = {
  modes: Object.fromEntries(activities.map((a) => [a.id, 'normal'])),
  buffers: { girder: 'sedang', beton: 'sedang', aspal: 'sedang' },
  risks: [],
  contingencyPct: 5,
  bim: 'tanpa',
};

const constraints = {
  R1: [{ type: 'izin', name: 'Izin pemanfaatan ruang milik jalan (Rumija) terbit' }, { type: 'alat', name: 'Mobilisasi alat survei dan land clearing' }],
  R2: [{ type: 'alat', name: 'Mesin bor dan crane servis siap di lokasi' }, { type: 'gambar', name: 'Data penyelidikan tanah tiap titik pier disetujui' }],
  R3: [{ type: 'material', name: 'Bekisting baja pier dan pierhead tersedia' }, { type: 'inspeksi', name: 'Hasil uji PDA bored pile diterima konsultan' }],
  R4: [{ type: 'izin', name: 'Izin penutupan lalu lintas malam untuk erection' }, { type: 'alat', name: 'Crawler crane 250 ton dan lifting plan disetujui' }],
  R5: [{ type: 'gambar', name: 'Shop drawing pelat lantai dan diafragma disetujui' }, { type: 'material', name: 'Bearing pad dan besi pelat lantai tiba' }],
  R6: [{ type: 'area', name: 'Pengalihan lalu lintas jalan eksisting terpasang' }, { type: 'inspeksi', name: 'Uji CBR tanah dasar memenuhi spesifikasi' }],
  R7: [{ type: 'material', name: 'Agregat kelas A lolos uji gradasi' }, { type: 'alat', name: 'Vibro roller dan motor grader dimobilisasi' }],
  R8: [{ type: 'material', name: 'Job mix formula hotmix disetujui' }, { type: 'alat', name: 'Asphalt finisher dan AMP dijadwalkan' }],
  R9: [{ type: 'inspeksi', name: 'Jadwal uji beban jembatan disepakati' }, { type: 'izin', name: 'Dokumen laik fungsi jalan dan as-built siap' }],
};

/** Clash yang hanya terlihat lewat koordinasi model BIM. Tanpa BIM, clash baru ketahuan di lapangan saat pekerjaan berjalan. */
const clashes = [
  { act: 'R2', name: 'Titik bored pile P3 menabrak pipa PDAM 600 mm', pos: [14, 0, 2] },
  { act: 'R5', name: 'Kabel PLN 20 kV melintang di bawah oprit timur', pos: [40, 1, 0] },
  { act: 'R6', name: 'Saluran drainase menabrak pile cap abutment barat', pos: [-4, 0, 4] },
  { act: 'R8', name: 'Elevasi expansion joint tidak cocok dengan girder', pos: [22, 8.6, 0] },
];

export const JALAN = { scenario, activities, materials, risks, defaultPlan, constraints, clashes };
