// Waktu penyelesaian level dan bonus kecepatan, dipakai bersama oleh Project Sim, ArsitekSim, BIMSim, dan server.
//
// Skor level (ambang lulus 80) tidak pernah berubah karena waktu. Waktu hanya menghasilkan:
//   - bonus kecepatan terpisah (+10 atau +5), hanya untuk yang lulus,
//   - rekor waktu lulus tercepat per level, dan
//   - penentu urutan bila skor dua pemain sama.
//
// Waktu dihitung di peramban (stopwatch di bawah), jadi server tidak bisa membuktikannya seperti skor. Server hanya
// menolak waktu yang mustahil (cleanMs) dan menghitung bonusnya sendiri.

/** Waktu target per level, dalam menit. Perkiraan dari jumlah minggu dan keputusan (atau isian) tiap level. */
export const TARGET_MIN = {
  gedung: 10, gedung8: 13, gedung12: 15, gedung18: 17, gedung24: 19, gedung30: 22, gedung36: 24,
  jalan: 10, jembatan2: 11, jembatan3: 13, jembatan4: 14, jembatan5: 15, jembatan6: 16, jembatan7: 18,
  bendungan: 10, seawall: 11, bendung3: 12, bendungan4: 13, bendungan5: 14, bendungan6: 15, bendungan7: 16,
  erection1: 8, erection2: 10, erection3: 11, erection4: 12, erection5: 14, erection6: 16,
  site1: 5, site2: 7, site3: 8, site4: 9, site5: 11, site6: 12, site7: 14,
  'ars-tapak1': 5, 'ars-tapak2': 7, 'ars-tapak3': 10, 'ars-tapak4': 11, 'ars-tapak5': 12, 'ars-tapak6': 13, 'ars-tapak7': 15,
  'ars-akses1': 6, 'ars-akses2': 8, 'ars-akses3': 10, 'ars-akses4': 11, 'ars-akses5': 12, 'ars-akses6': 13, 'ars-akses7': 14,
  'ars-api1': 6, 'ars-api2': 7, 'ars-api3': 9, 'ars-api4': 10, 'ars-api5': 11, 'ars-api6': 12, 'ars-api7': 14,
  'ars-hijau1': 5, 'ars-hijau2': 7, 'ars-hijau3': 9, 'ars-hijau4': 10, 'ars-hijau5': 11, 'ars-hijau6': 12, 'ars-hijau7': 14,
  'bim-mod1': 3, 'bim-mod2': 5, 'bim-mod3': 6, 'bim-mod4': 7, 'bim-mod5': 8, 'bim-mod6': 9, 'bim-mod7': 10,
  'bim-kor1': 4, 'bim-kor2': 6, 'bim-kor3': 7, 'bim-kor4': 8, 'bim-kor5': 10, 'bim-kor6': 11, 'bim-kor7': 13,
  'bim-man1': 4, 'bim-man2': 5, 'bim-man3': 7, 'bim-man4': 10, 'bim-man5': 11, 'bim-man6': 12, 'bim-man7': 15,
};
export const BONUS_FAST = 10;
export const BONUS_NEAR = 5;
/** Batas "sedikit di atas target": 25 persen lebih lama. */
export const NEAR = 1.25;

/** Dipakai untuk level baru yang belum ada di tabel. */
export const DEFAULT_MIN = 15;
const targetOf = (scn) => (Object.prototype.hasOwnProperty.call(TARGET_MIN, scn) ? TARGET_MIN[scn] : DEFAULT_MIN);

/** Bonus kecepatan sebuah permainan yang lulus. Tidak lulus atau tanpa waktu: 0. */
export function speedBonus(scn, ms, passed) {
  const t = targetOf(scn) * 60000;
  if (!passed || !ms) return 0;
  return ms <= t ? BONUS_FAST : ms <= t * NEAR ? BONUS_NEAR : 0;
}

const MIN_MS = 5000;
const MAX_MS = 24 * 3600 * 1000;
/**
 * Waktu dari peramban: bilangan yang masuk akal, atau null (hasil tetap dicatat, tanpa waktu).
 * actions = rekaman permainan mingguan: setiap keputusan dan make-ready butuh paling sedikit satu klik.
 */
export function cleanMs(ms, actions = []) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
  const clicks = Array.isArray(actions) ? actions.filter((a) => a && a[0] !== 'w').length : 0;
  const v = Math.round(ms);
  return v >= MIN_MS + clicks * 300 && v <= MAX_MS ? v : null;
}

const parts = (ms) => { const s = Math.max(1, Math.round(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]; };
/** "6 menit 40 detik" */
export function fmtDur(ms) {
  const [h, m, s] = parts(ms);
  return [h && `${h} jam`, m && `${m} menit`, !h && s && `${s} detik`].filter(Boolean).join(' ');
}
/** "6:40" atau "1:03:20" */
export function fmtClock(ms) {
  const [h, m, s] = ms < 500 ? [0, 0, 0] : parts(ms);
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}

/* ---------------- rekor lokal dan ringkasan level ---------------- */

/**
 * Gabungkan waktu satu permainan ke baris progres { best, best_ms, fast_ms, bonus } (perangkat ini).
 * Aturannya sama dengan store.recordResult. Panggil SEBELUM skor terbaik baris itu diperbarui.
 */
export function mergeTime(row, scn, { total, ms, passed }) {
  const old = row.best === undefined ? -1 : row.best;
  const t = ms || null;
  const best_ms = total > old ? t : total === old && t && (!row.best_ms || t < row.best_ms) ? t : row.best_ms || null;
  const fast_ms = passed && t && (!row.fast_ms || t < row.fast_ms) ? t : row.fast_ms || null;
  return { best_ms, fast_ms, bonus: Math.max(row.bonus || 0, speedBonus(scn, t, passed)) };
}

/** Bagian waktu dari ringkasan level: ms = waktu saat skor terbaik, fast = lulus tercepat, bonus = bonus terbaik. */
export function addTimes(level, row) {
  if (row.best > level.best) level.ms = row.best_ms || null;
  else if (row.best === level.best && row.best_ms && (!level.ms || row.best_ms < level.ms)) level.ms = row.best_ms;
  if (row.fast_ms && (!level.fast || row.fast_ms < level.fast)) level.fast = row.fast_ms;
  level.bonus = Math.max(level.bonus || 0, row.bonus || 0);
}

/** Catatan waktu satu permainan untuk layar hasil. before = ringkasan level sebelum hasil ini dicatat.
 * untimed = permainan ini dimulai sebelum waktu dicatat. */
export function runTime(scn, ms, passed, before, untimed = false) {
  const prev = (before && before.fast) || null;
  return { ms, passed, untimed, bonus: speedBonus(scn, ms, passed), prev, record: !!(passed && ms && prev && ms < prev) };
}

/* ---------------- penghitung waktu di peramban ---------------- */

/**
 * Menghitung waktu bermain aktif. running() = level sedang dimainkan (bukan menu atau hasil); add(ms) menambah waktu ke
 * permainan yang aktif; total() = waktu sekarang (null = tidak dicatat); persist() dipanggil saat halaman ditinggalkan.
 * Panggil tick() setiap kali layar berganti dan tepat sebelum waktu dibaca.
 */
export function stopwatch({ running, add, total, persist }) {
  let last = performance.now();
  let was = false;
  const paint = () => {
    const el = document.getElementById('play-clock');
    const ms = total();
    if (el && ms !== null) el.textContent = fmtClock(ms);
  };
  const tick = () => {
    const n = performance.now();
    // jeda panjang tanpa detak berarti perangkat tidur, bukan bermain
    if (was) add(Math.min(n - last, 5000));
    last = n;
    was = !document.hidden && running();
    paint();
  };
  const leave = () => { tick(); persist(); };
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', leave);
  window.addEventListener('pagehide', leave);
  return tick;
}

/* ---------------- tampilan ---------------- */

/** Penghitung waktu di bilah atas. ms = null: permainan ini dimulai sebelum waktu dicatat. */
export const clockChip = (scn, ms) => (ms === null ? '' : `<span class="clock-chip" title="Waktu bermain. Berhenti saat Anda membuka menu atau meninggalkan halaman">⏱ <b id="play-clock">${fmtClock(ms)}</b> <span class="muted">/ target ${targetOf(scn)}:00</span></span>`);

/** Penjelasan singkat aturan waktu di kartu level. */
export const targetPill = (scn) => `<span class="pill gray" title="Lulus dalam waktu target: bonus +${BONUS_FAST}. Sampai 25 persen lebih lama: +${BONUS_NEAR}. Bonus tidak mengubah skor">⏱ Target ${targetOf(scn)} menit</span>`;

/**
 * Baris waktu di layar hasil. t = hasil runTime. o = { trial, retry } (retry = cara memulai waktu baru).
 */
export function timeLine(scn, t, o = {}) {
  if (!t || (!t.ms && !t.untimed)) return ''; // terlalu singkat untuk dicatat (lihat cleanMs)
  if (!t.ms) return `<div class="time-line"><span class="pill gray">⏱ Waktu tidak tercatat</span>${o.retry ? ` <span class="small muted">${o.retry} untuk mencatat waktu.</span>` : ''}</div>`;
  const target = targetOf(scn);
  const why = !t.passed ? 'Bonus kecepatan hanya untuk yang lulus.'
    : o.trial ? 'Percobaan, jadi waktu dan bonus tidak dicatat.'
    : t.bonus === BONUS_FAST ? `Di bawah target ${target} menit.`
    : t.bonus ? `Sedikit di atas target ${target} menit.`
    : `Target bonus: ${target} menit.`;
  const rec = t.record && !o.trial ? `<span class="pill green">🏁 Rekor baru, sebelumnya ${fmtDur(t.prev)}</span>` : t.passed && t.prev && !o.trial ? `<span class="small muted">Rekor Anda ${fmtDur(t.prev)}.</span>` : '';
  return `<div class="time-line"><span class="pill">⏱ ${fmtDur(t.ms)}</span>${t.bonus && !o.trial ? `<span class="pill green">⚡ Bonus kecepatan +${t.bonus}</span>` : ''}${rec}<span class="small muted">${why}${o.retry && t.passed && !o.trial ? ` Ingin lebih cepat? ${o.retry}.` : ''}</span></div>`;
}

/** Statistik waktu untuk kartu hasil yang dibagikan. */
export const timeStats = (t) => (t && t.ms ? [['Waktu main', fmtClock(t.ms)]] : []);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Pemain tercepat di satu level Wall of Fame. list = [{ name, ms, me }] */
export const fastLine = (list) => (list && list.length ? `<span class="fame-fast"><span class="muted small">⚡ Tercepat:</span> ${list.map((x) => `<span class="fame-champ ${x.me ? 'me' : ''}">${esc(x.name)} <b>${fmtClock(x.ms)}</b></span>`).join('')}</span>` : '');
/** Waktu saat skor juara diraih. */
export const champTime = (ms) => (ms ? ` <span class="muted small" title="Waktu bermain saat skor ini diraih">${fmtClock(ms)}</span>` : '');
