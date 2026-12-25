// Mesin penilaian BIMSim. Modul murni (tanpa DOM): dipakai browser untuk menilai dan menggambar, dan dipakai server
// (functions/api) untuk menghitung ulang skor sebelum dicatat ke Wall of Fame.
//
// Tiga jalur menurut peran, masing-masing 7 level:
//   BIM Modeller    : kelas dan properti IFC, cek model sendiri, penamaan container, siap dibagikan (S1).
//   BIM Coordinator : memilah clash, menunjuk tim yang memperbaiki, QC container, review model terfederasi, cek LOIN.
//   BIM Manager     : BEP yang menjawab EIR, TIDP dan MIDP, alur persetujuan di CDE.
//
// Setiap level berupa tabel keputusan: tiap baris (elemen, file, clash, butir BEP, deliverable) punya satu atau
// beberapa kolom pilihan. Kunci jawaban, alasan, dan acuan ada di levels.js. Bentuk penilaian sama dengan ArsitekSim:
// daftar kriteria berbobot (total 100) berisi nilai Anda, syarat, penjelasan, dan acuan. Ambang lulus 80.

import { LEVELS, PATHS as PATH_DEF } from './levels.js';
import { addTimes } from '../../js/speed.js';

export { OPTS } from './levels.js';
export const PASS_SCORE = 80;
export const ROLE = 'bim';
export const SCENARIOS = LEVELS;
export const PATHS = PATH_DEF;
export const ALL_SCNS = PATHS.flatMap((p) => p.scns);

export const gradeOf = (t) => (t >= 85 ? 'A' : t >= 70 ? 'B' : t >= 55 ? 'C' : 'D');

const ansList = (v) => (Array.isArray(v) ? v : v === undefined ? [] : [v]);
const optLabel = (col, v) => { const o = (col.opts || []).find((x) => x[0] === v); return o ? o[1] : v === '' || v == null ? 'belum dipilih' : String(v); };

/** Kolom yang tampil untuk satu baris. Di level IFC hanya properti yang diminta EIR untuk elemen itu; di level lain
 *  semua kolom tampil, supaya bentuk tabel tidak membocorkan jawaban (mis. kolom tim hanya untuk clash asli). */
export const colsOf = (sc, row) => (sc.kind === 'ifc' ? sc.cols.filter((c) => row.ans[c.f] !== undefined) : sc.cols);

/** Kolom yang baru bisa diisi setelah kolom lain bernilai tertentu (tim dan prioritas setelah "clash asli", dsb.). */
export const colActive = (sc, col, vals) => !col.need || ansList(col.need.v).includes(vals[col.need.f]);

/** Bersihkan isian mentah: hanya baris, kolom, dan nilai yang dikenal. Aman untuk data dari browser. */
export function clean(sc, raw) {
  const out = {};
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const row of sc.rows) {
    const r = src[row.id] && typeof src[row.id] === 'object' && !Array.isArray(src[row.id]) ? src[row.id] : {};
    const o = {};
    for (const c of sc.cols) {
      const v = typeof r[c.f] === 'string' ? r[c.f] : '';
      o[c.f] = c.opts.some((x) => x[0] === v) ? v : '';
    }
    out[row.id] = o;
  }
  return out;
}

/** Nilai satu sel: 1 benar, 0,5 setengah benar, 0 salah. */
function cell(sc, row, f, v) {
  if (ansList(row.ans[f]).includes(v)) return 1;
  if (row.half && ansList(row.half[f]).includes(v)) return 0.5;
  return 0;
}


function groupScore(sc, g, d) {
  const lines = [], ids = [];
  let got = 0, n = 0;
  const no = (row) => `${sc.rows.indexOf(row) + 1}. ${row.name}`;
  if (g.type === 'urutan') {
    const ms = (id) => { const v = d[id] && d[id].masuk === 'ya' ? d[id].ms : ''; const i = sc.cols.find((c) => c.f === 'ms').opts.findIndex((x) => x[0] === v); return v ? i : -1; };
    for (const [a, b] of sc.deps) {
      n++;
      const ia = ms(a), ib = ms(b);
      const okDep = ia >= 0 && ib >= 0 && ia <= ib;
      if (okDep) got++;
      else {
        const ra = sc.rows.find((r) => r.id === a), rb = sc.rows.find((r) => r.id === b);
        ids.push(rb.id);
        lines.push(`${no(rb)} butuh nomor ${sc.rows.indexOf(ra) + 1} (${ra.name}) lebih dulu${ia < 0 || ib < 0 ? ' (salah satunya belum dijadwalkan)' : ''}.`);
      }
    }
  } else {
    for (const row of sc.rows) {
      if (g.rows && !g.rows(row)) continue;
      for (const f of g.f) {
        if (row.ans[f] === undefined) continue;
        n++;
        // kolom yang tidak aktif (mis. tim untuk deliverable yang tidak dimasukkan) dianggap kosong
        const col0 = sc.cols.find((c) => c.f === f);
        const v = colActive(sc, col0, d[row.id]) ? d[row.id][f] : '';
        let s = cell(sc, row, f, v);
        if (s < 1 && g.halfAny && v && !ansList(g.halfAny).includes(v)) s = Math.max(s, 0.5);
        got += s;
        if (s < 1) {
          const col = sc.cols.find((c) => c.f === f);
          ids.push(row.id);
          lines.push(`${no(row)}: Anda "${optLabel(col, v)}", seharusnya "${optLabel(col, ansList(row.ans[f])[0])}"${s > 0 ? ' (setengah poin)' : ''}. ${row.why || ''}`.trim());
        }
      }
    }
  }
  const frac = n ? got / n : 1;
  return { poin: Math.round(g.maks * frac), got, n, lines, ids };
}

/** Nilai satu level. Selalu dihitung ulang dari isian mentah, jadi aman dipakai server. */
export function score(scn, raw) {
  const sc = SCENARIOS[scn];
  if (!sc) throw new Error('Level tidak dikenal');
  const d = clean(sc, raw);
  const kriteria = sc.groups.map((g) => {
    const r = groupScore(sc, g, d);
    const fmtN = (x) => (Number.isInteger(x) ? String(x) : String(x).replace('.', ','));
    return {
      id: g.id, judul: g.judul, maks: g.maks, poin: r.poin,
      anda: r.n ? `${fmtN(r.got)} dari ${r.n} ${g.unit || 'keputusan'} tepat` : 'tidak ada yang dinilai',
      syarat: g.syarat || `semua ${g.unit || 'keputusan'} tepat`,
      jelas: g.jelas + (r.lines.length ? ' ' + r.lines.join(' ') : ''),
      dasar: g.jelas, salah: r.lines, salahRows: r.ids,
      acuan: g.acuan,
    };
  });
  const sum = kriteria.reduce((s, k) => s + k.poin, 0);
  // Kesalahan kritis (rating api, koordinat, jalur evakuasi, persetujuan) membatasi skor 70, seperti K3 berat di
  // Penataan Site Facility: model atau keputusan seperti itu tidak boleh lolos walaupun sisanya rapi.
  let capped = null;
  for (const row of sc.rows) {
    if (!row.kritis) continue;
    for (const f of [].concat(row.kritis)) {
      if (cell(sc, row, f, d[row.id][f]) < 1) { capped = sc.capMsg; break; }
    }
    if (capped) break;
  }
  const total = capped && sum > 70 ? 70 : sum;
  return { kind: sc.kind, scn, design: d, kriteria, total, capped: capped && sum > 70 ? capped : null, grade: gradeOf(total), passed: total >= PASS_SCORE };
}

/** Isian ahli dari kunci jawaban: dipakai uji keseimbangan dan pembahasan. */
export function answerKey(scn) {
  const sc = SCENARIOS[scn];
  const out = {};
  for (const row of sc.rows) {
    out[row.id] = {};
    for (const c of sc.cols) if (row.ans[c.f] !== undefined) out[row.id][c.f] = ansList(row.ans[c.f])[0];
  }
  return out;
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

/** Ringkasan level dari baris progres: { [scn]: { best, grade, attempts } }. Baris di luar BIMSim diabaikan. */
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

/* ---------------- pencapaian (id diawali "bim-" supaya terpisah dari Project Sim dan ArsitekSim) ---------------- */

export const ACHIEVEMENTS = [
  ...PATHS.flatMap((p) => p.scns.map((scn, i) => ({ id: `bim-lulus:${scn}`, icon: p.icon, name: `Lulus ${p.name} Level ${i + 1}`, desc: `Skor minimal ${PASS_SCORE} di ${SCENARIOS[scn].title}.` }))),
  { id: 'bim-mata-elang', icon: '🔎', name: 'Mata Elang', desc: 'Satu level review model dengan semua temuan tepat dan tanpa tanda palsu.' },
  { id: 'bim-pemburu-clash', icon: '💥', name: 'Pemburu Clash', desc: 'Satu level koordinasi desain dengan semua clash dipilah dan ditugaskan dengan tepat.' },
  { id: 'bim-gerbang-cde', icon: '🚦', name: 'Penjaga Gerbang CDE', desc: 'Satu level QC atau alur CDE dengan semua keputusan dan alasan tepat.' },
  { id: 'bim-bep-solid', icon: '📘', name: 'BEP Tanpa Celah', desc: 'Satu level BEP dengan semua butir sesuai EIR.' },
  { id: 'bim-jadwal-rapi', icon: '🗓️', name: 'Jadwal Informasi Rapi', desc: 'Satu level TIDP atau MIDP dengan kelengkapan, tim, milestone, dan urutan semuanya penuh.' },
  { id: 'bim-ifc-fasih', icon: '🧩', name: 'Fasih Standar Informasi', desc: 'Satu level kelas IFC, properti, atau penamaan container dengan semua isian tepat.' },
  { id: 'bim-sempurna', icon: '💯', name: 'Model Sempurna', desc: 'Skor 100 di level mana pun.' },
  { id: 'bim-pantang', icon: '🔁', name: 'Pantang Menyerah', desc: 'Lulus sebuah level setelah 3 percobaan atau lebih.' },
  ...PATHS.map((p) => ({ id: `bim-tuntas-${p.id}`, icon: p.icon, name: `Tuntas ${p.name}`, desc: `Lulus ketujuh level ${p.name}.` })),
  { id: 'bim-lengkap', icon: '🏗️', name: 'Profesional BIM Lengkap', desc: 'Lulus semua level di ketiga peran BIMSim.' },
];
export const achievementById = (id) => ACHIEVEMENTS.find((a) => a.id === id);

/** Pencapaian dari satu hasil. levels = ringkasan SETELAH hasil ini dicatat. */
export function achievementsFor(scn, res, levels) {
  const got = [];
  const allFull = res.kriteria.every((k) => k.poin === k.maks);
  if (res.passed) got.push(`bim-lulus:${scn}`);
  if (allFull) {
    const map = { review: 'bim-mata-elang', clash: 'bim-pemburu-clash', qc: 'bim-gerbang-cde', cde: 'bim-gerbang-cde', bep: 'bim-bep-solid', midp: 'bim-jadwal-rapi', ifc: 'bim-ifc-fasih', naming: 'bim-ifc-fasih' };
    if (map[res.kind]) got.push(map[res.kind]);
  }
  if (res.total >= 100) got.push('bim-sempurna');
  const lv = (levels && levels[scn]) || { attempts: 0 };
  if (res.passed && lv.attempts >= 3) got.push('bim-pantang');
  for (const p of PATHS) if (p.scns.every((k) => isPassed(k, levels))) got.push(`bim-tuntas-${p.id}`);
  if (ALL_SCNS.every((k) => isPassed(k, levels))) got.push('bim-lengkap');
  return [...new Set(got)];
}
