// Mesin proyek buatan pemain. Modul murni tanpa DOM, dipakai browser (pratinjau dan cek kelayakan) dan server (nilai resmi).
//
// Pembuat mengisi data proyek (P) dari sebuah template, lalu rencana pemain dinilai dengan rumus:
//   gedung    tower crane: kapasitas di radius terjauh, jangkauan, siklus lantai, angin, zona larangan, kru, biaya, durasi
//   jembatan  erection girder: memakai Rencana Angkat yang sama dengan jalur Erection Girder (js/lift.js)
// Ditambah soal kejadian lapangan dari pembuat. Pembuat boleh memperketat syarat, tetapi tidak bisa melonggarkan batas
// keselamatan (rentang isian di templates.js). Biaya dalam juta rupiah (Rp jt), berat ton, jarak meter, angin km/jam.
import { TEMPLATES, SISI, TANAH } from './templates.js';
import { cleanLift, liftCalc, capacityAt, methodFits, MATS, EQUIP as EQ } from '../../js/lift.js';
import { PATHS } from '../../js/data.js';
import { isPassed, PASS_SCORE } from '../../js/progress.js';

export { TEMPLATES, SISI, PASS_SCORE };

/* ---------------- aturan yang mudah diubah ---------------- */

/** Level yang harus sudah lulus (di jalur Project Sim mana pun) untuk membuat proyek. Pemain yang diundang tidak terkena syarat ini. */
export const CREATOR_LEVEL = 5;
export const MAX_PROJECTS = 20; // proyek per pembuat
export const SOAL_MIN = 3, SOAL_MAX = 10, OPSI_MIN = 2, OPSI_MAX = 4;
/** Permenaker 8/2020 Pasal 49 ayat (2) huruf g: operasi keran angkat dihentikan bila angin melebihi 38 km/jam. */
export const ANGIN_MAKS = 38;
const BOBOT_RENCANA = 70; // sisanya untuk soal kejadian lapangan
const SKOR_FATAL = 60; // batas skor bila ada pelanggaran fatal

export const canCreate = (levels, owner = false) => owner || PATHS.some((p) => p.scns.length >= CREATOR_LEVEL && isPassed(p.scns[CREATOR_LEVEL - 1], levels));

/* ---------------- kode undangan ---------------- */

const ABJAD = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // tanpa huruf dan angka yang mirip (I, L, O, 0, 1)
export const KODE_LEN = 6;
export function newCode(rnd = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  let s = '';
  while (s.length < KODE_LEN) for (const b of rnd(KODE_LEN * 2)) if (b < 248 && s.length < KODE_LEN) s += ABJAD[b % 31];
  return s;
}
/** Kode dari ketikan atau tautan yang ditempel pemain; '' bila tidak sah. */
export function cleanCode(v) {
  let s = String(v || '').trim();
  const m = /[?&]kode=([^&#\s]+)/i.exec(s);
  if (m) s = m[1];
  s = s.toUpperCase().replace(/[\s-]/g, '');
  return s.length === KODE_LEN && [...s].every((c) => ABJAD.includes(c)) ? s : '';
}

/* ---------------- data proyek ---------------- */

export const NILAI = {
  tepat: { label: 'Paling tepat', skor: 1 },
  kurang: { label: 'Kurang tepat', skor: 0.5 },
  salah: { label: 'Salah', skor: 0 },
  bahaya: { label: 'Berbahaya (langsung gagal)', skor: 0 },
};
export const TEKS = { nama: 80, lokasi: 60, ket: 300, barang: 60 };
export const TEKS_SOAL = { soal: 400, opsi: 200, alasan: 400 };
export const DAMPAK = { biaya: 500, hari: 30 };

const text = (v, max) => String(typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const own = (obj, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k);
const int = (v, max) => { const n = Math.round(Number(v)); return n > 0 ? Math.min(n, max) : 0; };

/** Proyek dibersihkan: hanya isian yang dikenal, angka dijepit ke rentang template. null bila templatenya tidak dikenal. */
export function cleanProject(raw) {
  if (!raw || typeof raw !== 'object' || !own(TEMPLATES, raw.tpl)) return null;
  const T = TEMPLATES[raw.tpl];
  const d = raw.data && typeof raw.data === 'object' ? raw.data : {};
  const data = {};
  for (const k of Object.keys(TEKS)) data[k] = text(d[k], TEKS[k]);
  for (const [k, [, , min, max, step]] of Object.entries(T.num)) {
    const n = d[k] === '' || d[k] === null || d[k] === undefined ? NaN : Number(d[k]);
    const v = Number.isFinite(n) ? n : T.awal[k];
    data[k] = Math.round(Math.min(max, Math.max(min, Math.round(v / step) * step)) * 10) / 10;
  }
  for (const [k, [, opts]] of Object.entries(T.pil)) data[k] = own(opts, d[k]) ? d[k] : T.awal[k];
  const soal = (Array.isArray(raw.soal) ? raw.soal : []).slice(0, SOAL_MAX).map((q) => ({
    teks: text(q && q.teks, TEKS_SOAL.soal),
    opsi: (q && Array.isArray(q.opsi) ? q.opsi : []).slice(0, OPSI_MAX).map((x) => ({
      teks: text(x && x.teks, TEKS_SOAL.opsi), nilai: x && own(NILAI, x.nilai) ? x.nilai : 'salah', alasan: text(x && x.alasan, TEKS_SOAL.alasan),
      biaya: int(x && x.biaya, DAMPAK.biaya), hari: int(x && x.hari, DAMPAK.hari),
    })),
  }));
  return { tpl: raw.tpl, data, soal };
}

/** Yang masih kurang sebelum proyek bisa dibagikan. P = hasil cleanProject. */
export function problems(P) {
  const out = [];
  if (P.data.nama.length < 4) out.push('Isi nama proyek (minimal 4 huruf).');
  if (!P.data.barang) out.push('Isi nama barang yang diangkat.');
  if (P.soal.length < SOAL_MIN) out.push(`Buat minimal ${SOAL_MIN} soal kejadian lapangan (sekarang ${P.soal.length}).`);
  P.soal.forEach((q, i) => {
    const n = `Soal ${i + 1}`;
    if (q.teks.length < 10) out.push(`${n}: tulis kejadiannya.`);
    if (q.opsi.length < OPSI_MIN) out.push(`${n}: butuh minimal ${OPSI_MIN} pilihan jawaban.`);
    if (q.opsi.some((x) => !x.teks)) out.push(`${n}: ada pilihan jawaban yang kosong.`);
    if (q.opsi.some((x) => !x.alasan)) out.push(`${n}: isi alasan untuk setiap pilihan.`);
    if (!q.opsi.some((x) => x.nilai === 'tepat')) out.push(`${n}: tandai satu pilihan sebagai paling tepat.`);
  });
  return out;
}

/** Proyek tanpa kunci jawaban, untuk dikirim ke pemain. */
export const publicProject = (P) => ({ tpl: P.tpl, data: P.data, soal: P.soal.map((q) => ({ teks: q.teks, opsi: q.opsi.map((x) => ({ teks: x.teks })) })) });

/** Proyek contoh untuk formulir baru. */
export const starter = (tpl) => cleanProject({ tpl, data: TEMPLATES[tpl].awal, soal: TEMPLATES[tpl].soal });

/* ---------------- pilihan pemain ---------------- */

/** Tower crane (disederhanakan untuk pembelajaran, bukan data pabrikan). chart = [radius m, kapasitas t]. */
export const TOWER = {
  tc40: { name: 'Tower crane jib 40 m, maks. 4 t', jib: 40, hook: 0.2, sewa: 55, mob: 70, naik: 32, chart: [[11, 4], [15, 2.9], [20, 2.1], [25, 1.65], [30, 1.3], [35, 1.1], [40, 0.9]] },
  tc50: { name: 'Tower crane jib 50 m, maks. 6 t', jib: 50, hook: 0.3, sewa: 80, mob: 100, naik: 40, chart: [[13, 6], [20, 3.7], [25, 2.9], [30, 2.35], [35, 1.95], [40, 1.65], [45, 1.45], [50, 1.3]] },
  tc60: { name: 'Tower crane jib 60 m, maks. 10 t', jib: 60, hook: 0.5, sewa: 140, mob: 200, naik: 45, chart: [[16, 10], [20, 7.8], [25, 6], [30, 4.8], [35, 3.95], [40, 3.3], [50, 2.45], [60, 1.9]] },
};
/** Posisi tiang: arah dari pusat gedung (x timur, y selatan). */
export const POSISI = {
  utara: ['Sisi utara', 0, -1], timur: ['Sisi timur', 1, 0], selatan: ['Sisi selatan', 0, 1], barat: ['Sisi barat', -1, 0],
  tl: ['Sudut timur laut', 1, -1], tg: ['Sudut tenggara', 1, 1], bd: ['Sudut barat daya', -1, 1], bl: ['Sudut barat laut', -1, -1],
};
export const BAGI = { utuh: 'Angkat utuh', dua: 'Bagi dua (angkatan +25%)' };
export const JAM = { 8: { label: '8 jam', eff: 1, lembur: 0 }, 10: { label: '10 jam', eff: 0.95, lembur: 12 }, 12: { label: '12 jam', eff: 0.88, lembur: 28 } };
export const KRU = {
  operator: { label: 'Operator berlisensi saja', bulan: 18, ok: false },
  lengkap: { label: 'Operator dan rigger berlisensi', bulan: 36, ok: true },
};
export const PEMBATAS = { tidak: { label: 'Tanpa pembatas ayun', biaya: 0, eff: 1 }, ya: { label: 'Pembatas ayun', biaya: 35, eff: 0.9 } };
export const ANGIN_G = [20, 30, 38, 45], ANGIN_J = [15, 20, 25, 30, 35, 45];
const TIANG = 4; // jarak tiang dari tepi gedung (m)
const RIG_T = 0.1; // sling dan aksesori (t)
const MINGGU_PASANG = 2; // pemasangan dan pembongkaran tower crane

/** Spesifikasi Rencana Angkat dari template jembatan dan data pembuat. */
export function liftSpec(P) {
  const L = TEMPLATES[P.tpl].lift, d = P.data;
  return { ...L, girder: { ...L.girder, name: d.barang, weight: d.berat, length: d.panjang, height: d.tinggi, count: d.jumlah }, radii: L.radii.map((r) => ({ ...r, soil: Math.round((r.soil * TANAH[d.tanah].f) / 5) * 5 })), windRef: d.angin };
}

export function cleanPlan(P, raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const pick = (v, obj, def) => (own(obj, String(v)) ? String(v) : def);
  if (TEMPLATES[P.tpl].jenis === 'gedung') {
    return { crane: pick(p.crane, TOWER, 'tc40'), pos: pick(p.pos, POSISI, 'utara'), bagi: pick(p.bagi, BAGI, 'utuh'), jam: Number(pick(p.jam, JAM, '8')), batas: ANGIN_G.includes(Number(p.batas)) ? Number(p.batas) : 45, zona: pick(p.zona, PEMBATAS, 'tidak'), kru: pick(p.kru, KRU, 'operator') };
  }
  const spec = liftSpec(P);
  // rencana awal sengaja belum aman supaya pemain menghitung sendiri
  const awal = { equip: spec.equip[0], method: 'single', radius: spec.radii[spec.radii.length - 1].r, mat: 'tanpa', rig: 'sling', nights: spec.window.opts[0] };
  const { method, equip, radius, mat, rig, nights } = cleanLift({ ...spec, default: awal }, { ...awal, ...p, radius: Number(p.radius || awal.radius) });
  return { equip, method, radius, mat, rig, nights, batas: ANGIN_J.includes(Number(p.batas)) ? Number(p.batas) : 45, kru: pick(p.kru, KRU, 'operator') };
}

/** Bagian waktu kerja yang bisa dipakai: batas berhenti di bawah angin harian membuat crane sering menganggur. */
const siaga = (batas, angin) => Math.max(0.4, 1 - Math.max(0, angin - batas) * 0.04);
const r1 = (v) => Math.round(v * 10) / 10;

/** Koordinat gedung, tiang, titik ambil material, dan zona larangan (m, pusat gedung = 0,0). */
export function geometri(d, pos) {
  const hx = d.panjang / 2, hy = d.lebar / 2;
  const [, sx, sy] = POSISI[pos];
  const sisi = (k, jarak) => { const [, x, y] = POSISI[k]; return { x: x * (hx + jarak), y: y * (hy + jarak) }; };
  return { hx, hy, tiang: { x: sx * (hx + TIANG), y: sy * (hy + TIANG) }, ambil: sisi(d.sisiBongkar, d.bongkar), zona: d.tetangga === 'tidak' ? null : { sisi: d.tetangga, ...sisi(d.tetangga, d.jarakTetangga) } };
}

function hitungGedung(d, p) {
  const c = TOWER[p.crane], G = geometri(d, p.pos);
  const jarak = (a) => Math.hypot(a.x - G.tiang.x, a.y - G.tiang.y);
  const radius = Math.max(jarak(G.ambil), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => jarak({ x: x * G.hx, y: y * G.hy })));
  const total = d.beban / (p.bagi === 'dua' ? 2 : 1) + RIG_T + c.hook;
  const terjangkau = radius <= c.jib;
  const cap = terjangkau ? capacityAt(c, radius) : 0;
  const [, zx, zy] = G.zona ? POSISI[G.zona.sisi] : [];
  // jib penuh dibanding garis zona; tiang tidak boleh berdiri di dalam zona
  const sisaZona = G.zona ? (zx ? zx * (G.zona.x - G.tiang.x) : zy * (G.zona.y - G.tiang.y)) : null;
  const masuk = G.zona !== null && sisaZona < c.jib;
  const zonaOk = !masuk || (p.zona === 'ya' && sisaZona > 1);
  // satu angkatan: ikat dan lepas 6 menit, putar 1,5 menit, naik dan turun sampai lantai teratas
  const menit = 7.5 + (2 * (d.lantai * d.tinggi + 5)) / c.naik;
  const jam = JAM[p.jam];
  const perJam = (60 / menit) * 0.75 * PEMBATAS[p.zona].eff * jam.eff * siaga(p.batas, d.angin);
  const siklus = (d.angkatan * (p.bagi === 'dua' ? 1.25 : 1)) / (perJam * p.jam);
  const minggu = MINGGU_PASANG + (siklus * d.lantai) / 6;
  const biaya = c.mob + PEMBATAS[p.zona].biaya + (minggu / 4.3) * (c.sewa + KRU[p.kru].bulan + jam.lembur);
  return { radius: r1(radius), total: r1(total), cap: r1(cap), util: cap ? total / cap : 9, terjangkau, jib: c.jib, masuk, sisaZona, zonaOk, menit: r1(menit), perJam: r1(perJam), siklus, minggu, biaya, batasAngin: ANGIN_MAKS };
}

function hitungJembatan(P, p) {
  const c = liftCalc(liftSpec(P), p);
  // produktivitas turun bila crane sering berhenti karena angin; sewa ikut bertambah
  const minggu = c.weeks / siaga(p.batas, P.data.angin);
  const biaya = c.cost + c.weekly * (minggu - c.weeks) + (minggu / 4.3) * KRU[p.kru].bulan;
  return { radius: c.radius, total: c.perCrane, cap: c.cap, util: c.util, tekanan: c.pressure, izin: c.allow, tanahOk: c.groundOk, rigOk: c.rigOk, perMinggu: c.perWeek, minggu, biaya, batasAngin: Math.min(ANGIN_MAKS, c.wind), n: c.n };
}

export const hitung = (P, plan) => (TEMPLATES[P.tpl].jenis === 'gedung' ? hitungGedung(P.data, plan) : hitungJembatan(P, plan));

/* ---------------- penilaian ---------------- */

const nf = (v, d = 1) => v.toLocaleString('id-ID', { maximumFractionDigits: d });
/** Nilai penuh di bawah batas, turun lurus sampai nol di 1,3 kali batas. */
const lewat = (v, max) => (v <= max + 1e-9 ? 1 : Math.max(0, 1 - (v / max - 1) / 0.3));

/**
 * Nilai rencana dan jawaban. answers = indeks pilihan tiap soal (null = belum dijawab).
 * Pelanggaran fatal membatasi skor SKOR_FATAL dan selalu tidak lulus.
 */
export function score(P, rawPlan, rawAnswers) {
  const p = cleanPlan(P, rawPlan), d = P.data, gedung = TEMPLATES[P.tpl].jenis === 'gedung';
  const ans = P.soal.map((q, i) => { const a = Array.isArray(rawAnswers) ? rawAnswers[i] : null; return Number.isInteger(a) && a >= 0 && a < q.opsi.length ? a : null; });
  const pilih = P.soal.map((q, i) => (ans[i] === null ? null : q.opsi[ans[i]]));
  const h = hitung(P, p);
  const plusBiaya = pilih.reduce((s, x) => s + (x ? x.biaya : 0), 0), plusHari = pilih.reduce((s, x) => s + (x ? x.hari : 0), 0);
  const biaya = Math.round(h.biaya + plusBiaya), minggu = r1(h.minggu + plusHari / 6);
  const K = [];
  const add = (id, w, title, got, syarat, hasil, alasan, fatal = false) => K.push({ id, w, title, got, syarat, hasil, alasan, fatal: fatal && got === 0 });
  const batas = d.batasUtil / 100;
  add('kapasitas', 20, 'Kapasitas crane', h.util <= batas + 1e-9 ? 1 : 0, `Beban total maksimal ${d.batasUtil}% kapasitas di radius terjauh`,
    h.cap ? `${nf(h.total)} t dari ${nf(h.cap)} t di radius ${nf(h.radius)} m = ${nf(h.util * 100, 0)}%` : `Radius ${nf(h.radius)} m di luar tabel beban crane`,
    'Beban total termasuk sling dan hook block. Kapasitas turun saat radius bertambah.', true);
  if (gedung) {
    add('jangkauan', 12, 'Jangkauan', h.terjangkau ? 1 : 0, 'Semua sudut gedung dan area bongkar material terjangkau', `Titik terjauh ${nf(h.radius)} m, panjang jib ${h.jib} m`, 'Bagian yang tidak terjangkau harus dilangsir manual atau butuh crane tambahan.', true);
    if (d.tetangga !== 'tidak') add('zona', 12, 'Zona larangan', h.zonaOk ? 1 : 0, 'Beban tidak melintas di zona larangan', !h.masuk ? 'Jib tidak mencapai zona larangan' : h.sisaZona <= 1 ? 'Tiang crane berdiri di dalam zona larangan' : p.zona === 'ya' ? 'Jib bisa mencapai zona, tetapi dibatasi zone limiter' : 'Jib melintas di zona larangan tanpa pembatas ayun', 'Pembatas ayun menahan jib di luar zona, dengan produktivitas sedikit lebih rendah.', true);
  } else {
    add('tanah', 14, 'Daya dukung tanah', h.tanahOk ? 1 : 0, 'Tekanan di bawah crane tidak melebihi daya dukung tanah', `${h.tekanan} kPa dari ${h.izin} kPa`, 'Alas yang lebih lebar atau posisi di tanah yang lebih keras menurunkan risiko crane terguling.', true);
    add('rigging', 8, 'Rigging', h.rigOk ? 1 : 0, 'Girder lebih dari 25 m memakai spreader beam', h.rigOk ? 'Rigging sesuai panjang girder' : 'Sling langsung terlalu landai untuk girder ini', 'Sling yang landai memberi gaya tekan lateral pada girder.');
  }
  add('angin', 12, 'Batas angin', p.batas <= h.batasAngin ? 1 : 0, `Crane berhenti paling lambat di ${h.batasAngin} km/jam`, `Rencana berhenti di ${p.batas} km/jam`, gedung ? 'Permenaker 8/2020 Pasal 49: operasi keran angkat dihentikan bila angin melebihi 38 km/jam.' : 'Paling tinggi 38 km/jam (Permenaker 8/2020 Pasal 49), diturunkan lagi untuk girder dengan bidang angin besar.', true);
  add('kru', 10, 'Kru berlisensi', KRU[p.kru].ok ? 1 : 0, 'Operator dan rigger memiliki Lisensi K3', KRU[p.kru].label, 'Permenaker 8/2020 Pasal 140 dan 141: operator dan juru ikat (rigger) dibuktikan dengan Lisensi K3.', true);
  if (gedung) add('produktivitas', 14, 'Produktivitas', lewat(h.siklus, d.siklus), `Siklus maksimal ${d.siklus} hari kerja per lantai`, `${nf(h.perJam)} angkatan per jam, ${nf(h.siklus)} hari per lantai`, 'Jumlah angkatan per lantai dibagi angkatan per jam dan jam kerja, setelah efisiensi 75%.');
  add('durasi', 10, 'Waktu', lewat(minggu, d.durasi), `Selesai dalam ${d.durasi} minggu`, `${nf(minggu)} minggu${plusHari ? `, termasuk ${plusHari} hari akibat keputusan lapangan` : ''}`, 'Kejadian lapangan bisa menambah hari kerja.');
  add('biaya', 14, 'Biaya', lewat(biaya, d.anggaran), `Tidak melebihi Rp${nf(d.anggaran, 0)} jt`, `Rp${nf(biaya, 0)} jt${plusBiaya ? `, termasuk Rp${nf(plusBiaya, 0)} jt akibat keputusan lapangan` : ''}`, 'Mobilisasi, sewa, kru, dan perlengkapan selama pekerjaan.');
  const wTot = K.reduce((s, k) => s + k.w, 0);
  const wRencana = P.soal.length ? BOBOT_RENCANA : 100;
  for (const k of K) { k.max = (k.w / wTot) * wRencana; k.poin = k.max * k.got; }
  const wSoal = P.soal.length ? (100 - wRencana) / P.soal.length : 0;
  const soal = pilih.map((x, i) => ({ jawab: ans[i], max: wSoal, poin: x ? wSoal * NILAI[x.nilai].skor : 0, nilai: x ? x.nilai : null, alasan: x ? x.alasan : '', biaya: x ? x.biaya : 0, hari: x ? x.hari : 0 }));
  const fatal = [...K.filter((k) => k.fatal).map((k) => k.title), ...soal.flatMap((s, i) => (s.nilai === 'bahaya' ? [`Soal ${i + 1}`] : []))];
  const mentah = Math.round(K.reduce((s, k) => s + k.poin, 0) + soal.reduce((s, x) => s + x.poin, 0));
  const total = fatal.length ? Math.min(mentah, SKOR_FATAL) : mentah;
  const kriteria = K.map(({ w, got, ...k }) => ({ ...k, max: r1(k.max), poin: r1(k.poin), ok: got === 1 }));
  return { total, passed: total >= PASS_SCORE && !fatal.length, fatal, kriteria, soal: soal.map((s) => ({ ...s, max: r1(s.max), poin: r1(s.poin) })), biaya, minggu };
}

/* ---------------- cek kelayakan ---------------- */

/** Semua kombinasi rencana. */
export function* allPlans(P) {
  if (TEMPLATES[P.tpl].jenis === 'gedung') {
    for (const crane of Object.keys(TOWER)) for (const pos of Object.keys(POSISI)) for (const bagi of Object.keys(BAGI)) for (const jam of [8, 10, 12])
      for (const batas of ANGIN_G) for (const zona of Object.keys(PEMBATAS)) for (const kru of Object.keys(KRU)) yield { crane, pos, bagi, jam, batas, zona, kru };
    return;
  }
  const s = liftSpec(P);
  for (const equip of s.equip) for (const method of s.methods) {
    if (!methodFits(method, EQ[equip])) continue;
    for (const { r: radius } of s.radii) for (const mat of Object.keys(MATS)) for (const rig of s.rigs) for (const nights of s.window.opts)
      for (const batas of ANGIN_J) for (const kru of Object.keys(KRU)) yield { equip, method, radius, mat, rig, nights, batas, kru };
  }
}

/** Jawaban terbaik: pilihan "paling tepat" dengan dampak terkecil. */
export const bestAnswers = (P) => P.soal.map((q) => q.opsi.reduce((b, x, i) => {
  const v = (y) => NILAI[y.nilai].skor * 1e6 - (y.nilai === 'bahaya' ? 1e6 : 0) - y.biaya - y.hari * 20;
  return b < 0 || v(x) > v(q.opsi[b]) ? i : b;
}, -1));

/**
 * Cari rencana yang lulus dengan jawaban terbaik. Mengembalikan { best: { plan, answers, total, passed, res }, lulus, semua }.
 * Dijalankan di browser pembuat; server cukup menilai ulang `best` (lihat functions/_lib/proyek.js).
 */
export function solve(P) {
  const answers = bestAnswers(P);
  let best = null, lulus = 0, semua = 0;
  for (const plan of allPlans(P)) {
    semua++;
    if (!KRU[plan.kru].ok || plan.batas > ANGIN_MAKS) continue; // selalu pelanggaran fatal
    const res = score(P, plan, answers);
    if (res.passed) lulus++;
    if (!best || (res.passed && !best.passed) || (res.passed === best.passed && (res.total > best.total || (res.total === best.total && res.biaya < best.res.biaya)))) best = { plan, answers, total: res.total, passed: res.passed, res };
  }
  return { best, lulus, semua };
}
