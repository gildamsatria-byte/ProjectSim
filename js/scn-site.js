// Jalur Penataan Site Facility (gaya ArsitekSim): pemain menggeser fasilitas sementara di denah tapak lalu menekan
// Periksa. Tata letak dinilai per kriteria (js/site.js, siteScore), total 100, lulus 80. Setiap level berisi denah tapak
// (grid sel), bangunan yang akan dibangun, zona (genangan, area pekerjaan berikutnya, SUTM, tetangga), pilihan gerbang,
// dan fasilitas yang harus ditata. Paket pekerjaan dan nilai kontrak hanya dipakai untuk kartu level dan ringkasan.
import { costed, forward, buffer, rpMiliar, r10 } from './scn-util.js';
import { cleanSite, siteCalc } from './site.js';

/**
 * cols × rows sel berukuran cell meter. Jalan umum selalu di sisi bawah denah.
 * building: tapak bangunan (sel). zones: banjir, pindah (area pekerjaan berikutnya: act dan minggu dipakai),
 * tetangga (lahan sebelah), sutm (jalur kabel udara). gates: posisi gerbang di pagar depan (bad = alasan tidak aman).
 * haulRef: jarak angkut harian (m·rit) tata letak yang baik. haulActs: paket yang melambat bila material jauh.
 * ref: tata letak acuan (dipakai menyusun kontrak), default: tata letak bawaan NPC (lengkap tetapi bermasalah).
 */
const LEVELS = [
  {
    key: 'site1', level: 1, base: 9000, slack: 2,
    short: 'Sekolah 3 lantai, tapak 60 × 40 m', title: 'Gedung Sekolah 3 Lantai di Tapak 60 × 40 m',
    location: 'Kabupaten Bogor, Jawa Barat', owner: 'Dinas Pendidikan Kabupaten',
    focus: 'Tata 7 fasilitas di sekeliling gedung sekolah: gerbang, pos, kantor, gudang, stockyard besi, toilet, parkir, dan tangki BBM. Hindari cekungan yang tergenang saat hujan dan lokasi ground tank yang akan digali.',
    cols: 12, rows: 8, cell: 5,
    building: { x: 2, y: 1, w: 8, h: 3, name: 'gedung sekolah', floors: 3 },
    zones: {
      banjir: [{ x: 9, y: 5, w: 3, h: 3, name: 'cekungan tergenang saat hujan' }],
      pindah: [{ x: 0, y: 0, w: 2, h: 4, name: 'ground tank dan septic tank', act: 'S6' }],
      tetangga: [], sutm: [],
    },
    gates: [
      { x: 1, note: 'dekat simpang', bad: 'truk berbelok di mulut simpang, antre dan rawan tabrakan' },
      { x: 6, note: 'tengah muka tapak' },
      { x: 10, note: 'ujung timur' },
    ],
    facilities: ['kantor', 'pos', 'gudang', 'besi', 'toilet', 'parkir', 'bbm'],
    tc: null, toiletGap: 10, haulRef: 130, haulRate: 0.4, farM: 120, costK: 1,
    haulActs: ['S2', 'S3', 'S5'],
    ref: { gate: 6, fac: { kantor: [0, 5, 0], pos: [5, 7, 0], gudang: [3, 4, 0], besi: [6, 4, 0], toilet: [7, 6, 1], parkir: [10, 6, 1], bbm: [3, 0, 1] } },
    default: { gate: 1, fac: { kantor: [2, 5, 0], pos: [0, 7, 0], gudang: [9, 5, 0], besi: [5, 5, 0], toilet: [0, 0, 0], parkir: [10, 0, 0], bbm: [5, 7, 0] } },
  },
  {
    key: 'site2', level: 2, base: 45000, slack: 2,
    short: 'Apartemen 6 lantai + basement', title: 'Apartemen 6 Lantai dan 1 Basement di Kawasan Padat',
    location: 'Kota Depok, Jawa Barat', owner: 'Pengembang swasta',
    focus: 'Tapak 80 × 50 m diapit permukiman warga di barat dan sekolah di depan. Selain fasilitas level 1, ada mess pekerja dan TPS limbah. Galian basement membuat tepi gedung terlarang untuk gudang dan stockyard besi, dan jalur ramp di timur harus tetap kosong.',
    cols: 16, rows: 10, cell: 5,
    building: { x: 4, y: 1, w: 8, h: 5, name: 'gedung apartemen', floors: 6, basement: true },
    zones: {
      banjir: [{ x: 13, y: 7, w: 3, h: 3, name: 'titik rendah tergenang saat hujan' }],
      pindah: [{ x: 12, y: 2, w: 2, h: 3, name: 'jalur ramp basement', act: 'S4' }],
      tetangga: [{ x: 0, y: 0, w: 2, h: 6, name: 'permukiman warga' }],
      sutm: [],
    },
    gates: [
      { x: 2, note: 'depan gerbang sekolah', bad: 'truk melintas saat jam antar jemput siswa' },
      { x: 8, note: 'tengah muka tapak' },
      { x: 14, note: 'ujung timur' },
    ],
    facilities: ['kantor', 'pos', 'gudang', 'besi', 'toilet', 'parkir', 'bbm', 'mess', 'tps'],
    tc: null, haulRef: 180, haulRate: 1.5, farM: 160, costK: 1.8,
    haulActs: ['S4', 'S5', 'S7'],
    ref: { gate: 8, fac: { kantor: [5, 8, 0], pos: [9, 9, 0], gudang: [2, 7, 0], besi: [9, 7, 0], toilet: [12, 5, 0], parkir: [14, 8, 0], bbm: [3, 0, 0], mess: [14, 0, 1], tps: [8, 6, 0] } },
    default: { gate: 2, fac: { kantor: [13, 7, 0], pos: [0, 9, 0], gudang: [4, 6, 0], besi: [12, 2, 1], toilet: [15, 6, 0], parkir: [9, 6, 0], bbm: [14, 4, 0], mess: [14, 0, 1], tps: [7, 8, 0] } },
  },
  {
    key: 'site3', level: 3, base: 120000, slack: 2,
    short: 'Rumah sakit 8 lantai + basement', title: 'Rumah Sakit 8 Lantai dan 1 Basement di Samping RS Lama',
    location: 'Kota Semarang, Jawa Tengah', owner: 'Pemerintah Kota (RSUD)',
    focus: 'Tapak 100 × 70 m diapit SUTM 20 kV di barat dan RS lama yang tetap beroperasi di timur. Letakkan tower crane jib 35 m agar menjangkau seluruh gedung dan stockyard besi tanpa melintas di atas RS lama, mess pekerja, atau mendekati SUTM. Tepi galian basement harus bebas beban.',
    cols: 20, rows: 14, cell: 5,
    building: { x: 6, y: 2, w: 9, h: 6, name: 'gedung rumah sakit', floors: 8, basement: true },
    zones: {
      banjir: [{ x: 1, y: 10, w: 4, h: 4, name: 'area rendah tergenang saat hujan' }],
      pindah: [{ x: 15, y: 3, w: 3, h: 4, name: 'jalur ramp basement', act: 'S4' }],
      tetangga: [{ x: 18, y: 0, w: 2, h: 9, name: 'RS lama yang beroperasi' }],
      sutm: [{ x: 0, y: 0, w: 1, h: 14, name: 'jalur SUTM 20 kV' }],
    },
    gates: [
      { x: 3, note: 'dekat halte dan simpang', bad: 'truk berhenti di depan halte, antre sampai simpang' },
      { x: 10, note: 'tengah muka tapak' },
      { x: 17, note: 'depan pintu IGD RS lama', bad: 'truk memotong jalur ambulans IGD' },
    ],
    facilities: ['tc', 'kantor', 'pos', 'gudang', 'besi', 'toilet', 'parkir', 'bbm', 'mess', 'tps'],
    tc: { radius: 35, cost: 3600, sutmClear: 5 }, haulRef: 180, haulRate: 3, farM: 200, costK: 2.5,
    haulActs: ['S4', 'S5', 'S8'],
    ref: { gate: 10, fac: { tc: [9, 5, 1], kantor: [13, 12, 0], pos: [9, 11, 0], gudang: [8, 9, 0], besi: [11, 10, 1], toilet: [5, 11, 1], parkir: [0, 5, 0], bbm: [4, 1, 1], mess: [18, 11, 1], tps: [10, 8, 0] } },
    default: { gate: 3, fac: { tc: [12, 4, 0], kantor: [1, 8, 0], pos: [2, 12, 0], gudang: [6, 8, 0], besi: [10, 8, 0], toilet: [9, 10, 0], parkir: [0, 10, 0], bbm: [13, 10, 0], mess: [15, 4, 1], tps: [5, 12, 0] } },
  },
];

function acts(c) {
  if (c.key === 'site2') {
    return [
      ['S1', 'Mobilisasi, pagar, dan site facility', 2, 3, []],
      ['S2', 'Bored pile dan pile cap', 5, 9, ['S1']],
      ['S3', 'Dinding penahan tanah dan galian basement', 5, 8, ['S2']],
      ['S4', 'Struktur basement, raft, dan ramp', 5, 10, ['S3']],
      ['S5', 'Struktur atas 6 lantai', 12, 26, ['S4']],
      ['S6', 'MEP dan plumbing unit', 9, 16, ['S4']],
      ['S7', 'Dinding, fasad, dan finishing unit', 9, 20, ['S5']],
      ['S8', 'Lansekap, drainase, dan jalan lingkungan', 2, 4, ['S7']],
      ['S9', 'Testing, commissioning, dan serah terima', 1, 4, ['S6', 'S8']],
    ];
  }
  if (c.level === 1) {
    return [
      ['S1', 'Mobilisasi, pagar proyek, dan site facility', 2, 4, []],
      ['S2', 'Pondasi footplat dan sloof', 4, 12, ['S1']],
      ['S3', 'Struktur beton lantai 1 sampai 3', 8, 30, ['S2']],
      ['S4', 'Rangka atap baja ringan dan penutup', 3, 8, ['S3']],
      ['S5', 'Dinding bata dan plester', 6, 14, ['S3']],
      ['S6', 'MEP, ground tank, dan septic tank', 5, 12, ['S3']],
      ['S7', 'Finishing lantai, plafon, dan cat', 5, 14, ['S4', 'S5']],
      ['S8', 'Saluran, paving, dan sumur resapan', 3, 6, ['S6']],
      ['S9', 'Pembersihan, uji fungsi, dan serah terima', 1, 3, ['S7', 'S8']],
    ];
  }
  return [
    ['S1', 'Mobilisasi, pagar, site facility, dan pondasi tower crane', 3, 3, []],
    ['S2', 'Bored pile dan pile cap', 6, 9, ['S1']],
    ['S3', 'Dinding penahan tanah dan galian basement', 6, 8, ['S2']],
    ['S4', 'Struktur basement, raft, dan ramp', 6, 10, ['S3']],
    ['S5', 'Struktur atas 8 lantai', 16, 26, ['S4']],
    ['S6', 'Fasad dan curtain wall', 8, 10, ['S5']],
    ['S7', 'MEP, gas medis, dan HVAC ruang operasi', 12, 18, ['S4']],
    ['S8', 'Arsitektur dan finishing interior', 10, 12, ['S5']],
    ['S9', 'Lansekap, jalan lingkungan, dan drainase', 3, 2, ['S6']],
    ['S10', 'Testing, commissioning, dan serah terima', 2, 2, ['S7', 'S8', 'S9']],
  ];
}

export const SITE_ACT = 'S1';

function build(c) {
  const k = c.base / 9000;
  const S = (v) => Math.max(1, Math.round(v * k));
  const base = costed(acts(c).map(([id, name, dur, w, deps]) => ({ id, name, dur, w, deps })), c.base * 0.9);
  const site = {
    level: c.level, cols: c.cols, rows: c.rows, cell: c.cell, building: c.building, zones: c.zones, gates: c.gates,
    facilities: c.facilities, tc: c.tc, toiletGap: c.toiletGap, haulRef: c.haulRef, haulRate: c.haulRate, farM: c.farM, costK: c.costK,
    haulActs: c.haulActs, act: SITE_ACT, default: c.default, ref: c.ref,
  };
  // jadwal dan kontrak dari tata letak acuan, supaya kontrak cocok dengan rencana yang baik
  const refCalc = siteCalc(site, cleanSite(site, c.ref));
  const actsRef = base.map((a) => (c.haulActs.includes(a.id) ? { ...a, dur: Math.max(1, Math.round(a.dur * refCalc.durF)) } : a));
  const fw = forward(actsRef);
  const deadline = fw.finish + c.slack;
  const direct = base.reduce((s, a) => s + a.cost, 0) + refCalc.cost;
  const contract = r10(direct / 0.905 / 10) * 10;
  const m = c.cols * c.cell, n = c.rows * c.cell;

  const scenario = {
    site: true,
    id: c.key, key: c.key, level: c.level,
    short: c.short, tagline: c.focus, title: c.title, location: c.location, owner: c.owner,
    contract, deadline,
    penaltyPerWeek: Math.round(contract * 0.007),
    costScale: k,
    brief: [
      `${c.title}, ${c.location}. Nilai kontrak ${rpMiliar(contract)}.`,
      `Tapak ${m} × ${n} m, jalan umum di sisi depan. Geser ${c.facilities.length} fasilitas sementara ke posisi terbaik, pilih gerbang, lalu tekan Periksa.`,
      'Tata letak dinilai per kriteria (total 100): akses gerbang, kontrol keamanan, genangan, jarak aman BBM, sanitasi, urutan pekerjaan, dan efisiensi angkut material. Lulus dengan skor 80.',
      c.focus,
    ],
  };

  const materials = [
    { id: 'semen', name: 'Semen dan material kering di gudang', usedBy: c.level === 1 ? ['S2', 'S3', 'S5'] : ['S4', 'S5', c.key === 'site2' ? 'S7' : 'S8'], levels: buffer(S, 20, 45) },
    { id: 'besi', name: 'Besi beton di stockyard', usedBy: c.level === 1 ? ['S2', 'S3'] : ['S2', 'S4', 'S5'], levels: buffer(S, 25, 60) },
    { id: 'bbm', name: 'Solar genset dan alat berat', usedBy: c.level === 1 ? ['S1', 'S2'] : ['S1', 'S2', 'S3'], levels: buffer(S, 8, 18) },
  ];

  const risks = [
    { id: 'r_banjir', name: 'Genangan dan banjir di dalam tapak', response: 'Pompa, karung pasir, dan saluran sementara di titik rendah' },
    { id: 'r_api', name: 'Kebakaran di gudang atau tangki BBM', response: 'APAR, dinding tahan api, dan izin kerja panas (hot work permit)' },
    { id: 'r_curi', name: 'Pencurian material', response: 'Satpam 24 jam, CCTV, dan kontrol surat jalan di gerbang' },
    { id: 'r_k3', name: 'Kecelakaan kerja', response: 'Safety induction, jalur pejalan kaki terpisah, dan pengawas K3' },
    { id: 'r_warga', name: 'Keluhan warga dan lalu lintas', response: 'Sosialisasi, flagman, dan jam bongkar muat di luar jam sibuk' },
    { id: 'r_cuaca', name: 'Hujan deras saat pengecoran', response: 'Terpal cor dan jadwal cor fleksibel' },
    { id: 'r_kas', name: 'Pembayaran termin terlambat', response: 'Fasilitas kredit modal kerja' },
    c.tc ? { id: 'r_tc', name: 'Gangguan tower crane (angin, listrik, tabrakan jib)', response: 'Pembatas putar jib, anemometer, dan koordinasi PLN' }
      : { id: 'r_alat', name: 'Kerusakan alat (molen, bar bender, genset)', response: 'Kontrak alat cadangan dan perawatan harian' },
  ];

  const defaultPlan = {
    modes: Object.fromEntries(base.map((a) => [a.id, 'normal'])),
    buffers: { semen: 'sedang', besi: 'sedang', bbm: 'sedang' },
    risks: [], contingencyPct: 5, bim: 'tanpa',
    site: cleanSite(site, c.default),
  };

  const CT = c.key === 'site2' ? {
    S1: [{ type: 'izin', name: 'Izin lingkungan dan sosialisasi warga sekitar' }, { type: 'gambar', name: 'Denah site facility disetujui konsultan' }],
    S3: [{ type: 'gambar', name: 'Desain dinding penahan dan dewatering disetujui' }, { type: 'inspeksi', name: 'Survei rumah warga sebelum galian' }],
    S4: [{ type: 'area', name: 'Jalur ramp basement bebas fasilitas' }, { type: 'material', name: 'Besi raft dan waterstop tiba' }],
    S5: [{ type: 'alat', name: 'Mobile crane dan concrete pump siap' }],
    S7: [{ type: 'material', name: 'Material fasad dan keramik unit disetujui' }],
  } : c.level === 1 ? {
    S1: [{ type: 'izin', name: 'Izin pemakaian bahu jalan untuk gerbang proyek' }, { type: 'gambar', name: 'Denah site facility disetujui konsultan' }],
    S2: [{ type: 'gambar', name: 'Gambar pondasi revisi dari perencana' }, { type: 'alat', name: 'Molen dan vibrator siap' }],
    S3: [{ type: 'material', name: 'Besi beton tiba di stockyard' }, { type: 'inspeksi', name: 'Pemeriksaan bekisting dan tulangan kolom' }],
    S5: [{ type: 'material', name: 'Bata ringan dan mortar tiba' }],
    S6: [{ type: 'gambar', name: 'Shop drawing plumbing dan ground tank' }, { type: 'area', name: 'Area ground tank bebas fasilitas' }],
    S7: [{ type: 'material', name: 'Keramik dan cat disetujui owner' }],
    S8: [{ type: 'area', name: 'Halaman bebas material dan fasilitas' }],
  } : {
    S1: [{ type: 'izin', name: 'Izin operasi tower crane dan rekomendasi PLN' }, { type: 'gambar', name: 'Denah site facility dan zona putar jib disetujui' }],
    S2: [{ type: 'alat', name: 'Mesin bor dan crane servis siap' }, { type: 'gambar', name: 'Data penyelidikan tanah disetujui' }],
    S3: [{ type: 'gambar', name: 'Desain dinding penahan dan dewatering disetujui' }, { type: 'inspeksi', name: 'Survei bangunan RS lama sebelum galian' }],
    S4: [{ type: 'area', name: 'Jalur ramp basement bebas fasilitas' }, { type: 'material', name: 'Besi raft dan waterstop tiba' }],
    S5: [{ type: 'alat', name: 'Tower crane lolos uji beban' }, { type: 'tenaga', name: 'Operator TC dan rigger bersertifikat' }],
    S7: [{ type: 'gambar', name: 'Shop drawing gas medis disetujui' }],
    S8: [{ type: 'material', name: 'Material finishing antibakteri disetujui' }],
    S9: [{ type: 'area', name: 'Halaman bebas fasilitas sementara' }],
  };

  const cs = c.cell, B = c.building;
  const H = (c.building.floors || 3) * 4;
  const toW = (x, y) => [(x - c.cols / 2) * cs, 0, (y - c.rows / 2) * cs];
  const clashes = [
    { act: 'S6', name: 'Jalur pipa air bersih menabrak pondasi kolom tepi', pos: toW(B.x, B.y + B.h).map((v, i) => (i === 1 ? 1 : v)) },
    { act: c.level === 1 ? 'S3' : 'S5', name: 'Balok tepi menabrak bukaan tangga darurat', pos: toW(B.x + B.w / 2, B.y).map((v, i) => (i === 1 ? H * 0.6 : v)) },
  ];

  const siteGame = { ...c, site, deadline, schedule: fw, k, contract };
  return { scenario, activities: base, materials, risks, defaultPlan, constraints: CT, clashes, siteGame, site };
}

const LIVE = LEVELS.filter((c) => !c.draft);
export const SITE_LEVELS = LIVE.map((c) => c.key);
export const SITES = Object.fromEntries(LIVE.map((c) => [c.key, build(c)]));
/** Level yang sudah dirancang tetapi belum dibuka (dipakai uji dan pengembangan level berikutnya). */
export const SITE_DRAFTS = Object.fromEntries(LEVELS.filter((c) => c.draft).map((c) => [c.key, build(c)]));
