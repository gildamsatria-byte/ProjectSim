// Jalur Erection Girder, Level 1 sampai 6. Setiap level dibangkitkan dari parameter: girder, alat yang tersedia,
// posisi crane (radius dan daya dukung tanah), jendela kerja, dan paket pekerjaan. Biaya paket erection dihitung dari
// Rencana Angkat (js/lift.js), jadi nilai kontrak disusun dari rencana acuan yang aman.
// Semua angka biaya dalam juta rupiah (Rp jt), waktu dalam minggu.
import { costed, forward, buffer, rpMiliar, r10 } from './scn-util.js';
import { cleanLift, liftCalc } from './lift.js';

/**
 * girder: berat (t), panjang dan tinggi (m) untuk bidang angin, jumlah girder.
 * radii: posisi crane yang mungkin, makin dekat titik pasang makin lemah tanahnya.
 * window: satuan jendela kerja, pilihan jumlah malam per minggu, biaya izin per malam, dan nilai acuan.
 * wind: angin aktual saat kejadian angin (km/jam), windRef: angin malam biasa untuk cek kesiapan.
 * unit: sebutan barang yang diangkat bila bukan girder utuh. cant: geometri kantilever untuk hitungan keseimbangan (balanceCalc).
 * ref: rencana acuan aman (dipakai menyusun kontrak), default: rencana bawaan NPC (aman tetapi lebih mahal).
 */
const LEVELS = [
  {
    key: 'erection1', level: 1, base: 5200, slack: 2,
    short: 'Jembatan desa I-girder 20 m', title: 'Jembatan Desa I-Girder Bentang 2 x 20 m',
    location: 'Kabupaten Garut, Jawa Barat', owner: 'Dinas PUPR Kabupaten',
    focus: 'Erection 10 girder I 20 m dengan mobile crane di siang hari. Belajar membaca load chart, memilih radius, dan menjaga crane di tepi sungai yang tanahnya lunak.',
    girder: { name: 'I-girder 20,6 m', weight: 22, length: 20.6, height: 0.9, count: 10 },
    equip: ['mc60', 'mc120'], methods: ['single'], rigs: ['sling', 'spreader'],
    radii: [{ r: 6, soil: 90, note: 'tepi tebing sungai' }, { r: 8, soil: 120, note: 'bahu jalan desa' }, { r: 10, soil: 160, note: 'lapangan dipadatkan' }, { r: 12, soil: 200, note: 'jalan beton desa' }],
    window: { unit: 'hari kerja', opts: [4, 5, 6], fee: 0, base: 5, night: false },
    wind: 30, windRef: 30,
    ref: { method: 'single', equip: 'mc60', radius: 6, mat: 'baja', rig: 'sling', nights: 5 },
    default: { method: 'single', equip: 'mc120', radius: 12, mat: 'kayu', rig: 'sling', nights: 5 },
    view: { spans: 2, perSpan: 5, span: 20, deck: 6, road: false, rail: false, river: true },
  },
  {
    key: 'erection2', level: 2, base: 24000, slack: 2,
    short: 'Flyover persimpangan PCI 30,8 m', title: 'Flyover Persimpangan Kota PCI Girder 3 x 30,8 m',
    location: 'Kota Bandung, Jawa Barat', owner: 'Dinas Bina Marga Provinsi',
    focus: 'Erection 18 girder PCI H-170 di atas persimpangan yang tetap dilalui kendaraan. Lajur hanya boleh ditutup malam hari, jadi pilihan crane tunggal atau tandem menentukan berapa malam yang dibutuhkan.',
    girder: { name: 'PCI H-170 30,8 m', weight: 48, length: 30.8, height: 1.7, count: 18 },
    equip: ['mc120', 'cc250'], methods: ['single', 'tandem'], rigs: ['sling', 'spreader'],
    radii: [{ r: 10, soil: 150, note: 'median jalan' }, { r: 12, soil: 200, note: 'lajur jalan (perkerasan)' }, { r: 14, soil: 220, note: 'lajur jalan tengah' }, { r: 16, soil: 250, note: 'lahan parkir beton' }],
    window: { unit: 'malam penutupan lajur', opts: [3, 4, 5, 6], fee: 6, base: 4, night: true },
    wind: 28, windRef: 28,
    ref: { method: 'tandem', equip: 'mc120', radius: 10, mat: 'baja', rig: 'spreader', nights: 4 },
    default: { method: 'single', equip: 'cc250', radius: 12, mat: 'kayu', rig: 'spreader', nights: 4 },
    view: { spans: 3, perSpan: 6, span: 30, deck: 8, road: true, rail: false, river: false },
  },
  {
    key: 'erection3', level: 3, base: 42000, slack: 1,
    short: 'Overpass di atas tol PCI 40,8 m', title: 'Overpass di Atas Jalan Tol Aktif PCI Girder 2 x 40,8 m',
    location: 'Ruas tol Jakarta-Cikampek', owner: 'Kementerian PUPR bersama BUJT',
    focus: 'Girder PCI H-210 seberat 85 t dipasang di atas tol yang hanya boleh ditutup 23.00 sampai 04.00. Girder panjang dan tinggi membuat bidang anginnya besar, jadi batas angin turun.',
    girder: { name: 'PCI H-210 40,8 m', weight: 85, length: 40.8, height: 2.1, count: 16 },
    equip: ['cc250', 'cc400'], methods: ['single', 'tandem'], rigs: ['sling', 'spreader'],
    radii: [{ r: 12, soil: 140, note: 'bahu tol (tanah urug)' }, { r: 14, soil: 180, note: 'bahu tol diperkuat' }, { r: 16, soil: 220, note: 'lajur tol (perkerasan kaku)' }, { r: 18, soil: 250, note: 'lajur tol tengah' }],
    window: { unit: 'malam penutupan tol', opts: [3, 4, 5, 6], fee: 25, base: 4, night: true },
    wind: 30, windRef: 30,
    ref: { method: 'single', equip: 'cc400', radius: 16, mat: 'kayu', rig: 'spreader', nights: 4 },
    default: { method: 'tandem', equip: 'cc250', radius: 14, mat: 'kayu', rig: 'spreader', nights: 4 },
    view: { spans: 2, perSpan: 8, span: 40, deck: 9, road: true, rail: false, river: false },
  },
  {
    key: 'erection4', level: 4, base: 70000, slack: 1,
    short: 'Jembatan di atas rel U-girder 40 m', title: 'Jembatan Jalan di Atas Rel Ganda U-Girder 2 x 40 m',
    location: 'Lintas Jakarta-Bogor', owner: 'Kementerian PUPR, koordinasi PT KAI',
    focus: 'U-girder 110 t dipasang di atas rel ganda yang aktif. Window time KAI hanya 2,5 jam per malam dan kabel listrik aliran atas (LAA) harus dipadamkan. Pilih tandem crawler atau launcher truss dari atas pier.',
    girder: { name: 'U-girder 40 m', weight: 110, length: 40, height: 2, count: 8 },
    equip: ['cc250', 'cc400', 'lt200'], methods: ['single', 'tandem', 'launcher'], rigs: ['sling', 'spreader'],
    radii: [{ r: 14, soil: 150, note: 'sisi rel (balas)' }, { r: 16, soil: 200, note: 'jalan inspeksi KAI' }, { r: 18, soil: 240, note: 'lahan stasiun dipadatkan' }, { r: 20, soil: 260, note: 'lahan parkir' }],
    window: { unit: 'malam window time KAI', opts: [3, 4, 5, 6], fee: 40, base: 4, night: true },
    wind: 33, windRef: 30,
    ref: { method: 'single', equip: 'cc400', radius: 16, mat: 'kayu', rig: 'spreader', nights: 4 },
    default: { method: 'tandem', equip: 'cc250', radius: 14, mat: 'baja', rig: 'spreader', nights: 4 },
    view: { spans: 2, perSpan: 4, span: 40, deck: 10, road: false, rail: true, river: false },
  },
  {
    key: 'erection5', level: 5, base: 160000, slack: 1,
    short: 'Tol layang full span 900 t', title: 'Tol Layang Box Girder Full Span 40 m dengan Launching Gantry',
    location: 'Jakarta Utara', owner: 'PT Jalan Layang Nusantara (BUJT)',
    focus: 'Box girder full span 880 t diangkut dari casting yard di atas bentang yang sudah jadi, lalu dipasang launching gantry. Siklus satu bentang per malam, angin saat launching, dan kapasitas gantry menentukan semuanya.',
    girder: { name: 'Box girder full span 40 m', weight: 880, length: 40, height: 2.4, count: 40 },
    equip: ['lg1000', 'lg1100', 'cc400'], methods: ['gantry', 'single', 'tandem'], rigs: ['frame'],
    radii: [{ r: 8, soil: 200, note: 'median tol' }, { r: 10, soil: 220, note: 'lajur tol' }, { r: 12, soil: 240, note: 'lajur tol tengah' }, { r: 14, soil: 250, note: 'bahu luar' }],
    window: { unit: 'malam kerja launching', opts: [4, 5, 6], fee: 30, base: 5, night: true },
    wind: 47, windRef: 45,
    ref: { method: 'gantry', equip: 'lg1100', radius: 10, mat: 'kayu', rig: 'frame', nights: 5 },
    default: { method: 'gantry', equip: 'lg1100', radius: 10, mat: 'kayu', rig: 'frame', nights: 5 },
    view: { spans: 6, perSpan: 1, span: 24, deck: 13, road: true, rail: false, river: false, box: true },
  },
  {
    key: 'erection6', level: 6, base: 260000, slack: 1, unit: 'segmen',
    short: 'Balance cantilever bentang 100 m', title: 'Jembatan Balance Cantilever Segmen Pracetak Bentang 100 m',
    location: 'Simpang susun tol, Semarang', owner: 'Kementerian PUPR bersama BUJT',
    focus: 'Segmen box girder dipasang ke kiri dan kanan dari dua pier tanpa perancah di atas tol aktif. Selisih satu segmen saja memberi momen guling ribuan ton meter di pier, jadi urutan angkat, stabilisasi pier, dan camber harus direncanakan sebelum closure di tengah bentang.',
    girder: { name: 'Segmen box girder 3,3 m', weight: 85, length: 12, height: 5, count: 56 },
    cant: { perArm: 14, segLen: 3.3, table: 3.6, tip: 55, avg: 68, width: 12 },
    equip: ['lf90', 'lf120', 'cc400'], methods: ['sepasang', 'single'], rigs: ['segmen'],
    radii: [{ r: 14, soil: 150, note: 'bahu tol (tanah urug)' }, { r: 16, soil: 200, note: 'bahu tol diperkuat' }, { r: 20, soil: 240, note: 'lajur tol (perkerasan kaku)' }, { r: 24, soil: 260, note: 'lajur tol tengah' }],
    window: { unit: 'malam penutupan tol', opts: [3, 4, 5, 6], fee: 30, base: 4, night: true },
    wind: 38, windRef: 32,
    ref: { method: 'sepasang', equip: 'lf120', radius: 16, mat: 'kayu', rig: 'segmen', nights: 4, seq: 'simultan', stab: 'tendon', camber: 'dua' },
    default: { method: 'sepasang', equip: 'lf120', radius: 16, mat: 'kayu', rig: 'segmen', nights: 4, seq: 'simultan', stab: 'perancah', camber: 'tiap' },
    view: { spans: 3, perSpan: 1, span: 66, deck: 20, road: true, rail: false, river: false },
  },
];

/** Paket pekerjaan balance cantilever: pier table dulu, lalu segmen, lalu closure di tengah bentang (E9). */
const CANT_ACTS = (c) => [
  ['E1', 'Mobilisasi, survei, dan izin penutupan tol', 2, 4, []],
  ['E2', 'Bored pile dan dua pier utama', 7, 22, ['E1']],
  ['E3', 'Casting yard dan produksi segmen match-cast', 9, 20, ['E1']],
  ['E4', 'Pier table dan stabilisasi sementara', 3, 7, ['E2']],
  ['E5', `Erection ${c.girder.count} segmen balance cantilever`, 8, 10, ['E3', 'E4']],
  ['E9', 'Closure tengah bentang dan stressing tendon menerus', 2, 5, ['E5']],
  ['E6', 'Parapet, expansion joint, dan pelepasan stabilisasi', 3, 9, ['E9']],
  ['E7', 'Bentang pendekat dan oprit', 6, 12, ['E1']],
  ['E8', 'Pengaspalan, uji beban, dan serah terima', 2, 7, ['E6', 'E7']],
];

function acts(c) {
  if (c.cant) return CANT_ACTS(c);
  const box = !!c.view.box;
  const site = c.view.river ? 'tepi sungai' : c.view.rail ? 'sisi rel' : 'lokasi crane';
  return [
    ['E1', c.view.rail ? 'Mobilisasi, survei, dan izin kerja dari KAI' : c.window.night ? 'Mobilisasi, survei, dan izin penutupan jalur' : 'Mobilisasi, survei, dan jalan kerja', 2, 4, []],
    ['E2', box ? 'Bored pile, pier, dan pierhead' : 'Pondasi, pier, dan abutment', 6, 26, ['E1']],
    ['E3', box ? 'Casting yard dan produksi box girder full span' : `Produksi dan pengiriman ${c.girder.name}`, 5, 18, ['E1']],
    ['E4', box ? 'Perakitan launching gantry dan uji beban' : `Pemadatan dudukan crane dan jalan kerja di ${site}`, 2, 3, ['E1']],
    ['E5', `Erection ${c.girder.count} ${box ? 'bentang box girder' : 'girder'}`, 3, 8, ['E2', 'E3', 'E4']],
    ['E6', box ? 'Parapet, pelat sambung, dan siar muai' : 'Diafragma, pelat lantai, dan bearing', 4, 14, ['E5']],
    ['E7', box ? 'Ramp on/off dan perkerasan' : 'Oprit dan lapis pondasi jalan pendekat', 4, 12, ['E1']],
    ['E8', 'Pengaspalan, uji beban, dan serah terima', 2, 8, ['E6', 'E7']],
  ];
}

export const LIFT_ACT = 'E5';

function build(c) {
  const k = c.base / 5200;
  const S = (v) => Math.max(1, Math.round(v * k));
  const base = costed(acts(c).map(([id, name, dur, w, deps]) => ({ id, name, dur, w, deps })), c.base * 0.88);
  const lift = {
    girder: c.girder, equip: c.equip, methods: c.methods, rigs: c.rigs, radii: c.radii, window: c.window, wind: c.wind, windRef: c.windRef,
    act: LIFT_ACT, default: c.default, level: c.level, unit: c.unit || 'girder', ...(c.cant && { cant: c.cant }),
  };
  // durasi erection acuan dari rencana aman, supaya jadwal dan kontrak cocok dengan rencana yang baik
  const refCalc = liftCalc(lift, cleanLift(lift, c.ref));
  const actsRef = base.map((a) => (a.id === LIFT_ACT ? { ...a, dur: refCalc.weeks } : a));
  const fw = forward(actsRef);
  const deadline = fw.finish + c.slack;
  const direct = base.reduce((s, a) => s + a.cost, 0) + refCalc.cost;
  const contract = r10(direct / 0.905 / 10) * 10;

  const scenario = {
    id: c.key, key: c.key, level: c.level,
    short: c.short, tagline: c.focus, title: c.title, location: c.location, owner: c.owner,
    contract, deadline,
    penaltyPerWeek: Math.round(contract * 0.007),
    costScale: k,
    brief: [
      `${c.title}, ${c.location}.`,
      `Nilai kontrak ${rpMiliar(contract)}, durasi ${deadline} minggu. Denda keterlambatan 1 permil nilai kontrak per hari.`,
      `${c.girder.count} ${c.girder.name}, berat ${c.girder.weight} t ${c.cant ? 'untuk segmen terberat' : `per ${c.view.box ? 'bentang' : 'girder'}`}. Biaya alat angkat dihitung dari Rencana Angkat Anda.`,
      c.focus,
    ],
  };

  const materials = [
    { id: 'girder', name: c.cant ? 'Segmen siap pasang di stockyard' : `${c.girder.name} cadangan di stockyard`, usedBy: ['E3', 'E5'], levels: buffer(S, 60, 140) },
    { id: 'bearing', name: c.cant ? 'Epoxy sambungan, bar, dan tendon prategang' : 'Bearing pad, shim, dan grout', usedBy: c.cant ? ['E5', 'E9'] : ['E5', 'E6'], levels: buffer(S, 15, 35) },
    { id: 'beton', name: 'Beton ready-mix dan besi', usedBy: ['E2', 'E6'], levels: buffer(S, 30, 70) },
  ];

  const risks = [
    { id: 'r_tanah', name: 'Dudukan crane turun atau amblas', response: 'Uji daya dukung tanah (plate load test) di tiap posisi crane' },
    { id: 'r_angin', name: 'Angin kencang saat pengangkatan', response: 'Anemometer di boom, prakiraan BMKG, dan jadwal angkat cadangan' },
    { id: 'r_girder', name: 'Girder rusak saat produksi atau pengiriman', response: 'Inspeksi pabrik dan prosedur pengangkutan girder' },
    { id: 'r_k3', name: 'Kecelakaan saat pengangkatan', response: 'Lifting plan, JSA, operator SIO, dan rigger bersertifikat' },
    { id: 'r_alat', name: 'Kerusakan alat angkat', response: 'Kontrak alat cadangan dan inspeksi harian' },
    c.view.rail ? { id: 'r_izin', name: 'Window time KAI dibatalkan', response: 'Koordinasi Daop dan jadwal window cadangan' }
      : c.window.night ? { id: 'r_izin', name: 'Izin penutupan jalur dibatalkan', response: 'Koordinasi Dishub, kepolisian, dan BUJT serta jadwal cadangan' }
        : { id: 'r_izin', name: 'Akses jalan desa ditutup warga', response: 'Sosialisasi warga dan jalur akses alternatif' },
    { id: 'r_cuaca', name: 'Hujan deras saat pengecoran', response: 'Terpal cor dan jadwal cor fleksibel' },
    { id: 'r_kas', name: 'Pembayaran termin terlambat', response: 'Fasilitas kredit modal kerja' },
    { id: 'r_bim', name: 'Elevasi bearing tidak cocok dengan girder', response: 'Koordinasi model BIM dan survei elevasi pierhead' },
  ];

  if (c.cant) {
    risks.unshift({ id: 'r_imbang', name: 'Kantilever tidak seimbang di atas pier', response: 'Sensor kemiringan pier table, counterweight siap pakai, dan batas selisih segmen' });
    risks.splice(2, 0, { id: 'r_geometri', name: 'Camber menyimpang dari prediksi', response: 'Analisis tahapan konstruksi dan survei elevasi dini hari' });
  }

  const defaultPlan = {
    modes: Object.fromEntries(base.map((a) => [a.id, 'normal'])),
    buffers: { girder: 'sedang', bearing: 'sedang', beton: 'sedang' },
    risks: [], contingencyPct: 5, bim: 'tanpa',
    lift: cleanLift(lift, c.default),
  };

  const CT = {
    E1: [{ type: 'izin', name: c.view.rail ? 'Izin kerja dan window time dari KAI terbit' : c.window.night ? 'Izin penutupan jalur malam terbit' : 'Izin pemakaian jalan desa' }, { type: 'gambar', name: 'Lifting plan dan JSA disetujui konsultan' }],
    E2: [{ type: 'gambar', name: 'Data penyelidikan tanah tiap titik pier disetujui' }, { type: 'alat', name: 'Mesin bor dan crane servis siap' }],
    E3: [{ type: 'inspeksi', name: 'Inspeksi pabrik dan uji tendon girder' }, { type: 'alat', name: 'Trailer dan rute pengangkutan girder disurvei' }],
    E4: [{ type: 'inspeksi', name: 'Uji daya dukung tanah di posisi crane' }, { type: 'material', name: 'Crane mat dan pelat baja tiba' }],
    E5: [{ type: 'alat', name: 'SIA alat angkat dan SIO operator diperiksa' }, { type: 'tenaga', name: 'Rigger bersertifikat dan signalman siap' }],
    E6: [{ type: 'gambar', name: 'Shop drawing diafragma dan pelat lantai disetujui' }, { type: 'material', name: 'Bekisting pelat lantai tersedia' }],
    E7: [{ type: 'area', name: 'Lahan oprit bebas' }, { type: 'inspeksi', name: 'Uji CBR tanah dasar memenuhi' }],
    E8: [{ type: 'material', name: 'Job mix formula hotmix disetujui' }, { type: 'inspeksi', name: 'Jadwal uji beban disepakati' }],
  };

  if (c.cant) {
    CT.E3 = [{ type: 'alat', name: 'Cetakan match-cast dan survei geometri cetak siap' }, { type: 'inspeksi', name: 'Uji epoxy sambungan dan tendon segmen' }];
    CT.E4 = [{ type: 'gambar', name: 'Hitungan momen tak seimbang disetujui konsultan' }, { type: 'material', name: 'Tendon vertikal dan blok penahan sementara tiba' }];
    CT.E6 = [{ type: 'gambar', name: 'Urutan pelepasan stabilisasi disetujui' }, { type: 'material', name: 'Modul expansion joint tiba' }];
    CT.E9 = [{ type: 'alat', name: 'Strongback pengunci dan bekisting closure siap' }, { type: 'inspeksi', name: 'Survei elevasi kedua ujung kantilever' }];
  }

  const L = c.view.spans * c.view.span;
  const x0 = -L / 2;
  const clashes = c.cant ? [
    { act: 'E5', name: 'Selongsong tendon kantilever tidak segaris di sambungan segmen', pos: [-35, c.view.deck, 0] },
    { act: 'E4', name: 'Angkur tendon vertikal menabrak tulangan pier table', pos: [-50, c.view.deck, 0] },
    { act: 'E2', name: 'Titik bored pile menabrak kabel serat optik tol', pos: [50, 0, 2] },
  ] : [
    { act: 'E5', name: 'Elevasi bearing pierhead lebih tinggi 4 cm dari ujung girder', pos: [x0 + c.view.span, c.view.deck, 0] },
    { act: 'E6', name: 'Stek tulangan diafragma menabrak selongsong tendon', pos: [x0 + c.view.span / 2, c.view.deck, 0] },
    { act: 'E2', name: 'Titik bored pile menabrak pipa PDAM', pos: [x0 + c.view.span, 0, 2] },
  ];

  const erection = { ...c, lift, deadline, schedule: fw, k, contract };
  return { scenario, activities: base, materials, risks, defaultPlan, constraints: CT, clashes, erection, lift };
}

export const ERECTION_LEVELS = LEVELS.map((c) => c.key);
export const ERECTIONS = Object.fromEntries(LEVELS.map((c) => [c.key, build(c)]));
