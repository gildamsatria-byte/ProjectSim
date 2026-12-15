// Jalur Jalan & Jembatan, Level 2 sampai 7. Level 1 adalah skenario "Jalan Akses dan Jalan Layang" (scn-jalan.js).
// Setiap level dibangkitkan dari parameter (tipe jembatan, durasi dan bobot paket) supaya jadwal, biaya, material,
// risiko, hambatan lean, dan clash BIM konsisten dan mudah diseimbangkan.
// Semua angka biaya dalam juta rupiah (Rp jt), waktu dalam minggu.
import { costed, forward, buffer, rpMiliar } from './scn-util.js';

const BASE = 35400; // nilai kontrak Level 1, acuan skala biaya

/**
 * type: girder | segmental | truss | elevated | cantilever | cable
 * water: menyeberangi sungai atau laut (pondasi di air), city: di atas lalu lintas kota.
 * view: ukuran model 3D (jumlah bentang, panjang bentang di model, tinggi lantai jembatan).
 */
const LEVELS = [
  {
    key: 'jembatan2', level: 2, type: 'girder', water: true,
    short: 'Jembatan girder 3 bentang', title: 'Jembatan Sungai Girder Beton 3 Bentang',
    location: 'Karawang, Jawa Barat', owner: 'Balai Besar Pelaksanaan Jalan Nasional',
    contract: 62000, slack: 2,
    focus: 'Pier pertama di tengah sungai: bored pile di dalam cofferdam, lalu erection girder PCI 40 m dengan launcher. Banjir musiman menentukan jendela kerja pondasi.',
    view: { spans: [40, 40, 40], deck: 11 },
    acts: [
      ['J1', 'Mobilisasi, survei, dan jalan kerja tepi sungai', 3, 4, []],
      ['J2', 'Cofferdam dan bored pile pier sungai', 6, 16, ['J1']],
      ['J3', 'Pier, pierhead, dan abutment', 6, 13, ['J2']],
      ['J4', 'Erection girder PCI 40 m dengan launcher', 4, 18, ['J3']],
      ['J6', 'Pelat lantai, diafragma, dan expansion joint', 4, 11, ['J4']],
      ['J7', 'Oprit dan tanah dasar jalan pendekat', 5, 10, ['J1']],
      ['J8', 'Lapis pondasi agregat dan dinding penahan oprit', 4, 9, ['J7']],
      ['J9', 'Pengaspalan dan perlengkapan jalan', 3, 9, ['J6', 'J8']],
      ['J10', 'Uji beban, marka, PJU, dan serah terima', 2, 3, ['J9']],
    ],
  },
  {
    key: 'jembatan3', level: 3, type: 'segmental', city: true,
    short: 'Flyover box segmental', title: 'Flyover Box Girder Segmental 1,2 km',
    location: 'Bekasi, Jawa Barat', owner: 'Dinas Bina Marga Provinsi',
    contract: 120000, slack: 2,
    focus: 'Box girder segmental pracetak dipasang span by span di atas jalan arteri yang tetap dilalui kendaraan. Casting yard dan izin penutupan lalu lintas malam menjadi pengendali jadwal.',
    view: { spans: [36, 36, 36, 36, 36, 36], deck: 13 },
    acts: [
      ['J1', 'Mobilisasi, manajemen lalu lintas, dan relokasi utilitas', 3, 5, []],
      ['J11', 'Casting yard dan produksi segmen box girder', 7, 12, ['J1']],
      ['J2', 'Bored pile 24 pier di median jalan', 7, 15, ['J1']],
      ['J3', 'Pier dan pierhead pracetak', 7, 12, ['J2']],
      ['J4', 'Erection segmen bentang 1 sampai 12 (span by span)', 5, 14, ['J3', 'J11']],
      ['J5', 'Erection segmen bentang 13 sampai 24 dan stressing', 5, 14, ['J4']],
      ['J6', 'Parapet, sambungan siar muai, dan drainase lantai', 4, 8, ['J5']],
      ['J7', 'Ramp naik turun dan jalan samping', 5, 8, ['J1']],
      ['J8', 'Lapis pondasi dan perkerasan ramp', 4, 6, ['J7']],
      ['J9', 'Pengaspalan, marka, dan rambu', 3, 7, ['J6', 'J8']],
      ['J10', 'Uji beban, laik fungsi, dan serah terima', 2, 3, ['J9']],
    ],
  },
  {
    key: 'jembatan4', level: 4, type: 'truss', water: true,
    short: 'Rangka baja 2 x 120 m', title: 'Jembatan Rangka Baja 2 x 120 m Sungai Besar',
    location: 'Pontianak, Kalimantan Barat', owner: 'Balai Pelaksanaan Jalan Nasional',
    contract: 175000, slack: 2,
    focus: 'Rangka baja difabrikasi dan digalvanis di pabrik, lalu dirakit dengan metode kantilever dari pier sungai. Lalu lintas kapal dan pasokan baja dari luar pulau menentukan jalur kritis.',
    view: { spans: [30, 60, 60, 30], deck: 14 },
    acts: [
      ['J1', 'Mobilisasi, jetty kerja, dan survei batimetri', 3, 5, []],
      ['J11', 'Fabrikasi, galvanis, dan pengiriman rangka baja', 12, 10, ['J1']],
      ['J2', 'Tiang pancang baja dan cofferdam pier sungai', 7, 15, ['J1']],
      ['J3', 'Pier sungai, abutment, dan fender', 7, 12, ['J2']],
      ['J4', 'Perakitan rangka bentang 1 (kantilever)', 6, 15, ['J3', 'J11']],
      ['J5', 'Perakitan rangka bentang 2 dan penyambungan', 6, 15, ['J4']],
      ['J6', 'Pelat lantai komposit dan expansion joint', 4, 9, ['J5']],
      ['J7', 'Jembatan pendekat dan oprit', 6, 9, ['J1']],
      ['J8', 'Lapis pondasi dan perkerasan pendekat', 4, 6, ['J7']],
      ['J9', 'Pengaspalan dan perlengkapan jalan', 3, 6, ['J6', 'J8']],
      ['J10', 'Uji beban, lampu navigasi, dan serah terima', 3, 3, ['J9']],
    ],
  },
  {
    key: 'jembatan5', level: 5, type: 'elevated', city: true,
    short: 'Tol layang 5 km', title: 'Jalan Tol Layang 5 km Full Span',
    location: 'Jakarta Timur', owner: 'PT Jalan Layang Nusantara (BUJT)',
    contract: 290000, slack: 1,
    focus: 'Box girder full span 40 m dicetak di casting yard dan dipasang dengan launching gantry di atas tol eksisting. Produksi harian girder, logistik malam, dan dua front kerja harus sinkron.',
    view: { spans: [24, 24, 24, 24, 24, 24, 24, 24, 24], deck: 15 },
    acts: [
      ['J1', 'Mobilisasi, rekayasa lalu lintas, dan relokasi utilitas', 3, 5, []],
      ['J11', 'Casting yard full span dan perakitan launching gantry', 8, 12, ['J1']],
      ['J2', 'Bored pile 120 pier di median tol', 9, 15, ['J1']],
      ['J3', 'Pier dan pierhead', 9, 12, ['J2']],
      ['J4', 'Launching box girder bentang 1 sampai 60', 7, 15, ['J3', 'J11']],
      ['J5', 'Launching box girder bentang 61 sampai 120', 7, 15, ['J4']],
      ['J6', 'Parapet, pelat sambung, dan siar muai', 5, 8, ['J5']],
      ['J7', 'Ramp on/off dan jalan arteri bawah', 7, 8, ['J1']],
      ['J8', 'Gerbang tol dan perkerasan rigid ramp', 5, 6, ['J7']],
      ['J9', 'Pengaspalan, marka, dan sistem transaksi tol', 4, 6, ['J6', 'J8']],
      ['J10', 'Uji laik fungsi, SLO, dan pembukaan tol', 3, 3, ['J9']],
    ],
  },
  {
    key: 'jembatan6', level: 6, type: 'cantilever', water: true,
    short: 'Kantilever bentang 180 m', title: 'Jembatan Beton Kantilever Seimbang Bentang 180 m',
    location: 'Palembang, Sumatera Selatan', owner: 'Balai Besar Pelaksanaan Jalan Nasional',
    contract: 390000, slack: 1,
    focus: 'Pier utama setinggi 45 m dengan slip form, lalu segmen dicor di tempat dengan form traveller secara kantilever seimbang. Lendutan, camber, dan closure segmen di tengah bentang menjadi ujian presisi.',
    view: { spans: [40, 80, 40], deck: 22, piers: 'tall' },
    acts: [
      ['J1', 'Mobilisasi, jetty, dan ponton kerja', 3, 4, []],
      ['J2', 'Bored pile pier utama dari ponton', 9, 15, ['J1']],
      ['J3', 'Pier utama 45 m dengan slip form', 8, 13, ['J2']],
      ['J11', 'Pier table dan perakitan form traveller', 4, 6, ['J3']],
      ['J4', 'Kantilever seimbang dari pier P1', 8, 16, ['J11']],
      ['J5', 'Kantilever dari pier P2 dan closure tengah bentang', 8, 16, ['J4']],
      ['J6', 'Pelat lantai, parapet, dan expansion joint', 5, 8, ['J5']],
      ['J7', 'Jembatan pendekat girder dan oprit', 7, 9, ['J1']],
      ['J8', 'Lapis pondasi dan perkerasan pendekat', 5, 5, ['J7']],
      ['J9', 'Pengaspalan dan perlengkapan jalan', 4, 5, ['J6', 'J8']],
      ['J10', 'Uji beban, monitoring lendutan, dan serah terima', 3, 3, ['J9']],
    ],
  },
  {
    key: 'jembatan7', level: 7, type: 'cable', water: true,
    short: 'Cable-stayed 450 m', title: 'Jembatan Cable-Stayed Bentang Utama 450 m',
    location: 'Selat di Kepulauan Riau', owner: 'Kementerian PUPR, Ditjen Bina Marga',
    contract: 560000, slack: 1,
    focus: 'Pilon 160 m di atas pondasi laut, gelagar baja dipasang segmen demi segmen sambil kabel stay distressing bertahap. Angin, gelombang, gaya kabel, dan geometri closure harus dikendalikan bersamaan.',
    view: { spans: [60, 130, 60], deck: 24, pylon: 70 },
    acts: [
      ['J1', 'Mobilisasi, jetty kerja, dan survei batimetri', 4, 4, []],
      ['J2', 'Tiang baja di laut dan pile cap pilon', 10, 15, ['J1']],
      ['J3', 'Pilon 160 m dengan climbing form', 12, 15, ['J2']],
      ['J4', 'Gelagar bentang samping dan pier bantu', 7, 13, ['J3']],
      ['J11', 'Kabel stay: pengadaan, pemasangan, dan stressing bertahap', 6, 11, ['J4']],
      ['J5', 'Gelagar bentang utama dan closure segmen', 9, 16, ['J11']],
      ['J6', 'Pelat orthotropik, lapis epoksi, dan expansion joint', 5, 8, ['J5']],
      ['J7', 'Jembatan pendekat dan oprit', 8, 8, ['J1']],
      ['J8', 'Lapis pondasi dan perkerasan pendekat', 5, 4, ['J7']],
      ['J9', 'Pengaspalan dan perlengkapan jalan', 4, 4, ['J6', 'J8']],
      ['J10', 'Uji beban, monitoring kesehatan struktur, dan SLO', 4, 3, ['J9']],
    ],
  },
];

const SUPER_MAT = {
  girder: 'Girder beton pracetak (PCI) dan bearing',
  segmental: 'Segmen box girder pracetak dan tendon',
  truss: 'Rangka baja galvanis dan baut mutu tinggi',
  elevated: 'Box girder full span dan bearing',
  cantilever: 'Tendon prategang dan baja form traveller',
  cable: 'Kabel stay, angkur, dan segmen gelagar baja',
};

function build(c) {
  const k = c.contract / BASE;
  const S = (v) => Math.max(1, Math.round(v * k));
  const direct = c.contract * (0.917 + 0.002 * c.level); // level makin tinggi, ruang biaya makin sempit (tetap muat untuk kontingensi 5% dan BIM penuh)
  const acts = costed(c.acts.map(([id, name, dur, w, deps]) => ({ id, name, dur, w, deps })), direct);
  const fw = forward(acts);
  const deadline = fw.finish + c.slack;
  const has = (id) => acts.some((a) => a.id === id);
  const role = {
    prep: 'J1', found: 'J2', sub: 'J3', super: has('J5') ? ['J4', 'J5'] : ['J4'], deck: 'J6',
    road: 'J7', base: 'J8', pave: 'J9', test: 'J10', extra: has('J11') ? 'J11' : null,
  };
  const superIds = role.super;
  const concrete = [role.found, role.sub, role.deck, ...(c.type === 'cantilever' || c.type === 'segmental' ? superIds : [])];

  const scenario = {
    id: c.key, key: c.key, level: c.level,
    short: c.short,
    tagline: c.focus,
    title: c.title,
    location: c.location,
    owner: c.owner,
    contract: c.contract,
    deadline,
    penaltyPerWeek: Math.round(c.contract * 0.007),
    costScale: k,
    brief: [
      `${c.title}, ${c.location}.`,
      `Nilai kontrak ${rpMiliar(c.contract)}, durasi ${deadline} minggu. Denda keterlambatan 1 permil nilai kontrak per hari.`,
      `Biaya langsung rencana awal sekitar ${rpMiliar(Math.round(acts.reduce((s, a) => s + a.cost, 0) / 1000) * 1000)}. Sisanya untuk stok pengaman, kontingensi, BIM, dan keuntungan.`,
      c.focus,
    ],
  };

  const materials = [
    { id: 'super', name: SUPER_MAT[c.type], usedBy: [...superIds, ...(role.extra ? [role.extra] : [])], levels: buffer(S, 110, 240) },
    { id: 'beton', name: 'Beton ready-mix dan besi', usedBy: concrete, levels: buffer(S, 60, 140) },
    { id: 'aspal', name: c.type === 'cable' ? 'Aspal epoksi, hotmix, dan agregat' : 'Aspal hotmix dan agregat', usedBy: [role.base, role.pave], levels: buffer(S, 50, 115) },
  ];

  const risks = [
    c.water ? { id: 'r_banjir', name: c.type === 'cable' ? 'Gelombang tinggi dan arus pasang' : 'Banjir dan debit sungai tinggi', response: c.type === 'cable' ? 'Jendela kerja dari data gelombang dan ponton cadangan' : 'Cofferdam lebih tinggi dan jadwal pondasi di musim kemarau' }
      : { id: 'r_utilitas', name: 'Utilitas bawah tanah tak terpetakan', response: 'Survei georadar dan koordinasi PLN, PDAM, Telkom' },
    { id: 'r_tanah', name: 'Kondisi tanah berbeda dari data penyelidikan', response: 'Bor tambahan di tiap titik pier sebelum pondasi' },
    { id: 'r_super', name: 'Keterlambatan komponen superstruktur', response: 'Slot produksi cadangan dan inspeksi pabrik berkala' },
    { id: 'r_cuaca', name: c.type === 'cable' || c.type === 'cantilever' ? 'Angin kencang di ketinggian' : 'Hujan deras dan angin', response: 'Anemometer, jadwal angkat fleksibel, dan terpal cor' },
    { id: 'r_k3', name: 'Kecelakaan saat pengangkatan dan kerja di ketinggian', response: 'Lifting plan, inspeksi alat harian, dan jaring pengaman' },
    c.water ? { id: 'r_navigasi', name: 'Gangguan lalu lintas kapal', response: 'Koordinasi KSOP, rambu navigasi, dan kapal patroli' }
      : { id: 'r_lalin', name: 'Kemacetan dan keluhan warga', response: 'Manajemen lalu lintas, kerja malam, dan sosialisasi warga' },
    { id: 'r_bim', name: 'Clash elevasi, bearing, dan tendon', response: 'Koordinasi model BIM sebelum fabrikasi' },
    { id: 'r_kas', name: 'Pembayaran termin terlambat', response: 'Fasilitas kredit modal kerja' },
    { id: 'r_aspal', name: 'Mutu dan suhu hotmix tidak memenuhi', response: 'Kontrak AMP cadangan dekat lokasi' },
  ];
  if (c.type === 'cable' || c.type === 'cantilever' || c.type === 'segmental' || c.type === 'elevated') {
    risks.splice(3, 0, { id: 'r_geometri', name: c.type === 'cable' ? 'Gaya kabel dan geometri gelagar menyimpang' : 'Lendutan dan camber tidak sesuai prediksi', response: 'Survei geometri tiap tahap dan analisis tahapan konstruksi' });
  }

  const defaultPlan = {
    modes: Object.fromEntries(acts.map((a) => [a.id, 'normal'])),
    buffers: { super: 'sedang', beton: 'sedang', aspal: 'sedang' },
    risks: [],
    contingencyPct: 5,
    bim: 'tanpa',
  };

  const CT = {
    J1: [{ type: 'izin', name: c.water ? 'Izin kerja di alur sungai atau laut dari KSOP' : 'Izin penutupan lajur dan rekayasa lalu lintas terbit' }, { type: 'alat', name: c.water ? 'Ponton, tug boat, dan jetty kerja siap' : 'Alat relokasi utilitas dan pagar proyek siap' }],
    J2: [{ type: 'gambar', name: 'Data penyelidikan tanah tiap titik pier disetujui' }, { type: 'alat', name: c.water ? 'Crane di ponton dan hammer pancang siap' : 'Mesin bor dan crane servis siap di lokasi' }],
    J3: [{ type: 'inspeksi', name: 'Hasil uji PDA dan integritas tiang diterima' }, { type: 'material', name: c.type === 'cable' ? 'Climbing form pilon dirakit dan diuji' : 'Bekisting baja pier dan pierhead tersedia' }],
    J4: [{ type: 'alat', name: { girder: 'Launcher girder dan crane 250 ton disetujui', segmental: 'Launching truss segmental dirakit dan diuji', truss: 'Derek rangka dan crane ponton siap', elevated: 'Launching gantry lolos uji beban', cantilever: 'Form traveller lolos uji beban', cable: 'Derrick crane di ujung gelagar siap' }[c.type] }, { type: 'gambar', name: 'Analisis tahapan konstruksi dan camber disetujui' }],
    J5: [{ type: 'material', name: `${SUPER_MAT[c.type]} untuk tahap kedua tersedia` }, { type: 'tenaga', name: 'Regu erection shift kedua dipastikan' }],
    J6: [{ type: 'gambar', name: 'Shop drawing pelat lantai, parapet, dan expansion joint disetujui' }, { type: 'material', name: 'Modul expansion joint dan bearing tiba' }],
    J7: [{ type: 'area', name: 'Lahan oprit dan jalan pendekat bebas' }, { type: 'inspeksi', name: 'Uji CBR tanah dasar memenuhi spesifikasi' }],
    J8: [{ type: 'material', name: 'Agregat kelas A lolos uji gradasi' }, { type: 'alat', name: 'Vibro roller dan motor grader dimobilisasi' }],
    J9: [{ type: 'material', name: 'Job mix formula hotmix disetujui' }, { type: 'alat', name: 'Asphalt finisher dan AMP dijadwalkan' }],
    J10: [{ type: 'inspeksi', name: 'Jadwal uji beban dan truk uji disepakati' }, { type: 'izin', name: 'Dokumen laik fungsi dan as-built siap' }],
    J11: [{ type: 'alat', name: { segmental: 'Cetakan segmen match-cast terpasang', truss: 'Jadwal inspeksi pabrik baja disepakati', elevated: 'Cetakan full span dan straddle carrier siap', cantilever: 'Form traveller tiba dan dirakit', cable: 'Jack stressing multi-strand terkalibrasi' }[c.type] || 'Alat khusus siap' }, { type: 'gambar', name: 'Metode kerja khusus disetujui konsultan' }],
  };
  const constraints = Object.fromEntries(acts.map((a) => [a.id, CT[a.id]]));

  // Posisi clash di model 3D (koordinat model jembatan, lihat view3d.js kitBridge)
  const L = c.view.spans.reduce((s, x) => s + x, 0);
  const x0 = -L / 2;
  const sx = (i) => x0 + c.view.spans.slice(0, i).reduce((s, x) => s + x, 0);
  const dk = c.view.deck;
  const clashes = [
    { act: role.found, name: c.water ? 'Titik tiang pier menabrak sisa tiang jembatan lama' : 'Titik bored pile menabrak pipa PDAM 600 mm', pos: [sx(1), 0, 2] },
    { act: superIds[0], name: c.type === 'cable' ? 'Angkur kabel stay menabrak tendon gelagar' : 'Selongsong tendon menabrak tulangan diafragma', pos: [sx(1) + 6, dk, 0] },
    { act: role.deck, name: 'Elevasi expansion joint tidak cocok dengan ujung gelagar', pos: [x0, dk + 1, 0] },
    { act: role.road, name: 'Saluran drainase oprit menabrak pile cap abutment', pos: [x0 - 6, 0, 4] },
  ];

  const bridge = { ...c, role, deadline, schedule: fw, k };
  return { scenario, activities: acts, materials, risks, defaultPlan, constraints, clashes, bridge };
}

export const BRIDGE_LEVELS = LEVELS.map((c) => c.key);
export const BRIDGES = Object.fromEntries(LEVELS.map((c) => [c.key, build(c)]));
