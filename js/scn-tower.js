// Jalur Gedung Tinggi, Level 2 sampai 7. Level 1 adalah skenario "Gedung Kantor 4 Lantai" di data.js.
// Setiap level dibangkitkan dari parameter (jumlah lantai, basement, metode basement) supaya data jadwal,
// biaya, material, risiko, hambatan lean, dan clash BIM konsisten dan mudah diseimbangkan.
// Semua angka biaya dalam juta rupiah (Rp jt), waktu dalam minggu.

/** Ukuran model 3D gedung tinggi; dipakai juga untuk posisi clash di lapisan BIM. */
export const TOWER_GEOM = { W: 26, D: 18, H: 3.2 };

const LEVELS = [
  {
    key: 'gedung8', level: 2, floors: 8, basements: 1, method: 'open-cut',
    short: '8 lantai + 1 basement', title: 'Gedung Kantor 8 Lantai + 1 Basement',
    location: 'Depok, Jawa Barat', owner: 'PT Margonda Griya',
    contract: 48000, cycle: 1.25, slack: 2,
    wall: 'Galian open cut dan dewatering', pile: 'Pondasi bored pile',
    focus: 'Mulai ada bored pile dan dewatering. Galian open cut dengan lereng, jadi lahan proyek terpakai untuk galian.',
  },
  {
    key: 'gedung12', level: 3, floors: 12, basements: 2, method: 'bottom-up',
    short: '12 lantai + 2 basement', title: 'Gedung Kantor 12 Lantai + 2 Basement',
    location: 'Jakarta Selatan', owner: 'PT Kuningan Sentra',
    contract: 96000, cycle: 1.1, slack: 2,
    wall: 'Soldier pile dan ground anchor', pile: 'Pondasi bored pile',
    focus: 'Basement 2 lapis bottom-up dengan soldier pile dan ground anchor. Tower crane dan siklus pengecoran per lantai mulai menentukan jalur kritis.',
  },
  {
    key: 'gedung18', level: 4, floors: 18, basements: 2, method: 'bottom-up', jump: true,
    short: '18 lantai, jump form', title: 'Gedung Kantor 18 Lantai + 2 Basement',
    location: 'Jakarta Pusat', owner: 'PT Thamrin Properti',
    contract: 165000, cycle: 1.0, slack: 2,
    wall: 'Soldier pile dan ground anchor', pile: 'Pondasi bored pile',
    focus: 'Core wall memakai jump form dengan target siklus lantai 7 hari. MEP dan fasad mulai berjalan mengikuti struktur, tidak menunggu topping off.',
  },
  {
    key: 'gedung24', level: 5, floors: 24, basements: 3, method: 'bottom-up', jump: true,
    short: '24 lantai, D-wall', title: 'Gedung Kantor 24 Lantai + 3 Basement',
    location: 'Jakarta Selatan (TB Simatupang)', owner: 'PT Simatupang Office Park',
    contract: 260000, cycle: 0.9, slack: 1,
    wall: 'Diaphragm wall dan strutting baja', pile: 'Pondasi bored pile',
    focus: 'Basement 3 lapis bottom-up di dalam diaphragm wall dengan strutting. Logistik vertikal (passenger hoist, concrete pump statis) dan recovery kurva S menjadi tantangan utama.',
  },
  {
    key: 'gedung30', level: 6, floors: 30, basements: 3, method: 'semi-top-down', jump: true,
    short: '30 lantai semi top-down', title: 'Gedung Kantor 30 Lantai + 3 Basement (semi top-down)',
    location: 'Jakarta Pusat (Sudirman)', owner: 'PT Sudirman Tower',
    contract: 360000, cycle: 0.85, slack: 1,
    wall: 'Diaphragm wall', pile: 'Bored pile dan king post',
    focus: 'Semi top-down: pelat lantai dasar dicor lebih dulu, lalu galian basement di bawahnya. Struktur atas zona bawah berjalan paralel, zona berikutnya menunggu basement selesai.',
  },
  {
    key: 'gedung36', level: 7, floors: 36, basements: 4, method: 'top-down', jump: true,
    short: '36 lantai top-down', title: 'Gedung 36 Lantai + 4 Basement (full top-down)',
    location: 'Jakarta Selatan (Mega Kuningan)', owner: 'PT Mega Kuningan Tower',
    contract: 480000, cycle: 0.8, slack: 1,
    wall: 'Diaphragm wall', pile: 'Bored pile dan king post kolom baja',
    focus: 'Full top-down: D-wall dan king post kolom baja, pekerjaan atas dan galian bawah berjalan bersamaan. Risiko tinggi pada dewatering, ventilasi galian, keterbatasan bukaan untuk alat, dan sinkronisasi jalur kritis.',
  },
];

const topDown = (c) => c.method === 'top-down' || c.method === 'semi-top-down';
const r10 = (v) => Math.max(10, Math.round(v / 10) * 10);

/** Daftar paket pekerjaan dan peta peran tiap paket (dipakai kejadian dan model 3D). */
function buildActivities(c) {
  const F = c.floors;
  const up = F * c.cycle; // total minggu struktur atas
  const z = [Math.ceil(up * 0.36), Math.ceil(up * 0.33), Math.max(2, Math.ceil(up * 0.31) + 1)];
  const zf = [Math.round(F / 3), Math.round(F / 3)]; zf.push(F - zf[0] - zf[1]);
  const zName = (i) => {
    const a = i === 0 ? 1 : zf.slice(0, i).reduce((s, x) => s + x, 0) + 1;
    const b = zf.slice(0, i + 1).reduce((s, x) => s + x, 0);
    return `${c.jump && i === 0 ? 'Core wall jump form dan struktur' : 'Struktur'} lantai ${a} sampai ${b}${i === 2 ? ' dan atap' : ''}`;
  };
  const fas = Math.max(3, Math.round(F * 0.42) + 1);
  const mep = Math.max(4, Math.round(F * 0.5) + 2);
  const fin = Math.max(3, Math.round(F * 0.35) + 2);
  const test = F >= 24 ? 3 : 2;
  const pileDur = 3 + Math.round(c.basements * 1.3 + F / 12);
  const wallDur = c.method === 'open-cut' ? 3 : 3 + c.basements + (F >= 24 ? 2 : 0);
  // bobot biaya: proporsi biaya langsung
  const w = { pile: 7 + c.basements, wall: c.method === 'open-cut' ? 3 : 4 + c.basements * 1.5, base: c.basements * 3.2, up: 34, fas: 12, mep: 19, fin: 12, test: 2 };

  const A = [];
  const role = { pile: 'P1', wall: 'P2', up: ['P4', 'P5', 'P6'], fas: 'P7', mep: 'P8', fin: 'P9', test: 'P10' };
  if (!topDown(c)) {
    A.push({ id: 'P1', name: `Persiapan, mobilisasi, dan ${c.pile.toLowerCase()}`, dur: pileDur, w: w.pile, deps: [] });
    A.push({ id: 'P2', name: c.wall, dur: wallDur, w: w.wall, deps: ['P1'] });
    A.push({ id: 'P3', name: `Galian dan struktur basement (${c.basements} lapis, bottom-up)`, dur: 3 + c.basements * 3, w: w.base, deps: ['P2'] });
    A.push({ id: 'P4', name: zName(0), dur: z[0], w: w.up * 0.36, deps: ['P3'] });
    A.push({ id: 'P5', name: zName(1), dur: z[1], w: w.up * 0.33, deps: ['P4'] });
    A.push({ id: 'P6', name: zName(2), dur: z[2], w: w.up * 0.31, deps: ['P5'] });
    // high-rise: fasad dan MEP mengikuti struktur (mulai setelah zona tengah), mid-rise menunggu topping off
    const follow = c.jump ? ['P5'] : ['P6'];
    A.push({ id: 'P7', name: c.floors >= 18 ? 'Fasad curtain wall unitized' : 'Fasad dan jendela', dur: fas, w: w.fas, deps: follow });
    A.push({ id: 'P8', name: 'Mekanikal, elektrikal, plambing, dan lift', dur: mep, w: w.mep, deps: follow });
    A.push({ id: 'P9', name: 'Finishing arsitektur', dur: fin, w: w.fin, deps: ['P6', 'P7', 'P8'] });
    A.push({ id: 'P10', name: 'Testing, commissioning, SLF, serah terima', dur: test, w: w.test, deps: ['P9'] });
    role.base = 'P3';
  } else {
    const semi = c.method === 'semi-top-down';
    A.push({ id: 'P1', name: `Persiapan, mobilisasi, ${c.pile.toLowerCase()}`, dur: pileDur + 1, w: w.pile + 2, deps: [] });
    A.push({ id: 'P2', name: c.wall, dur: wallDur, w: w.wall, deps: ['P1'] });
    A.push({ id: 'P11', name: 'Pelat lantai dasar (top-down) dan bukaan alat', dur: 3, w: 2.5, deps: ['P2'] });
    A.push({ id: 'P3', name: `Galian top-down dan pelat basement B1 sampai B${c.basements}`, dur: 2 + c.basements * 3, w: w.base, deps: ['P11'] });
    A.push({ id: 'P12', name: 'Pelat dasar basement (raft) dan kolom basement', dur: 3 + Math.round(c.basements / 2), w: 3, deps: ['P3'] });
    A.push({ id: 'P4', name: zName(0), dur: z[0], w: w.up * 0.36, deps: ['P11'] });
    A.push({ id: 'P5', name: zName(1), dur: z[1], w: w.up * 0.33, deps: semi ? ['P4', 'P12'] : ['P4'] });
    A.push({ id: 'P6', name: zName(2), dur: z[2], w: w.up * 0.31, deps: ['P5'] });
    A.push({ id: 'P7', name: 'Fasad curtain wall unitized', dur: fas, w: w.fas, deps: ['P5'] });
    A.push({ id: 'P8', name: 'Mekanikal, elektrikal, plambing, dan lift', dur: mep, w: w.mep, deps: ['P5', 'P12'] });
    A.push({ id: 'P9', name: 'Finishing arsitektur', dur: fin, w: w.fin, deps: ['P6', 'P7', 'P8'] });
    A.push({ id: 'P10', name: 'Testing, commissioning, SLF, serah terima', dur: test, w: w.test, deps: ['P9'] });
    role.base = 'P3'; role.ground = 'P11'; role.raft = 'P12';
  }
  // urutkan agar pendahulu selalu lebih dulu (dibutuhkan buildSchedule)
  const out = [];
  const left = [...A];
  while (left.length) {
    const i = left.findIndex((a) => a.deps.every((d) => out.some((o) => o.id === d)));
    out.push(left.splice(i, 1)[0]);
  }
  const total = out.reduce((s, a) => s + a.w, 0);
  const direct = c.contract * (topDown(c) ? 0.915 : 0.925); // top-down: ruang biaya sedikit lebih longgar untuk kejadian berat
  const acts = out.map((a) => ({ id: a.id, name: a.name, dur: a.dur, cost: r10((direct * a.w) / total), deps: a.deps }));
  return { acts, role, zf };
}

/** Jadwal mode normal (maju) untuk menghitung batas waktu dan jendela kejadian. */
function forward(acts) {
  const end = {};
  for (const a of acts) end[a.id] = Math.max(0, ...a.deps.map((d) => end[d])) + a.dur;
  const start = Object.fromEntries(acts.map((a) => [a.id, end[a.id] - a.dur]));
  return { start, end, finish: Math.max(...Object.values(end)) };
}

function build(c) {
  const { acts, role, zf } = buildActivities(c);
  const fw = forward(acts);
  const deadline = fw.finish + c.slack;
  const k = c.contract / 12000; // faktor skala biaya terhadap Level 1
  const S = (v) => Math.max(1, Math.round(v * k));
  const upIds = role.up;
  const structIds = [role.base, ...upIds, ...(role.ground ? [role.ground] : []), ...(role.raft ? [role.raft] : [])];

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
    costScale: k, // biaya kejadian diskalakan terhadap Level 1; dipakai untuk menilai seberapa merugikan sebuah keputusan
    brief: [
      `Gedung kantor ${c.floors} lantai dengan ${c.basements} lapis basement, metode basement ${c.method === 'open-cut' ? 'open cut' : c.method === 'bottom-up' ? 'bottom-up' : c.method === 'semi-top-down' ? 'semi top-down' : 'full top-down'}. ${c.wall}.`,
      `Nilai kontrak Rp${(c.contract / 1000).toLocaleString('id-ID')} miliar, durasi ${deadline} minggu. Denda keterlambatan 1 permil nilai kontrak per hari.`,
      `Biaya langsung rencana awal sekitar Rp${Math.round(acts.reduce((s, a) => s + a.cost, 0) / 1000).toLocaleString('id-ID')} miliar. Sisanya untuk stok pengaman, kontingensi, BIM, dan keuntungan.`,
      c.focus,
    ],
  };

  const materials = [
    { id: 'besi', name: 'Besi beton ulir (D13 sampai D32)', usedBy: structIds, levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: S(40), cover: 1 }, tinggi: { cost: S(90), cover: 2 } } },
    { id: 'beton', name: 'Beton ready-mix dan bekisting sistem', usedBy: [role.pile, role.wall, ...structIds], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: S(20), cover: 1 }, tinggi: { cost: S(45), cover: 2 } } },
    { id: 'fasad', name: c.floors >= 18 ? 'Panel curtain wall dan kaca' : 'Kusen, kaca, dan panel fasad', usedBy: [role.fas], levels: { rendah: { cost: 0, cover: 0 }, sedang: { cost: S(20), cover: 1 }, tinggi: { cost: S(45), cover: 2 } } },
  ];

  const risks = [
    { id: 'r_besi', name: 'Keterlambatan pasokan besi', response: 'Kontrak pemasok cadangan' },
    { id: 'r_tanah', name: 'Kondisi tanah dan air tanah berbeda dari data', response: 'Penyelidikan tanah tambahan dan uji pompa sebelum galian' },
    { id: 'r_dewater', name: 'Rembesan air tanah dan kegagalan dewatering', response: 'Deep well cadangan, genset, dan monitoring muka air tanah' },
    { id: 'r_crane', name: 'Tower crane rusak atau berhenti', response: 'Kontrak servis 24 jam dan suku cadang kritis di lokasi' },
    { id: 'r_cuaca', name: 'Hujan deras dan angin kencang', response: 'Tenda cor, anemometer, dan jadwal angkat fleksibel' },
    { id: 'r_k3', name: 'Kecelakaan kerja di ketinggian', response: 'Safety net, inspeksi perancah harian, dan safety talk' },
    { id: 'r_bim', name: 'Clash antara MEP dan struktur', response: 'Koordinasi model BIM sebelum pemasangan' },
    { id: 'r_fasad', name: 'Keterlambatan panel fasad dari pabrik', response: 'Slot produksi cadangan dan mock-up disetujui lebih awal' },
    { id: 'r_kas', name: 'Pembayaran termin terlambat', response: 'Fasilitas kredit modal kerja' },
  ];
  if (topDown(c)) risks.splice(3, 0, { id: 'r_gas', name: 'Udara buruk dan gas di galian tertutup', response: 'Ventilasi mekanis, gas detector, dan izin kerja ruang terbatas' });

  const defaultPlan = {
    modes: Object.fromEntries(acts.map((a) => [a.id, 'normal'])),
    buffers: { besi: 'sedang', beton: 'sedang', fasad: 'sedang' },
    risks: [],
    contingencyPct: 5,
    bim: 'tanpa',
  };

  const CT = {
    P1: [{ type: 'izin', name: 'IMB/PBG dan izin galian terbit' }, { type: 'alat', name: 'Mesin bor dan crane servis dimobilisasi' }],
    P2: c.method === 'open-cut'
      ? [{ type: 'gambar', name: 'Desain lereng galian dan sumur dewatering disetujui' }, { type: 'alat', name: 'Pompa submersible dan genset siap' }]
      : [{ type: 'gambar', name: `Shop drawing ${c.wall.toLowerCase()} disetujui` }, { type: 'alat', name: c.wall.startsWith('Diaphragm') ? 'Grab D-wall dan plant bentonit siap' : 'Mesin bor anchor dan jack uji siap' }],
    P3: [{ type: 'inspeksi', name: 'Hasil monitoring inclinometer dan muka air tanah diterima' }, { type: 'area', name: 'Jalur truk tanah buang dan jam operasional disepakati' }],
    P4: [{ type: 'alat', name: c.jump ? 'Jump form core wall dirakit dan diuji' : 'Tower crane berdiri dan lolos uji beban' }, { type: 'gambar', name: 'Shop drawing pembesian kolom dan pelat zona bawah disetujui' }],
    P5: [{ type: 'material', name: 'Besi dan bekisting sistem untuk zona tengah tersedia' }, { type: 'tenaga', name: 'Regu besi dan bekisting tambahan dipastikan' }],
    P6: [{ type: 'alat', name: 'Concrete pump statis dan pipa vertikal terpasang' }, { type: 'gambar', name: 'RFI detail atap dan ruang mesin lift terjawab' }],
    P7: [{ type: 'material', name: 'Mock-up fasad lolos uji kedap air' }, { type: 'alat', name: 'Gondola atau monorail fasad terpasang' }],
    P8: [{ type: 'gambar', name: 'Gambar MEP terkoordinasi, bebas clash' }, { type: 'tenaga', name: 'Subkontraktor MEP dan lift dimobilisasi' }],
    P9: [{ type: 'material', name: 'Sampel material finishing disetujui owner' }, { type: 'area', name: 'Area finishing bebas dari pekerjaan MEP' }],
    P10: [{ type: 'inspeksi', name: 'Jadwal uji fire system dan commissioning disepakati' }, { type: 'izin', name: 'Dokumen SLF dan as-built siap' }],
    P11: [{ type: 'gambar', name: 'Desain bukaan alat dan transfer beban king post disetujui' }, { type: 'inspeksi', name: 'Verticality king post diukur dan diterima' }],
    P12: [{ type: 'material', name: 'Waterproofing raft dan besi pelat dasar tiba' }, { type: 'alat', name: 'Ventilasi dan penerangan galian terpasang' }],
  };
  const constraints = Object.fromEntries(acts.map((a) => [a.id, CT[a.id]]));

  const { W, D, H } = TOWER_GEOM;
  const yz = (i) => (zf.slice(0, i).reduce((s, x) => s + x, 0) + 1) * H;
  const clashes = [
    { act: role.base, name: 'Sleeve pipa drainase basement menabrak balok transfer', pos: [-W / 4, -H * 0.6, 0] },
    { act: upIds[1], name: 'Bukaan shaft MEP bergeser dari gambar struktur', pos: [-W / 2 + 4, yz(1) + H, -D / 4] },
    { act: role.mep, name: 'Ducting AC lantai tipikal menabrak balok anak', pos: [W / 4, yz(1) + 2 * H, 0] },
    { act: role.fin, name: 'Plafon koridor menabrak jalur sprinkler', pos: [0, yz(2) + H, D / 4] },
  ];

  const tower = { ...c, role, zf, deadline, schedule: fw, k };
  return { scenario, activities: acts, materials, risks, defaultPlan, constraints, clashes, tower };
}

export const TOWER_LEVELS = LEVELS.map((c) => c.key);
export const TOWERS = Object.fromEntries(LEVELS.map((c) => [c.key, build(c)]));
