// Mesin penilaian ArsitekSim. Modul murni (tanpa DOM): dipakai browser untuk menilai dan menggambar,
// dan dipakai server (functions/api) untuk menghitung ulang skor sebelum dicatat ke Wall of Fame.
//
// Empat jalur, masing-masing 7 level:
//   Tapak & Regulasi  : menata massa bangunan di kavling supaya KDB, KLB, KDH, GSB, jarak bebas, tinggi, dan parkir
//                       memenuhi KRK, sambil memenuhi kebutuhan luas klien.
//   Keselamatan Kebakaran : beban hunian, pintu eksit, jarak tempuh, dan APAR pada denah kantor, aula, dan sekolah
//                       (dipindahkan dari simulasi kebakaran di octonaut.id; mesinnya di kebakaran.js).
//   Sustainability    : orientasi, peneduh, ventilasi, OTTV selubung (SNI 6389:2020), air hujan, dan kriteria bangunan
//                       gedung hijau (Permen PUPR 21/2021); mesinnya di hijau.js.
//   Aksesibilitas     : merancang ram, pintu, toilet, parkir, koridor, tangga, dan jalur pemandu menurut
//                       Permen PUPR No. 14/PRT/M/2017 tentang Persyaratan Kemudahan Bangunan Gedung.
//
// Bentuk penilaian sama dengan simulasi kebakaran Octonaut Academy: daftar kriteria berbobot (total 100),
// masing-masing berisi nilai Anda, syarat, penjelasan, dan acuan peraturan. Ambang lulus 80.

import KEBAKARAN from './kebakaran.js';
import { HIJAU, scoreHijau } from './hijau.js';
import { addTimes } from '../../js/speed.js';

export * from './hijau.js';

export const PASS_SCORE = 80;
export const ROLE = 'arsitek';

const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r1 = (x) => Math.round(x * 10) / 10;
export const fm = (x, n = 1) => (Math.round(x * 10 ** n) / 10 ** n).toLocaleString('id-ID');
const pct = (x) => fm(x * 100, 0) + '%';

/* =====================================================================================
 * JALUR TAPAK & REGULASI
 * Kavling digambar dari atas: x ke kanan (lebar W), y ke bawah (kedalaman D). Jalan utama di sisi bawah (y = D).
 * Kavling sudut punya jalan kedua di sisi kanan (x = W).
 * ===================================================================================== */

const TAPAK = {
  'ars-tapak1': {
    kind: 'tapak',
    title: 'Rumah tinggal dua lantai',
    short: 'Rumah 12 × 20 m',
    brief: 'Klien membeli kavling 12 × 20 m di perumahan dan ingin rumah dua lantai dengan luas lantai paling sedikit 230 m², ditambah satu carport. Susun massa rumah supaya sesuai KRK.',
    fungsi: 'Hunian rumah tinggal',
    W: 12, D: 20, corner: false,
    kdb: 0.6, klb: 1.2, kdh: 0.2,
    gsb: 4, gsbSide: 0, side: 0, rear: 2, sideRule: null,
    maxFloors: 2, floorH: 3.5,
    gfaMin: 230,
    parkRatio: null, parkFixed: 1, stallArea: 15, otherPaved: 6, otherPavedNote: 'jalan setapak ke pintu masuk 6 m²',
    basementMax: 0,
    notes: 'Dinding samping boleh menempel batas kavling (jarak bebas samping 0 m). Carport dihitung sebagai perkerasan, bukan daerah hijau.',
    example: { x: 0, y: 2, w: 12, d: 12, floors: 2, surface: 1, basement: 0 },
  },
  'ars-tapak2': {
    kind: 'tapak',
    title: 'Kantor kecil di kavling sudut',
    short: 'Kantor sudut 24 × 30 m',
    brief: 'Sebuah konsultan ingin kantor sendiri dengan luas lantai paling sedikit 1.000 m² di kavling sudut 24 × 30 m. Parkir harus disediakan di halaman (tanpa basement). Atur jumlah lantai dan luas tapak supaya KDH tetap terpenuhi.',
    fungsi: 'Perkantoran',
    W: 24, D: 30, corner: true,
    kdb: 0.5, klb: 2.0, kdh: 0.2,
    gsb: 6, gsbSide: 3, side: 2, rear: 3, sideRule: null,
    maxFloors: 5, floorH: 4,
    gfaMin: 1000,
    parkRatio: 100, parkFixed: 0, stallArea: 25, otherPaved: 40, otherPavedNote: 'jalan masuk dan drop-off 40 m²',
    basementMax: 0,
    notes: 'Kavling sudut: jalan utama di selatan (GSB 6 m) dan jalan samping di timur (GSB 3 m). Kebutuhan parkir 1 mobil per 100 m² luas lantai, setiap mobil butuh 25 m² termasuk jalur sirkulasi.',
    example: { x: 2, y: 3, w: 16, d: 13, floors: 5, surface: 11, basement: 0 },
  },
  'ars-tapak3': {
    kind: 'tapak',
    title: 'Gedung kantor menengah dengan basement',
    short: 'Kantor 40 × 50 m',
    brief: 'Pengembang meminta gedung kantor sewa paling sedikit 6.000 m² di lahan 40 × 50 m. Jarak bebas samping dan belakang bertambah dengan tinggi bangunan, dan parkir boleh di permukaan atau di basement. Basement mahal, jadi jangan membangun lebih banyak lapis dari yang dibutuhkan.',
    fungsi: 'Perkantoran sewa',
    W: 40, D: 50, corner: false,
    kdb: 0.45, klb: 3.5, kdh: 0.2,
    gsb: 8, gsbSide: 0, side: 4, rear: 4, sideRule: { base: 4, from: 4, step: 0.5 },
    maxFloors: 12, floorH: 4,
    gfaMin: 6000,
    parkRatio: 100, parkFixed: 0, stallArea: 25, otherPaved: 150, otherPavedNote: 'drop-off, jalan masuk, dan ram basement 150 m²',
    basementMax: 3, ktb: 0.65, basementStallArea: 30,
    notes: 'Jarak bebas samping dan belakang 4 m untuk bangunan sampai 4 lantai, ditambah 0,5 m untuk setiap lantai di atas lantai 4. Basement boleh sampai KTB 65% luas lahan; setiap mobil di basement butuh 30 m² termasuk ram dan sirkulasi. Luas basement parkir tidak dihitung dalam KLB.',
    example: { x: 7, y: 7, w: 26, d: 30, floors: 8, surface: 20, basement: 1 },
  },
  'ars-tapak4': {
    kind: 'tapak',
    title: 'Hotel bisnis di kavling sudut',
    short: 'Hotel sudut 30 × 40 m',
    brief: 'Jaringan hotel ingin hotel bisnis paling sedikit 4.000 m² di kavling sudut 30 × 40 m di Bandung. Kavling sudut berarti dua GSB, dan jarak bebas samping serta belakang bertambah dengan tinggi bangunan. Tamu hotel jarang membawa mobil, tetapi parkir tetap harus cukup.',
    fungsi: 'Hotel',
    W: 30, D: 40, corner: true,
    kdb: 0.6, klb: 4, kdh: 0.15,
    gsb: 8, gsbSide: 5, side: 3, rear: 3, sideRule: { base: 3, from: 4, step: 0.5 },
    maxFloors: 10, floorH: 3.5,
    gfaMin: 4000,
    parkRatio: 200, parkFixed: 0, stallArea: 25, otherPaved: 120, otherPavedNote: 'drop-off lobi dan jalan masuk 120 m²',
    basementMax: 2, ktb: 0.7, basementStallArea: 30,
    notes: 'Jalan utama di selatan (GSB 8 m) dan jalan samping di timur (GSB 5 m). Jarak bebas barat dan utara 3 m untuk bangunan sampai 4 lantai, ditambah 0,5 m setiap lantai di atas lantai 4. Parkir 1 mobil per 200 m² luas lantai. Basement boleh sampai KTB 70%, 30 m² per mobil, dan tidak dihitung dalam KLB.',
    example: { x: 5, y: 5, w: 20, d: 27, floors: 8, surface: 0, basement: 1 },
  },
  'ars-tapak5': {
    kind: 'tapak',
    title: 'Apartemen menengah dengan KDH tinggi',
    short: 'Apartemen 45 × 60 m',
    brief: 'Pengembang di Surabaya ingin apartemen paling sedikit 11.000 m² di lahan 45 × 60 m. Kawasan ini resapan air, jadi KDH 30%, dan KLB dibatasi 5. Makin tinggi bangunan makin lebar jarak bebasnya, jadi cari jumlah lantai yang pas antara luas tapak, KDH, dan KLB.',
    fungsi: 'Hunian apartemen',
    W: 45, D: 60, corner: false,
    kdb: 0.4, klb: 5, kdh: 0.3,
    gsb: 10, gsbSide: 0, side: 5, rear: 5, sideRule: { base: 5, from: 4, step: 0.5 },
    maxFloors: 16, floorH: 3.2,
    gfaMin: 11000,
    parkRatio: 150, parkFixed: 0, stallArea: 25, otherPaved: 250, otherPavedNote: 'drop-off, jalan masuk, dan ram basement 250 m²',
    basementMax: 3, ktb: 0.7, basementStallArea: 30,
    notes: 'Jarak bebas samping dan belakang 5 m untuk bangunan sampai 4 lantai, ditambah 0,5 m setiap lantai di atas lantai 4. Parkir 1 mobil per 150 m² luas lantai. Satu lapis basement (KTB 70%, 30 m² per mobil) memuat 63 mobil dan tidak dihitung dalam KLB. Parkir permukaan mengurangi daerah hijau.',
    example: { x: 9, y: 9, w: 27, d: 40, floors: 12, surface: 0, basement: 2 },
  },
  'ars-tapak6': {
    kind: 'tapak',
    title: 'Kantor di bawah jalur pesawat (KKOP)',
    short: 'Kantor KKOP 60 × 60 m',
    brief: 'Perusahaan logistik ingin kantor paling sedikit 9.000 m² di lahan 60 × 60 m dekat bandara di Tangerang. Kawasan Keselamatan Operasi Penerbangan (KKOP) membatasi tinggi bangunan 27 m, dan muka air tanah yang tinggi membuat basement hanya boleh satu lapis. Parkir yang tidak muat di basement harus di permukaan, padahal KDH tetap 20%.',
    fungsi: 'Perkantoran',
    W: 60, D: 60, corner: false,
    kdb: 0.55, klb: 2.6, kdh: 0.2,
    gsb: 10, gsbSide: 0, side: 5, rear: 5, sideRule: null,
    maxFloors: 6, floorH: 4.5,
    gfaMin: 9000,
    parkRatio: 100, parkFixed: 0, stallArea: 25, otherPaved: 200, otherPavedNote: 'jalan masuk, drop-off, dan ram basement 200 m²',
    basementMax: 1, ktb: 0.5, basementStallArea: 30,
    notes: 'Batas KKOP 27 m dengan tinggi lantai 4,5 m berarti paling banyak 6 lantai. Basement paling banyak 1 lapis dengan KTB 50% (60 mobil, 30 m² per mobil). Parkir 1 mobil per 100 m² luas lantai, 25 m² per mobil di permukaan.',
    example: { x: 10, y: 8, w: 40, d: 38, floors: 6, surface: 32, basement: 1 },
  },
  'ars-tapak7': {
    kind: 'tapak',
    title: 'Menara campuran di kavling sudut CBD',
    short: 'Menara sudut 50 × 70 m',
    brief: 'Pengembang di Jakarta ingin menara campuran (kantor dan ritel) paling sedikit 30.000 m² di kavling sudut 50 × 70 m. Semua aturan berlaku sekaligus: dua GSB, jarak bebas yang melebar dengan tinggi, KLB 9, KDH 20%, dan kebutuhan parkir besar yang hampir menghabiskan empat lapis basement.',
    fungsi: 'Campuran (kantor dan ritel)',
    W: 50, D: 70, corner: true,
    kdb: 0.5, klb: 9, kdh: 0.2,
    gsb: 12, gsbSide: 8, side: 6, rear: 6, sideRule: { base: 6, from: 8, step: 0.25 },
    maxFloors: 32, floorH: 4,
    gfaMin: 30000,
    parkRatio: 80, parkFixed: 0, stallArea: 25, otherPaved: 300, otherPavedNote: 'drop-off, jalan masuk, bongkar muat, dan ram basement 300 m²',
    basementMax: 4, ktb: 0.8, basementStallArea: 30,
    notes: 'Jalan utama di selatan (GSB 12 m) dan jalan samping di timur (GSB 8 m). Jarak bebas barat dan utara 6 m sampai 8 lantai, ditambah 0,25 m setiap lantai di atas lantai 8. Parkir 1 mobil per 80 m² luas lantai. Satu lapis basement (KTB 80%, 30 m² per mobil) memuat 93 mobil, paling banyak 4 lapis.',
    example: { x: 9, y: 9, w: 33, d: 47, floors: 20, surface: 16, basement: 4 },
  },
};

/** Jarak bebas samping/belakang untuk jumlah lantai tertentu. */
export function sideClear(sc, floors) {
  if (!sc.sideRule) return { side: sc.side, rear: sc.rear };
  const s = sc.sideRule.base + sc.sideRule.step * Math.max(0, floors - sc.sideRule.from);
  return { side: s, rear: s };
}

/** Batas daerah boleh bangun (amplop sempadan) untuk jumlah lantai tertentu: { x0, y0, x1, y1 }. */
export function envelope(sc, floors) {
  const { side, rear } = sideClear(sc, floors);
  return { x0: side, y0: rear, x1: sc.W - (sc.corner ? sc.gsbSide : side), y1: sc.D - sc.gsb };
}

export function cleanTapak(sc, d) {
  d = d && typeof d === 'object' ? d : {};
  const step = (v) => Math.round(v * 2) / 2;
  const w = clamp(step(num(d.w, 1)), 1, sc.W);
  const dd = clamp(step(num(d.d, 1)), 1, sc.D);
  return {
    x: clamp(step(num(d.x)), 0, sc.W - w),
    y: clamp(step(num(d.y)), 0, sc.D - dd),
    w, d: dd,
    floors: clamp(Math.round(num(d.floors, 1)), 1, 40),
    surface: clamp(Math.round(num(d.surface)), 0, 400),
    basement: clamp(Math.round(num(d.basement)), 0, sc.basementMax || 0),
    kdbArea: d.kdbArea === '' || d.kdbArea == null ? null : num(d.kdbArea, null),
    klbArea: d.klbArea === '' || d.klbArea == null ? null : num(d.klbArea, null),
  };
}

export function tapakNumbers(sc, d) {
  const A = sc.W * sc.D;
  const foot = d.w * d.d;
  const gfa = foot * d.floors;
  const basementStalls = d.basement && sc.ktb ? Math.floor((A * sc.ktb) / sc.basementStallArea) * d.basement : 0;
  const stalls = d.surface + basementStalls;
  const need = sc.parkRatio ? Math.ceil(gfa / sc.parkRatio - 1e-9) : sc.parkFixed;
  const paved = d.surface * sc.stallArea + sc.otherPaved;
  const green = A - foot - paved;
  const env = envelope(sc, d.floors);
  // pelanggaran sempadan terbesar (m)
  const over = Math.max(0, env.x0 - d.x, env.y0 - d.y, d.x + d.w - env.x1, d.y + d.d - env.y1);
  const height = d.floors * sc.floorH;
  // basement minimum yang dibutuhkan bila parkir permukaan dipertahankan
  const perLevel = sc.ktb ? Math.floor((A * sc.ktb) / sc.basementStallArea) : 0;
  const minBasement = perLevel ? Math.max(0, Math.ceil(Math.max(0, need - d.surface) / perLevel - 1e-9)) : 0;
  return { A, foot, gfa, stalls, basementStalls, perLevel, need, paved, green, env, over, height, minBasement };
}

function scoreTapak(sc, raw) {
  const d = cleanTapak(sc, raw);
  const n = tapakNumbers(sc, d);
  const { A } = n;
  const K = [];
  const kdbMax = sc.kdb * A, klbMax = sc.klb * A, kdhMin = sc.kdh * A;

  // 1. hitung batas
  const near = (v, t) => v != null && Math.abs(v - t) <= Math.max(1, t * 0.02);
  const pc = (near(d.kdbArea, kdbMax) ? 5 : 0) + (near(d.klbArea, klbMax) ? 5 : 0);
  K.push({
    id: 'hitung', judul: 'Menghitung batas KRK', maks: 10, poin: pc,
    anda: `luas dasar ${d.kdbArea == null ? 'kosong' : fm(d.kdbArea, 0) + ' m²'}, luas lantai ${d.klbArea == null ? 'kosong' : fm(d.klbArea, 0) + ' m²'}`,
    syarat: `luas dasar maks. ${fm(kdbMax, 0)} m², luas lantai maks. ${fm(klbMax, 0)} m²`,
    jelas: `Luas lahan ${fm(A, 0)} m². Luas dasar bangunan maksimum = KDB × luas lahan = ${pct(sc.kdb)} × ${fm(A, 0)} = ${fm(kdbMax, 0)} m². Luas total lantai maksimum = KLB × luas lahan = ${fm(sc.klb, 2)} × ${fm(A, 0)} = ${fm(klbMax, 0)} m². Toleransi 2%.`,
    acuan: 'PP No. 16 Tahun 2021 pasal 1 (definisi KDB dan KLB); KRK atau RDTR setempat',
  });

  // 2. KDB
  const rk = n.foot / kdbMax;
  K.push({
    id: 'kdb', judul: 'Koefisien Dasar Bangunan (KDB)', maks: 15, poin: rk <= 1 + 1e-9 ? 15 : rk <= 1.05 ? 5 : 0,
    anda: `${fm(n.foot, 0)} m² (${pct(n.foot / A)})`, syarat: `≤ ${fm(kdbMax, 0)} m² (${pct(sc.kdb)})`,
    jelas: 'KDB membatasi luas lantai dasar bangunan terhadap luas lahan, supaya masih ada ruang terbuka untuk resapan, cahaya, dan udara. Yang dihitung adalah proyeksi massa bangunan di atas tanah.',
    acuan: 'PP No. 16 Tahun 2021 pasal 1 angka 22 dan pasal 18 (intensitas bangunan gedung)',
  });

  // 3. KLB
  const rl = n.gfa / klbMax;
  K.push({
    id: 'klb', judul: 'Koefisien Lantai Bangunan (KLB)', maks: 15, poin: rl <= 1 + 1e-9 ? 15 : rl <= 1.05 ? 5 : 0,
    anda: `${fm(n.gfa, 0)} m² (KLB ${fm(n.gfa / A, 2)})`, syarat: `≤ ${fm(klbMax, 0)} m² (KLB ${fm(sc.klb, 2)})`,
    jelas: `Luas total lantai = luas tapak × jumlah lantai = ${fm(n.foot, 0)} × ${d.floors} = ${fm(n.gfa, 0)} m².${sc.ktb ? ' Basement parkir tidak dihitung.' : ''} KLB membatasi kepadatan bangunan terhadap kapasitas jalan dan utilitas kawasan.`,
    acuan: 'PP No. 16 Tahun 2021 pasal 1 angka 23 dan pasal 18',
  });

  // 4. KDH
  const rh = n.green / kdhMin;
  K.push({
    id: 'kdh', judul: 'Koefisien Daerah Hijau (KDH)', maks: 15, poin: rh >= 1 - 1e-9 ? 15 : rh >= 0.85 ? 6 : 0,
    anda: `${fm(Math.max(0, n.green), 0)} m² (${pct(Math.max(0, n.green) / A)})`, syarat: `≥ ${fm(kdhMin, 0)} m² (${pct(sc.kdh)})`,
    jelas: `Daerah hijau = luas lahan − luas tapak bangunan − perkerasan. Perkerasan Anda: parkir permukaan ${d.surface} × ${sc.stallArea} m² + ${sc.otherPavedNote} = ${fm(n.paved, 0)} m². Jadi ${fm(A, 0)} − ${fm(n.foot, 0)} − ${fm(n.paved, 0)} = ${fm(n.green, 0)} m².`,
    acuan: 'PP No. 16 Tahun 2021 pasal 1 angka 24 dan pasal 18',
  });

  // 5. GSB dan jarak bebas
  const { side, rear } = sideClear(sc, d.floors);
  const gsbTxt = `GSB depan ${fm(sc.gsb)} m${sc.corner ? `, GSB samping jalan ${fm(sc.gsbSide)} m` : ''}, jarak bebas samping ${fm(side)} m, belakang ${fm(rear)} m`;
  K.push({
    id: 'gsb', judul: 'Garis sempadan dan jarak bebas', maks: 15, poin: n.over <= 1e-9 ? 15 : n.over <= 0.5 ? 6 : 0,
    anda: n.over <= 1e-9 ? 'massa di dalam amplop sempadan' : `melewati batas ${fm(n.over)} m`,
    syarat: gsbTxt,
    jelas: `Massa bangunan harus berada di dalam garis sempadan bangunan (diukur dari batas kavling di sisi jalan) dan jarak bebas samping/belakang.${sc.sideRule ? ` Untuk ${d.floors} lantai, jarak bebasnya ${fm(sc.sideRule.base)} + ${fm(sc.sideRule.step)} × ${Math.max(0, d.floors - sc.sideRule.from)} = ${fm(side)} m, jadi makin tinggi bangunan makin sempit amplopnya.` : ''}`,
    acuan: 'PP No. 16 Tahun 2021 pasal 19 (garis sempadan dan jarak bebas); KRK setempat',
  });

  // 6. tinggi / jumlah lantai
  K.push({
    id: 'tinggi', judul: 'Ketinggian bangunan', maks: 10, poin: d.floors <= sc.maxFloors ? 10 : 0,
    anda: `${d.floors} lantai (± ${fm(n.height)} m)`, syarat: `≤ ${sc.maxFloors} lantai`,
    jelas: 'Ketinggian bangunan dibatasi KRK sesuai zona, keselamatan penerbangan, dan daya dukung kawasan. Basement tidak dihitung sebagai lantai di atas tanah.',
    acuan: 'PP No. 16 Tahun 2021 pasal 18 (ketinggian bangunan gedung)',
  });

  // 7. program ruang klien
  const rp = n.gfa / sc.gfaMin;
  K.push({
    id: 'program', judul: 'Kebutuhan luas klien', maks: 10, poin: rp >= 1 - 1e-9 ? 10 : rp >= 0.9 ? 5 : 0,
    anda: `${fm(n.gfa, 0)} m²`, syarat: `≥ ${fm(sc.gfaMin, 0)} m²`,
    jelas: 'Rancangan yang taat aturan tetapi tidak memenuhi kebutuhan klien belum selesai. Arsitek mencari komposisi luas tapak dan jumlah lantai yang memenuhi keduanya.',
    acuan: 'Brief proyek (program ruang)',
  });

  // 8. parkir
  const fits = n.paved <= A - n.foot + 1e-9;
  const enough = n.stalls >= n.need && fits;
  const lean = sc.basementMax ? d.basement <= n.minBasement : d.surface <= n.need + 2;
  K.push({
    id: 'parkir', judul: 'Parkir', maks: 10, poin: (enough ? 7 : n.stalls >= n.need * 0.8 && fits ? 3 : 0) + (enough && lean ? 3 : 0),
    anda: `${n.stalls} mobil (${d.surface} di permukaan${sc.basementMax ? `, ${n.basementStalls} di ${d.basement} lapis basement` : ''})${fits ? '' : ', parkir permukaan tidak muat di halaman'}`,
    syarat: `≥ ${n.need} mobil${sc.basementMax ? ', basement tidak berlebih' : ''}`,
    jelas: sc.parkRatio
      ? `Kebutuhan parkir 1 mobil per ${sc.parkRatio} m² luas lantai: ${fm(n.gfa, 0)} ÷ ${sc.parkRatio} = ${n.need} mobil (dibulatkan ke atas).${sc.basementMax ? ` Satu lapis basement (KTB ${pct(sc.ktb)} × ${fm(A, 0)} m² ÷ ${sc.basementStallArea} m²) memuat ${n.perLevel} mobil. Dengan ${d.surface} mobil di permukaan, basement yang cukup adalah ${n.minBasement} lapis.` : ' Parkir permukaan mengurangi daerah hijau, jadi jumlahnya ikut menentukan KDH.'}`
      : `Rumah tinggal butuh ${n.need} tempat parkir (carport ${sc.stallArea} m²) di dalam kavling, supaya mobil tidak parkir di badan jalan.`,
    acuan: 'Pedoman teknis penyelenggaraan fasilitas parkir (Dirjen Perhubungan Darat, 1996); KRK setempat',
  });

  // Massa yang terlalu kecil memang taat aturan, tetapi belum menjawab brief: skor dibatasi 60.
  const sum = K.reduce((s, k) => s + k.poin, 0);
  const capped = rp < 0.9 && sum > 60;
  return { kind: 'tapak', design: d, numbers: n, kriteria: K, total: capped ? 60 : sum, capped: capped ? 'Luas lantai kurang dari 90% kebutuhan klien, jadi skor dibatasi 60. Massa kecil memang mudah taat KDB, KLB, dan KDH, tetapi rancangan belum menjawab brief.' : null };
}

/* =====================================================================================
 * JALUR AKSESIBILITAS (Permen PUPR No. 14/PRT/M/2017)
 * ===================================================================================== */

/** Tabel 3.3 Lampiran III: jumlah tempat parkir penyandang disabilitas terhadap total tempat parkir. */
export function disabledStalls(total) {
  if (total <= 0) return 0;
  const T = [[25, 1], [50, 2], [75, 3], [100, 4], [150, 5], [200, 6], [300, 7], [400, 8], [500, 9]];
  for (const [max, n] of T) if (total <= max) return n;
  if (total <= 1000) return Math.ceil(total * 0.02);
  return 20 + Math.ceil((total - 1000) / 100);
}

export const AKSES_STD = {
  rampOut: 12, rampIn: 10,       // kemiringan maks. 1:12 di luar bangunan, 1:10 di dalam
  rampW: 95, rampWCurb: 120,     // lebar efektif min. tanpa / dengan tepi pengaman (cm)
  rampRun: 900,                  // ram 900 cm atau lebih wajib punya bordes
  flat: 120,                     // permukaan datar awal, akhir, dan bordes min. 120 cm
  door: 90,                      // pintu utama bangunan umum
  wcW: 152.5, wcD: 227.5,        // ukuran ruang toilet disabilitas
  wcDoor: 90,
  sink: 75,                      // tinggi wastafel untuk pengguna kursi roda (cm)
  parkW: 370, parkDist: 60,
  corr2: 184, corr1p: 152,       // koridor 2 kursi roda / 1 kursi roda + 1 pejalan
  riserMin: 15, riserMax: 18, tread: 30,
};

const AKSES = {
  'ars-akses1': {
    kind: 'akses',
    title: 'Klinik pratama satu lantai',
    short: 'Klinik, beda tinggi 45 cm',
    brief: 'Klinik pratama satu lantai dengan lantai teras +45 cm dari halaman parkir. Rancang ram di luar bangunan, pintu masuk utama, satu toilet disabilitas, dan parkir disabilitas untuk halaman berisi 12 mobil.',
    rise: 45, outdoor: true, space: 1000, toiletGroups: 1, totalParking: 12,
    corridor: null, stairs: false, guide: false,
    parkOptions: [{ id: 'depan', label: 'Di depan teras, dekat awal ram', dist: 8 }, { id: 'samping', label: 'Di sisi halaman', dist: 25 }, { id: 'belakang', label: 'Di belakang, dekat pagar', dist: 70 }],
    weights: { slope: 20, width: 10, bordes: 10, fit: 10, rail: 10, door: 10, toilet: 15, park: 15 },
    example: { slope: 12, width: 120, curb: true, bordes: 0, layout: 'lurus', rail: true, door: 90, wcW: 160, wcD: 230, wcDoor: 90, wcOpen: 'luar', grab: true, sink: 75, wcCount: 1, parkCount: 1, parkW: 370, parkAt: 'depan' },
  },
  'ars-akses2': {
    kind: 'akses',
    title: 'Kantor kecamatan dua lantai',
    short: 'Kantor kecamatan, 90 cm',
    brief: 'Kantor pelayanan kecamatan dua lantai. Lantai dasar +90 cm dari halaman, dan ruang di depan teras hanya 9 m. Pelayanan ramai, jadi koridor harus muat dua kursi roda berpapasan. Toilet ada di kelompok pria dan wanita. Halaman parkir 40 mobil.',
    rise: 90, outdoor: true, space: 900, toiletGroups: 2, totalParking: 40,
    corridor: { need: 'dua', label: 'dua pengguna kursi roda berpapasan' }, stairs: true, guide: false,
    parkOptions: [{ id: 'depan', label: 'Dekat awal ram di depan lobi', dist: 15 }, { id: 'tengah', label: 'Tengah halaman', dist: 45 }, { id: 'ujung', label: 'Ujung halaman dekat gerbang', dist: 85 }],
    weights: { slope: 15, width: 5, bordes: 10, fit: 10, rail: 5, door: 5, toilet: 15, park: 15, corridor: 10, stairs: 10 },
    example: { slope: 12, width: 120, curb: true, bordes: 1, layout: 'balik', rail: true, door: 100, wcW: 160, wcD: 230, wcDoor: 90, wcOpen: 'luar', grab: true, sink: 75, wcCount: 2, parkCount: 2, parkW: 370, parkAt: 'depan', corridor: 190, riser: 17, tread: 30, stairRail: true },
  },
  'ars-akses3': {
    kind: 'akses',
    title: 'Gedung pelayanan publik',
    short: 'Pelayanan publik, 150 cm',
    brief: 'Gedung pelayanan publik dua lantai (mal pelayanan) dengan lantai dasar +150 cm dari plaza. Ruang di depan bangunan 9 m. Ada 4 kelompok toilet (pria dan wanita di dua lantai) dan halaman parkir 180 mobil. Pengunjung tunanetra perlu dipandu dari drop-off ke lobi.',
    rise: 150, outdoor: true, space: 900, toiletGroups: 4, totalParking: 180,
    corridor: { need: 'dua', label: 'dua pengguna kursi roda berpapasan' }, stairs: true, guide: true,
    parkOptions: [{ id: 'lobi', label: 'Kantong parkir di samping drop-off', dist: 20 }, { id: 'plaza', label: 'Tepi plaza', dist: 55 }, { id: 'gedung', label: 'Gedung parkir di belakang', dist: 120 }],
    weights: { slope: 10, width: 5, bordes: 10, fit: 10, rail: 5, door: 5, toilet: 15, park: 15, corridor: 5, stairs: 5, guide: 15 },
    example: { slope: 12, width: 150, curb: true, bordes: 2, layout: 'balik', rail: true, door: 120, wcW: 170, wcD: 230, wcDoor: 90, wcOpen: 'luar', grab: true, sink: 75, wcCount: 4, parkCount: 6, parkW: 370, parkAt: 'lobi', corridor: 200, riser: 16, tread: 30, stairRail: true, guideLine: true, guideWarn: true, guideColor: true },
  },  'ars-akses4': {
    kind: 'akses',
    title: 'Stasiun kereta komuter',
    short: 'Stasiun, ram dalam 120 cm',
    brief: 'Stasiun kereta komuter dengan peron +120 cm dari lantai concourse. Ram dibuat di dalam bangunan, di ruang concourse selebar 7 m antara gerbang tiket dan peron. Dua kelompok toilet, halaman parkir park and ride 300 mobil, dan penumpang tunanetra perlu dipandu dari pintu masuk ke peron.',
    rise: 120, outdoor: false, space: 700, spaceName: 'di concourse', toiletGroups: 2, totalParking: 300,
    corridor: { need: 'dua', label: 'dua pengguna kursi roda berpapasan di lorong gerbang tiket' }, stairs: true, guide: true,
    parkOptions: [{ id: 'gerbang', label: 'Di depan pintu masuk stasiun', dist: 25 }, { id: 'tengah', label: 'Tengah halaman park and ride', dist: 80 }, { id: 'ujung', label: 'Ujung halaman dekat jalan raya', dist: 150 }],
    weights: { slope: 10, width: 5, bordes: 10, fit: 10, rail: 5, door: 5, toilet: 15, park: 15, corridor: 5, stairs: 5, guide: 15 },
    example: { slope: 10, width: 150, curb: true, bordes: 2, bordesLen: 150, layout: 'balik', rail: true, door: 120, wcW: 160, wcD: 230, wcDoor: 90, wcOpen: 'geser', grab: true, sink: 75, wcCount: 2, parkCount: 7, parkW: 370, parkAt: 'gerbang', corridor: 190, riser: 17, tread: 30, stairRail: true, guideLine: true, guideWarn: true, guideColor: true },
  },
  'ars-akses5': {
    kind: 'akses',
    title: 'Rumah sakit rujukan',
    short: 'Rumah sakit, 100 cm',
    brief: 'Rumah sakit rujukan tiga lantai dengan lobi +100 cm dari halaman. Ruang di depan lobi hanya 8 m karena ada jalur ambulans. Pasien dipindahkan dengan brankar, jadi koridor harus muat brankar dan kursi roda berpapasan. Ada 6 kelompok toilet dan halaman parkir 450 mobil.',
    rise: 100, outdoor: true, space: 800, toiletGroups: 6, totalParking: 450,
    corridor: { need: 'dua', min: 240, label: 'brankar dan kursi roda berpapasan', acuan: 'Pedoman Teknis Bangunan Rumah Sakit (Kementerian Kesehatan), lebar koridor minimal 2,4 m' }, stairs: true, guide: true,
    parkOptions: [{ id: 'samping', label: 'Kantong parkir di samping lobi', dist: 30 }, { id: 'igd', label: 'Dekat IGD di sisi timur', dist: 75 }, { id: 'gedung', label: 'Gedung parkir di belakang', dist: 140 }],
    weights: { slope: 10, width: 5, bordes: 10, fit: 10, rail: 5, door: 5, toilet: 15, park: 15, corridor: 15, stairs: 5, guide: 5 },
    example: { slope: 12, width: 150, curb: true, bordes: 2, bordesLen: 120, layout: 'balik', rail: true, door: 120, wcW: 170, wcD: 230, wcDoor: 90, wcOpen: 'luar', grab: true, sink: 75, wcCount: 6, parkCount: 9, parkW: 370, parkAt: 'samping', corridor: 240, riser: 16, tread: 30, stairRail: true, guideLine: true, guideWarn: true, guideColor: true },
  },
  'ars-akses6': {
    kind: 'akses',
    title: 'Gelanggang olahraga kota',
    short: 'GOR, 180 cm',
    brief: 'Gelanggang olahraga kota dengan lantai tribun bawah +180 cm dari plaza. Ruang plaza di depan pintu masuk 12 m. Pada pertandingan besar ada 8 kelompok toilet yang dibuka dan halaman parkir 1.200 mobil. Pengunjung tunanetra perlu dipandu dari drop-off ke pintu masuk.',
    rise: 180, outdoor: true, space: 1200, toiletGroups: 8, totalParking: 1200,
    corridor: { need: 'dua', label: 'dua pengguna kursi roda berpapasan di selasar tribun' }, stairs: true, guide: true,
    parkOptions: [{ id: 'plaza', label: 'Kantong parkir di tepi plaza', dist: 45 }, { id: 'utara', label: 'Halaman utara dekat loket', dist: 110 }, { id: 'luar', label: 'Lapangan parkir di luar pagar', dist: 260 }],
    weights: { slope: 10, width: 5, bordes: 10, fit: 10, rail: 5, door: 5, toilet: 15, park: 25, corridor: 5, stairs: 5, guide: 5 },
    example: { slope: 12, width: 150, curb: true, bordes: 2, bordesLen: 150, layout: 'balik', rail: true, door: 180, wcW: 170, wcD: 230, wcDoor: 90, wcOpen: 'luar', grab: true, sink: 75, wcCount: 8, parkCount: 22, parkW: 370, parkAt: 'plaza', corridor: 200, riser: 16, tread: 30, stairRail: true, guideLine: true, guideWarn: true, guideColor: true },
  },
  'ars-akses7': {
    kind: 'akses',
    title: 'Terminal bandara',
    short: 'Terminal bandara, 240 cm',
    brief: 'Terminal penumpang bandara dengan lantai keberangkatan +240 cm dari plaza kedatangan. Ruang di depan pintu 10 m, jadi ram panjang harus dilipat beberapa kali. Ada 12 kelompok toilet, parkir 2.500 mobil, dan penumpang tunanetra dipandu dari drop-off sampai pintu terminal.',
    rise: 240, outdoor: true, space: 1000, toiletGroups: 12, totalParking: 2500,
    corridor: { need: 'dua', label: 'dua pengguna kursi roda berpapasan di koridor keberangkatan' }, stairs: true, guide: true,
    parkOptions: [{ id: 'dropoff', label: 'Lajur parkir khusus di depan drop-off', dist: 35 }, { id: 'gedung', label: 'Gedung parkir di seberang jalan', dist: 180 }, { id: 'inap', label: 'Parkir inap jarak jauh', dist: 600 }],
    weights: { slope: 10, width: 5, bordes: 10, fit: 10, rail: 5, door: 5, toilet: 15, park: 15, corridor: 5, stairs: 5, guide: 15 },
    example: { slope: 12, width: 150, curb: true, bordes: 3, bordesLen: 150, layout: 'balik', rail: true, door: 200, wcW: 170, wcD: 230, wcDoor: 90, wcOpen: 'luar', grab: true, sink: 75, wcCount: 12, parkCount: 35, parkW: 370, parkAt: 'dropoff', corridor: 200, riser: 16, tread: 30, stairRail: true, guideLine: true, guideWarn: true, guideColor: true },
  },
};

export function cleanAkses(sc, d) {
  d = d && typeof d === 'object' ? d : {};
  const b = (v) => v === true;
  return {
    slope: clamp(num(d.slope, 8), 4, 30),
    width: clamp(num(d.width, 90), 50, 400),
    curb: b(d.curb),
    bordes: clamp(Math.round(num(d.bordes)), 0, 8),
    bordesLen: clamp(num(d.bordesLen, 150), 50, 400),
    layout: d.layout === 'balik' ? 'balik' : 'lurus',
    rail: b(d.rail),
    door: clamp(num(d.door, 80), 50, 300),
    wcW: clamp(num(d.wcW, 150), 80, 400),
    wcD: clamp(num(d.wcD, 200), 80, 500),
    wcDoor: clamp(num(d.wcDoor, 80), 50, 200),
    wcOpen: d.wcOpen === 'luar' ? 'luar' : d.wcOpen === 'geser' ? 'geser' : 'dalam',
    grab: b(d.grab),
    sink: clamp(num(d.sink, 85), 50, 120),
    wcCount: clamp(Math.round(num(d.wcCount)), 0, 20),
    parkCount: clamp(Math.round(num(d.parkCount)), 0, 60),
    parkW: clamp(num(d.parkW, 250), 150, 800),
    parkAt: sc.parkOptions.some((o) => o.id === d.parkAt) ? d.parkAt : null,
    corridor: clamp(num(d.corridor, 120), 60, 500),
    riser: clamp(num(d.riser, 20), 10, 30),
    tread: clamp(num(d.tread, 25), 15, 60),
    stairRail: b(d.stairRail),
    guideLine: b(d.guideLine), guideWarn: b(d.guideWarn), guideColor: b(d.guideColor),
  };
}

/** Geometri ram dari rancangan: panjang miring total, panjang tiap lintasan, dan panjang ruang yang dipakai. */
export function rampGeom(sc, d) {
  const run = sc.rise * d.slope;             // panjang horizontal total (cm)
  const runs = d.bordes + 1;
  const each = run / runs;
  const bl = Math.max(d.bordesLen, 0);
  // lurus: semua lintasan berurutan; balik (U): lintasan bolak-balik, panjang ruang = satu lintasan + bordes balik
  const used = d.layout === 'balik' ? (d.bordes >= 1 ? each + bl + AKSES_STD.flat : Infinity) : run + d.bordes * bl + 2 * AKSES_STD.flat;
  return { run, runs, each, used, bl };
}

function scoreAkses(sc, raw) {
  const d = cleanAkses(sc, raw);
  const S = AKSES_STD;
  const W = sc.weights;
  const K = [];
  const add = (id, judul, frac, anda, syarat, jelas, acuan) => {
    if (!W[id]) return;
    K.push({ id, judul, maks: W[id], poin: Math.round(W[id] * clamp(frac, 0, 1)), anda, syarat, jelas, acuan });
  };
  const acuan2 = 'Permen PUPR No. 14/PRT/M/2017, Lampiran II';
  const acuan3 = 'Permen PUPR No. 14/PRT/M/2017, Lampiran III';
  const g = rampGeom(sc, d);
  const maxN = sc.outdoor ? S.rampOut : S.rampIn;

  add('slope', 'Kemiringan ram', d.slope >= maxN ? 1 : d.slope >= maxN - 1 ? 0.4 : 0,
    `1:${fm(d.slope)} (${fm(100 / d.slope)}%)`, `paling curam 1:${maxN} ${sc.outdoor ? 'di luar' : 'di dalam'} bangunan`,
    `Beda tinggi ${sc.rise} cm dengan kemiringan 1:${fm(d.slope)} butuh panjang horizontal ${fm(sc.rise)} × ${fm(d.slope)} = ${fm(g.run, 0)} cm. Ram di luar bangunan paling curam 1:12 (sekitar 5°), di dalam bangunan 1:10 (sekitar 6°). Makin landai makin aman, tetapi makin panjang.`,
    acuan2 + ' butir B.2 (ram)');

  const minW = d.curb ? S.rampWCurb : S.rampW;
  add('width', 'Lebar ram dan tepi pengaman', (d.width >= minW ? 0.6 : 0) + (d.curb ? 0.4 : 0),
    `${fm(d.width, 0)} cm, ${d.curb ? 'dengan' : 'tanpa'} tepi pengaman`, `≥ ${S.rampW} cm tanpa tepi pengaman, ≥ ${S.rampWCurb} cm dengan tepi pengaman (tinggi ≥ 10 cm)`,
    'Tepi pengaman (low curb) setinggi minimal 10 cm mencegah roda kursi roda tergelincir keluar ram. Ram dengan tepi pengaman lebarnya minimal 120 cm. Penilaian penuh bila lebarnya cukup dan tepi pengaman dipasang.',
    acuan2 + ' butir B.2');

  const bordesOk = g.each < S.rampRun;
  const blOk = d.bordes === 0 || d.bordesLen >= S.flat;
  add('bordes', 'Bordes (permukaan datar antara)', (bordesOk ? 0.7 : 0) + (bordesOk && blOk ? 0.3 : 0),
    `${d.bordes} bordes${d.bordes ? ` ${fm(d.bordesLen, 0)} cm` : ''}, lintasan terpanjang ${fm(g.each, 0)} cm`, `tiap lintasan < ${S.rampRun} cm, bordes ≥ ${S.flat} cm`,
    `Setiap ram yang panjangnya 900 cm atau lebih harus disela permukaan datar (bordes) untuk beristirahat. Panjang horizontal ${fm(g.run, 0)} cm dibagi ${g.runs} lintasan = ${fm(g.each, 0)} cm per lintasan. Permukaan datar paling sedikit sepanjang lebar ram, yaitu 120 cm.`,
    acuan2 + ' butir B.2');

  add('fit', 'Ram muat di lahan', g.used <= sc.space ? 1 : 0,
    Number.isFinite(g.used) ? `${fm(g.used, 0)} cm, ${d.layout === 'balik' ? 'berbalik (U)' : 'lurus'}` : 'ram berbalik butuh minimal 1 bordes di belokan',
    `≤ ${fm(sc.space, 0)} cm ruang ${sc.spaceName || 'di depan teras'}`,
    `Ram lurus memakai panjang lintasan total + bordes + permukaan datar awal dan akhir 2 × 120 cm. Ram berbalik (U) memakai satu lintasan + bordes balik + 120 cm, tetapi butuh minimal satu bordes di belokan dan lebar dua kali lipat.`,
    acuan2 + ' butir B.2; brief tapak');

  add('rail', 'Pegangan rambat ram', d.rail ? 1 : 0,
    d.rail ? 'dua lapis di kedua sisi' : 'tidak lengkap', 'kedua sisi, 2 lapis: 65 cm dan 80 cm',
    'Pegangan rambat dipasang di kedua sisi ram dalam dua lapis: 65 cm untuk anak dan pengguna kursi roda, 80 cm untuk dewasa, dengan jarak bebas ke dinding minimal 5 cm.',
    acuan2 + ' butir B.2');

  add('door', 'Pintu masuk utama', d.door >= S.door ? 1 : d.door >= 80 ? 0.3 : 0,
    `${fm(d.door, 0)} cm`, `lebar efektif ≥ ${S.door} cm`,
    'Pintu masuk dan keluar utama bangunan umum minimal 90 cm lebar bersihnya; pintu lain minimal 80 cm. Di depan pintu ayun disediakan ruang bebas 170 × 170 cm di luar ruangan.',
    acuan2 + ' butir A.1 (pintu)');

  const tSize = d.wcW >= S.wcW && d.wcD >= S.wcD;
  const tCount = d.wcCount >= sc.toiletGroups;
  const tFrac = (tSize ? 0.25 : 0) + (d.wcDoor >= S.wcDoor ? 0.2 : 0) + (d.wcOpen !== 'dalam' ? 0.15 : 0) + (d.grab ? 0.1 : 0) + (d.sink <= S.sink + 0.01 && d.sink >= 65 ? 0.1 : 0) + (tCount ? 0.2 : 0);
  add('toilet', 'Toilet disabilitas', tFrac,
    `${d.wcCount} unit, ${fm(d.wcW, 1)} × ${fm(d.wcD, 1)} cm, pintu ${fm(d.wcDoor, 0)} cm membuka ${d.wcOpen === 'luar' ? 'ke luar' : d.wcOpen === 'geser' ? 'geser' : 'ke dalam'}, ${d.grab ? 'ada' : 'tanpa'} pegangan, wastafel ${fm(d.sink, 0)} cm`,
    `≥ ${sc.toiletGroups} unit, ruang ≥ ${S.wcW} × ${S.wcD} cm, pintu ${S.wcDoor} cm membuka ke luar atau geser, pegangan rambat, wastafel ± ${S.sink} cm`,
    `Paling sedikit 1 toilet disabilitas untuk setiap kelompok toilet pria dan wanita (di sini ${sc.toiletGroups}). Ruang dalam minimal 152,5 × 227,5 cm supaya kursi roda bisa bergerak, pintu 90 cm dan sebaiknya membuka ke luar (pintu ke dalam bisa terhalang bila pengguna jatuh), pegangan rambat untuk berpindah dari kursi roda, dan wastafel setinggi sekitar 75 cm.`,
    acuan3 + ' butir 5 (toilet) dan butir bak cuci tangan');

  const needP = disabledStalls(sc.totalParking);
  const opt = sc.parkOptions.find((o) => o.id === d.parkAt);
  const pFrac = (d.parkCount >= needP ? 0.45 : 0) + (d.parkW >= S.parkW ? 0.25 : 0) + (opt && opt.dist <= S.parkDist ? 0.3 : 0);
  add('park', 'Parkir disabilitas', pFrac,
    `${d.parkCount} lot, lebar ${fm(d.parkW, 0)} cm, ${opt ? `${opt.label.toLowerCase()} (${opt.dist} m ke pintu masuk)` : 'lokasi belum dipilih'}`,
    `≥ ${needP} lot untuk ${sc.totalParking} mobil, lebar ≥ ${S.parkW} cm, ≤ ${S.parkDist} m ke pintu masuk`,
    `Tabel 3.3: 1 sampai 25 mobil butuh 1 lot, 26 sampai 50 butuh 2, 51 sampai 75 butuh 3, dan seterusnya; ${sc.totalParking} mobil butuh ${needP} lot. Lebar lot 370 cm (lot ganda 620 cm) supaya ada ruang bebas untuk keluar masuk kursi roda, dan letaknya paling jauh 60 m dari pintu masuk di rute terdekat.`,
    acuan3 + ' butir 15 (tempat parkir) dan tabel 3.3');

  if (sc.corridor) {
    const need = sc.corridor.min || (sc.corridor.need === 'dua' ? S.corr2 : S.corr1p);
    add('corridor', 'Lebar koridor', d.corridor >= need ? 1 : d.corridor >= S.corr1p ? 0.4 : 0,
      `${fm(d.corridor, 0)} cm`, `≥ ${need} cm untuk ${sc.corridor.label}`,
      'Lebar efektif koridor minimal 92 cm untuk satu kursi roda, 152 cm untuk satu kursi roda dan satu pejalan kaki, dan 184 cm untuk dua kursi roda berpapasan (204 cm bila ada railing).' + (sc.corridor.min ? ` Di bangunan ini koridor juga dilalui brankar, jadi lebarnya minimal ${fm(sc.corridor.min / 100, 1)} m.` : ''),
      acuan2 + ' butir A.3 (koridor)' + (sc.corridor.acuan ? '; ' + sc.corridor.acuan : ''));
  }

  if (sc.stairs) {
    const rOk = d.riser >= S.riserMin && d.riser <= S.riserMax;
    add('stairs', 'Tangga', (rOk ? 0.4 : 0) + (d.tread >= S.tread ? 0.3 : 0) + (d.stairRail ? 0.3 : 0),
      `tinggi anak tangga ${fm(d.riser)} cm, injakan ${fm(d.tread)} cm, ${d.stairRail ? 'ada' : 'tanpa'} pegangan rambat`,
      `tinggi ${S.riserMin} sampai ${S.riserMax} cm, injakan ≥ ${S.tread} cm, pegangan rambat 65 sampai 80 cm`,
      'Tangga untuk umum punya anak tangga seragam setinggi 15 sampai 18 cm dengan injakan minimal 30 cm, kemiringan tidak lebih dari 35°, dan pegangan rambat di sisi tangga setinggi 65 sampai 80 cm.',
      acuan2 + ' butir B.1 (tangga)');
  }

  if (sc.guide) {
    add('guide', 'Jalur pemandu tunanetra', (d.guideLine ? 0.45 : 0) + (d.guideWarn ? 0.35 : 0) + (d.guideColor ? 0.2 : 0),
      [d.guideLine && 'ubin pengarah', d.guideWarn && 'ubin peringatan', d.guideColor && 'warna kontras'].filter(Boolean).join(', ') || 'belum ada',
      'ubin pengarah dari drop-off ke lobi, ubin peringatan di awal dan akhir ram, tangga, dan pintu, warna kontras',
      'Ubin pengarah (motif garis) menuntun arah perjalanan, sedangkan ubin peringatan (motif bulat) memberi tanda perubahan situasi seperti awal ram, tangga, dan pintu masuk. Keduanya diberi warna kontras, misalnya kuning atau jingga, supaya juga terlihat oleh pengguna dengan low vision.',
      acuan2 + ' butir A.5 (jalur pemandu)');
  }

  return { kind: 'akses', design: d, geom: g, needPark: needP, kriteria: K, total: K.reduce((s, k) => s + k.poin, 0) };
}

/* =====================================================================================
 * JALUR KESELAMATAN KEBAKARAN (Permen PU 26/PRT/M/2008, Permenaker 04/1980, NFPA 10)
 * Denah, grid jarak tempuh, dan penilaian ada di kebakaran.js. Di sini hanya level dan pembersihan input.
 * ===================================================================================== */

export { KEBAKARAN };
const API_DESC = {
  kantor: { short: 'Kantor 64 × 24 m', brief: 'Lantai dasar kantor sewa dengan inti bangunan di tengah dan beberapa ruang tertutup. Hitung beban hunian, pasang pintu eksit, tunjuk titik terjauh beserta jarak tempuhnya, lalu letakkan APAR.' },
  aula: { short: 'Aula 30 × 24 m', brief: 'Aula serbaguna dengan kursi lepas yang disusun rapat. Beban huniannya tinggi, jadi jumlah, lebar, dan arah bukaan pintu eksit menentukan.' },
  sekolah: { short: 'Sekolah 72 × 18 m', brief: 'Gedung sekolah bersprinkler: 16 kelas di kiri dan kanan koridor, lobi di sisi selatan. Bangunannya panjang, jadi letak eksit di ujung koridor sangat menentukan jarak tempuh.' },  swalayan: { short: 'Swalayan 56 × 32 m', brief: 'Pasar swalayan tanpa sprinkler dengan rak gondola, deretan kasir, dan gudang barang di belakang. Gudang dan area penjualan punya faktor beban hunian berbeda, dan hasilnya tepat di dekat batas jumlah eksit. Rak yang panjang membuat jalan keluar memutar.' },
  rs: { short: 'Bangsal RS 72 × 24 m', brief: 'Bangsal rawat inap bersprinkler dengan 18 kamar di kiri dan kanan koridor. Batas jarak tempuh perawatan kesehatan lebih ketat daripada kantor, dan pasien didorong di tempat tidur, jadi pintu eksit harus cukup lebar dan berada di ujung koridor.' },
  pabrik: { short: 'Pabrik 64 × 30 m', brief: 'Lantai produksi pabrik garmen tanpa sprinkler: lini jahit yang panjang, meja potong, dua gudang tertutup, dan ruang genset. Pasang eksit supaya tidak ada pekerja yang terjebak di ujung lini, dan sebar APAR sampai ke setiap gudang.' },
  mal: { short: 'Mal 60 × 32 m', brief: 'Lantai dasar mal bersprinkler dengan toko, food court, dan ruang serbaguna. Hitung beban hunian per fungsi ruang lalu jumlahkan. Hasilnya lebih dari 1.000 orang, jadi jumlah eksit, lebar total, dan pemisahannya semuanya diuji.' },
};
const API = {};
KEBAKARAN.SKENARIO.forEach((s, i) => {
  API[`ars-api${i + 1}`] = { kind: 'kebakaran', idx: i, title: s.nama, short: API_DESC[s.id].short, brief: API_DESC[s.id].brief };
});
const SISI = ['N', 'S', 'W', 'E'];

/** Bersihkan rencana kebakaran dari browser: { penghuni, pintu: [{sisi,pos,lebar,buka}], titik, jarakTitik, apar }. */
export function cleanKebakaran(sc, d) {
  d = d && typeof d === 'object' ? d : {};
  const s = KEBAKARAN.SKENARIO[sc.idx];
  const pintu = [];
  for (const p of Array.isArray(d.pintu) ? d.pintu.slice(0, 12) : []) {
    if (!p || !SISI.includes(p.sisi)) continue;
    const q = KEBAKARAN.jepitPintu(s, { sisi: p.sisi, pos: num(p.pos), lebar: clamp(Math.round(num(p.lebar, 100)), 60, 400), buka: p.buka === 'luar' ? 'luar' : 'dalam' });
    pintu.push(q);
    if (KEBAKARAN.pintuTumpang(s, pintu, pintu.length - 1)) pintu.pop();
  }
  const pt = (q) => (Array.isArray(q) && q.length === 2 && Number.isFinite(Number(q[0])) && Number.isFinite(Number(q[1])) ? [clamp(Number(q[0]), 0, s.W), clamp(Number(q[1]), 0, s.H)] : null);
  const apar = (Array.isArray(d.apar) ? d.apar.slice(0, 80) : []).map(pt).filter(Boolean);
  return { penghuni: num(d.penghuni, 0), pintu, titik: pt(d.titik), jarakTitik: num(d.jarakTitik, 0), apar };
}

function scoreKebakaran(sc, raw) {
  const s = KEBAKARAN.SKENARIO[sc.idx];
  const rencana = cleanKebakaran(sc, raw);
  const h = KEBAKARAN.nilai(s, rencana);
  return { kind: 'kebakaran', design: rencana, nilai: h, kriteria: h.kriteria, total: h.skor };
}

/* =====================================================================================
 * Jalur, level, dan penilaian umum
 * ===================================================================================== */

export const SCENARIOS = { ...TAPAK, ...AKSES, ...API, ...HIJAU };

export const PATHS = [
  { id: 'tapak', name: 'Tapak & Regulasi', icon: '📐', desc: 'Menata massa bangunan supaya KDB, KLB, KDH, GSB, jarak bebas, tinggi, dan parkir sesuai KRK, sambil memenuhi kebutuhan klien.', scns: ['ars-tapak1', 'ars-tapak2', 'ars-tapak3', 'ars-tapak4', 'ars-tapak5', 'ars-tapak6', 'ars-tapak7'] },
  { id: 'akses', name: 'Aksesibilitas', icon: '♿', desc: 'Merancang ram, pintu, toilet, parkir, koridor, tangga, dan jalur pemandu menurut Permen PUPR 14/2017.', scns: ['ars-akses1', 'ars-akses2', 'ars-akses3', 'ars-akses4', 'ars-akses5', 'ars-akses6', 'ars-akses7'] },
  { id: 'api', name: 'Keselamatan Kebakaran', icon: '🔥', desc: 'Menghitung beban hunian, memasang pintu eksit, mengukur jarak tempuh, dan menempatkan APAR menurut Permen PU 26/2008 dan NFPA.', scns: ['ars-api1', 'ars-api2', 'ars-api3', 'ars-api4', 'ars-api5', 'ars-api6', 'ars-api7'] },
  { id: 'hijau', name: 'Sustainability', icon: '🌿', desc: 'Merancang bangunan hemat energi dan air: orientasi, peneduh, ventilasi alami, OTTV selubung menurut SNI 6389:2020, air hujan, dan kriteria Bangunan Gedung Hijau Permen PUPR 21/2021.', scns: ['ars-hijau1', 'ars-hijau2', 'ars-hijau3', 'ars-hijau4', 'ars-hijau5', 'ars-hijau6', 'ars-hijau7'] },
];
export const ALL_SCNS = PATHS.flatMap((p) => p.scns);

export const gradeOf = (t) => (t >= 85 ? 'A' : t >= 70 ? 'B' : t >= 55 ? 'C' : 'D');

/** Nilai satu rancangan. Selalu dihitung ulang dari input mentah, jadi aman dipakai server. */
export function score(scn, design) {
  const sc = SCENARIOS[scn];
  if (!sc) throw new Error('Level tidak dikenal');
  const r = sc.kind === 'tapak' ? scoreTapak(sc, design) : sc.kind === 'kebakaran' ? scoreKebakaran(sc, design) : sc.kind === 'hijau' ? scoreHijau(sc, design) : scoreAkses(sc, design);
  return { ...r, scn, grade: gradeOf(r.total), passed: r.total >= PASS_SCORE };
}

export function levelInfo(scn) {
  const path = PATHS.find((p) => p.scns.includes(scn)) || PATHS[0];
  const i = path.scns.indexOf(scn);
  return { path, level: i + 1, prev: i > 0 ? path.scns[i - 1] : null, next: path.scns[i + 1] || null };
}

/** Level 1 tiap jalur selalu terbuka; level berikutnya terbuka bila skor terbaik level sebelumnya ≥ 80. */
export function isUnlocked(scn, levels, allOpen = false) {
  const { prev } = levelInfo(scn);
  if (!prev || allOpen) return true;
  const b = levels && levels[prev];
  return !!b && b.best >= PASS_SCORE;
}
export const isPassed = (scn, levels) => !!(levels && levels[scn] && levels[scn].best >= PASS_SCORE);

/** Ringkasan level dari baris progres: { [scn]: { best, grade, attempts } }. Baris di luar ArsitekSim diabaikan. */
export function summarizeLevels(rows) {
  const out = {};
  for (const r of rows || []) {
    if (!SCENARIOS[r.scn]) continue;
    const l = out[r.scn] || (out[r.scn] = { best: -1, grade: null, attempts: 0 });
    l.attempts += r.attempts || 0;
    addTimes(l, r);
    if (r.best > l.best) { l.best = r.best; l.grade = r.grade; }
  }
  return out;
}

/* ---------------- pencapaian (id diawali "ars-" supaya terpisah dari ProjectSim) ---------------- */

export const ACHIEVEMENTS = [
  ...PATHS.flatMap((p) => p.scns.map((scn, i) => ({ id: `ars-lulus:${scn}`, icon: p.icon, name: `Lulus ${p.name} Level ${i + 1}`, desc: `Skor minimal ${PASS_SCORE} di ${SCENARIOS[scn].title}.` }))),
  { id: 'ars-taat-krk', icon: '📏', name: 'Taat KRK', desc: 'Satu level Tapak & Regulasi dengan KDB, KLB, KDH, sempadan, dan tinggi semuanya penuh.' },
  { id: 'ars-desain-universal', icon: '🧭', name: 'Desain Universal', desc: 'Satu level Aksesibilitas dengan semua kriteria bernilai penuh.' },
  { id: 'ars-evakuasi', icon: '🚪', name: 'Jalur Evakuasi Aman', desc: 'Satu level Keselamatan Kebakaran dengan jumlah eksit, lebar, bukaan, jarak tempuh, dan pemisahan eksit semuanya penuh.' },
  { id: 'ars-ottv', icon: '🌤️', name: 'Selubung Hemat Energi', desc: 'Satu level Sustainability dengan OTTV, WWR, dan anggaran semuanya penuh.' },
  { id: 'ars-sempurna', icon: '💯', name: 'Rancangan Sempurna', desc: 'Skor 100 di level mana pun.' },
  { id: 'ars-hemat-basement', icon: '🅿️', name: 'Basement Secukupnya', desc: 'Lulus gedung kantor menengah dengan parkir cukup tanpa basement berlebih.' },
  { id: 'ars-pantang', icon: '🔁', name: 'Pantang Menyerah', desc: 'Lulus sebuah level setelah 3 percobaan atau lebih.' },
  { id: 'ars-tuntas-tapak', icon: '🏙️', name: 'Tuntas Tapak & Regulasi', desc: 'Lulus ketujuh level Tapak & Regulasi.' },
  { id: 'ars-tuntas-api', icon: '🧯', name: 'Tuntas Keselamatan Kebakaran', desc: 'Lulus ketujuh level Keselamatan Kebakaran.' },
  { id: 'ars-tuntas-hijau', icon: '🌿', name: 'Tuntas Sustainability', desc: 'Lulus ketujuh level Sustainability.' },
  { id: 'ars-tuntas-akses', icon: '♿', name: 'Tuntas Aksesibilitas', desc: 'Lulus ketujuh level Aksesibilitas.' },
  { id: 'ars-arsitek-lengkap', icon: '🏛️', name: 'Arsitek Lengkap', desc: 'Lulus semua level ArsitekSim.' },
];
export const achievementById = (id) => ACHIEVEMENTS.find((a) => a.id === id);

/** Pencapaian dari satu hasil. levels = ringkasan SETELAH hasil ini dicatat. */
export function achievementsFor(scn, res, levels) {
  const got = [];
  const full = (id) => { const k = res.kriteria.find((x) => x.id === id); return !k || k.poin === k.maks; };
  if (res.passed) got.push(`ars-lulus:${scn}`);
  if (res.kind === 'tapak' && ['kdb', 'klb', 'kdh', 'gsb', 'tinggi'].every(full)) got.push('ars-taat-krk');
  if (res.kind === 'akses' && res.kriteria.every((k) => k.poin === k.maks)) got.push('ars-desain-universal');
  if (res.kind === 'kebakaran' && ['jumlah', 'lebar', 'bukaan', 'jarak', 'pisah'].every(full)) got.push('ars-evakuasi');
  if (res.kind === 'hijau' && res.kriteria.some((k) => k.id === 'ottv') && ['ottv', 'wwr', 'budget'].every(full)) got.push('ars-ottv');
  if (res.total >= 100) got.push('ars-sempurna');
  if (scn === 'ars-tapak3' && res.passed && full('parkir')) got.push('ars-hemat-basement');
  const lv = (levels && levels[scn]) || { attempts: 0 };
  if (res.passed && lv.attempts >= 3) got.push('ars-pantang');
  for (const p of PATHS) if (p.scns.every((k) => isPassed(k, levels))) got.push(`ars-tuntas-${p.id}`);
  if (ALL_SCNS.every((k) => isPassed(k, levels))) got.push('ars-arsitek-lengkap');
  return got;
}
