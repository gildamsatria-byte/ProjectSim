// Aturan naik level dan pencapaian pemain. Modul murni: dipakai browser (tampilan) dan server (aturan yang berlaku).
import { PATHS, SCENARIOS } from './data.js';
import { ppc } from './engine.js';
import { addTimes } from './speed.js';
import { SITE_ROLE } from './site.js';

/** Level Site Facility tidak punya pilihan peran dan selalu tercatat sebagai SITE_ROLE; level lain bisa dimainkan semua peran. */
export const playableAs = (scn, role) => role === SITE_ROLE || !(SCENARIOS[scn] && SCENARIOS[scn].site);

/** Skor minimal di sebuah level untuk membuka level berikutnya di jalurnya. */
export const PASS_SCORE = 80;

/** Jalur, nomor level (mulai 1), dan level sebelumnya untuk sebuah skenario. */
export function levelInfo(scn) {
  const path = PATHS.find((p) => p.scns.includes(scn)) || PATHS[0];
  const i = path.scns.indexOf(scn);
  return { path, level: i + 1, prev: i > 0 ? path.scns[i - 1] : null, next: path.scns[i + 1] || null };
}

/**
 * levels = { [scn]: { best } } (skor terbaik pemain di tiap level, dari peran mana pun).
 * Level 1 setiap jalur selalu terbuka; level N+1 terbuka bila skor terbaik level N minimal PASS_SCORE.
 * allOpen = true untuk pemilik/editor: semua level terbuka.
 */
export function isUnlocked(scn, levels, allOpen = false) {
  const { prev } = levelInfo(scn);
  if (!prev || allOpen) return true;
  const b = levels && levels[prev];
  return !!b && b.best >= PASS_SCORE;
}

export const lockText = (scn) => {
  const { level, prev } = levelInfo(scn);
  return prev ? `Raih skor ${PASS_SCORE} di Level ${level - 1} untuk membuka` : '';
};

export const isPassed = (scn, levels) => !!(levels && levels[scn] && levels[scn].best >= PASS_SCORE);

/** Ringkasan level dari baris progres per peran: { [scn]: { best, grade, role, attempts, roles: { role: skor }, ms, fast, bonus } } (waktu: js/speed.js). */
export function summarizeLevels(rows) {
  const out = {};
  for (const r of rows || []) {
    const l = out[r.scn] || (out[r.scn] = { best: -1, grade: null, role: null, attempts: 0, roles: {} });
    l.attempts += r.attempts || 0;
    l.roles[r.role] = r.best;
    addTimes(l, r);
    if (r.best > l.best) { l.best = r.best; l.grade = r.grade; l.role = r.role; }
  }
  return out;
}

/* ---------------- pencapaian ---------------- */

const passName = (scn) => {
  const { path, level } = levelInfo(scn);
  return `Lulus ${path.name} Level ${level}`;
};

/** Semua pencapaian yang bisa diraih. Lencana "lulus level" dibangkitkan untuk setiap skenario. */
export const ACHIEVEMENTS = [
  ...PATHS.flatMap((p) => p.scns).map((scn) => ({ id: `lulus:${scn}`, icon: '🏗️', name: passName(scn), desc: `Skor minimal ${PASS_SCORE} di ${SCENARIOS[scn].scenario.title}.`, scn })),
  { id: 'teladan', icon: '🏅', name: 'Proyek Teladan', desc: 'Raih grade A (skor 85 ke atas) di level mana pun.' },
  { id: 'nihil_kecelakaan', icon: '🦺', name: 'Nihil Kecelakaan', desc: 'Selesaikan proyek tanpa insiden K3 dan tanpa kelelahan berlebih.' },
  { id: 'tepat_waktu', icon: '⏱️', name: 'Lebih Cepat dari Jadwal', desc: 'Serah terima sebelum batas waktu kontrak.' },
  { id: 'untung_sehat', icon: '💰', name: 'Untung Sehat', desc: 'Selesai dengan margin minimal 5 persen.' },
  { id: 'last_planner', icon: '📋', name: 'Last Planner', desc: 'PPC (komitmen mingguan tuntas) minimal 90 persen.' },
  { id: 'bim_champion', icon: '🧊', name: 'BIM Champion', desc: 'Memakai BIM dan semua clash desain beres di model, tanpa rework di lapangan.' },
  { id: 'serba_bisa', icon: '🎭', name: 'Serba Bisa', desc: 'Lulus satu level dengan ketiga peran.' },
  { id: 'pantang_menyerah', icon: '🔁', name: 'Pantang Menyerah', desc: 'Lulus sebuah level setelah 3 percobaan atau lebih.' },
  { id: 'master_topdown', icon: '⬇️', name: 'Master Top-Down', desc: 'Lulus Level 6 dan Level 7 jalur Gedung Tinggi.' },
  { id: 'puncak_sempurna', icon: '🏆', name: 'Puncak Sempurna', desc: 'Skor 90 ke atas di gedung 36 lantai + 4 basement top-down.' },
  { id: 'tuntas_gedung', icon: '🌆', name: 'Tuntas Jalur Gedung Tinggi', desc: 'Lulus ketujuh level jalur Gedung Tinggi.' },
  { id: 'bentang_sempurna', icon: '🌉', name: 'Bentang Sempurna', desc: 'Skor 90 ke atas di jembatan cable-stayed bentang 450 m.' },
  { id: 'tuntas_jalan', icon: '🛣️', name: 'Tuntas Jalur Jalan & Jembatan', desc: 'Lulus ketujuh level jalur Jalan & Jembatan.' },
  { id: 'bendungan_sempurna', icon: '💧', name: 'Bendungan Sempurna', desc: 'Skor 90 ke atas di bendungan RCC 120 m dan PLTA.' },
  { id: 'tuntas_air', icon: '🌊', name: 'Tuntas Jalur Bendungan & Tanggul Air', desc: 'Lulus ketujuh level jalur Bendungan & Tanggul Air.' },
  { id: 'lifting_engineer', icon: '🏗️', name: 'Lifting Engineer', desc: 'Lulus level Erection Girder dengan rencana angkat bersih: tanpa critical lift, tanah dan rigging aman, tanpa melanggar batas angin.' },
  { id: 'gantry_sempurna', icon: '🚧', name: 'Gantry Sempurna', desc: 'Skor 90 ke atas di tol layang full span dengan launching gantry.' },
  { id: 'kantilever_seimbang', icon: '⚖️', name: 'Kantilever Seimbang', desc: 'Lulus jembatan balance cantilever tanpa sekali pun melanggar batas keseimbangan pier dan camber.' },
  { id: 'tuntas_erection', icon: '🪝', name: 'Tuntas Jalur Erection Girder', desc: 'Lulus semua level jalur Erection Girder.' },
  { id: 'site_planner', icon: '🗺️', name: 'Site Planner', desc: 'Skor 100 di sebuah level Penataan Site Facility: semua kriteria terpenuhi dan jarak angkut di bawah acuan.' },
  { id: 'tuntas_site', icon: '🚧', name: 'Tuntas Jalur Penataan Site Facility', desc: 'Lulus semua level jalur Penataan Site Facility.' },
];
export const achievementById = (id) => ACHIEVEMENTS.find((a) => a.id === id);

/**
 * Pencapaian yang dipenuhi oleh satu permainan selesai.
 * levels = ringkasan level SETELAH hasil permainan ini dicatat (lihat summarizeLevels).
 */
export function achievementsFor({ scn, state, sc, levels }) {
  const got = [];
  const passed = sc.total >= PASS_SCORE && !sc.unfinished && !sc.collapse;
  if (passed) got.push(`lulus:${scn}`);
  if (sc.total >= 85 && !sc.unfinished) got.push('teladan');
  if (!sc.unfinished && state.incidents === 0 && state.peakFatigue <= 2) got.push('nihil_kecelakaan');
  if (!sc.unfinished && sc.finish < state.deadline) got.push('tepat_waktu');
  if (!sc.unfinished && sc.marginPct >= 5) got.push('untung_sehat');
  const p = ppc(state);
  if (!sc.unfinished && p !== null && p >= 0.9) got.push('last_planner');
  const clash = (state.constraints || []).filter((c) => c.type === 'clash');
  if (!sc.unfinished && state.plan.bim && state.plan.bim !== 'tanpa' && clash.length && clash.every((c) => c.how === 'model BIM')) got.push('bim_champion');
  const lv = (levels && levels[scn]) || { roles: {}, attempts: 0 };
  if (['pm', 'pelaksana', 'gudang'].every((r) => (lv.roles[r] || 0) >= PASS_SCORE)) got.push('serba_bisa');
  if (passed && lv.attempts >= 3) got.push('pantang_menyerah');
  if (isPassed('gedung30', levels) && isPassed('gedung36', levels)) got.push('master_topdown');
  if (scn === 'gedung36' && sc.total >= 90 && !sc.unfinished) got.push('puncak_sempurna');
  for (const p of PATHS) if (p.scns.every((k) => isPassed(k, levels))) got.push(`tuntas_${p.id}`);
  if (scn === 'jembatan7' && sc.total >= 90 && !sc.unfinished) got.push('bentang_sempurna');
  if (scn === 'bendungan7' && sc.total >= 90 && !sc.unfinished) got.push('bendungan_sempurna');
  const lg = state.liftLog;
  if (passed && lg && !lg.planReject && !lg.planCritical && !lg.planGround && !lg.planRig && !lg.windViolation && !lg.collapse) got.push('lifting_engineer');
  if (scn === 'erection6' && passed && lg && !lg.planBalance && !lg.planCamber && !lg.balFail) got.push('kantilever_seimbang');
  if (scn === 'erection5' && sc.total >= 90 && !sc.unfinished) got.push('gantry_sempurna');
  return got;
}

/** Pencapaian dari satu pemeriksaan tata letak jalur Penataan Site Facility (bukan permainan mingguan). */
export function siteAchievementsFor({ scn, res, levels }) {
  const got = [];
  if (res.passed) got.push(`lulus:${scn}`);
  if (res.total >= 85) got.push('teladan');
  if (res.total >= 100) got.push('site_planner');
  const lv = (levels && levels[scn]) || { attempts: 0 };
  if (res.passed && lv.attempts >= 3) got.push('pantang_menyerah');
  for (const p of PATHS) if (p.scns.includes(scn) && p.scns.every((k) => isPassed(k, levels))) got.push(`tuntas_${p.id}`);
  return got;
}
