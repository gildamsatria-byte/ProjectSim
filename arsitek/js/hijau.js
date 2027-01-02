// Jalur Sustainability ArsitekSim: orientasi, selubung bangunan (OTTV), bukaan, air hujan, dan bangunan gedung hijau.
// Modul murni (tanpa DOM), dipakai browser dan server seperti engine.js.
//
// Acuan angka:
//   SNI 6389:2020 Konservasi energi selubung bangunan: OTTV = α·Uw·(1−WWR)·TDEk + WWR·Uf·ΔT + WWR·SC·SF, batas 35 W/m²,
//     ΔT 5 K, TDEk dinding 15 / 12 / 10 (berat < 125, 126–195, > 195 kg/m²), SF Jakarta U 148, T 171, S 112, B 197 W/m²,
//     absorptansi cat (putih kilap 0,25, putih semi kilap 0,30, hijau muda 0,47, hitam merata 0,95).
//   Permen PUPR No. 21 Tahun 2021 Penilaian Kinerja Bangunan Gedung Hijau: OTTV ≤ 35 W/m², WWR < 30%, albedo atap ≥ 0,3,
//     fixture hemat air ≥ 25%, ruang terbuka hijau, pengelolaan air hujan.
//   SNI 03-6572-2001 ventilasi alami (bukaan ≥ 5% luas lantai), SNI 8456:2017 sumur resapan air hujan.
// Penyederhanaan: SC efektif peneduh horizontal diringkas dari tabel SNI menjadi empat pilihan P/H; harga material contoh.

const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fm = (x, n = 1) => (Math.round(x * 10 ** n) / 10 ** n).toLocaleString('id-ID');
const pct = (x) => fm(x * 100, 0) + '%';

export const SIDES = ['U', 'S', 'T', 'B'];
export const SIDE_NAME = { U: 'utara', S: 'selatan', T: 'timur', B: 'barat' };
export const SF = { U: 148, S: 112, T: 171, B: 197 };   // SNI 6389:2020 Tabel 8, Jakarta (W/m²)
export const DT = 5;                                    // beda temperatur perencanaan (K)
export const OTTV_MAX = 35;
export const WELL = { dia: 1, depth: 2, vol: Math.PI * 0.25 * 2, price: 4 };   // sumur resapan Ø 1 m, dalam 2 m

export const GLASS = [
  { id: 'bening', label: 'Kaca bening 6 mm', sc: 0.95, u: 5.8, price: 0.35 },
  { id: 'warna', label: 'Kaca berwarna (tinted) 6 mm', sc: 0.7, u: 5.8, price: 0.5 },
  { id: 'reflektif', label: 'Kaca reflektif 6 mm', sc: 0.45, u: 5.6, price: 0.75 },
  { id: 'lowe', label: 'Kaca ganda low-e', sc: 0.3, u: 1.9, price: 1.6 },
];
export const WALL = [
  { id: 'bata', label: 'Bata merah diplester 15 cm', u: 2.6, mass: 230, tdek: 10, price: 0.25 },
  { id: 'ringan', label: 'Bata ringan diplester 10 cm', u: 1.3, mass: 110, tdek: 15, price: 0.22 },
  { id: 'panel', label: 'Panel berinsulasi 10 cm', u: 0.5, mass: 40, tdek: 15, price: 0.9 },
];
export const COLOR = [
  { id: 'putih', label: 'Putih kilap', a: 0.25 },
  { id: 'putih-semi', label: 'Putih semi kilap', a: 0.3 },
  { id: 'hijau-muda', label: 'Hijau muda', a: 0.47 },
  { id: 'hitam', label: 'Hitam merata', a: 0.95 },
];
export const ROOF = [
  { id: 'metal-putih', label: 'Atap metal putih (cool roof)', albedo: 0.7 },
  { id: 'genteng-terang', label: 'Genteng beton warna terang', albedo: 0.35 },
  { id: 'genteng-gelap', label: 'Genteng atau aspal gelap', albedo: 0.1 },
];
// P/H = kedalaman peneduh horizontal dibagi tinggi jendela. f = pengali SC (SC efektif peneduh luar).
export const SHADE = [
  { v: 0, label: 'Tanpa peneduh', f: 1, price: 0 },
  { v: 0.25, label: 'Peneduh P/H 0,25', f: 0.85, price: 0.2 },
  { v: 0.5, label: 'Peneduh P/H 0,5', f: 0.72, price: 0.35 },
  { v: 1, label: 'Peneduh P/H 1,0', f: 0.55, price: 0.6 },
];
export const FIXTURE = [
  { id: 'standar', label: 'Standar', save: 0 },
  { id: 'hemat', label: 'Hemat air (dual flush, kran aerator)', save: 25 },
  { id: 'super', label: 'Sangat hemat (urinal tanpa air, sensor)', save: 50 },
];

export const HIJAU = {
  'ars-hijau1': {
    kind: 'hijau',
    title: 'Rumah tropis hemat energi',
    short: 'Rumah 12 × 8 m, 2 lantai',
    brief: 'Rumah dua lantai berdenah 12 × 8 m di Jakarta, tanpa AC di ruang keluarga. Klien ingin rumah yang sejuk dan terang tanpa banyak listrik. Tentukan arah massa, jendela tiap fasad, peneduh, bukaan ventilasi, warna, dan sumur resapan untuk air hujan dari atap dan halaman.',
    fungsi: 'Hunian rumah tinggal',
    L: 12, Wd: 8, floors: 2, floorH: 3.2, paved: 24, rainDepth: 0.05,
    envelope: false, fixtures: false, site: null, budget: null,
    weights: { orient: 15, shade: 15, barat: 10, daylight: 10, vent: 20, color: 10, hitung: 10, rain: 10 },
    example: { orient: 'us', wwrU: 15, wwrS: 15, wwrT: 5, wwrB: 5, shU: 0.5, shS: 0.5, shT: 0.5, shB: 0.5, color: 'putih-semi', roof: 'genteng-terang', vent: 10, cross: true, rainV: 6, wells: 4 },
  },
  'ars-hijau2': {
    kind: 'hijau',
    title: 'Selubung kantor ber-AC',
    short: 'Kantor 40 × 16 m, OTTV',
    brief: 'Kantor sewa 4 lantai berdenah 40 × 16 m di Jakarta, seluruhnya ber-AC. Pemilik ingin fasad yang terang, tetapi beban pendinginnya harus kecil. Pilih arah massa, WWR tiap fasad, jenis kaca, peneduh, dinding, dan warna supaya OTTV memenuhi SNI 6389:2020, tanpa melewati anggaran fasad.',
    fungsi: 'Perkantoran',
    L: 40, Wd: 16, floors: 4, floorH: 4, paved: 0, rainDepth: 0,
    envelope: true, fixtures: false, site: null, budget: 750,
    weights: { ottv: 35, wwr: 10, daylight: 15, orient: 10, color: 5, budget: 25 },
    example: { orient: 'us', wwrU: 30, wwrS: 30, wwrT: 10, wwrB: 10, shU: 0.5, shS: 0.5, shT: 0.5, shB: 0.5, glass: 'warna', wall: 'ringan', color: 'putih-semi' },
  },
  'ars-hijau3': {
    kind: 'hijau',
    title: 'Gedung kantor hijau (BGH)',
    short: 'Kantor 8 lantai, tapak 72 × 50 m',
    brief: 'Gedung kantor 8 lantai berdenah 48 × 20 m di tapak 72 × 50 m, diajukan sebagai Bangunan Gedung Hijau. Selain selubung, Anda harus mengatur ruang terbuka hijau, air hujan dari atap dan perkerasan, fixture hemat air, dan warna atap, dengan anggaran terbatas.',
    fungsi: 'Perkantoran (BGH)',
    L: 48, Wd: 20, floors: 8, floorH: 4, rainDepth: 0.05,
    site: { W: 72, D: 50, pavedMin: 1500 },
    envelope: true, fixtures: true, budget: 2300, fixtureCost: { standar: 0, hemat: 150, super: 420 }, tankPrice: 2.5,
    weights: { ottv: 15, wwr: 5, daylight: 10, color: 10, water: 10, green: 10, hitung: 5, rain: 10, budget: 25 },
    example: { orient: 'us', wwrU: 30, wwrS: 30, wwrT: 10, wwrB: 10, shU: 0.5, shS: 0.5, shT: 0.5, shB: 0.5, glass: 'warna', wall: 'ringan', color: 'putih-semi', roof: 'metal-putih', fixture: 'hemat', green: 900, rainV: 135, tank: 60, wells: 48 },
  },  'ars-hijau4': {
    kind: 'hijau',
    title: 'Hotel dengan fasad menghadap barat',
    short: 'Hotel 36 × 14 m, 6 lantai',
    brief: 'Hotel 6 lantai berdenah 36 × 14 m di kavling Jakarta yang memanjang utara-selatan, jadi fasad panjangnya terpaksa menghadap timur dan barat. Setiap kamar ada di fasad panjang dan butuh jendela. Arah massa tidak bisa diubah: pakai WWR, kaca, peneduh, dinding, dan warna supaya OTTV tetap memenuhi SNI 6389:2020 dalam anggaran fasad.',
    fungsi: 'Hotel',
    L: 36, Wd: 14, floors: 6, floorH: 3.5, paved: 0, rainDepth: 0,
    fixedOrient: 'tb', orientNote: 'Kavling memanjang utara-selatan, jadi fasad panjang menghadap timur dan barat.',
    daylightSides: ['T', 'B'], daylightStrict: true,
    daylightNote: 'Kamar hotel berjajar di kedua fasad panjang, jadi setiap kamar mendapat cahaya dan pemandangan dari timur atau barat. WWR fasad timur dan barat masing-masing minimal 20% supaya kamar tidak suram. Karena jendelanya harus ada di sisi yang paling panas, kaca dan peneduh yang bekerja keras.',
    envelope: true, fixtures: false, site: null, budget: 800,
    weights: { ottv: 25, wwr: 10, daylight: 25, shade: 10, color: 5, budget: 25 },
    example: { orient: 'tb', wwrU: 10, wwrS: 10, wwrT: 25, wwrB: 25, shU: 0.5, shS: 0.5, shT: 0.5, shB: 0.5, glass: 'warna', wall: 'ringan', color: 'putih-semi' },
  },
  'ars-hijau5': {
    kind: 'hijau',
    title: 'Retrofit kantor lama',
    short: 'Retrofit kantor 50 × 20 m, 8 lantai',
    brief: 'Gedung kantor 8 lantai tahun 1990-an berdenah 50 × 20 m di Jakarta akan diremajakan. Fasadnya kaca bening tanpa peneduh dan dinding bata lama tetap dipertahankan. Dengan anggaran terbatas, pilih kaca pengganti, WWR baru (jendela boleh ditutup sebagian), peneduh, warna cat, dan fixture toilet supaya lulus OTTV dan kriteria hemat air.',
    fungsi: 'Perkantoran (retrofit)',
    L: 50, Wd: 20, floors: 8, floorH: 4, paved: 0, rainDepth: 0,
    fixedOrient: 'us', orientNote: 'Gedung sudah berdiri dengan fasad panjang menghadap utara dan selatan.',
    existingWall: 'bata',
    envelope: true, fixtures: true, site: null, budget: 700, fixtureCost: { standar: 0, hemat: 120, super: 360 },
    weights: { ottv: 25, wwr: 10, daylight: 15, color: 5, water: 15, budget: 30 },
    example: { orient: 'us', wwrU: 25, wwrS: 25, wwrT: 10, wwrB: 10, shU: 0, shS: 0, shT: 0.5, shB: 0.5, glass: 'warna', wall: 'bata', color: 'putih-semi', fixture: 'hemat' },
  },
  'ars-hijau6': {
    kind: 'hijau',
    title: 'Rumah sakit hijau (BGH)',
    short: 'RS 6 lantai, tapak 90 × 60 m',
    brief: 'Rumah sakit 6 lantai berdenah 60 × 18 m di tapak 90 × 60 m, diajukan sebagai Bangunan Gedung Hijau. Rumah sakit butuh jalur ambulans dan parkir luas, jadi perkerasan paling sedikit 1.800 m², dan hujan rencana di kawasan ini 60 mm. Atur arah massa, selubung, taman, air hujan, fixture hemat air, dan warna atap dalam satu anggaran.',
    fungsi: 'Rumah sakit (BGH)',
    L: 60, Wd: 18, floors: 6, floorH: 4.2, rainDepth: 0.06,
    site: { W: 90, D: 60, pavedMin: 1800 },
    envelope: true, fixtures: true, budget: 2250, fixtureCost: { standar: 0, hemat: 180, super: 480 }, tankPrice: 2.5,
    weights: { ottv: 15, wwr: 5, daylight: 10, orient: 5, shade: 5, color: 5, water: 5, green: 10, hitung: 5, rain: 10, budget: 25 },
    example: { orient: 'us', wwrU: 20, wwrS: 20, wwrT: 10, wwrB: 10, shU: 0.5, shS: 0.5, shT: 0.5, shB: 0.5, glass: 'warna', wall: 'ringan', color: 'putih-semi', roof: 'metal-putih', fixture: 'hemat', green: 1100, rainV: 258, tank: 100, wells: 101 },
  },
  'ars-hijau7': {
    kind: 'hijau',
    title: 'Kantor pusat 16 lantai (BGH)',
    short: 'Kantor 16 lantai, tapak 80 × 70 m',
    brief: 'Kantor pusat 16 lantai berdenah 54 × 24 m di tapak 80 × 70 m, target Bangunan Gedung Hijau. Kawasan ini sering banjir, jadi hujan rencananya 70 mm. Fasadnya sangat luas, jadi setiap pilihan kaca dan peneduh langsung terasa di anggaran. Semua kriteria berlaku: orientasi, OTTV, WWR, cahaya alami, peneduh, warna, taman, air hujan, fixture hemat air, dan anggaran.',
    fungsi: 'Perkantoran (BGH)',
    L: 54, Wd: 24, floors: 16, floorH: 4, rainDepth: 0.07,
    site: { W: 80, D: 70, pavedMin: 1400 },
    envelope: true, fixtures: true, budget: 4400, fixtureCost: { standar: 0, hemat: 300, super: 800 }, tankPrice: 2.5,
    weights: { ottv: 10, wwr: 5, daylight: 10, orient: 5, shade: 5, color: 5, water: 5, green: 10, hitung: 5, rain: 15, budget: 25 },
    example: { orient: 'us', wwrU: 20, wwrS: 20, wwrT: 10, wwrB: 10, shU: 0.5, shS: 0.5, shT: 0.5, shB: 0.5, glass: 'warna', wall: 'ringan', color: 'putih-semi', roof: 'metal-putih', fixture: 'hemat', green: 1200, rainV: 308, tank: 100, wells: 133 },
  },
};

const pick = (list, id, dflt) => list.find((o) => o.id === id) || list.find((o) => o.id === dflt);

export function cleanHijau(sc, d) {
  d = d && typeof d === 'object' ? d : {};
  const out = { orient: sc.fixedOrient || (d.orient === 'tb' ? 'tb' : 'us') };
  for (const s of SIDES) {
    out['wwr' + s] = clamp(Math.round(num(d['wwr' + s], 20)), 0, 90);
    const v = num(d['sh' + s], 0);
    out['sh' + s] = SHADE.some((o) => o.v === v) ? v : 0;
  }
  out.glass = pick(GLASS, d.glass, 'bening').id;
  out.wall = sc.existingWall || pick(WALL, d.wall, 'bata').id;
  out.color = pick(COLOR, d.color, 'hitam').id;
  out.roof = pick(ROOF, d.roof, 'genteng-gelap').id;
  out.fixture = pick(FIXTURE, d.fixture, 'standar').id;
  out.vent = clamp(num(d.vent, 0), 0, 1000);
  out.cross = d.cross === true;
  out.rainV = d.rainV === '' || d.rainV == null ? null : clamp(num(d.rainV, 0), 0, 100000);
  out.wells = clamp(Math.round(num(d.wells)), 0, 400);
  out.tank = clamp(Math.round(num(d.tank)), 0, 2000);
  const greenMax = sc.site ? sc.site.W * sc.site.D - sc.L * sc.Wd - sc.site.pavedMin : 0;
  out.green = clamp(Math.round(num(d.green)), 0, Math.max(0, greenMax));
  return out;
}

/** Angka turunan rancangan: fasad, OTTV per fasad, luas kaca, air hujan, biaya. */
export function hijauNumbers(sc, d) {
  const H = sc.floors * sc.floorH;
  const len = d.orient === 'us' ? { U: sc.L, S: sc.L, T: sc.Wd, B: sc.Wd } : { U: sc.Wd, S: sc.Wd, T: sc.L, B: sc.L };
  const glass = pick(GLASS, d.glass), wall = pick(WALL, d.wall), color = pick(COLOR, d.color), roof = pick(ROOF, d.roof);
  const F = {};
  let A = 0, Ag = 0, sumOttv = 0, costGlass = 0, costWall = 0;
  for (const s of SIDES) {
    const a = len[s] * H, w = d['wwr' + s] / 100;
    const sh = SHADE.find((o) => o.v === d['sh' + s]) || SHADE[0];
    const tWall = color.a * wall.u * (1 - w) * wall.tdek;
    const tCond = w * glass.u * DT;
    const tSun = w * glass.sc * sh.f * SF[s];
    const ottv = tWall + tCond + tSun;
    F[s] = { len: len[s], area: a, wwr: w, glass: a * w, shade: sh, tWall, tCond, tSun, ottv };
    A += a; Ag += a * w; sumOttv += a * ottv;
    costGlass += a * w * (glass.price + sh.price);
    costWall += a * (1 - w) * wall.price;
  }
  const floorArea = sc.L * sc.Wd * sc.floors;
  const roofArea = sc.L * sc.Wd;
  const siteArea = sc.site ? sc.site.W * sc.site.D : null;
  const paved = sc.site ? siteArea - roofArea - d.green : sc.paved;
  const impervious = roofArea + paved;
  const rainNeed = impervious * sc.rainDepth;
  const tank = sc.site ? d.tank : 0;
  const capacity = d.wells * WELL.vol + tank;
  const fix = pick(FIXTURE, d.fixture);
  let costRain = 0, costFix = 0;
  if (sc.site) costRain = d.wells * WELL.price + tank * sc.tankPrice;
  if (sc.fixtureCost) costFix = sc.fixtureCost[fix.id] || 0;
  if (sc.existingWall) costWall = 0; // dinding lama dipertahankan, tidak dibeli lagi
  if (!sc.envelope) { costGlass = 0; costWall = 0; }
  const total = costGlass + costWall + costRain + costFix;
  return {
    H, len, F, A, Ag, wwr: A ? Ag / A : 0, ottv: A ? sumOttv / A : 0,
    glass, wall, color, roof, fix,
    floorArea, roofArea, siteArea, paved, impervious, rainNeed, capacity, tank,
    wellsNeed: Math.ceil(Math.max(0, rainNeed - tank) / WELL.vol - 1e-9),
    costGlass, costWall, costRain, costFix, cost: total,
  };
}

export function scoreHijau(sc, raw) {
  const d = cleanHijau(sc, raw);
  const n = hijauNumbers(sc, d);
  const W = sc.weights;
  const K = [];
  const add = (id, judul, frac, anda, syarat, jelas, acuan) => {
    if (!W[id]) return;
    K.push({ id, judul, maks: W[id], poin: Math.round(W[id] * clamp(frac, 0, 1)), anda, syarat, jelas, acuan });
  };
  const ACU_OTTV = 'SNI 6389:2020 (konservasi energi selubung bangunan)';
  const ACU_BGH = 'Permen PUPR No. 21 Tahun 2021 (penilaian kinerja bangunan gedung hijau)';
  const facades = (fn) => SIDES.map((s) => `${SIDE_NAME[s]} ${fn(s)}`).join(', ');
  const longSides = d.orient === 'us' ? 'utara dan selatan' : 'timur dan barat';

  add('orient', 'Orientasi massa', d.orient === 'us' ? 1 : 0,
    `fasad panjang menghadap ${longSides}`, 'fasad panjang menghadap utara dan selatan',
    `Di Indonesia matahari pagi dan sore datang rendah dari timur dan barat, sehingga sulit ditahan peneduh. Faktor radiasi matahari Jakarta: utara ${SF.U}, selatan ${SF.S}, timur ${SF.T}, barat ${SF.B} W/m². Massa memanjang timur-barat (fasad panjang menghadap utara dan selatan) memperkecil fasad yang terpapar matahari rendah.`,
    'Prinsip arsitektur tropis; SNI 6389:2020 Tabel 8 (faktor radiasi matahari)');

  // peneduh: bagian kaca yang terlindung peneduh P/H ≥ 0,5
  const shaded = n.Ag ? SIDES.reduce((s, k) => s + (n.F[k].shade.v >= 0.5 ? n.F[k].glass : 0), 0) / n.Ag : 0;
  add('shade', 'Teritis dan peneduh jendela', n.Ag ? shaded : 0,
    `${pct(shaded)} luas jendela terlindung (${facades((s) => (n.F[s].wwr ? `P/H ${fm(n.F[s].shade.v, 2)}` : 'tanpa jendela'))})`,
    'semua jendela terlindung peneduh dengan P/H ≥ 0,5',
    'P/H adalah kedalaman teritis atau peneduh dibagi tinggi jendela. Dengan P/H 0,5, jendela setinggi 1,5 m butuh teritis 75 cm. Peneduh luar memotong radiasi langsung sebelum masuk kaca, jauh lebih efektif daripada tirai di dalam ruangan. Penilaian sebanding dengan luas kaca yang terlindung.',
    'SNI 6389:2020 (koefisien peneduh efektif peneduh luar); prinsip arsitektur tropis');

  const tb = Math.max(n.F.T.wwr, n.F.B.wwr);
  add('barat', 'Jendela timur dan barat', tb <= 0.1 + 1e-9 ? 1 : tb <= 0.2 + 1e-9 ? 0.4 : 0,
    `WWR timur ${pct(n.F.T.wwr)}, barat ${pct(n.F.B.wwr)}`, 'WWR timur dan barat masing-masing ≤ 10%',
    'Matahari sore di barat paling panas (SF 197 W/m², tertinggi di antara keempat arah) dan sudutnya rendah, jadi teritis biasa hampir tidak menahannya. Jendela besar di timur dan barat membuat kamar panas sampai malam. Letakkan jendela utama di utara dan selatan.',
    'SNI 6389:2020 Tabel 8; prinsip arsitektur tropis');

  if (W.daylight) {
    if (sc.envelope) {
      const ds = sc.daylightSides || ['U', 'S'], lo = Math.min(...ds.map((k) => n.F[k].wwr)), dn = ds.map((k) => SIDE_NAME[k]).join(' dan ');
      add('daylight', 'Pencahayaan alami', lo >= 0.2 - 1e-9 ? 1 : lo >= 0.1 - 1e-9 && !sc.daylightStrict ? 0.4 : 0,
        ds.map((k) => `WWR ${SIDE_NAME[k]} ${pct(n.F[k].wwr)}`).join(', '), `WWR ${dn} masing-masing ≥ 20%`,
        sc.daylightNote || 'Kantor butuh cahaya alami supaya lampu bisa dimatikan siang hari. Cahaya terbaik datang dari utara dan selatan karena cahayanya merata dan tidak menyilaukan. Menutup fasad memang menurunkan OTTV, tetapi menaikkan listrik lampu dan membuat ruang kerja suram.',
        'SNI 03-2396-2001 (pencahayaan alami pada bangunan gedung)');
    } else {
      const need = n.floorArea * 0.1;
      add('daylight', 'Pencahayaan alami', n.Ag >= need - 1e-9 ? 1 : n.Ag >= need * 0.7 ? 0.4 : 0,
        `luas jendela ${fm(n.Ag)} m²`, `≥ 10% luas lantai = ${fm(need)} m²`,
        `Luas lantai ${sc.L} × ${sc.Wd} × ${sc.floors} lantai = ${fm(n.floorArea, 0)} m². Luas jendela = jumlah WWR × luas tiap fasad: ${facades((s) => `${fm(n.F[s].glass)} m²`)}. Patokan umum, luas jendela sekitar sepersepuluh luas lantai supaya ruang terang tanpa lampu di siang hari.`,
        'SNI 03-2396-2001 (pencahayaan alami pada bangunan gedung)');
    }
  }

  if (W.vent) {
    const need = n.floorArea * 0.05;
    const real = d.vent <= n.Ag + 1e-9;
    add('vent', 'Ventilasi alami dan ventilasi silang', (d.vent >= need - 1e-9 && real ? 0.6 : 0) + (d.cross ? 0.4 : 0),
      `bukaan ventilasi ${fm(d.vent)} m²${real ? '' : ` (lebih luas dari jendela ${fm(n.Ag)} m², tidak mungkin)`}, ${d.cross ? 'ada' : 'tanpa'} ventilasi silang`,
      `≥ 5% luas lantai = ${fm(need)} m², bukaan di dua sisi berseberangan`,
      `Bukaan ventilasi alami (jendela yang bisa dibuka, jalusi, lubang angin) paling sedikit 5% luas lantai: 5% × ${fm(n.floorArea, 0)} = ${fm(need)} m². Bukaan ini bagian dari jendela, jadi tidak bisa lebih luas dari jendelanya. Angin baru mengalir bila ada bukaan masuk dan keluar di sisi yang berseberangan (ventilasi silang).`,
      'SNI 03-6572-2001 (ventilasi dan pengkondisian udara pada bangunan gedung)');
  }

  if (W.ottv) {
    add('ottv', 'OTTV selubung bangunan', n.ottv <= OTTV_MAX + 1e-9 ? 1 : n.ottv <= 40 ? 0.4 : 0,
      `${fm(n.ottv)} W/m² (${facades((s) => fm(n.F[s].ottv))})`, `≤ ${OTTV_MAX} W/m²`,
      `OTTV tiap fasad = α·Uw·(1−WWR)·TDEk + WWR·Uf·ΔT + WWR·SC·SF. Dinding ${n.wall.label.toLowerCase()} (Uw ${fm(n.wall.u)}, TDEk ${n.wall.tdek}) dicat ${n.color.label.toLowerCase()} (α ${fm(n.color.a, 2)}); ${n.glass.label.toLowerCase()} (SC ${fm(n.glass.sc, 2)}, Uf ${fm(n.glass.u)}); ΔT ${DT} K. ${SIDES.map((s) => `Fasad ${SIDE_NAME[s]} ${fm(n.F[s].area, 0)} m²: ${fm(n.F[s].tWall)} + ${fm(n.F[s].tCond)} + ${fm(n.F[s].tSun)} = ${fm(n.F[s].ottv)}`).join('. ')}. OTTV bangunan adalah rata-rata tertimbang luas fasad. Suku radiasi matahari (terakhir) biasanya paling besar, jadi kaca, WWR, dan peneduh paling menentukan.`,
      `${ACU_OTTV} pasal 4.2 dan Tabel 8; ${ACU_BGH}`);
  }

  if (W.wwr) {
    add('wwr', 'Rasio jendela terhadap dinding (WWR)', n.wwr < 0.3 ? 1 : n.wwr < 0.35 ? 0.4 : 0,
      pct(n.wwr), '< 30% (seluruh fasad)',
      `WWR bangunan = luas kaca ÷ luas fasad = ${fm(n.Ag, 0)} ÷ ${fm(n.A, 0)} m². Fasad kaca penuh terlihat modern, tetapi kaca menyalurkan panas jauh lebih banyak daripada dinding. Kriteria BGH membatasi WWR di bawah 30%.`,
      ACU_BGH);
  }

  if (W.color) {
    const aOk = n.color.a <= 0.5;
    if (sc.envelope && !sc.site) {
      add('color', 'Warna dinding luar', aOk ? 1 : 0, `${n.color.label} (α ${fm(n.color.a, 2)})`, 'absorptansi α ≤ 0,5',
        'Absorptansi menyatakan bagian radiasi matahari yang diserap dinding. Cat putih kilap menyerap 25%, cat hitam 95%. Warna terang menurunkan suku dinding pada OTTV.',
        'SNI 6389:2020 Tabel 2 (absorptansi cat dinding luar)');
    } else {
      const rOk = n.roof.albedo >= 0.3;
      add('color', 'Warna dinding dan atap', (aOk ? 0.5 : 0) + (rOk ? 0.5 : 0),
        `dinding ${n.color.label.toLowerCase()} (α ${fm(n.color.a, 2)}), atap ${n.roof.label.toLowerCase()} (albedo ${fm(n.roof.albedo, 2)})`,
        'dinding α ≤ 0,5, atap albedo ≥ 0,3',
        'Dinding dan atap gelap menyerap panas matahari lalu memancarkannya ke dalam ruang dan ke lingkungan (efek pulau panas). Albedo adalah bagian cahaya yang dipantulkan: atap putih sekitar 0,7, atap gelap sekitar 0,1.',
        `SNI 6389:2020 Tabel 2; ${ACU_BGH} (albedo penutup atap)`);
    }
  }

  if (W.green) {
    const ratio = n.siteArea ? d.green / n.siteArea : 0;
    add('green', 'Ruang terbuka hijau', ratio >= 0.2 - 1e-9 ? 1 : ratio >= 0.1 - 1e-9 ? 0.4 : 0,
      `${fm(d.green, 0)} m² (${pct(ratio)} tapak)`, `≥ 20% luas tapak = ${fm((n.siteArea || 0) * 0.2, 0)} m²`,
      `Tapak ${sc.site.W} × ${sc.site.D} = ${fm(n.siteArea, 0)} m², bangunan ${fm(n.roofArea, 0)} m², jalan dan parkir paling sedikit ${fm(sc.site.pavedMin, 0)} m². Sisa tapak bisa jadi taman. Taman menyerap air hujan sehingga tampungan air hujan yang dibutuhkan ikut turun.`,
      ACU_BGH + ' (ruang terbuka hijau)');
  }

  if (W.water) {
    add('water', 'Fixture hemat air', n.fix.save >= 25 ? 1 : 0, `${n.fix.label} (hemat ${n.fix.save}%)`, 'hemat air ≥ 25% terhadap fixture standar',
      'Kloset dual flush, urinal hemat air, dan kran beraerator memangkas pemakaian air bersih tanpa mengubah kebiasaan pengguna. Kriteria BGH meminta produk fixture hemat air paling sedikit 25%. Fixture yang lebih hemat lebih mahal, jadi pilih yang cukup.',
      ACU_BGH + ' (efisiensi penggunaan air)');
  }

  if (W.hitung) {
    const ok = d.rainV != null && Math.abs(d.rainV - n.rainNeed) <= Math.max(0.5, n.rainNeed * 0.05);
    add('hitung', 'Menghitung volume air hujan', ok ? 1 : 0,
      d.rainV == null ? 'kosong' : `${fm(d.rainV)} m³`, `${fm(n.rainNeed)} m³ (toleransi 5%)`,
      `Permukaan kedap = atap ${fm(n.roofArea, 0)} m² + perkerasan ${fm(n.paved, 0)} m² = ${fm(n.impervious, 0)} m². Volume hujan rencana = luas kedap × tinggi hujan ${fm(sc.rainDepth * 1000, 0)} mm = ${fm(n.impervious, 0)} × ${fm(sc.rainDepth, 2)} = ${fm(n.rainNeed)} m³.`,
      'SNI 8456:2017 (sumur dan parit resapan air hujan); hujan rencana di skenario ini contoh');
  }

  if (W.rain) {
    const enough = n.capacity >= n.rainNeed - 1e-9;
    const lean = n.capacity <= n.rainNeed * 1.15 + WELL.vol;
    add('rain', 'Sumur resapan dan tampungan air hujan', (enough ? 0.7 : n.capacity >= n.rainNeed * 0.8 ? 0.3 : 0) + (enough && lean ? 0.3 : 0),
      `${d.wells} sumur (${fm(d.wells * WELL.vol)} m³)${sc.site ? ` + tangki ${fm(n.tank, 0)} m³` : ''} = ${fm(n.capacity)} m³`,
      `≥ ${fm(n.rainNeed)} m³, tidak berlebihan`,
      `Satu sumur resapan Ø ${WELL.dia} m sedalam ${WELL.depth} m menampung π × 0,5² × 2 = ${fm(WELL.vol, 2)} m³. ${sc.site ? `Tangki air hujan juga bisa dipakai ulang untuk menyiram taman dan flushing. Dengan tangki ${fm(n.tank, 0)} m³, sumur yang dibutuhkan ${n.wellsNeed} buah.` : `Jadi dibutuhkan ${fm(n.rainNeed)} ÷ ${fm(WELL.vol, 2)} = ${n.wellsNeed} sumur (dibulatkan ke atas).`} Air hujan yang diresapkan di tapak mengurangi banjir di saluran kota dan mengisi air tanah.`,
      `SNI 8456:2017; ${ACU_BGH} (pengelolaan air hujan)`);
  }

  if (W.budget) {
    const B = sc.budget;
    add('budget', 'Anggaran', n.cost <= B + 1e-9 ? 1 : n.cost <= B * 1.1 ? 0.4 : 0,
      `Rp ${fm(n.cost, 0)} juta`, `≤ Rp ${fm(B, 0)} juta`,
      `Fasad: kaca dan peneduh Rp ${fm(n.costGlass, 0)} juta, dinding ${sc.existingWall ? 'lama dipertahankan (Rp 0)' : `Rp ${fm(n.costWall, 0)} juta`}${sc.site ? `; air hujan Rp ${fm(n.costRain, 0)} juta` : ''}${sc.fixtureCost ? `; fixture Rp ${fm(n.costFix, 0)} juta` : ''}. Kaca low-e dan peneduh dalam memang menurunkan OTTV, tetapi bila dipakai di semua fasad anggaran habis. Arsitek memilih kombinasi yang cukup, bukan yang paling mahal.`,
      'Brief proyek (anggaran); harga material contoh');
  }

  const sum = K.reduce((s, k) => s + k.poin, 0);
  const capped = sc.envelope && n.wwr < 0.1 && sum > 60;
  return {
    kind: 'hijau', design: d, numbers: n, kriteria: K, total: capped ? 60 : sum,
    capped: capped ? 'WWR bangunan di bawah 10%, jadi skor dibatasi 60. Menutup hampir semua jendela memang menurunkan OTTV, tetapi kantor tanpa cahaya alami bukan bangunan hijau.' : null,
  };
}
