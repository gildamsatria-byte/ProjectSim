// Antarmuka Project Sim. Semua tombol memakai data-action (tanpa onclick inline, sesuai CSP).
import { SCENARIO, SCENARIOS, ROLES, MODES, MATERIALS, RISKS, MAX_RISKS, DEFAULT_PLAN, MATERI, LEAN, CONSTRAINT_TYPES, BIM_LEVELS, CLASHES, PATHS, pathOf, LIFT, SITE } from './data.js';
import { EQUIP, METHODS, RIGS, MATS, SEQS, STABS, CAMBERS, SF_MIN, DEV_MAX, liftCalc, cleanLift, methodFits, seqFits, pctU, liftLine } from './lift.js';
import { safestAlt } from './events-erection.js';
import { FAC, cleanSite, rectOf, blockedReason, siteScore, SITE_ROLE } from './site.js';
import { siteEditor, siteResult, sitePair, siteIcon } from './site-ui.js';
import { siteAchievementsFor } from './progress.js';
import { useScenario } from './scenario.js';
import { shareCard, handleShare, cardBadges, APPS } from './share.js';
import { eventById } from './events.js';
import {
  planSummary, newGame, advanceWeek, decide, optionStatus, indicators, score, fmt, effectivePlan, pvAt,
  COMPONENT_MATERI, COMPONENT_LABEL, lookahead, makeReady, workable, openConstraints, ppc, lookWeeks, mrCapacity, clashList, buildSchedule,
} from './engine.js';
import { play, soundOn, setSound } from './sfx.js';
import { replay, recordOf } from './replay.js';
import { PASS_SCORE, isUnlocked, isPassed, lockText, levelInfo, summarizeLevels, ACHIEVEMENTS, achievementById, achievementsFor, playableAs } from './progress.js';
import * as cloud from './cloud.js';
import { loginUrl, cloudState, guestOpen, GUEST_LOCK } from './guest.js';
import { celebrate } from './celebrate.js';
import { socialNudge, snoozeSocial, PROFILE_PARAM } from './social-nudge.js';
import { AVATARS, avatarUrl } from './avatars.js';
import { cleanMs, mergeTime, runTime, stopwatch, clockChip, targetPill, timeLine, timeStats, fastLine, champTime, fmtClock } from './speed.js';
import { openDuel, duelBanner, duelResult, duelCard, duelOutcome, bestRun, duelChip, trialText, handleDuelShare } from './challenge.js';

const KEY = 'projectsim_v1';
const BEST = 'projectsim_best_v1';
const LOCAL_ACH = 'projectsim_ach_v1';
const app = document.getElementById('app');
const top = document.getElementById('topinfo');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clone = (o) => JSON.parse(JSON.stringify(o));
const pct = (v) => `${Math.round(v * 100)}%`;
const num2 = (v) => v.toFixed(2).replace('.', ',');

let S = load() || { screen: 'home', role: null, plan: null, tab: 'jadwal', game: null, fb: null };
S.menu = null;
S.scn = (S.game && S.game.scn) || S.scn || 'gedung';
// tantangan dari teman (/?tantang=...): beranda dibuka dengan level itu terpilih
const Duel = openDuel('ps', { known: (k) => PATHS.some((p) => p.scns.includes(k)), roles: Object.keys(ROLES) });
if (Duel.fresh) { S.screen = 'home'; S.scn = Duel.get().scn; S.confirm = false; S.plan = null; }
useScenario(S.scn);
if (!S.plan || !Object.keys(S.plan.modes || {}).every((k) => k in DEFAULT_PLAN.modes)) S.plan = clone(DEFAULT_PLAN);
const bestKey = (scn, role) => (scn === 'gedung' ? role : `${scn}:${role}`);

/* ---------------- progres pemain: cloud (akun) atau lokal (perangkat ini) ---------------- */

// C.state: 'loading' | 'on' (tersimpan di akun, bisa lanjut di perangkat lain) | 'off' (hanya perangkat ini)
//          | 'guest' (belum masuk: Level 1 tiap jalur terbuka, hasil disimpan di perangkat dan dikirim setelah login)
const C = { state: 'loading', levels: {}, achievements: [], saves: [], me: null, fame: null, fameState: null, note: null };

/** Baris progres dari skor terbaik lokal (dipakai saat cloud tidak aktif). */
function localRows() {
  const rows = [];
  for (const [k, v] of Object.entries(best())) {
    const [scn, role] = k.includes(':') ? k.split(':') : ['gedung', k];
    rows.push({ scn, role, best: v.total, grade: v.grade, attempts: v.attempts || 1, best_ms: v.best_ms, fast_ms: v.fast_ms, bonus: v.bonus });
  }
  return rows;
}
const levels = () => (C.state === 'on' ? C.levels : summarizeLevels(localRows()));
const isOwnerMode = () => C.state === 'on' && !!(C.me && C.me.owner);
const isGuest = () => C.state === 'guest';
const unlocked = (scn) => Duel.opens(scn) || (isGuest() ? guestOpen(levelInfo(scn).level) : isUnlocked(scn, levels(), isOwnerMode()));
/** Percobaan tantangan di level yang syarat skornya belum terpenuhi: tidak dicatat di perangkat maupun di akun. */
const isTrial = (scn) => C.state !== 'loading' && Duel.covers(scn) && !isUnlocked(scn, levels(), isOwnerMode());
/** Alasan level terkunci: syarat skor, atau ajakan login untuk tamu. */
const lockMsg = (scn) => (isGuest() && isUnlocked(scn, levels()) ? GUEST_LOCK : isGuest() && levelInfo(scn).prev && !isUnlocked(scn, levels()) ? `${lockText(scn)}, lalu masuk dengan Google` : lockText(scn));
const loginBtn = (label = 'Masuk dengan Google') => `<a class="btn" href="${esc(loginUrl())}">${esc(label)}</a>`;
function localAch() { try { const v = JSON.parse(localStorage.getItem(LOCAL_ACH)); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
const myAch = () => (C.state === 'on' ? C.achievements.map((a) => a.id) : localAch().map((a) => a.id));

function applyProgress(j) {
  C.levels = j.levels || {};
  C.achievements = j.achievements || [];
  C.saves = j.saves || [];
  C.me = j.me || null;
}

async function initCloud() {
  try {
    const r = await cloud.api('/api/progress');
    C.state = cloudState(r);
    if (C.state === 'on') {
      applyProgress(r.json);
      await flushPending();
      if (S.screen === 'fame') { loadFame(); loadModeration(); }
    } else if (C.state === 'guest' && S.screen === 'fame') loadFame();
  } catch (e) { C.state = 'off'; }
  render();
}

/* ---------------- waktu bermain (js/speed.js) ---------------- */

// S.clock = { plan, play } (ms): waktu perencanaan dan minggu berjalan. "Ulangi dengan rencana yang sama" hanya
// mengulang play, jadi waktu menyusun rencana tetap dihitung. null = permainan dimulai sebelum waktu dicatat.
// Di Penataan Site Facility waktunya melekat pada denah (S.siteDraft.ms), jadi memeriksa ulang denah yang sudah jadi
// tidak menghasilkan waktu baru yang singkat.
const clockTotal = () => (S.screen === 'site' ? (S.siteDraft && S.siteDraft.scn === S.scn && S.siteDraft.ms !== undefined ? S.siteDraft.ms : null) : S.clock ? S.clock.plan + S.clock.play : null);
const tick = stopwatch({
  running: () => !S.menu && (S.screen === 'plan' || (S.screen === 'play' && !!S.game && !S.game.finished) || (S.screen === 'site' && !(S.siteRes && S.siteRes.passed))),
  add: (ms) => {
    if (S.screen === 'site') { if (clockTotal() !== null) S.siteDraft.ms += ms; }
    else if (S.clock && S.screen === 'plan') S.clock.plan += ms;
    else if (S.clock && S.screen === 'play') S.clock.play += ms;
  },
  total: clockTotal,
  persist: save,
});

/** Kirim ulang hasil permainan yang tertunda karena koneksi putus. */
async function flushPending() {
  for (const rec of cloud.pending()) {
    try {
      const r = await cloud.api('/api/result', rec);
      if (r.status === 200) { applyResult(r.json); cloud.dropPending(rec); } else if (r.status < 500 && r.status !== 429) cloud.dropPending(rec);
    } catch (e) { return; }
  }
}

function applyResult(j) {
  if (j.levels) C.levels = j.levels;
  if (j.achievements) C.achievements = j.achievements;
  C.saves = C.saves.filter((x) => !(S.game && x.scn === S.game.scn));
  C.fame = null;
}

let saveTimer = null;
/** Simpan permainan berjalan ke akun (ditunda sebentar agar tidak mengirim setiap klik). */
function syncSave(now = false) {
  const g = S.game;
  if (C.state !== 'on' || !g || g.finished || !Array.isArray(g.actions) || isTrial(g.scn)) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const r = await cloud.api('/api/save', { ...recordOf(g), clock: S.clock });
      if (r.status === 200) {
        C.saves = [{ scn: g.scn, role: g.role, week: r.json.week, updated_at: r.json.updated_at }, ...C.saves.filter((x) => x.scn !== g.scn)];
        C.savedAt = Date.now();
        const el = document.getElementById('cloud-dot'); if (el) { el.textContent = '☁ tersimpan'; el.title = 'Tersimpan di akun Anda'; }
      }
    } catch (e) { /* coba lagi pada tindakan berikutnya */ }
  }, now ? 0 : 2500);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) syncSave(true); });

function dropCloudSave(scn) {
  if (C.state !== 'on') return;
  C.saves = C.saves.filter((x) => x.scn !== scn);
  cloud.api('/api/save-delete', { scn }).catch(() => {});
}

/** Hasil akhir: dikirim ke server yang memutar ulang rekaman dan menghitung skor sendiri. */
async function submitResult(g) {
  const sc = score(g);
  tick();
  const ms = cleanMs(clockTotal(), g.actions);
  g.time = runTime(g.scn, ms, sc.total >= PASS_SCORE && !sc.unfinished, levels()[g.scn], clockTotal() === null);
  Duel.record(g.scn, sc.total, !sc.unfinished, ms);
  if (isTrial(g.scn)) { S.result = { state: 'trial' }; return; }
  const lvBefore = levels();
  recordBest();
  if (!Array.isArray(g.actions)) { S.result = { state: 'legacy' }; return; }
  const rec = { ...recordOf(g), ms };
  if (C.state !== 'on') {
    // mode lokal: pencapaian dihitung di perangkat ini
    const lv = levels();
    const have = new Set(localAch().map((a) => a.id));
    const fresh = achievementsFor({ scn: g.scn, state: g, sc, levels: lv }).filter((id) => !have.has(id));
    try { localStorage.setItem(LOCAL_ACH, JSON.stringify([...localAch(), ...fresh.map((id) => ({ id, scn: g.scn, earned_at: Date.now() }))])); } catch (e) { /* abaikan */ }
    const { next } = levelInfo(g.scn);
    S.result = { state: C.state === 'loading' ? 'pending' : isGuest() ? 'guest' : 'local', newAchievements: fresh, unlocked: next && isUnlocked(next, lv) && !isUnlocked(next, lvBefore) ? next : null };
    // tamu: hasil ikut dikirim ke akun begitu pemain masuk (server tetap memutar ulang dan menilai sendiri)
    if (C.state === 'loading' || isGuest()) cloud.addPending(rec);
    return;
  }
  S.result = { state: 'sending' };
  try {
    const r = await cloud.api('/api/result', rec);
    if (r.status === 200) { applyResult(r.json); S.result = { state: 'ok', ...r.json }; }
    else if (r.status >= 500 || r.status === 429) { cloud.addPending(rec); S.result = { state: 'pending' }; }
    else S.result = { state: 'error', msg: (r.json && r.json.error) || 'Hasil ditolak server.' };
  } catch (e) { cloud.addPending(rec); S.result = { state: 'pending' }; }
  if (S.screen === 'play') render();
}

async function resumeCloud(scn) {
  try {
    const r = await cloud.api('/api/save?scn=' + encodeURIComponent(scn));
    if (r.status !== 200) { C.note = (r.json && r.json.error) || 'Simpanan tidak bisa dibuka.'; render(); return; }
    const st = replay(r.json.save);
    S.scn = st.scn; S.role = st.role; S.game = st; S.plan = clone(st.plan); S.fb = null; S.result = null; S.menu = null;
    S.clock = r.json.save.clock || null;
    S.screen = 'play';
    play('start');
  } catch (e) { C.note = 'Simpanan tidak bisa diputar ulang di versi ini.'; useScenario(S.scn); }
  render();
}

async function loadFame() {
  if (C.state !== 'on' && C.state !== 'guest') return; // tamu melihat versi publik (nama tampilan dan skor)
  C.fameState = 'loading';
  try {
    const r = await cloud.api('/api/fame');
    if (r.status === 200) { C.fame = r.json; C.fameState = 'ok'; } else C.fameState = 'error';
  } catch (e) { C.fameState = 'error'; }
  if (S.screen === 'fame') renderKeepLinks();
}

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.screen ? s : null; } catch (e) { return null; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* penyimpanan penuh atau diblokir */ }
}
function best() {
  try { return JSON.parse(localStorage.getItem(BEST)) || {}; } catch (e) { return {}; }
}

function render() {
  tick();
  save();
  renderTop();
  if (S.screen === 'plan' && C.state !== 'loading' && !unlocked(S.scn)) S.screen = 'home';
  if (S.screen === 'site' && C.state !== 'loading' && (!SCENARIOS[S.scn] || !SCENARIOS[S.scn].site || !unlocked(S.scn))) S.screen = 'home';
  if (S.screen === 'site') { useScenario(S.scn); app.innerHTML = viewSite(); }
  else if (S.screen === 'plan') app.innerHTML = viewPlan();
  else if (S.screen === 'fame') app.innerHTML = viewFame();
  else if (S.screen === 'play' && S.game) app.innerHTML = S.game.finished ? viewDebrief() : viewPlay();
  else app.innerHTML = viewHome();
  app.classList.toggle('wide', S.screen === 'play' && !!S.game && !S.game.finished);
  const slot = document.getElementById('v3d-slot');
  // slot dicari ulang saat modul siap: halaman bisa sudah digambar ulang selagi modul dimuat
  if (slot && S.game) import('./view3d.js').then((m) => m.attach(document.getElementById('v3d-slot'), S.game)).catch((e) => { slot.innerHTML = '<p class="muted small">Model 3D tidak dapat ditampilkan di perangkat ini.</p>'; console.warn(e); });
}

const soundBtn = () => `<button class="linkbtn" data-action="sound" aria-pressed="${soundOn()}" title="Efek suara">${soundOn() ? 'Suara: nyala' : 'Suara: mati'}</button>`;

const cloudDot = () => (C.state === 'on' ? '<span class="cloud-dot on" id="cloud-dot" title="Progres tersimpan di akun Anda dan bisa dilanjutkan di perangkat lain">☁ akun</span>' + (isOwnerMode() ? ' <span class="cloud-dot on" title="Akun pemilik/editor: semua level terbuka tanpa syarat skor 80">🔓 mode pemilik</span>' : '') : C.state === 'off' ? '<span class="cloud-dot" title="Progres hanya tersimpan di perangkat ini">💾 lokal</span>' : isGuest() ? `<a class="cloud-dot" href="${esc(loginUrl())}" title="Anda bermain sebagai tamu. Masuk untuk menyimpan skor dan tampil di Wall of Fame">👤 tamu · masuk</a>` : '');
const fameBtn = () => '<button class="linkbtn" data-action="fame" title="Wall of Fame dan pencapaian">🏆 Wall of Fame</button>';

function renderTop() {
  const chip = S.screen === 'site' || S.screen === 'plan' || (S.screen === 'play' && S.game && !S.game.finished) ? clockChip(S.scn, clockTotal()) : '';
  if (S.screen === 'home' || S.screen === 'fame' || !S.role) { top.innerHTML = chip + cloudDot() + (S.screen === 'fame' ? '<button class="linkbtn" data-action="home">Menu</button>' : fameBtn()) + soundBtn(); return; }
  const g = S.game;
  const parts = [`<span class="ti-meta">Level ${levelInfo(SCENARIO.key).level} · ${esc(SCENARIO.short)}</span>`, `<span class="ti-meta">Peran: <b>${esc(ROLES[S.role].name)}</b></span>`];
  if (S.screen === 'play' && g) parts.push(`<span>Minggu <b>${g.week}</b> dari batas <b>${g.deadline}</b></span>`);
  if (S.screen === 'play' && g && !g.finished && !S.menu) {
    const nx = g.week + 1;
    parts.unshift(g.currentEvent
      ? `<button class="btn toprun wait" data-action="top-wait" title="Ada kejadian minggu ini. Pilih tindakan dulu.">Pilih tindakan dulu ↓</button>`
      : `<button class="btn toprun" data-action="top-run" title="${g.overtime ? 'Lembur aktif' : 'Tanpa lembur'}">▶ Jalankan minggu ${nx}${g.overtime ? ' · lembur' : ''}</button>`);
  }
  if (S.screen === 'play' && g && !g.finished) parts.push('<button class="linkbtn" data-action="gm-restart" title="Ulangi permainan dari awal">↻ Ulangi</button>', '<button class="linkbtn" data-action="gm-quit" title="Hentikan permainan">■ Hentikan</button>');
  parts.push(chip);
  if (Duel.opens(S.scn)) parts.push(duelChip(Duel.get()));
  parts.push(cloudDot(), soundBtn());
  parts.push('<button class="linkbtn" data-action="home">Menu</button>');
  top.innerHTML = parts.join('');
}

/* ---------------- tantangan dari dan ke teman (js/challenge.js) ---------------- */

const duelInfo = (scn) => { const { level, path } = levelInfo(scn); return { level, pathName: path.name, title: SCENARIOS[scn].scenario.title }; };

function duelHome() {
  const ch = Duel.get();
  if (!ch) return '';
  const site = !!SCENARIOS[ch.scn].site;
  const running = !site && S.game && !S.game.finished;
  return duelBanner(ch, {
    ...duelInfo(ch.scn), roleName: ch.peran ? ROLES[ch.peran].name : '', locked: isTrial(ch.scn), button: 'Terima tantangan →',
    note: running ? 'Permainan yang tersimpan di perangkat ini akan diganti bila Anda memulai tantangan.' : '',
  });
}

/** Setelah level selesai: hasil tantangan yang diterima, lalu ajakan menantang teman bila lulus. */
function duelAfter(scn, role, total, { pass, done = true, ms = null }) {
  const ch = Duel.opens(scn) ? Duel.get() : null;
  const from = PATHS.find((p) => p.scns.includes(scn)).scns.find((k) => !isPassed(k, levels()));
  const start = isTrial(scn) && from ? `<button class="btn" data-action="next-level" data-scn="${from}">Buka Level ${levelInfo(from).level} →</button>` : '';
  const lv = levels()[scn] || { roles: {} };
  const run = bestRun(total, ms, lv.roles[role] || 0, lv.role === role ? lv.ms : null);
  return (ch ? duelResult(ch, { total, done, ms, start }) : '')
    + (pass ? duelCard({ app: 'ps', scn, ...run, peran: role in ROLES ? role : null, me: C.state === 'on' ? C.me : null, ...duelInfo(scn), back: ch && duelOutcome(ch.skor, total, done, ch.waktu, ms) === 'menang' ? ch : null }) : '');
}

/* ---------------- beranda ---------------- */

function viewHome() {
  const b = best();
  const saved = S.game && !S.game.finished;
  const lv = levels();
  const open = unlocked(S.scn);
  const roleCard = (r) => `<button class="role" data-action="role" data-role="${r.id}" ${open ? '' : 'disabled'}>
      <img class="ava" src="assets/role-${r.id}.svg" alt="" loading="lazy">
      <span class="rname">${esc(r.name)}</span>
      <span class="muted small">${esc(r.desc)}</span>
      <span class="row small">Merencanakan: ${r.plans.map((p) => `<span class="pill">${esc(p)}</span>`).join(' ')}</span>
      ${b[bestKey(S.scn, r.id)] ? `<span class="small">Skor terbaik: <b>${b[bestKey(S.scn, r.id)].total}</b> (${b[bestKey(S.scn, r.id)].grade})</span>` : ''}
    </button>`;
  const tile = (k, n) => {
    const sc = SCENARIOS[k].scenario;
    const ok = unlocked(k);
    const l = lv[k];
    const pass = isPassed(k, lv);
    const stat = !ok ? `<span class="tile-lock" title="${esc(lockMsg(k))}">🔒 ${isGuest() && isUnlocked(k, lv) ? 'Masuk untuk membuka' : `Skor ${PASS_SCORE} di Level ${n - 1}`}</span>` : l && l.best >= 0 ? `<span class="tile-score ${pass ? 'pass' : ''}">${pass ? '✓ Lulus' : 'Belum lulus'} · terbaik ${l.best}</span>` : '<span class="tile-score">Belum dimainkan</span>';
    const simple = pathOf(k).path.scns.length > 3 || !!SCENARIOS[k].site;
    return `<button class="tile ${simple ? 'simple' : k} ${S.scn === k ? 'on' : ''} ${ok ? '' : 'is-locked'}" data-action="scn" data-scn="${k}" aria-pressed="${S.scn === k}" aria-label="${ok ? 'Pilih' : 'Terkunci:'} Level ${n} ${esc(sc.title)}">
      <span class="tile-badge">${S.scn === k ? `✓ Level ${n}` : `Level ${n}`}</span>
      ${simple ? `<span class="tile-ico">${levelIcon(k)}</span>` : ''}
      <span class="tile-in"><span class="tile-t">${esc(sc.short)}</span><span class="tile-s">${sc.site ? `Tapak ${SCENARIOS[k].site.cols * SCENARIOS[k].site.cell} × ${SCENARIOS[k].site.rows * SCENARIOS[k].site.cell} m · ${SCENARIOS[k].site.facilities.length} fasilitas` : `Rp${fmt(sc.contract / 1000)} miliar · ${sc.deadline} minggu`}</span>${stat}</span></button>`;
  };
  const pathCard = (p) => {
    const done = p.scns.filter((k) => isPassed(k, lv)).length;
    return `<section class="path ${p.scns.length > 3 ? 'long' : ''} ${S.scn && p.scns.includes(S.scn) ? 'on' : ''}">
      <div class="path-h"><span class="path-k">Jalur · ${done} dari ${p.scns.length} level lulus</span><h3>${esc(p.name)}</h3><p class="muted small">${esc(p.desc)}</p>
        <div class="bar path-bar" title="${done} dari ${p.scns.length} level lulus"><i style="width:${(done / p.scns.length) * 100}%"></i></div></div>
      <div class="path-levels">${p.scns.map((k, i) => tile(k, i + 1)).join('')}
        ${p.next ? `<div class="tile-soon"><span class="tile-badge gray">Level ${p.scns.length + 1}</span><span>${esc(p.next)}</span><span class="muted small">Segera hadir</span></div>` : ''}</div>
    </section>`;
  };
  const cur = pathOf(S.scn);
  const localSaved = saved ? S.game.scn || 'gedung' : null;
  const cloudSaves = C.state === 'on' ? C.saves.filter((x) => SCENARIOS[x.scn] && !(x.scn === localSaved && x.week <= S.game.week)) : [];
  const ach = myAch();
  return `<div class="stack">
    ${duelHome()}
    <div class="home-top">
      <section class="banner" role="img" aria-label="Ilustrasi kartun lokasi proyek konstruksi">
        <div class="banner-in">
          <div class="kicker">OCTONAUT ACADEMY · JALUR PROJECT MANAGEMENT</div>
          <h1>Project Sim</h1>
          <p>Pilih proyek dan peran, susun rencana, lalu hadapi masalah lapangan minggu demi minggu. Setiap keputusan memengaruhi biaya, waktu, mutu, K3, dan kepuasan owner.</p>
        </div>
      </section>
    </div>
    ${journeyCard(lv, ach)}
    ${PATHS.some((p) => p.scns.some((k) => isPassed(k, lv))) ? socialNudge(C.state, C.me, { button: true }) : ''}
    <a class="card row ars-link" href="/arsitek/" style="display:flex;align-items:center;gap:14px;text-decoration:none;color:inherit"><span style="font-size:28px">📐</span><div style="flex:1 1 320px"><b>Baru: ArsitekSim</b><div class="muted small">Simulasi skenario arsitek untuk persiapan STRA: tapak dan regulasi (KDB, KLB, KDH, GSB) serta aksesibilitas (Permen PUPR 14/2017). Akun dan Wall of Fame sama dengan Project Sim.</div></div><span class="btn ghost">Buka ArsitekSim →</span></a>
    <a class="card row ars-link" href="/bim/" style="display:flex;align-items:center;gap:14px;text-decoration:none;color:inherit"><span style="font-size:28px">🧱</span><div style="flex:1 1 320px"><b>Baru: BIMSim</b><div class="muted small">Latihan peran BIM Modeller, BIM Coordinator, dan BIM Manager, masing-masing 7 level: review model, quality control, BEP, MIDP dan TIDP, serta koordinasi desain. Akun dan Wall of Fame sama dengan Project Sim.</div></div><span class="btn ghost">Buka BIMSim →</span></a>
    <a class="card row ars-link" href="/proyek/" style="display:flex;align-items:center;gap:14px;text-decoration:none;color:inherit"><span style="font-size:28px">🛠️</span><div style="flex:1 1 320px"><b>Baru: Proyek buatan pemain</b><div class="muted small">Punya kode undangan? Mainkan proyek gedung atau jembatan buatan pemain lain. Sudah lulus Level 5? Buat soal Anda sendiri dan undang pemain.</div></div><span class="btn ghost">Buka proyek →</span></a>
    ${saved ? `<div class="card row"><div><b>Permainan tersimpan di perangkat ini</b><div class="muted small">Level ${levelInfo(localSaved).level} · ${esc(SCENARIOS[localSaved].scenario.short)} · ${esc(ROLES[S.game.role].name)}, minggu ${S.game.week}</div></div><span class="spacer"></span><button class="btn" data-action="resume">Lanjutkan</button></div>` : ''}
    ${cloudSaves.map((x) => `<div class="card row cloud-save"><div><b>☁ Lanjutkan dari akun Anda</b><div class="muted small">Level ${levelInfo(x.scn).level} · ${esc(SCENARIOS[x.scn].scenario.short)} · ${esc((ROLES[x.role] || {}).name || x.role)}, minggu ${x.week} · disimpan ${esc(when(x.updated_at))}</div></div><span class="spacer"></span><button class="btn" data-action="resume-cloud" data-scn="${x.scn}">Lanjutkan</button></div>`).join('')}
    ${C.note ? `<div class="card cf-warn small">${esc(C.note)}</div>` : ''}
    <h2 class="paths-title"><span class="step-no">1</span> Pilih jalur dan level</h2>
    <p class="muted small" style="margin:6px 0 0">Selesaikan sebuah level dengan skor minimal <b>${PASS_SCORE}</b> untuk membuka level berikutnya. Skor terbaik Anda yang dipakai, jadi percobaan ulang yang lebih buruk tidak mengunci kembali level.</p>
    <div class="paths">${PATHS.map(pathCard).join('')}</div>
    <section class="card" id="level-terpilih">
      <span class="pill">Jalur ${esc(cur.path.name)} · Level ${cur.level} · ${esc(SCENARIO.location)}</span> ${targetPill(S.scn)}
      <h2 style="margin:8px 0 4px">${esc(SCENARIO.title)}</h2>
      <p class="muted" style="margin:0 0 12px">${esc(SCENARIO.tagline)}</p>
      <div class="brief">${SCENARIO.brief.map((x) => `<div>${esc(x)}</div>`).join('')}</div>
      ${designPair(SCENARIO.key)}
    </section>
    ${open || !isGuest() ? '' : `<div class="lock-note card guest-lock"><b>🔒 Level ${cur.level} terbuka untuk pemain yang sudah masuk.</b> Sebagai tamu, Anda bisa memainkan Level 1 di setiap jalur. Masuk dengan Google untuk membuka level berikutnya${isUnlocked(S.scn, lv) ? '' : ` (syaratnya tetap skor ${PASS_SCORE} di Level ${cur.level - 1})`} dan menyimpan skor ke Wall of Fame. <div class="row" style="margin-top:8px">${loginBtn()}</div></div>`}
    ${open || isGuest() ? '' : `<div class="lock-note card"><b>🔒 Level ${cur.level} masih terkunci.</b> ${esc(lockText(S.scn))} (${esc(SCENARIOS[levelInfo(S.scn).prev].scenario.short)}). Skor terbaik Anda di sana: ${lv[levelInfo(S.scn).prev] && lv[levelInfo(S.scn).prev].best >= 0 ? lv[levelInfo(S.scn).prev].best : 'belum ada'}.</div>`}
    ${SITE ? siteStart(open, cur) : rolesStep(open, cur, roleCard)}
  </div>`;
}

/** Langkah 2 jalur proyek: pilih peran. */
function rolesStep(open, cur, roleCard) {
  return `${open ? `<div class="next-step card" role="status"><span class="step-no">✓</span><div><b>Level ${cur.level} · ${esc(SCENARIO.short)} dipilih.</b><div class="small">Langkah berikutnya: pilih peran Anda di bawah untuk mulai menyusun rencana.</div></div><span class="spacer"></span><button class="btn" data-action="to-roles">Pilih peran ↓</button></div>` : ''}
    <h2 style="margin:6px 0 0" id="pilih-peran"><span class="step-no">2</span> Pilih peran Anda</h2>
    <p class="muted small" style="margin:4px 0 0">${open ? 'Setiap peran merencanakan bagian proyek yang berbeda. Klik salah satu kartu untuk lanjut ke tahap perencanaan.' : 'Peran bisa dipilih setelah level ini terbuka.'}</p>
    <div class="grid3 roles-pick ${open ? 'ready' : ''}">
      ${Object.values(ROLES).map(roleCard).join('')}
    </div>
    <div class="grid3">
      <button class="role" disabled><span class="rname">Engineering Manager</span><span class="muted small">Metode kerja, shop drawing, RFI, value engineering.</span><span class="pill gray">Segera hadir</span></button>
      <button class="role" disabled><span class="rname">Supervisor</span><span class="muted small">Pengawasan mandor, mutu, dan K3 harian.</span><span class="pill gray">Segera hadir</span></button>
      <button class="role" disabled><span class="rname">Quantity Surveyor</span><span class="muted small">Volume, biaya, termin, dan klaim.</span><span class="pill gray">Segera hadir</span></button>
    </div>`;
}

/** Langkah 2 jalur Penataan Site Facility: langsung ke denah, tanpa peran. */
function siteStart(open, cur) {
  if (!open) return '';
  const lv = levels()[S.scn];
  return `<div class="next-step card" role="status"><span class="step-no">2</span><div><b>Level ${cur.level} · ${esc(SCENARIO.short)} dipilih.</b><div class="small">Geser fasilitas di denah tapak, lalu tekan Periksa untuk menilai tata letak Anda.${lv && lv.best >= 0 ? ` Skor terbaik Anda: <b>${lv.best}</b>.` : ''}</div></div><span class="spacer"></span><button class="btn" data-action="site-open">Mulai menata →</button></div>`;
}

/** Potongan skematik gedung tinggi (dibangkitkan dari jumlah lantai dan basement): kondisi awal dan rencana akhir. */
// ikon kartu level sederhana per jalur: gedung (tinggi mengikuti lantai), jembatan (bentuk mengikuti tipe), bendungan (tinggi mengikuti tubuh)
const ICON_BRIDGE = { jalan: 'girder', jembatan2: 'girder', jembatan3: 'segmental', jembatan4: 'truss', jembatan5: 'elevated', jembatan6: 'cantilever', jembatan7: 'cable' };
const ICON_DAM = { bendungan: 'earth', seawall: 'seawall', bendung3: 'weir', bendungan4: 'earth', bendungan5: 'rockfill', bendungan6: 'cfrd', bendungan7: 'rcc' };
function levelIcon(k) {
  const W = 64, H = 64, g = 50;
  const svg = (body) => `<svg viewBox="0 0 ${W} ${H}" width="56" height="56" aria-hidden="true" focusable="false">${body}<line class="i-g" x1="6" y1="${g}" x2="${W - 6}" y2="${g}"/></svg>`;
  const lvl = levelInfo(k).level || 1;
  if (ICON_BRIDGE[k]) {
    const ty = ICON_BRIDGE[k];
    const dy = ty === 'cable' ? 34 : ty === 'cantilever' ? 30 : 36 - lvl; // elevasi lantai jembatan
    const pierXs = ty === 'elevated' ? [14, 22, 30, 38, 46] : ty === 'cantilever' ? [22, 42] : ty === 'cable' ? [20, 44] : k === 'jalan' ? [26, 38] : ty === 'segmental' ? [16, 26, 38, 48] : [22, 42];
    let b = pierXs.map((x) => `<rect class="i-b" x="${x - 1.5}" y="${dy}" width="3" height="${g - dy}"/>`).join('');
    if (ty === 'cantilever') b += `<path class="i-b" d="M8 ${dy} L56 ${dy} L56 ${dy + 2} L44 ${dy + 7} L32 ${dy + 3} L20 ${dy + 7} L8 ${dy + 2} Z"/>`;
    else b += `<rect class="i-b" x="8" y="${dy - (ty === 'segmental' || ty === 'elevated' ? 3 : 2)}" width="48" height="${ty === 'segmental' || ty === 'elevated' ? 4 : 3}" rx="1"/>`;
    if (ty === 'truss') b += `<path class="i-c" d="M8 ${dy - 2} L14 ${dy - 12} L50 ${dy - 12} L56 ${dy - 2} M14 ${dy - 12} L22 ${dy - 2} L30 ${dy - 12} L38 ${dy - 2} L46 ${dy - 12} L50 ${dy - 2}"/>`;
    if (ty === 'cable') {
      b = `<rect class="i-b" x="18.5" y="10" width="3" height="${g - 10}"/><rect class="i-b" x="42.5" y="10" width="3" height="${g - 10}"/><rect class="i-b" x="6" y="${dy - 2}" width="52" height="3" rx="1"/>`;
      b += `<path class="i-c" d="${[20, 44].map((px) => [-14, -9, -4, 4, 9, 11].map((d) => `M${px} ${12 + Math.abs(d) / 3} L${px + d} ${dy - 2}`).join(' ')).join(' ')}"/>`;
    }
    if (ICON_BRIDGE[k] && k !== 'jalan' && k !== 'jembatan3' && k !== 'jembatan5') b = `<rect class="i-bs" x="12" y="${g}" width="40" height="4" rx="1"/>` + b;
    return svg(b);
  }
  const st = SCENARIOS[k] && SCENARIOS[k].site;
  if (st) return siteIcon(st, svg, g);
  const ex = SCENARIOS[k] && SCENARIOS[k].erection;
  if (ex) {
    if (ex.cant) {
      // balance cantilever: dua pier dengan lengan seimbang, celah closure di tengah
      const arm = (x) => `<rect class="i-b" x="${x - 1.5}" y="28" width="3" height="${g - 28}"/><path class="i-b" d="M${x - 14} 23 H${x + 14} V25 Q${x + 4} 26 ${x + 2} 30 H${x - 2} Q${x - 4} 26 ${x - 14} 25 Z"/><path class="i-c" d="M${x - 13} 22 V17 M${x + 13} 22 V17 M${x - 13} 26 V33 M${x + 13} 26 V33"/>`;
      return svg(arm(16) + arm(48));
    }
    const dy = 38 - ex.level * 2;
    let b = [14, 50].map((x) => `<rect class="i-b" x="${x - 1.5}" y="${dy}" width="3" height="${g - dy}"/>`).join('');
    b += `<rect class="i-b" x="10" y="${dy - 3}" width="${ex.view.box ? 44 : 22}" height="3" rx="1"/>`;
    // crane dan girder yang sedang diangkat
    b += `<path class="i-c" d="M56 ${g} L36 8 M36 8 L36 ${dy - 14}"/><rect class="i-b" x="26" y="${dy - 14}" width="22" height="${ex.view.box ? 4 : 3}" rx="1"/>`;
    return svg(b);
  }
  if (ICON_DAM[k]) {
    const ty = ICON_DAM[k];
    const h = { bendungan: 14, seawall: 12, bendung3: 10, bendungan4: 22, bendungan5: 28, bendungan6: 33, bendungan7: 38 }[k];
    const top = g - h;
    let b = '';
    if (ty === 'seawall') b = `<rect class="i-b" x="30" y="${top}" width="6" height="${h}"/><path class="i-c" d="M8 ${g - 4} q4 -4 8 0 t8 0 M8 ${g - 9} q4 -4 8 0 t8 0"/>`;
    else if (ty === 'weir') b = `<rect class="i-b" x="10" y="${top + 4}" width="44" height="${h - 4}" rx="1"/>${[14, 22, 30, 38, 46].map((x) => `<rect class="i-b" x="${x}" y="${top - 4}" width="2.5" height="${h + 4}"/>`).join('')}<rect class="i-b" x="10" y="${top - 6}" width="44" height="2"/>`;
    else if (ty === 'rcc') b = `<path class="i-b" d="M26 ${top} L32 ${top} L52 ${g} L26 ${g} Z"/><path class="i-l" d="M30 ${top + 8} L34 ${top + 8} M30 ${top + 18} L40 ${top + 18} M30 ${top + 28} L46 ${top + 28}"/>`;
    else {
      const sU = ty === 'cfrd' ? 0.9 : 1.6, sD = ty === 'cfrd' ? 0.9 : 1.3;
      const cx = 32, cw = 3;
      b = `<path class="i-b" d="M${cx - cw - h * sU} ${g} L${cx - cw} ${top} L${cx + cw} ${top} L${cx + cw + h * sD} ${g} Z"/>`;
      if (ty === 'rockfill') b += `<path class="i-l" d="M${cx - cw - h * 0.3} ${g} L${cx - cw} ${top + 1} L${cx + cw} ${top + 1} L${cx + cw + h * 0.3} ${g}"/>`;
      if (ty === 'cfrd') b += `<path class="i-c" d="M${cx - cw - h * sU} ${g} L${cx - cw} ${top}"/>`;
    }
    if (ty !== 'seawall') b = `<path class="i-bs" d="M4 ${g} L4 ${top + h * 0.25} L${ty === 'weir' ? 10 : 22} ${top + h * 0.25} L${ty === 'weir' ? 10 : 28} ${g} Z"/>` + b;
    else b = `<rect class="i-bs" x="4" y="${g - 10}" width="26" height="10"/>` + b;
    return svg(b);
  }
  const t = SCENARIOS[k].tower;
  const F = t ? t.floors : 4, B = t ? t.basements : 0;
  const bw = 22, x = (W - bw) / 2;
  const h = Math.round(8 + (F / 36) * 38);
  const top = g - h;
  const bands = Math.min(6, Math.max(2, Math.round(F / 6)));
  let lines = '';
  for (let i = 1; i < bands; i++) { const y = top + (h * i) / bands; lines += `<line x1="${x + 4}" y1="${y.toFixed(1)}" x2="${x + bw - 4}" y2="${y.toFixed(1)}"/>`; }
  const bh = B * 3;
  return svg(`<rect class="i-b" x="${x}" y="${top}" width="${bw}" height="${h}" rx="2"/>
    <g class="i-l">${lines}</g>
    ${B ? `<rect class="i-bs" x="${x - 4}" y="${g}" width="${bw + 8}" height="${bh}" rx="1"/>` : ''}`);
}

function towerSvg(t, done) {
  const W = 360, H = 300, G = 210; // G = elevasi muka tanah di gambar
  const fh = Math.min(5, 175 / t.floors), bh = Math.min(16, 70 / t.basements);
  const x0 = 130, bw = 110;
  const td = t.method === 'top-down' || t.method === 'semi-top-down';
  const floors = done ? Array.from({ length: t.floors }, (_, i) => `<rect x="${x0}" y="${G - (i + 1) * fh}" width="${bw}" height="${fh - 0.6}" fill="${i % 6 === 5 ? '#9CC4FF' : '#C9D6F5'}" opacity=".9"/>`).join('') : '';
  const base = Array.from({ length: t.basements }, (_, i) => `<rect x="${x0 - 6}" y="${G + i * bh + 1}" width="${bw + 12}" height="${bh - 1.5}" fill="${done ? '#7C8AA8' : 'none'}" stroke="${done ? 'none' : '#F3D59B'}" stroke-dasharray="4 3"/>`).join('');
  const wall = t.method === 'open-cut' ? `<path d="M${x0 - 40} ${G} L${x0 - 8} ${G + t.basements * bh + 4} M${x0 + bw + 40} ${G} L${x0 + bw + 8} ${G + t.basements * bh + 4}" stroke="#B59E7D" stroke-width="2"/>`
    : `<rect x="${x0 - 10}" y="${G}" width="4" height="${t.basements * bh + 26}" fill="#8E99A8"/><rect x="${x0 + bw + 6}" y="${G}" width="4" height="${t.basements * bh + 26}" fill="#8E99A8"/>`;
  const piles = Array.from({ length: 6 }, (_, i) => `<rect x="${x0 + 8 + i * 19}" y="${G + t.basements * bh}" width="3" height="${H - G - t.basements * bh - 8}" fill="#6B7384"/>`).join('');
  const kp = td && !done ? Array.from({ length: 4 }, (_, i) => `<rect x="${x0 + 20 + i * 24}" y="${G - 2}" width="3" height="${t.basements * bh + 6}" fill="#E8891E"/>`).join('') : '';
  const label = done ? `${t.floors} lantai + ${t.basements} basement` : `Lahan ${t.location.split('(')[0].trim()}`;
  const method = { 'open-cut': 'galian open cut', 'bottom-up': 'basement bottom-up', 'semi-top-down': 'semi top-down', 'top-down': 'full top-down' }[t.method];
  return `<figure><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${done ? 'Rencana hasil akhir' : 'Kondisi awal'}: ${esc(label)}">
    <rect width="${W}" height="${G}" fill="#16204A"/><rect y="${G}" width="${W}" height="${H - G}" fill="#3B3024"/>
    <line x1="0" x2="${W}" y1="${G + 30}" y2="${G + 30}" stroke="#4F8FD0" stroke-dasharray="6 4"/><text x="6" y="${G + 26}" font-size="10" fill="#8DB3F5">muka air tanah</text>
    <rect x="12" y="${G - 70}" width="40" height="70" fill="#2A3560"/><rect x="${W - 60}" y="${G - 95}" width="48" height="95" fill="#2A3560"/>
    ${wall}${piles}${base}${kp}${floors}
    ${done ? `<rect x="${x0 + bw / 2 - 9}" y="${G - t.floors * fh}" width="18" height="${t.floors * fh}" fill="none" stroke="#F3D59B" stroke-width="1"/>` : `<text x="${x0 + bw / 2}" y="${G - 14}" font-size="11" fill="#F3D59B" text-anchor="middle">rencana galian ${t.basements} lapis</text>`}
    <text x="${W / 2}" y="18" font-size="13" font-weight="700" fill="#E6EAF5" text-anchor="middle">${esc(label)}</text>
    <text x="${W / 2}" y="34" font-size="11" fill="#A3AECB" text-anchor="middle">${esc(method)} · ${esc(t.wall.toLowerCase())}</text>
  </svg><figcaption>${done ? 'Rencana hasil akhir (potongan skematik)' : 'Kondisi awal (potongan skematik)'}</figcaption></figure>`;
}

/** Potongan memanjang skematik jembatan (dibangkitkan dari tipe dan bentang): kondisi awal dan rencana akhir. */
function bridgeSvg(b, done) {
  const W = 360, H = 300, G = 220;
  const spans = b.view.spans, Lt = spans.reduce((s, x) => s + x, 0);
  const sc = 300 / Lt, x0 = 30;
  const SX = [x0]; spans.forEach((v) => SX.push(SX[SX.length - 1] + v * sc));
  const dk = G - Math.min(120, b.view.deck * 4.2);
  const pyl = b.type === 'cable' ? Math.max(52, dk - b.view.pylon * 1.6) : dk;
  const n = spans.length;
  const isP = (i) => b.type === 'cable' && (i === 1 || i === n - 1);
  const ground = b.water ? `<rect x="${SX[0] + 10}" y="${G}" width="${SX[n] - SX[0] - 20}" height="18" fill="#2F5F99"/>` : `<rect x="${SX[0]}" y="${G - 3}" width="${SX[n] - SX[0]}" height="3" fill="#5E636B"/>`;
  const piles = SX.map((x) => `<rect x="${x - 4}" y="${G}" width="8" height="${H - G - 14}" fill="${done ? '#6B7384' : 'none'}" stroke="${done ? 'none' : '#F3D59B'}" stroke-dasharray="4 3"/>`).join('');
  const piers = done ? SX.map((x, i) => `<rect x="${x - (isP(i) ? 3 : 2.5)}" y="${isP(i) ? pyl : dk}" width="${isP(i) ? 6 : 5}" height="${G - (isP(i) ? pyl : dk)}" fill="#B9BEC6"/>`).join('') : '';
  let deck = '';
  if (done) {
    deck = `<rect x="${SX[0]}" y="${dk - 5}" width="${SX[n] - SX[0]}" height="5" fill="#C9D6F5"/>`;
    if (b.type === 'truss') deck += spans.map((v, i) => { const a = SX[i], c = SX[i + 1], m = (a + c) / 2; return `<path d="M${a} ${dk - 5} L${a + 8} ${dk - 26} L${c - 8} ${dk - 26} L${c} ${dk - 5} M${a + 8} ${dk - 26} L${m} ${dk - 5} L${c - 8} ${dk - 26}" stroke="#9CC4FF" fill="none" stroke-width="1.5"/>`; }).join('');
    if (b.type === 'cantilever') deck += `<path d="M${SX[1] - 30} ${dk} Q${SX[1]} ${dk + 16} ${SX[1] + 30} ${dk} M${SX[n - 1] - 30} ${dk} Q${SX[n - 1]} ${dk + 16} ${SX[n - 1] + 30} ${dk}" stroke="#C9D6F5" fill="none" stroke-width="3"/>`;
    if (b.type === 'cable') deck += [1, n - 1].map((i) => [-1, 1].map((d) => [0.25, 0.5, 0.75, 0.95].map((f) => `<line x1="${SX[i]}" y1="${pyl + 8}" x2="${SX[i] + d * f * (d < 0 ? (i === 1 ? spans[0] : spans[1] / 2) : (i === 1 ? spans[1] / 2 : spans[n - 1])) * sc}" y2="${dk - 5}" stroke="#F3D59B" stroke-width=".8"/>`).join('')).join('')).join('');
  }
  const label = done ? b.title : `Lokasi ${b.location}`;
  const method = { girder: 'girder PCI 40 m', segmental: 'box girder segmental span by span', truss: 'rangka baja, perakitan kantilever', elevated: 'box girder full span dengan launching gantry', cantilever: 'kantilever seimbang dengan form traveller', cable: 'cable-stayed, pilon 160 m' }[b.type];
  return `<figure><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${done ? 'Rencana hasil akhir' : 'Kondisi awal'}: ${esc(label)}">
    <rect width="${W}" height="${G}" fill="#16204A"/><rect y="${G}" width="${W}" height="${H - G}" fill="#3B3024"/>
    ${ground}${piles}${piers}${deck}
    ${done ? '' : `<text x="${W / 2}" y="${G - 14}" font-size="11" fill="#F3D59B" text-anchor="middle">rencana ${n} bentang${b.water ? ', pondasi di air' : ', di atas lalu lintas'}</text>`}
    <text x="${W / 2}" y="18" font-size="13" font-weight="700" fill="#E6EAF5" text-anchor="middle">${esc(label.length > 46 ? label.slice(0, 45) + '…' : label)}</text>
    <text x="${W / 2}" y="34" font-size="11" fill="#A3AECB" text-anchor="middle">${esc(method)}</text>
  </svg><figcaption>${done ? 'Rencana hasil akhir (potongan skematik)' : 'Kondisi awal (potongan skematik)'}</figcaption></figure>`;
}

/** Potongan skematik balance cantilever: lengan yang tumbuh seimbang dari dua pier, lalu bentang tersambung. */
function cantileverSvg(e, done) {
  const W = 360, H = 300, G = 230, dk = 110;
  const P = [105, 255], arm = done ? 75 : 48, n = done ? 14 : 9, sw = arm / n;
  const depth = (d) => 7 + 15 * (1 - d / 75) ** 2; // tinggi box mengecil ke ujung
  const seg = (x, s, i) => { const a = x + s * i * sw, b = x + s * (i + 1) * sw; return `<path d="M${a} ${dk} L${b} ${dk} L${b} ${dk + depth((i + 1) * sw)} L${a} ${dk + depth(i * sw)} Z" fill="#C9D6F5" stroke="#16204A" stroke-width=".8"/>`; };
  const arms = P.map((x) => `<rect x="${x - 5}" y="${dk + 20}" width="10" height="${G - dk - 20}" fill="#B9BEC6"/>${[-1, 1].map((s) => Array.from({ length: n }, (_, i) => seg(x, s, i)).join('')).join('')}`).join('');
  const lifts = done ? '' : P.map((x) => [-1, 1].map((s) => { const t = x + s * (arm + 4); return `<path d="M${t - s * 14} ${dk - 3} H${t + s * 3} M${t} ${dk - 3} V${dk + 42}" stroke="#E8B51E" stroke-width="2.5" fill="none"/><rect x="${t - 4}" y="${dk + 42}" width="8" height="9" fill="#C9D6F5"/>`; }).join('')).join('');
  const label = done ? e.title : `Lokasi ${e.location}`;
  return `<figure><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${done ? 'Rencana hasil akhir' : 'Tahap erection'}: ${esc(label)}">
    <rect width="${W}" height="${G}" fill="#16204A"/><rect y="${G}" width="${W}" height="${H - G}" fill="#3B3024"/>
    <rect x="135" y="${G - 3}" width="90" height="3" fill="#8A93A3"/><rect x="26" y="${dk + 7}" width="8" height="${G - dk - 7}" fill="#B9BEC6"/><rect x="326" y="${dk + 7}" width="8" height="${G - dk - 7}" fill="#B9BEC6"/>
    ${arms}${lifts}
    ${done ? `<rect x="178" y="${dk}" width="4" height="7" fill="#F3D59B"/><text x="180" y="${dk - 8}" font-size="10" fill="#F3D59B" text-anchor="middle">closure</text>` : `<text x="180" y="${dk - 14}" font-size="10" fill="#F3D59B" text-anchor="middle">kiri dan kanan harus seimbang</text>`}
    <text x="${W / 2}" y="18" font-size="13" font-weight="700" fill="#E6EAF5" text-anchor="middle">${esc(label.length > 46 ? label.slice(0, 45) + '…' : label)}</text>
    <text x="${W / 2}" y="34" font-size="11" fill="#A3AECB" text-anchor="middle">${esc(`${e.girder.count} segmen, terberat ${e.girder.weight} t`)}</text>
  </svg><figcaption>${done ? 'Rencana hasil akhir (potongan skematik)' : 'Tahap erection (potongan skematik)'}</figcaption></figure>`;
}

/** Potongan skematik erection: kondisi awal (pier siap, girder diangkat) dan rencana akhir (semua girder terpasang). */
function erectionSvg(e, done) {
  if (e.cant) return cantileverSvg(e, done);
  const W = 360, H = 300, G = 220;
  const n = e.view.spans, sp = 300 / n, x0 = 30;
  const SX = Array.from({ length: n + 1 }, (_, i) => x0 + i * sp);
  const dk = G - Math.min(110, e.view.deck * 8);
  const under = e.view.river ? `<rect x="${SX[0] + 12}" y="${G}" width="${SX[n] - SX[0] - 24}" height="16" fill="#2F5F99"/>`
    : e.view.rail ? `<path d="M${SX[0] + 40} ${G - 2} H${SX[n] - 40} M${SX[0] + 40} ${G - 6} H${SX[n] - 40}" stroke="#A3AECB" stroke-width="2"/><path d="M${SX[0] + 40} ${G - 40} H${SX[n] - 40}" stroke="#F3D59B" stroke-dasharray="3 3"/><text x="${SX[n] - 44}" y="${G - 44}" font-size="9" fill="#F3D59B" text-anchor="end">kabel LAA</text>`
      : `<rect x="${SX[0]}" y="${G - 3}" width="${SX[n] - SX[0]}" height="3" fill="#5E636B"/>${[0.3, 0.6].map((f) => `<rect x="${SX[0] + (SX[n] - SX[0]) * f}" y="${G - 9}" width="14" height="6" rx="1" fill="#E8B51E"/>`).join('')}`;
  const piers = SX.map((x) => `<rect x="${x - 2.5}" y="${dk}" width="5" height="${G - dk}" fill="#B9BEC6"/>`).join('');
  const girders = done ? `<rect x="${SX[0]}" y="${dk - 6}" width="${SX[n] - SX[0]}" height="6" fill="#C9D6F5"/>`
    : `<rect x="${SX[0]}" y="${dk - 6}" width="${sp}" height="6" fill="#C9D6F5"/>`;
  // crane di luar bentang kedua, mengangkat girder berikutnya
  const hx = SX[Math.min(1, n - 1)] + sp / 2, cx = Math.min(SX[n] - 6, hx + sp * 0.6);
  const crane = done ? '' : e.view.box
    ? `<path d="M${SX[0]} ${dk - 22} H${SX[2] + 10}" stroke="#E8B51E" stroke-width="4"/><path d="M${SX[0] + 6} ${dk - 22} V${dk - 6} M${SX[2]} ${dk - 22} V${dk - 6}" stroke="#E8B51E" stroke-width="2"/><rect x="${hx - sp / 2 + 4}" y="${dk - 18}" width="${sp - 8}" height="6" fill="#C9D6F5"/>`
    : `<rect x="${cx - 10}" y="${G - 10}" width="22" height="10" fill="#3D4A5C"/><line x1="${cx}" y1="${G - 10}" x2="${hx}" y2="${dk - 70}" stroke="#E8B51E" stroke-width="3"/><line x1="${hx}" y1="${dk - 70}" x2="${hx}" y2="${dk - 26}" stroke="#E6EAF5"/><rect x="${hx - sp / 2 + 4}" y="${dk - 26}" width="${sp - 8}" height="6" fill="#C9D6F5"/><path d="M${cx} ${G + 8} H${hx}" stroke="#F3D59B" stroke-dasharray="3 2"/><text x="${(cx + hx) / 2}" y="${G + 18}" font-size="9" fill="#F3D59B" text-anchor="middle">radius</text>`;
  const label = done ? e.title : `Lokasi ${e.location}`;
  return `<figure><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${done ? 'Rencana hasil akhir' : 'Kondisi awal'}: ${esc(label)}">
    <rect width="${W}" height="${G}" fill="#16204A"/><rect y="${G}" width="${W}" height="${H - G}" fill="#3B3024"/>
    ${under}${piers}${girders}${crane}
    <text x="${W / 2}" y="18" font-size="13" font-weight="700" fill="#E6EAF5" text-anchor="middle">${esc(label.length > 46 ? label.slice(0, 45) + '…' : label)}</text>
    <text x="${W / 2}" y="34" font-size="11" fill="#A3AECB" text-anchor="middle">${esc(`${e.girder.count} × ${e.girder.name}, ${e.girder.weight} t`)}</text>
  </svg><figcaption>${done ? 'Rencana hasil akhir (potongan skematik)' : 'Tahap erection (potongan skematik)'}</figcaption></figure>`;
}

const overlapR = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/* ---------------- Rencana Angkat ---------------- */

const uTone = (u, crit) => (u > 1 ? 'var(--red)' : u > crit ? 'var(--amber, #B7791F)' : 'var(--green)');
function meter(label, value, max, color, right) {
  return `<div class="comp"><span>${label}</span><div class="bar"><i style="width:${Math.min(100, (value / max) * 100)}%;background:${color}"></i></div><b>${right}</b></div>`;
}

/** Diagram kecil keseimbangan di satu pier: lengan yang lebih panjang membuat diagram miring sesuai faktor aman. */
function balanceSvg(c, seq) {
  const d = SEQS[seq].diff, tone = c.balOk ? 'var(--green)' : c.bal.sf >= 1 ? 'var(--amber, #B7791F)' : 'var(--red)';
  const tilt = c.balOk ? 0 : c.bal.sf >= 1 ? -2 : -5;
  const seg = (s, i, extra) => `<rect x="${s < 0 ? 146 - (i + 1) * 13 : 154 + i * 13}" y="26" width="12" height="${14 - i}" fill="${extra ? tone : '#8FA6D6'}"/>`;
  const L = Array.from({ length: 7 + d }, (_, i) => seg(-1, i, i >= 7)).join(''), R = Array.from({ length: 7 }, (_, i) => seg(1, i, false)).join('');
  return `<svg class="bal" viewBox="0 0 300 84" role="img" aria-label="Momen tak seimbang ${fmt(c.bal.moment)} t.m, faktor aman ${c.bal.sf}">
    <rect x="144" y="42" width="12" height="36" fill="#9AA3B2"/><rect x="20" y="78" width="260" height="2" fill="#9AA3B2"/>
    <g transform="rotate(${tilt} 150 42)"><rect x="146" y="26" width="8" height="16" fill="#5B6B8C"/>${L}${R}</g>
    <text x="150" y="14" font-size="11" font-weight="700" fill="${tone}" text-anchor="middle">${d ? `kiri lebih berat ${d} segmen` : 'kiri dan kanan seimbang'}</text></svg>`;
}

/** Tab Rencana Angkat: pilihan alat dan posisi, kalkulator beban, load chart, tanah, angin, dan biaya. */
function liftTab(plan, sum, dis) {
  const L = LIFT;
  const lp = plan.lift;
  const c = sum.lift;
  const eq = c.eq;
  const crane = eq.kind === 'mobile' || eq.kind === 'crawler';
  const opt = (k, v, text, on) => `<option value="${v}" ${on ? 'selected' : ''}>${esc(text)}</option>`;
  const sel = (k, list) => `<select data-action="lift" data-k="${k}" ${dis}>${list.join('')}</select>`;
  const methods = L.methods.filter((m) => methodFits(m, eq));
  const gd = L.girder;
  const chart = crane ? `<table class="lc"><thead><tr><th class="num">Radius (m)</th><th class="num">Kapasitas (t)</th><th class="num">Utilisasi</th></tr></thead><tbody>
      ${eq.chart.filter(([r]) => r >= 4).map(([r, cap]) => { const u = c.perCrane / cap; return `<tr class="${r === lp.radius ? 'on' : ''}"><td class="num">${r}</td><td class="num">${cap}</td><td class="num" style="color:${uTone(u, eq.crit)}">${pctU(u)}</td></tr>`; }).join('')}
    </tbody></table>` : `<p class="small muted">${esc(eq.name)} bertumpu di atas ${eq.kind === 'sepasang' ? 'ujung kantilever yang sudah ditarik tendonnya' : 'pier yang sudah jadi'}. Kapasitas tetap ${eq.cap} t${eq.kind === 'sepasang' ? ' per frame' : ''}, tidak bergantung radius dan tanah.</p>`;
  const unit = L.unit || 'girder';
  return `<p class="muted small">Susun lifting plan untuk ${gd.count} ${esc(gd.name)} (${L.cant ? 'terberat ' : ''}${gd.weight} t). Hitungan di kanan berubah setiap kali Anda mengganti pilihan. Batas aman angkatan normal ${pctU(eq.crit)} dari kapasitas; di atasnya critical lift, di atas 100% LMI menolak.</p>
    <div class="lift-grid">
      <div class="lift-form">
        <label>Alat angkat ${sel('equip', L.equip.map((k) => opt('equip', k, `${EQUIP[k].name} · sewa Rp${EQUIP[k].rent} jt/mgg`, lp.equip === k)))}</label>
        <label>Metode ${sel('method', methods.map((m) => opt('method', m, METHODS[m].label, lp.method === m)))}</label>
        ${crane ? `<label>Posisi crane ${sel('radius', L.radii.map((x) => opt('radius', x.r, `radius ${x.r} m · ${x.note} · tanah ${x.soil} kPa`, lp.radius === x.r)))}</label>
        <label>Alas crane ${sel('mat', Object.entries(MATS).map(([k, m]) => opt('mat', k, `${m.label}${m.cost ? ` · Rp${m.cost} jt/mgg` : ''}`, lp.mat === k)))}</label>` : ''}
        <label>Rigging ${sel('rig', L.rigs.map((k) => opt('rig', k, `${RIGS[k].label} · ${RIGS[k].weight} t`, lp.rig === k)))}</label>
        ${c.bal ? `<label>Urutan angkat ${sel('seq', Object.entries(SEQS).filter(([k]) => seqFits(k, eq)).map(([k, q]) => opt('seq', k, q.label, lp.seq === k)))}</label>
        <label>Stabilisasi pier ${sel('stab', Object.entries(STABS).map(([k, q]) => opt('stab', k, `${q.label} · ${fmt(q.cap)} t.m${q.cost ? ` · Rp${fmt(q.cost)} jt` : ''}`, lp.stab === k)))}</label>
        <label>Survei camber ${sel('camber', Object.entries(CAMBERS).map(([k, q]) => opt('camber', k, `${q.label}${q.cost ? ` · Rp${q.cost} jt/mgg` : ''}`, lp.camber === k)))}</label>` : ''}
        <label>Jendela kerja ${sel('nights', L.window.opts.map((n) => opt('nights', n, `${n} ${L.window.unit} per minggu${n > L.window.base ? ' (owner keberatan)' : ''}`, lp.nights === n)))}</label>
        <h4>Load chart ${esc(eq.name)}</h4>${chart}
      </div>
      <div class="lift-calc">
        <h4>1. Beban angkat</h4>
        <div class="costline"><span>Berat ${esc(gd.name)}</span><span>${gd.weight} t</span></div>
        <div class="costline"><span>Rigging (${esc(RIGS[lp.rig].label.toLowerCase())})</span><span>${RIGS[lp.rig].weight} t</span></div>
        <div class="costline"><span>Hook block${c.n === 2 ? ' (2 crane)' : ''}</span><span>${eq.hook * c.n} t</span></div>
        <div class="costline total"><span>Beban kotor</span><span>${c.gross} t</span></div>
        ${c.n === 2 ? `<div class="costline"><span>Beban per crane (½ + 10% tandem + hook)</span><span>${c.perCrane} t</span></div>` : ''}
        <h4>2. Kapasitas ${crane ? `di radius ${c.radius} m` : 'alat'}</h4>
        ${meter('Utilisasi', c.util, 1.2, uTone(c.util, eq.crit), pctU(c.util))}
        <div class="small muted">${c.perCrane} t dari ${c.cap} t. ${c.reject ? 'LMI akan menolak angkatan ini.' : c.critical ? 'Critical lift: perlu izin khusus, lebih lambat, batas angin turun 20%.' : c.oversized ? 'Aman, tetapi alat kebesaran: sewa dan mobilisasi mahal.' : 'Angkatan normal.'}</div>
        ${crane ? `<h4>3. Daya dukung tanah</h4>
        ${meter('Tekanan', c.pressure, c.allow * 1.6, c.groundOk ? 'var(--green)' : 'var(--red)', `${c.pressure} kPa`)}
        <div class="small muted">Daya dukung tanah di ${esc(c.site.note)}: ${c.allow} kPa. ${eq.kind === 'mobile' ? 'Outrigger terberat memikul sekitar separuh berat crane dan beban.' : 'Saat swing, setengah track memikul seluruh berat crane dan beban.'}</div>` : ''}
        <h4>${crane ? 4 : 3}. Angin</h4>
        ${meter('Batas angin', c.wind, 60, c.wind >= L.windRef ? 'var(--green)' : 'var(--red)', `${c.wind} km/jam`)}
        <div class="small muted">Bidang angin ${esc(gd.name)} ${c.area} m² = ${c.ratio} m² per ton beban. ${c.ratio > 1.2 ? 'Di atas 1,2 m²/t sehingga batas angin tabel diturunkan.' : 'Di bawah 1,2 m²/t, batas angin tabel berlaku.'} Angin malam biasa di lokasi sampai ${L.windRef} km/jam.</div>
        ${c.bal ? `<h4>${crane ? 5 : 4}. Keseimbangan di pier</h4>
        ${balanceSvg(c, lp.seq)}
        <div class="costline"><span>Selisih segmen kiri dan kanan</span><span>${fmt(c.bal.extra)} t.m</span></div>
        <div class="costline"><span>Variasi berat sendiri 2,5%</span><span>${fmt(c.bal.own)} t.m</span></div>
        <div class="costline"><span>Beban kerja di satu lengan</span><span>${fmt(c.bal.live)} t.m</span></div>
        ${c.bal.move ? `<div class="costline"><span>Satu frame maju lebih dulu</span><span>${fmt(c.bal.move)} t.m</span></div>` : ''}
        <div class="costline total"><span>Momen tak seimbang (lengan penuh)</span><span>${fmt(c.bal.moment)} t.m</span></div>
        ${meter('Faktor aman', c.bal.sf, 3, c.balOk ? 'var(--green)' : c.bal.sf >= 1 ? 'var(--amber, #B7791F)' : 'var(--red)', c.bal.sf.toLocaleString('id-ID'))}
        <div class="small muted">Kapasitas stabilisasi ${fmt(c.bal.cap)} t.m dibagi momen tak seimbang, minimal ${SF_MIN.toLocaleString('id-ID')}. ${c.balOk ? 'Pier aman.' : c.bal.sf >= 1 ? 'Margin terlalu tipis, kepala pier bisa retak.' : 'Kantilever akan berputar di atas pier.'}</div>
        ${meter('Selisih closure', c.dev, 100, c.camberOk ? 'var(--green)' : 'var(--red)', `${c.dev} mm`)}
        <div class="small muted">Perkiraan selisih elevasi saat dua ujung bertemu, batas ${DEV_MAX} mm.</div>` : ''}
        <h4>${(crane ? 5 : 4) + (c.bal ? 1 : 0)}. Produktivitas dan biaya</h4>
        <div class="costline"><span>${unit[0].toUpperCase() + unit.slice(1)} per minggu</span><span>${c.perWeek}</span></div>
        <div class="costline"><span>Durasi erection (termasuk persiapan ${eq.setup + (c.bal ? STABS[lp.stab].setup : 0)} mgg)</span><span>${c.weeks} mgg</span></div>
        <div class="costline"><span>Mobilisasi</span><span>Rp${fmt(eq.mob * c.n)} jt</span></div>
        <div class="costline"><span>Sewa, alas, rigging, dan izin per minggu</span><span>Rp${fmt(c.weekly)} jt</span></div>
        ${c.bal && STABS[lp.stab].cost ? `<div class="costline"><span>Stabilisasi pier</span><span>Rp${fmt(STABS[lp.stab].cost)} jt</span></div>` : ''}
        <div class="costline total"><span>Biaya alat angkat</span><span>Rp${fmt(c.cost)} jt</span></div>
      </div>
    </div>`;
}

/** Debriefing: ringkasan rencana angkat, dan laporan investigasi bila girder jatuh. */
function liftReport(g, sc) {
  const L = LIFT;
  if (!L) return '';
  const lg = g.liftLog || {};
  const first = liftCalc(L, cleanLift(L, g.plan.lift));
  const alt = safestAlt(L, g.plan.lift);
  const finds = [
    lg.planReject && `Rencana awal melebihi kapasitas: ${first.perCrane} t pada ${first.cap} t (${pctU(first.util)}).`,
    lg.planCritical && `Rencana awal critical lift (${pctU(first.util)}).`,
    lg.planGround && `Tekanan tanah ${first.pressure} kPa melebihi daya dukung ${first.allow} kPa.`,
    lg.planRig && 'Sling langsung pada girder panjang tanpa spreader beam.',
    lg.windViolation && `Angkatan dilakukan di atas batas angin ${lg.windViolation} kali.`,
    lg.planBalance && `Faktor aman guling rencana awal hanya ${first.bal.sf.toLocaleString('id-ID')} (momen ${fmt(first.bal.moment)} t.m, kapasitas ${fmt(first.bal.cap)} t.m).`,
    lg.planCamber && `Survei camber terlalu jarang: perkiraan selisih closure ${first.dev} mm, batas ${DEV_MAX} mm.`,
    lg.balFail && 'Erection dilanjutkan saat kantilever tidak seimbang atau tendon belum bekerja.',
    lg.lmi && 'LMI menolak angkatan dan alat harus diganti di tengah pekerjaan.',
  ].filter(Boolean);
  const row = (c) => `${esc(liftLine(c))}, tanah ${c.allow === null ? '-' : `${c.pressure}/${c.allow} kPa`}, angin ${c.wind} km/jam`;
  if (sc.collapse) {
    const ev = g.log.find((l) => /_runtuh$/.test(l.eventId));
    return `<section class="card investigasi"><h3>Laporan investigasi: ${L.unit || 'girder'} jatuh</h3>
      <p>Minggu ${ev ? ev.week : '-'}. Pekerjaan erection dihentikan, skor K3 dan keselamatan angkat menjadi 0, dan skor level dibatasi 60.</p>
      <div class="costline"><span>Rencana yang dipakai</span><span>${row(first)}</span></div>
      ${finds.length ? `<b>Temuan</b><ul>${finds.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      ${alt ? `<div class="feedback"><b>Hitungan yang seharusnya:</b> ${row(alt.c)}. Utilisasi di bawah ${pctU(alt.c.eq.crit)}, tekanan tanah di bawah daya dukung, dan batas angin di atas ${L.windRef} km/jam.${alt.c.bal ? ` Momen tak seimbang ${fmt(alt.c.bal.moment)} t.m ditahan stabilisasi ${fmt(alt.c.bal.cap)} t.m.` : ''}</div>` : ''}
      <p class="small muted">Sebelum mencoba lagi: hitung beban kotor (girder + rigging + hook block), baca kapasitas pada radius yang benar-benar dipakai, cek tekanan outrigger atau track terhadap daya dukung tanah, ${L.cant ? 'hitung momen tak seimbang di pier saat lengan paling panjang, dan jangan melepas alat sebelum tendon segmen ditarik' : 'dan turunkan batas angin untuk girder panjang yang ringan'}.</p>
    </section>`;
  }
  return `<section class="card"><h3>Rencana angkat</h3>
    <div class="costline"><span>Rencana awal</span><span>${row(first)}</span></div>
    ${JSON.stringify(g.liftPlan) !== JSON.stringify(cleanLift(L, g.plan.lift)) ? `<div class="costline"><span>Diganti di lapangan</span><span>${esc(g.lift.name)}${g.lift.radius ? ` · radius ${g.lift.radius} m` : ''}</span></div>` : ''}
    ${finds.length ? `<ul class="small">${finds.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : `<p class="small">Rencana angkat bersih: utilisasi, tanah, rigging, ${L.cant ? 'angin, keseimbangan pier, dan camber' : 'dan angin'} semuanya dalam batas aman.</p>`}
  </section>`;
}

/** Potongan melintang skematik bendungan (dibangkitkan dari tipe dan tinggi): kondisi awal dan rencana akhir. */
function damSvg(d, done) {
  const W = 360, H = 300, G = 240;
  const h = Math.min(170, d.height * 1.4 + 20);
  const top = G - h, cx = 180;
  const sU = d.type === 'rcc' ? 0.05 : d.type === 'cfrd' ? 0.75 : d.type === 'weir' ? 0.3 : 1.25;
  const sD = d.type === 'rcc' ? 0.8 : d.type === 'cfrd' ? 0.75 : d.type === 'weir' ? 1.4 : 1.05;
  const body = `M${cx - 6 - h * sU} ${G} L${cx - 6} ${top} L${cx + 6} ${top} L${cx + 6 + h * sD} ${G} Z`;
  let extra = '';
  if (done && d.type === 'rockfill') extra += `<path d="M${cx - 6 - h * 0.3} ${G} L${cx - 5} ${top + 3} L${cx + 5} ${top + 3} L${cx + 6 + h * 0.3} ${G} Z" fill="#7A5C3E"/>`;
  if (done && d.type === 'cfrd') extra += `<path d="M${cx - 6 - h * sU} ${G} L${cx - 6} ${top}" stroke="#E6EAF5" stroke-width="3"/>`;
  if (done && d.type === 'weir') extra += `<rect x="${cx - 10}" y="${top - 26}" width="6" height="26" fill="#3E6FA8"/><rect x="${cx - 16}" y="${top - 30}" width="40" height="4" fill="#A7ADB6"/>`;
  const water = done ? `<path d="M0 ${G} L0 ${top + h * 0.15} L${cx - 6 - (h * 0.85) * sU} ${top + h * 0.15} L${cx - 6 - h * sU} ${G} Z" fill="#2F5F99" opacity=".9"/>` : `<rect x="0" y="${G - 6}" width="${W}" height="6" fill="#2F5F99"/>`;
  const curtain = `<line x1="${cx - 4}" y1="${G}" x2="${cx - 4}" y2="${H - 10}" stroke="${done ? '#8DB3F5' : '#F3D59B'}" stroke-dasharray="4 3" stroke-width="2"/>`;
  const label = done ? d.title : `Lokasi ${d.location}`;
  const method = { weir: 'bendung gerak, pintu radial', earth: 'urugan tanah homogen', rockfill: 'urugan batu inti tegak', cfrd: 'urugan batu muka beton', rcc: 'beton padat giling (RCC)' }[d.type];
  return `<figure><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${done ? 'Rencana hasil akhir' : 'Kondisi awal'}: ${esc(label)}">
    <rect width="${W}" height="${G}" fill="#16204A"/><rect y="${G}" width="${W}" height="${H - G}" fill="#3B3024"/>
    ${water}${done ? `<path d="${body}" fill="${d.type === 'rcc' || d.type === 'weir' ? '#C9D6F5' : '#8E8A84'}"/>` : `<path d="${body}" fill="none" stroke="#F3D59B" stroke-dasharray="5 4"/>`}${extra}${curtain}
    ${done ? '' : `<text x="${cx}" y="${top - 8}" font-size="11" fill="#F3D59B" text-anchor="middle">rencana tubuh ${d.height} m</text>`}
    <text x="${W / 2}" y="18" font-size="13" font-weight="700" fill="#E6EAF5" text-anchor="middle">${esc(label.length > 46 ? label.slice(0, 45) + '…' : label)}</text>
    <text x="${W / 2}" y="34" font-size="11" fill="#A3AECB" text-anchor="middle">${esc(method)}</text>
  </svg><figcaption>${done ? 'Rencana hasil akhir (potongan skematik)' : 'Kondisi awal (potongan skematik)'}</figcaption></figure>`;
}

function when(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Kartu perjalanan pemain: status penyimpanan, level lulus per jalur, dan pencapaian. */
function journeyCard(lv, ach) {
  const status = C.state === 'on'
    ? `<span class="pill green">☁ Tersimpan di akun</span> <span class="muted small">Progres, simpanan per level, dan pencapaian tersimpan di akun Anda${C.me ? ` (${esc(C.me.name)})` : ''}, jadi bisa dilanjutkan di perangkat atau browser lain.</span>`
    : C.state === 'off'
      ? '<span class="pill gray">💾 Perangkat ini saja</span> <span class="muted small">Penyimpanan akun belum aktif, jadi progres hanya tersimpan di browser ini.</span>'
      : isGuest()
        ? `<span class="pill amber">👤 Main sebagai tamu</span> <span class="muted small">Level 1 setiap jalur bisa langsung dimainkan tanpa login. Masuk dengan Google untuk menyimpan skor ke Wall of Fame, membuka level berikutnya, dan lanjut di perangkat lain. Permainan Anda sebagai tamu ikut tersimpan.</span><div class="row" style="margin-top:8px">${loginBtn()}</div>`
        : '<span class="pill gray">Memuat progres…</span>';
  const passed = PATHS.map((p) => `<div class="jr-path"><span>${esc(p.name)}</span><b>${p.scns.filter((k) => isPassed(k, lv)).length}/${p.scns.length}</b></div>`).join('');
  const recent = ach.slice(-4).reverse().map((id) => achievementById(id)).filter(Boolean);
  return `<section class="card journey">
    <div class="jr-top"><div><h2 style="margin:0 0 4px">Perjalanan saya</h2><div>${status}</div></div><span class="spacer"></span><button class="btn ghost" data-action="fame">🏆 Wall of Fame</button></div>
    <div class="jr-grid">${passed}<div class="jr-path"><span>Pencapaian</span><b>${ach.length}/${ACHIEVEMENTS.length}</b></div></div>
    ${recent.length ? `<div class="jr-badges">${recent.map((a) => `<span class="badge" title="${esc(a.desc)}">${a.icon} ${esc(a.name)}</span>`).join('')}</div>` : '<p class="muted small" style="margin:8px 0 0">Belum ada pencapaian. Lulus Level 1 untuk lencana pertama.</p>'}
  </section>`;
}

/* ---------------- Wall of Fame ---------------- */

/* ---------------- profil Wall of Fame: foto dan tautan media sosial ---------------- */

const SOCIALS = [
  { k: 'ig', name: 'Instagram', short: 'IG', ph: '@nama atau instagram.com/nama' },
  { k: 'fb', name: 'Facebook', short: 'FB', ph: 'facebook.com/nama' },
  { k: 'x', name: 'X', short: 'X', ph: '@nama atau x.com/nama' },
  { k: 'li', name: 'LinkedIn', short: 'in', ph: 'linkedin.com/in/nama' },
];
const initials = (name) => esc(String(name || '?').trim().charAt(0).toUpperCase() || '?');
const avatarHtml = (photo, name, cls = '') => (photo
  ? `<img class="ava-s ${cls}" src="${esc(photo)}" alt="" loading="lazy" width="32" height="32">`
  : `<span class="ava-s ava-i ${cls}" aria-hidden="true">${initials(name)}</span>`);
const socialLinks = (links) => {
  const l = links || {};
  const out = SOCIALS.filter((s) => typeof l[s.k] === 'string' && /^https:\/\/(www\.)?(instagram\.com|facebook\.com|x\.com|linkedin\.com)\//.test(l[s.k]))
    .map((s) => `<a class="soc soc-${s.k}" href="${esc(l[s.k])}" target="_blank" rel="noopener noreferrer nofollow ugc" title="${s.name}" aria-label="${s.name}">${s.short}</a>`);
  return out.length ? `<span class="socs">${out.join('')}</span>` : '';
};

/** Gambar dipotong persegi di tengah lalu diperkecil ke 160 px JPEG (umumnya 6 sampai 20 KB). */
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) { reject(new Error('Pilih berkas gambar (JPG, PNG, atau WebP).')); return; }
    if (file.size > 15 * 1024 * 1024) { reject(new Error('Ukuran gambar terlalu besar (maksimal 15 MB).')); return; }
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('Gambar tidak bisa dibaca.'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const N = 160, side = Math.min(img.naturalWidth, img.naturalHeight);
        const cv = document.createElement('canvas'); cv.width = N; cv.height = N;
        const cx = cv.getContext('2d');
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, N, N);
        cx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, N, N);
        for (const q of [0.85, 0.72, 0.6, 0.45]) {
          const url = cv.toDataURL('image/jpeg', q);
          if (url.length * 0.75 < 45 * 1024) { resolve(url); return; }
        }
        reject(new Error('Gambar tidak bisa diperkecil.'));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

/** Gambar ulang setelah data datang tanpa menghapus tautan yang sedang diketik atau memindahkan kursor. */
function renderKeepLinks() {
  const el = document.activeElement;
  const k = el && el.dataset ? el.dataset.link : null;
  const sel = k ? [el.selectionStart, el.selectionEnd] : null;
  const ava = el && el.dataset ? el.dataset.avatar : undefined;
  C.linkDraft = readLinkDraft() || C.linkDraft;
  render();
  const input = k && app.querySelector(`[data-link="${k}"]`);
  if (input) { input.focus({ preventScroll: true }); input.setSelectionRange(...sel); }
  if (ava !== undefined) focusAvatar(ava);
}

/** Fokus kembali ke pilihan avatar setelah kartu digambar ulang, supaya bisa dilanjutkan dengan papan ketik. */
function focusAvatar(id) {
  const b = app.querySelector(`[data-avatar="${id}"]`);
  if (b) b.focus({ preventScroll: true });
}

/** Bawa pemain ke isian media sosial di kartu profil. */
function focusProfile() {
  const card = document.getElementById('profil-saya');
  if (!card) return;
  card.scrollIntoView({ block: 'center' });
  const input = card.querySelector('[data-link]');
  if (input) input.focus({ preventScroll: true });
}

/** Pilihan avatar bawaan, hanya untuk pemain yang fotonya belum tampil. Langsung tersimpan saat diketuk. */
function avatarPicker() {
  if (C.me.photo) return '';
  const cur = C.me.avatar || '';
  const opt = (id, name, inner) => `<button type="button" class="ava-opt" data-action="avatar-pick" data-avatar="${id}" aria-pressed="${cur === id}" aria-label="${esc(name)}" title="${esc(name)}">${inner}</button>`;
  return `<div class="ava-pick" role="group" aria-labelledby="ava-pick-t"><b id="ava-pick-t">${C.me.pendingPhoto ? 'Avatar selama foto ditinjau' : 'Belum punya foto? Pilih avatar'}</b>
      <p class="muted small">Avatar langsung tampil di Wall of Fame tanpa menunggu persetujuan, dan diganti otomatis oleh foto Anda setelah foto itu tampil.</p>
      <div class="ava-opts">${opt('', 'Inisial nama', `<span class="ava-i" aria-hidden="true">${initials(C.me.name)}</span>`)}${AVATARS.map((a) => opt(a.id, a.name, `<img src="${avatarUrl(a.id)}" alt="" width="56" height="56">`)).join('')}</div></div>`;
}

function profileCard() {
  if (C.state !== 'on' || !C.me) return '';
  const h = C.linkDraft || C.me.handles || {};
  const P = C.profMsg;
  return `<section class="card prof-card" id="profil-saya"><h3>Profil Wall of Fame saya</h3>
    <p class="muted small" style="margin-top:0">Foto dan tautan ini tampil di papan peringkat untuk semua pemain yang masuk. ${C.me.owner ? 'Sebagai pemilik, foto Anda langsung tampil.' : 'Foto baru ditinjau dulu oleh pengelola sebelum tampil.'} Kosongkan kolom untuk menghapus tautan.</p>
    ${C.me.pendingPhoto ? `<div class="mod-note pending" role="status"><b>⏳ Foto Anda sedang menunggu persetujuan.</b> Pengelola akan meninjaunya lebih dulu. Setelah disetujui, foto akan tampil di Wall of Fame. ${C.me.photo ? 'Sementara itu, foto lama Anda yang tetap tampil.' : `Sementara itu, papan peringkat menampilkan ${C.me.avatar ? 'avatar pilihan' : 'inisial nama'} Anda.`}</div>` : ''}
    ${!C.me.pendingPhoto && C.me.photoStatus === 'rejected' ? '<div class="mod-note rejected" role="status"><b>Foto terakhir Anda tidak disetujui.</b> Silakan unggah foto lain yang sopan dan menampilkan diri Anda.</div>' : ''}
    <div class="prof-row">
      <div class="prof-photo">${C.me.pendingPhoto
        ? `<span class="ava-wrap"><img class="ava-l is-pending" src="${esc(C.me.pendingPhoto)}" alt="Foto baru Anda, menunggu persetujuan" width="96" height="96"><span class="ava-badge" title="Menunggu persetujuan">⏳</span></span>`
        : C.me.photo ? `<img class="ava-l" src="${esc(C.me.photo)}" alt="Foto profil Anda" width="96" height="96">` : C.me.avatar ? `<img class="ava-l" src="${esc(avatarUrl(C.me.avatar))}" alt="Avatar Anda" width="96" height="96">` : `<span class="ava-l ava-i" aria-hidden="true">${initials(C.me.name)}</span>`}
        <label class="btn ghost small-btn">${C.me.photo || C.me.pendingPhoto ? 'Ganti foto' : 'Tambah foto'}<input type="file" accept="image/*" data-action="photo-file" class="sr-only"></label>
        ${C.me.photo || C.me.pendingPhoto ? '<button class="linkbtn" data-action="photo-del">Hapus foto</button>' : ''}
      </div>
      <div class="prof-links">${SOCIALS.map((x) => `<label class="prof-f"><span class="soc soc-${x.k}" aria-hidden="true">${x.short}</span><span class="sr-only">${x.name}</span><input type="text" data-link="${x.k}" value="${esc(h[x.k] || '')}" placeholder="${esc(x.ph)}" maxlength="200" autocomplete="off" spellcheck="false"></label>`).join('')}
        <div class="row"><button class="btn" data-action="links-save" ${C.profBusy ? 'disabled' : ''}>${C.profBusy ? 'Menyimpan…' : 'Simpan tautan'}</button>${P ? `<span class="small ${P.err ? 'neg' : 'pos'}" role="status">${esc(P.text)}</span>` : ''}</div>
      </div>
    </div>
    ${avatarPicker()}
  </section>`;
}

function moderationCard() {
  if (C.state !== 'on' || !C.me || !C.me.owner) return '';
  const q = C.modQueue;
  const list = !q ? '<p class="muted small">Memuat antrean…</p>' : !q.length ? '<p class="muted small">Tidak ada foto yang menunggu persetujuan.</p>'
    : `<div class="mod-grid">${q.map((x) => `<div class="mod-item"><img class="ava-l" src="${esc(x.url)}" alt="Foto dari ${esc(x.name)}" width="96" height="96" loading="lazy">
        <div class="small"><b>${esc(x.name)}</b><br><span class="muted">${esc(when(x.at))}${x.replaces ? ' · mengganti foto lama' : ''}</span></div>
        <div class="row"><button class="btn small-btn" data-action="mod-ok" data-pid="${esc(x.pid)}" ${C.modBusy ? 'disabled' : ''}>Setujui</button><button class="btn ghost small-btn" data-action="mod-no" data-pid="${esc(x.pid)}" ${C.modBusy ? 'disabled' : ''}>Tolak</button></div></div>`).join('')}</div>`;
  return `<section class="card mod-card"><h3>🛡 Moderasi foto${q && q.length ? ` (${q.length} menunggu)` : ''}</h3><p class="muted small" style="margin-top:0">Hanya terlihat oleh pemilik. Foto pemain baru tampil di Wall of Fame setelah Anda setujui. Pemain yang fotonya ditolak akan diberi tahu untuk mengunggah foto lain.</p>${list}</section>`;
}

async function loadModeration() {
  if (C.state !== 'on' || !C.me || !C.me.owner) return;
  try {
    const r = await cloud.api('/api/moderation');
    if (r.status === 200 && r.json) C.modQueue = r.json.queue || [];
  } catch (e) { /* coba lagi saat halaman dibuka ulang */ }
  if (S.screen === 'fame') renderKeepLinks();
}

async function moderatePhoto(pid, approve) {
  C.modBusy = true; render();
  try {
    const r = await cloud.api('/api/moderate', { pid, approve });
    if (r.status === 200 && r.json) C.modQueue = r.json.queue || [];
    else await loadModeration();
    if (approve) { C.fame = null; loadFame(); }
  } catch (e) { /* biarkan antrean apa adanya */ }
  C.modBusy = false;
  render();
}

/* ---------------- admin: hapus data peringkat pemain ---------------- */

const delBtn = (p, mini) => (p.ref ? `<button class="${mini ? 'linkbtn del-mini' : 'btn ghost small-btn del-btn'}" data-action="del-ask" data-ref="${esc(p.ref)}" data-name="${esc(p.name)}" title="Hapus data peringkat ${esc(p.name)}" aria-label="Hapus data peringkat ${esc(p.name)}">${mini ? '🗑' : '🗑 Hapus'}</button>` : '');

function delConfirm() {
  const d = C.delAsk;
  if (d) {
    return `<section class="card del-confirm" role="alertdialog" aria-labelledby="del-t"><h3 id="del-t">Hapus data peringkat ${esc(d.name)}?</h3>
      <p class="small" style="margin-top:0">Semua skor, level yang sudah dibuka, pencapaian, permainan tersimpan, serta foto dan tautan profil pemain ini akan dihapus permanen dan tidak bisa dikembalikan. Akunnya tetap ada, jadi pemain bisa bermain lagi dari Level 1.</p>
      ${C.delMsg && C.delMsg.err ? `<p class="small neg">${esc(C.delMsg.text)}</p>` : ''}
      <div class="row"><button class="btn danger" data-action="del-yes" ${C.delBusy ? 'disabled' : ''}>${C.delBusy ? 'Menghapus…' : 'Ya, hapus permanen'}</button><button class="btn ghost" data-action="del-no" ${C.delBusy ? 'disabled' : ''}>Batal</button></div></section>`;
  }
  return C.delMsg && !C.delMsg.err ? `<div class="card mod-note pending small" role="status">${esc(C.delMsg.text)}</div>` : '';
}

async function deletePlayer() {
  const d = C.delAsk;
  if (!d) return;
  C.delBusy = true; C.delMsg = null; render();
  try {
    const r = await cloud.api('/api/player-delete', { ref: d.ref });
    if (r.status === 200) {
      C.delAsk = null;
      C.delMsg = { text: `Data peringkat ${d.name} sudah dihapus.` };
      C.fame = null; loadFame(); loadModeration();
    } else C.delMsg = { err: true, text: (r.json && r.json.error) || 'Data tidak bisa dihapus. Coba lagi.' };
  } catch (e) { C.delMsg = { err: true, text: 'Tidak bisa terhubung ke server. Coba lagi.' }; }
  C.delBusy = false;
  render();
}

function readLinkDraft() {
  const d = {};
  app.querySelectorAll('[data-link]').forEach((el) => { d[el.dataset.link] = el.value; });
  return Object.keys(d).length ? d : null;
}

async function saveProfile(body, okText) {
  C.profBusy = true; C.profMsg = null; render();
  try {
    const r = await cloud.api('/api/profile', body);
    if (r.status === 200 && r.json) {
      Object.assign(C.me, { photo: r.json.photo, avatar: r.json.avatar, links: r.json.links, handles: r.json.handles, showInFame: r.json.showInFame, photoStatus: r.json.photoStatus, pendingPhoto: r.json.pendingPhoto });
      if ('links' in body) C.linkDraft = null;
      C.profMsg = { text: okText };
      C.fame = null; loadFame();
    } else C.profMsg = { err: true, text: (r.json && r.json.error) || 'Profil tidak bisa disimpan. Coba lagi.' };
  } catch (e) { C.profMsg = { err: true, text: 'Tidak bisa terhubung ke server. Coba lagi.' }; }
  C.profBusy = false;
  render();
}

/** Level untuk tombol ajakan di papan kosong: level yang sedang dipilih bila terbuka, kalau tidak Level 1 jalur pertama. */
const fameStartScn = () => (S.scn && SCENARIOS[S.scn] && unlocked(S.scn) ? S.scn : PATHS[0].scns[0]);

/** Papan peringkat yang belum berisi pemain: ajakan bermain, tanpa data contoh. */
function fameEmpty(role) {
  return `<div class="fame-empty"><span class="fame-empty-ic" aria-hidden="true">🏆</span><div><b>Belum ada ${role ? `${esc(ROLES[role].short)} yang` : 'yang'} tercatat di papan peringkat.</b>
    <p class="muted small">Jadilah yang pertama! Selesaikan satu level dengan skor minimal ${PASS_SCORE}, dan nama Anda tampil di sini.</p>
    <button class="btn" data-action="fame-play" data-scn="${fameStartScn()}">Mulai bermain →</button></div></div>`;
}

/** Baris juara level yang masih kosong: ajak bermain level itu, atau tunjukkan syarat bukanya. */
function fameLevelEmpty(k) {
  if (!unlocked(k)) return `<span class="muted small">Belum ada yang tercatat. 🔒 ${esc(lockMsg(k))}.</span>`;
  return `<span class="fame-lv-empty"><span class="muted small">Belum ada yang tercatat. Jadilah yang pertama!</span> <button class="linkbtn" data-action="fame-play" data-scn="${k}">Main level ini →</button></span>`;
}

/** Filter peran di Wall of Fame: 'all' (gabungan) atau id peran. */
let fameRole = 'all';

/** Gelar juara tiap peran: peringkat 1 di papan peran itu, asalkan sudah lulus minimal satu level. */
function fameTitles(F) {
  return `<section class="card" id="juara-peran"><h3>Juara per peran</h3><div class="fame-titles">${Object.values(ROLES).map((r) => {
    const w = F.byRole[r.id].players[0];
    const won = w && w.passed > 0;
    return `<div class="fame-title ${won && w.me ? 'me' : ''}"><div class="fame-title-n">👑 ${esc(r.short)} Terbaik</div>${won
      ? `<span class="fame-who">${avatarHtml(w.photo, w.name)}<span><b>${esc(w.name)}</b>${w.me ? ' <span class="pill">Anda</span>' : ''}<br><span class="muted small">${w.passed} level lulus · ${fmt(w.points)} poin</span></span></span>`
      : '<span class="muted small">Belum ada juara. Gelar ini bisa jadi milik Anda.</span>'}</div>`;
  }).join('')}</div></section>`;
}

const fameFilter = () => `<div class="tabs fame-filter" role="group" aria-label="Saring menurut peran">${[{ id: 'all', short: 'Semua peran' }, ...Object.values(ROLES)].map((r) => `<button class="tab ${fameRole === r.id ? 'on' : ''}" data-action="fame-role" data-role="${r.id}" aria-pressed="${fameRole === r.id}">${esc(r.short)}</button>`).join('')}</div>`;

function viewFame() {
  const lv = levels();
  const mine = new Set(myAch());
  const F = C.fame;
  const roleName = (r) => (ROLES[r] || {}).short || r;
  let board;
  if (C.state !== 'on' && !isGuest()) board = '<section class="card"><h3>Papan peringkat</h3><p class="muted small">Wall of Fame membutuhkan penyimpanan akun (database aplikasi). Saat ini progres hanya tersimpan di perangkat ini, jadi papan peringkat bersama belum bisa ditampilkan.</p></section>';
  else if (!F) board = `<section class="card"><h3>Papan peringkat</h3><p class="muted small">${C.fameState === 'error' ? 'Wall of Fame tidak bisa dimuat. Coba lagi nanti.' : 'Memuat Wall of Fame…'}</p></section>`;
  else {
    const role = F.byRole && ROLES[fameRole] ? fameRole : null;
    const B = role ? F.byRole[role] : F;
    const players = B.players.length ? `<div class="fame-scroll"><table class="fame-table"><thead><tr><th>#</th><th>Pemain</th><th class="num">Level lulus</th><th class="num">Total poin</th><th class="num" title="Bonus kecepatan dari semua level. Tidak menambah skor">⚡ Bonus</th>${role ? '' : '<th class="num">Lencana</th>'}${F.admin ? '<th class="num">Admin</th>' : ''}</tr></thead><tbody>
      ${B.players.map((p) => `<tr class="${p.me ? 'me' : ''}"><td>${p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : p.rank}</td><td><span class="fame-who">${avatarHtml(p.photo, p.name)}<span>${esc(p.name)}${p.me ? ' <span class="pill">Anda</span>' : ''}</span>${(p.titles || []).map((t) => `<span class="pill amber">👑 ${esc(roleName(t))} Terbaik</span>`).join('')}${socialLinks(p.links)}</span></td><td class="num">${p.passed}</td><td class="num">${fmt(p.points)}</td><td class="num">${p.bonus ? `+${p.bonus}` : ''}</td>${role ? '' : `<td class="num">${p.badges}</td>`}${F.admin ? `<td class="num">${delBtn(p)}</td>` : ''}</tr>`).join('')}
    </tbody></table></div>` : fameEmpty(role);
    const champs = PATHS.filter((p) => !role || p.scns.some((k) => playableAs(k, role))).map((p) => `<div class="fame-path"><h4>${esc(p.name)}</h4>${p.scns.map((k, i) => { const list = B.levels[k] || []; return `<div class="fame-lv"><span class="fame-lvn">Level ${i + 1} · ${esc(SCENARIOS[k].scenario.short)}</span>${list.length ? list.map((x, j) => `<span class="fame-champ ${x.me ? 'me' : ''}">${['🥇', '🥈', '🥉'][j]} ${avatarHtml(x.photo, x.name, 'xs')} ${esc(x.name)} <b>${x.best}</b>${champTime(x.ms)}${role ? '' : ` <span class="muted small">${esc(roleName(x.role))}</span>`}${F.admin ? delBtn(x, true) : ''}</span>`).join('') : fameLevelEmpty(k)}${fastLine(B.fast && B.fast[k])}</div>`; }).join('')}</div>`).join('');
    const recent = F.recent.length ? `<ul class="log">${F.recent.map((r) => { const a = achievementById(r.id); return a ? `<li><span class="wk">${a.icon}</span><b>${esc(r.name)}</b> meraih <b>${esc(a.name)}</b> <span class="muted small">${esc(when(r.at))}</span></li>` : ''; }).join('')}</ul>` : '<p class="muted small">Belum ada pencapaian yang tercatat. Lencana pertama bisa jadi milik Anda.</p>';
    board = `${delConfirm()}${F.byRole ? fameTitles(F) : ''}<section class="card"><h3>Papan peringkat pemain${role ? `: ${esc(roleName(role))}` : ''}</h3>${F.byRole ? fameFilter() : ''}<p class="muted small" style="margin-top:0">Diurutkan menurut jumlah level lulus (skor minimal ${PASS_SCORE}), lalu total skor terbaik di semua level${role ? ' saat bermain sebagai peran ini' : ''}. Bila sama, bonus kecepatan ⚡ yang menentukan. Di tiap level, skor yang sama diurutkan menurut waktu bermain.</p>${players}</section>
      <div class="grid2"><section class="card"><h3>Juara per level${role ? `: ${esc(roleName(role))}` : ''}</h3>${champs}</section><section class="card"><h3>Pencapaian terbaru</h3>${recent}</section></div>`;
  }
  const show = !C.me || C.me.showInFame;
  const guestCta = isGuest() ? `<section class="card row guest-cta"><div style="flex:1 1 320px"><b>Mau namamu ada di sini?</b><div class="muted small">Mainkan Level 1 tanpa login, raih skor minimal ${PASS_SCORE}, lalu masuk dengan Google untuk menyimpan skor ke Wall of Fame. Pengunjung tanpa login hanya melihat nama tampilan dan skor, tanpa foto dan tautan media sosial.</div></div>${loginBtn()}</section>` : '';
  return `<div class="stack">
    <section class="card row fame-head"><div><div class="kicker">OCTONAUT PROJECT SIM</div><h1 style="margin:2px 0">🏆 Wall of Fame</h1><p class="muted" style="margin:0">Pemain terbaik, juara tiap level, dan pencapaian terbaru. Yang tampil hanya nama depan dan inisial, ditambah foto atau avatar dan tautan media sosial bila Anda mengisinya (foto, avatar, dan tautan hanya terlihat oleh pemain yang masuk). Email tidak pernah ditampilkan. Papan ini juga bisa dibuka tanpa login di <a href="/wall-of-fame">projectsim.octonaut.id/wall-of-fame</a>.</p></div><span class="spacer"></span><button class="btn ghost" data-action="home">Kembali ke menu</button></section>
    ${C.state === 'on' ? `<label class="toggle fame-opt"><input type="checkbox" data-action="show-fame" ${show ? 'checked' : ''}><span><b>Tampilkan saya di Wall of Fame</b><br><span class="small muted">${show ? `Tampil sebagai "${esc((C.me && C.me.name) || 'Anda')}".` : 'Anda disembunyikan dari papan peringkat publik. Progres tetap tersimpan.'}</span></span></label>` : ''}
    ${guestCta}
    ${moderationCard()}
    ${profileCard()}
    ${board}
    <section class="card"><h3>Pencapaian saya (${mine.size} dari ${ACHIEVEMENTS.length})</h3>
      <div class="ach-grid">${ACHIEVEMENTS.map((a) => `<div class="ach ${mine.has(a.id) ? 'on' : ''}" title="${esc(a.desc)}"><span class="ach-ic">${mine.has(a.id) ? a.icon : '🔒'}</span><span><b>${esc(a.name)}</b><br><span class="small muted">${esc(a.desc)}</span></span></div>`).join('')}</div>
    </section>
    <section class="card"><h3>Skor terbaik saya per level</h3>
      ${PATHS.map((p) => `<div class="fame-path"><h4>${esc(p.name)}</h4>${p.scns.map((k, i) => { const l = lv[k]; return `<div class="costline"><span>Level ${i + 1} · ${esc(SCENARIOS[k].scenario.short)}</span><span>${!unlocked(k) ? '🔒 terkunci' : l && l.best >= 0 ? `${isPassed(k, lv) ? '✓' : '✗'} ${l.best} (${esc(l.grade || '-')})${l.fast ? ` · ⏱ ${fmtClock(l.fast)}` : ''}${l.bonus ? ` · ⚡ +${l.bonus}` : ''}${l.attempts ? ` · ${l.attempts} percobaan` : ''}` : 'belum dimainkan'}</span></div>`; }).join('')}</div>`).join('')}
    </section>
  </div>`;
}

/* ---------------- perencanaan ---------------- */

const BASE_TABS = { jadwal: 'Jadwal', material: 'Material', risiko: 'Risk register', kontingensi: 'Kontingensi', bim: 'BIM' };
/** Modul perencanaan level aktif: level erection menambah modul Rencana Angkat. */
const tabs = () => (LIFT ? { angkat: 'Rencana Angkat', ...BASE_TABS } : BASE_TABS);

/** Gambar desain skematik: kondisi awal dan rencana hasil akhir. Klik untuk membuka ukuran penuh. */
function designPair(key) {
  const t = SCENARIOS[key] && SCENARIOS[key].tower;
  if (t) return `<div class="design">${towerSvg(t, false)}${towerSvg(t, true)}</div>`;
  const br = SCENARIOS[key] && SCENARIOS[key].bridge;
  if (br) return `<div class="design">${bridgeSvg(br, false)}${bridgeSvg(br, true)}</div>`;
  const sg = SCENARIOS[key] && SCENARIOS[key].siteGame;
  if (sg) return sitePair(SCENARIOS[key]);
  const er = SCENARIOS[key] && SCENARIOS[key].erection;
  if (er) return `<div class="design">${erectionSvg(er, false)}${erectionSvg(er, true)}</div>`;
  const dm = SCENARIOS[key] && SCENARIOS[key].dam;
  if (dm) return `<div class="design">${damSvg(dm, false)}${damSvg(dm, true)}</div>`;
  const fig = (k, cap) => `<figure><a href="assets/design-${key}-${k}.svg" target="_blank" rel="noopener" title="Buka ukuran penuh"><img src="assets/design-${key}-${k}.svg" alt="${cap}: ${esc(SCENARIO.title)}" loading="lazy"></a><figcaption>${cap}</figcaption></figure>`;
  return `<div class="design">${fig('awal', 'Kondisi awal')}${fig('akhir', 'Rencana hasil akhir')}</div>`;
}

function viewPlan() {
  if (!tabs()[S.tab]) S.tab = LIFT ? 'angkat' : 'jadwal';
  const role = ROLES[S.role];
  const plan = effectivePlan(S.role, S.plan);
  const sum = planSummary(plan);
  const can = (m) => role.plans.includes(m) || m === 'risiko';
  const lockNote = (m) => (can(m) ? '' : `<div class="locked">Modul ini diatur oleh Project Manager (NPC) dengan nilai bawaan. Peran Anda tidak mengubahnya.</div>`);
  const dis = (m) => (can(m) ? '' : 'disabled');
  let body = '';
  if (S.tab === 'jadwal') {
    body = `${lockNote('jadwal')}
      <p class="muted small">Atur jumlah regu tiap paket pekerjaan. Regu tambahan mempercepat 25 persen tetapi biaya naik 8 persen. Batang merah = jalur kritis.</p>
      <table><thead><tr><th>Paket pekerjaan</th><th>Mode</th><th class="num">Durasi</th><th class="num">Biaya (Rp jt)</th><th class="num">Float</th></tr></thead><tbody>
      ${sum.sched.map((a) => `<tr><td>${esc(a.name)}</td><td><select data-action="mode" data-id="${a.id}" ${dis('jadwal')}>${Object.entries(MODES).map(([k, m]) => `<option value="${k}" ${plan.modes[a.id] === k ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></td><td class="num">${a.dur} mgg</td><td class="num">${fmt(a.cost)}</td><td class="num">${a.float}</td></tr>`).join('')}
      </tbody></table>
      <div class="chart" style="margin-top:14px">${gantt(sum.sched, null, SCENARIO.deadline)}</div>`;
  } else if (S.tab === 'material') {
    body = `${lockNote('material')}
      <p class="muted small">Stok pengaman menahan pekerjaan tetap jalan saat pasokan terganggu, tetapi menambah biaya simpan dan modal yang tertahan.</p>
      <table><thead><tr><th>Material</th><th>Stok pengaman</th></tr></thead><tbody>
      ${MATERIALS.map((m) => `<tr><td>${esc(m.name)}<div class="muted small">Dipakai: ${m.usedBy.join(', ')}</div></td><td><div class="levels">${Object.entries(m.levels).map(([k, l]) => `<label class="${plan.buffers[m.id] === k ? 'on' : ''}"><input type="radio" name="buf-${m.id}" data-action="buffer" data-id="${m.id}" value="${k}" ${plan.buffers[m.id] === k ? 'checked' : ''} ${dis('material')}>${k} · Rp${l.cost} jt · ${l.cover} mgg</label>`).join('')}</div></td></tr>`).join('')}
      </tbody></table>`;
  } else if (S.tab === 'risiko') {
    body = `<p class="muted small">Pilih maksimal ${MAX_RISKS} risiko yang paling mungkin terjadi di proyek ini. Risiko yang direncanakan membuka opsi tindakan yang lebih murah saat kejadian muncul.</p>
      ${RISKS.map((r) => { const on = plan.risks.includes(r.id); const full = !on && plan.risks.length >= MAX_RISKS; return `<label class="risk ${on ? 'on' : ''}"><input type="checkbox" data-action="risk" data-id="${r.id}" ${on ? 'checked' : ''} ${full ? 'disabled' : ''}><span><b>${esc(r.name)}</b><br><span class="muted small">Respons: ${esc(r.response)}</span></span></label>`; }).join('')}
      <p class="small muted">${plan.risks.length} dari ${MAX_RISKS} dipilih.</p>`;
  } else if (S.tab === 'angkat' && LIFT) {
    body = `${lockNote('angkat')}${liftTab(plan, sum, dis('angkat'))}`;
  } else if (S.tab === 'bim') {
    const lv = plan.bim || 'tanpa';
    const direct = buildSchedule({ ...plan, bim: 'tanpa' }).reduce((t, x) => t + x.cost, 0);
    body = `${lockNote('bim')}
      <p class="muted small">BIM (Building Information Modeling) menyatukan model struktur, arsitektur, MEP, dan utilitas. Clash desain yang tidak terdeteksi baru ketahuan di lapangan, lalu harus dibongkar-pasang (rework).</p>
      ${Object.entries(BIM_LEVELS).map(([k, l]) => `<label class="risk ${lv === k ? 'on' : ''}"><input type="radio" name="bim" data-action="bim" value="${k}" ${lv === k ? 'checked' : ''} ${dis('bim')}><span><b>${esc(l.label)}</b> <span class="small">· Rp${fmt(Math.round(direct * l.costPct / 100))} jt</span><br><span class="muted small">${esc(l.desc)}</span></span></label>`).join('')}
      <div class="bim-box">${lv === 'tanpa'
        ? `<b>Clash desain: belum diketahui</b><div class="small muted">Tanpa koordinasi model, clash baru ketahuan saat pekerjaan berjalan.</div>`
        : `<b>Hasil clash detection: ${CLASHES.length} clash ditemukan</b>${CLASHES.map((c) => `<div class="small">⚠ ${esc(c.name)} <span class="muted">(${esc((SCENARIO && ACT_NAME()[c.act]) || c.act)})</span></div>`).join('')}<div class="small muted" style="margin-top:4px">Clash ini masuk look-ahead sebagai hambatan yang bisa dibereskan di model sebelum pekerjaannya dimulai.</div>`}</div>`;
  } else {
    body = `${lockNote('kontingensi')}
      <p class="muted small">Kontingensi adalah cadangan biaya untuk risiko yang terjadi. Terlalu kecil membuat proyek rugi saat ada masalah, terlalu besar membuat penawaran tidak kompetitif.</p>
      <div class="row"><input type="range" min="0" max="10" step="1" value="${plan.contingencyPct}" data-action="cont" ${dis('kontingensi')} aria-label="Persentase kontingensi"><b>${plan.contingencyPct}%</b> <span class="muted">= Rp${fmt(sum.contingency)} jt</span></div>`;
  }
  const used = sum.total / SCENARIO.contract;
  const TABS = tabs();
  const mods = Object.keys(TABS).filter(can);
  const seen = S.visited || [];
  const banner = `<section class="plan-remind" role="note">
      <div class="pr-ic" aria-hidden="true">!</div>
      <div><b>Buat planning dulu sebelum mulai</b>: waktu (jadwal), material, dan sumber daya (regu kerja, risiko, kontingensi).
      <div class="small">Buka setiap modul di bawah, sesuaikan, lalu cek nilai kesiapan di kanan sebelum menekan Mulai proyek.</div>
      <div class="pr-steps">${mods.map((k) => `<button class="pr-step ${seen.includes(k) ? 'ok' : ''}" data-action="tab" data-tab="${k}">${seen.includes(k) ? '✓' : '○'} ${TABS[k]}</button>`).join('')}</div></div>
    </section>`;
  let modal = '';
  if (S.confirm) {
    const unseen = mods.filter((k) => !seen.includes(k));
    const issues = [...unseen.map((k) => `Modul ${TABS[k]} belum Anda buka.`), ...sum.checks.filter((c) => !c.ok).map((c) => c.text)];
    modal = `<div class="modal-bg"><div class="modal card" role="dialog" aria-modal="true" aria-labelledby="cf-title">
      <h2 id="cf-title">Apakah Anda yakin dengan planning Anda?</h2>
      <p class="muted small">Setelah proyek dimulai, rencana tidak bisa diubah lagi. Keputusan selanjutnya diambil saat kejadian muncul di lapangan.</p>
      <div class="costline"><span>Waktu</span><span>selesai minggu ${sum.finish} dari batas ${SCENARIO.deadline}</span></div>
      <div class="costline"><span>Biaya</span><span>Rp${fmt(sum.total)} jt dari kontrak Rp${fmt(SCENARIO.contract)} jt</span></div>
      <div class="costline"><span>Material</span><span>stok pengaman Rp${fmt(sum.buffer)} jt</span></div>
      <div class="costline"><span>BIM</span><span>${esc(BIM_LEVELS[plan.bim || 'tanpa'].label.split(':')[0])}</span></div>
      ${sum.lift ? `<div class="costline"><span>Rencana angkat</span><span>${esc(liftLine(sum.lift))}</span></div>` : ''}
      <div class="costline"><span>Risiko dan kontingensi</span><span>${plan.risks.length} risiko · ${plan.contingencyPct}%</span></div>
      <div class="costline total"><span>Nilai kesiapan</span><span>${sum.readiness}</span></div>
      ${issues.length ? `<div class="cf-warn"><b>Perlu dicek:</b><ul>${issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : '<div class="cf-ok">Semua pemeriksaan rencana terpenuhi.</div>'}
      <div class="row" style="margin-top:14px;justify-content:flex-end;gap:10px">
        <button class="btn ghost" data-action="start-cancel">Periksa lagi</button>
        <button class="btn" data-action="start-go" autofocus>Ya, mulai proyek</button>
      </div>
    </div></div>`;
  }
  return `${banner}<details class="card design-card" open><summary><b>Gambar desain</b> <span class="muted small">kondisi awal lahan dan rencana hasil akhir ${esc(SCENARIO.title)}</span></summary>${designPair(SCENARIO.key)}</details><div class="grid2">
    <section class="card">
      <h2>Fase perencanaan</h2>
      <div class="tabs">${Object.entries(TABS).map(([k, t]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-action="tab" data-tab="${k}">${t}${can(k) ? '' : ' (NPC)'}</button>`).join('')}</div>
      ${body}
    </section>
    <aside class="stack">
      <section class="card">
        <h3>Ringkasan rencana</h3>
        <div class="costline"><span>Biaya langsung</span><span>Rp${fmt(sum.direct)} jt</span></div>
        <div class="costline"><span>Stok pengaman</span><span>Rp${fmt(sum.buffer)} jt</span></div>
        <div class="costline"><span>Kontingensi</span><span>Rp${fmt(sum.contingency)} jt</span></div>
        <div class="costline"><span>BIM</span><span>Rp${fmt(sum.bim)} jt</span></div>
        <div class="costline total"><span>Total rencana</span><span>Rp${fmt(sum.total)} jt</span></div>
        <div class="costline muted"><span>Nilai kontrak</span><span>Rp${fmt(SCENARIO.contract)} jt</span></div>
        <div class="bar" title="Pemakaian nilai kontrak"><i style="width:${Math.min(100, used * 100)}%;background:${used > 1 ? 'var(--red)' : 'var(--blue)'}"></i></div>
      </section>
      <section class="card">
        <h3>Nilai kesiapan ${sum.readiness}</h3>
        ${sum.checks.map((c) => `<div class="check"><span class="ic ${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '!'}</span><span>${esc(c.text)}</span></div>`).join('')}
        <div class="row" style="margin-top:12px"><button class="btn big" data-action="start" ${sum.valid ? '' : 'disabled'}>Mulai proyek</button></div>
        ${sum.valid ? '' : '<p class="small" style="color:var(--red)">Kurangi biaya agar rencana tidak melebihi kontrak.</p>'}
      </section>
    </div>
  </div>${modal}`;
}

/* ---------------- permainan ---------------- */

function kpi(k, v, cls, s) {
  return `<div class="kpi"><div class="k">${k}</div><div class="v ${cls || ''}">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
}
const tone = (v, good, warn) => (v >= good ? 'good' : v >= warn ? 'warn' : 'bad');

function viewPlay() {
  const g = S.game;
  const ind = indicators(g);
  const ev = g.currentEvent ? eventById(g.currentEvent) : null;
  const next = g.week + 1;
  let right;
  if (ev) {
    right = `<section class="event">
      <div class="from">Minggu ${next} · dari ${esc(ev.from)}</div>
      <h3>${esc(ev.title)}</h3>
      <p>${esc(ev.text(g))}</p>
      <div class="small muted">Pilih tindakan:</div>
      ${ev.options.map((o, i) => { const st = optionStatus(g, o); return `<button class="opt${st.ok ? '' : ' off'}" data-action="opt" data-i="${i}" ${st.ok ? '' : 'aria-disabled="true"'}>${esc(o.label)}${st.ok ? '' : `<span class="why">${esc(st.reason)}</span>`}</button>`; }).join('')}
    </section>`;
  } else {
    right = `<section class="stack">
      ${S.fb ? `<div class="feedback"><b>${esc(S.fb.choice)}</b><br>${esc(S.fb.feedback)}<div class="small muted" style="margin-top:6px">Dampak: ${esc(S.fb.impact)}</div>${S.fb.locked.length ? `<div class="small" style="margin-top:6px">Opsi yang terkunci: ${S.fb.locked.map(esc).join('; ')}. Rencanakan risikonya di permainan berikutnya.</div>` : ''}<div class="small" style="margin-top:6px">Materi: <a href="${MATERI[S.fb.materi].url}" target="_blank" rel="noopener">${esc(MATERI[S.fb.materi].name)}</a></div></div>` : `<div class="quiet">Tidak ada kejadian khusus minggu ${next}. Pantau indikator lalu jalankan minggu.</div>`}
      ${leanPanel(g)}
      <div class="runrow">
        <label class="toggle ot-mini" title="Progres +25 persen, biaya pekerjaan +15 persen, kelelahan bertambah"><input type="checkbox" data-action="ot" ${g.overtime ? 'checked' : ''}><span><b>Lembur</b><br><span class="small muted">progres +25%, biaya +15%</span></span></label>
        <button class="btn big" data-action="run">Jalankan minggu ${next}</button>
      </div>
      ${g.deadline > 30 ? `<button class="btn ghost ffwd" data-action="ffwd" title="Menjalankan minggu demi minggu dengan rencana kerja otomatis (semua pekerjaan yang siap) sampai ada kejadian, maksimal 6 minggu">⏩ Jalankan sampai kejadian berikutnya</button>` : ''}
    </section>`;
  }
  const fat = g.fatigue;
  return `<div class="stack play">
      <div class="kpis">
        ${kpi('Progres', pct(ind.progress), '', `rencana ${pct(ind.pv / g.bac)}`)}
        ${kpi('SPI', num2(ind.spi), tone(ind.spi, 0.98, 0.9), ind.spi >= 1 ? 'sesuai jadwal' : 'terlambat')}
        ${kpi('CPI', num2(ind.cpi), tone(ind.cpi, 0.98, 0.92), ind.cpi >= 1 ? 'hemat' : 'boros')}
        ${kpi('EAC', `${(ind.eac / 1000).toFixed(1).replace('.', ',')} M`, ind.eac + g.bufferCost + (g.bimCost || 0) <= g.contract ? 'good' : 'bad', `kontrak ${(g.contract / 1000).toFixed(1).replace('.', ',')} M`)}
        ${kpi('Mutu', Math.round(g.quality), tone(g.quality, 80, 65))}
        ${kpi('K3', g.incidents ? `${g.incidents} insiden` : 'Aman', g.incidents ? 'bad' : 'good', `kelelahan ${fat}`)}
        ${kpi('Owner', Math.round(g.owner), tone(g.owner, 70, 55))}
        ${kpi('Moral tim', Math.round(g.morale), tone(g.morale, 65, 50))}
        ${g.constraints ? (() => { const p = ppc(g); const last = g.ppcHist[g.ppcHist.length - 1]; return kpi('PPC', p === null ? '–' : pct(p), p === null ? '' : tone(p, 0.8, 0.65), last ? `M${last.week}: ${last.done}/${last.committed}` : 'belum ada'); })() : ''}
      </div>
      <div class="vis3">
        <section class="card vis-3d"><h3>Model 3D proyek</h3><div id="v3d-slot"></div></section>
        <section class="card chart"><h3>Kurva S (Rp jt)</h3>${sCurve(g, true)}</section>
        <div class="stack act-col">${right}</div>
      </div>
    <div class="grid2 actrow">
      <section class="card chart"><h3>Jadwal dan progres</h3>${gantt(g.acts, g.week, g.deadline)}</section>
      <section class="card"><h3>Catatan keputusan</h3>${g.log.length ? `<ul class="log">${[...g.log].reverse().map((l) => `<li><span class="wk">M${l.week}</span>${esc(l.title)}<div class="muted small">${esc(l.choice)}</div></li>`).join('')}</ul>` : '<p class="muted small">Belum ada keputusan.</p>'}</section>
    </div>
  </div>${gameMenu()}`;
}

/** Jendela konfirmasi untuk mengulang atau menghentikan permainan yang sedang berjalan. */
function gameMenu() {
  if (!S.menu) return '';
  const g = S.game;
  const body = S.menu === 'restart'
    ? `<h2 id="gm-title">Ulangi permainan?</h2>
      <p class="muted small">Progres minggu ${g.week} akan dibuang. Pilih cara mengulang:</p>
      <button class="opt" data-action="gm-same"><b>Mulai ulang dengan rencana yang sama</b><span class="why muted">Langsung kembali ke minggu 0 dengan jadwal, material, risiko, kontingensi, dan BIM yang sama.</span></button>
      <button class="opt" data-action="gm-plan"><b>Kembali ke fase perencanaan</b><span class="why muted">Ubah rencana dulu, lalu mulai lagi. Rencana terakhir Anda tetap tersimpan.</span></button>`
    : `<h2 id="gm-title">Hentikan permainan?</h2>
      <p class="muted small">Permainan di minggu ${g.week} akan dihentikan dan tidak disimpan. Skornya tidak dicatat sebagai skor terbaik.</p>
      <div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn danger" data-action="gm-stop">Ya, hentikan dan kembali ke menu</button></div>`;
  return `<div class="modal-bg"><div class="modal card" role="dialog" aria-modal="true" aria-labelledby="gm-title">
    ${body}
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-action="gm-cancel">Batal, lanjutkan bermain</button></div>
  </div></div>`;
}

/* ---------------- lean: Last Planner ---------------- */

function leanPanel(g) {
  if (!g.constraints) return '';
  const la = lookahead(g);
  const cap = mrCapacity(g);
  const left = cap - g.mrUsed;
  const work = workable(g);
  const commit = new Set(g.commit || work.map((a) => a.id));
  const last = g.ppcHist[g.ppcHist.length - 1];
  const lastBox = last && last.week === g.week ? `<div class="lp-last ${last.done === last.committed ? 'ok' : ''}"><b>Hasil komitmen minggu ${last.week}: ${last.done} dari ${last.committed} tuntas</b>${last.fails.map((f) => `<div class="small">✗ ${esc(nameOf(g, f.act))}: ${esc(f.reason)} (${esc(f.detail)})</div>`).join('')}</div>` : '';
  const rows = la.map((l) => l.constraints.every((c) => c.cleared) ? `<div class="lp-act lp-ready"><span><b>${esc(l.act.name)}</b> <span class="muted small">${l.act.progress > 0 ? 'berjalan' : `mulai ±M${l.start}`}</span></span><span class="lp-s ${l.constraints.some((c) => c.how === 'mendadak' || c.how === 'rework') ? 'late' : ''}">✓ siap</span></div>` : `<div class="lp-act"><div class="lp-h"><b>${esc(l.act.name)}</b><span class="muted small">${l.act.progress > 0 ? 'sedang berjalan' : `mulai ±M${l.start}`}</span></div>
      ${l.constraints.map((c) => `<div class="lp-c ${c.cleared ? 'done' : ''}"><span class="lp-t">${esc(CONSTRAINT_TYPES[c.type])}</span><span class="lp-n">${esc(c.name)}</span>${c.cleared ? `<span class="lp-s ${c.how === 'mendadak' || c.how === 'rework' ? 'late' : ''}">${c.how === 'mendadak' ? 'dikejar mendadak' : c.how === 'rework' ? 'rework di lapangan' : c.how === 'model BIM' ? '✓ beres di model' : '✓ beres'}</span>` : `<button class="lp-b" data-action="mr" data-id="${c.id}" ${left > 0 ? '' : 'aria-disabled="true"'}>Bereskan</button>`}</div>`).join('')}
    </div>`).join('');
  return `<section class="lp card">
    <h3>Last Planner <span class="muted small">lean construction</span></h3>
    ${bimLine(g)}
    ${lastBox}
    <div class="lp-sec"><b>1. Look-ahead ${lookWeeks(g)} minggu</b> <span class="small muted">· bereskan hambatan sebelum pekerjaan dimulai · kapasitas minggu ini ${left} dari ${cap}</span></div>
    ${rows || '<p class="small muted">Tidak ada pekerjaan baru dalam ${lookWeeks(g)} minggu ke depan.</p>'}
    <div class="lp-sec"><b>2. Rencana kerja minggu ${g.week + 1}</b> <span class="small muted">· janjikan hanya pekerjaan yang siap</span></div>
    ${work.map((a) => { const oc = openConstraints(g, a.id); return `<label class="lp-w"><input type="checkbox" data-action="commit" data-id="${a.id}" ${commit.has(a.id) ? 'checked' : ''}><span>${esc(a.name)}</span><span class="lp-s ${oc.length ? 'late' : 'ok'}">${oc.length ? `${oc.length} hambatan terbuka` : 'siap'}</span></label>`; }).join('')}
    <details class="lp-help"><summary class="small">Cara kerja Last Planner</summary><p class="small muted" style="margin:4px 0 0">Hambatan terbuka menurunkan produktivitas ${Math.round((1 - LEAN.blockedF) * 100)}% dan dikejar mendadak (Rp${LEAN.reactiveCost} jt). Pekerjaan yang tidak masuk rencana mingguan berjalan ${Math.round(LEAN.unplannedF * 100)}%. PPC = komitmen tuntas ÷ komitmen, target minimal 80%.</p></details>
  </section>`;
}
function bimLine(g) {
  const cl = clashList(g);
  const lv = BIM_LEVELS[g.plan.bim || 'tanpa'];
  if (g.plan.bim === 'tanpa' || !g.plan.bim) return `<div class="bim-line off">BIM: tidak dipakai${cl.length ? ` · ${cl.length} clash ketahuan di lapangan` : ' · clash desain belum diketahui'}</div>`;
  return `<div class="bim-line">${esc(lv.label.split(':')[0])} · clash ${cl.filter((c) => c.cleared).length} dari ${cl.length} beres di model</div>`;
}
const ACT_NAME = () => Object.fromEntries(buildSchedule(DEFAULT_PLAN).map((a) => [a.id, a.name]));
const nameOf = (g, id) => (g.acts.find((a) => a.id === id) || {}).name || id;

function ppcChart(g) {
  const h = g.ppcHist || [];
  if (!h.length) return '<p class="muted small">Belum ada komitmen mingguan.</p>';
  const W = 680, H = 150, L = 34, B = 22, T = 10, bw = (W - L - 8) / h.length;
  const y = (v) => T + (1 - v) * (H - T - B);
  const reasons = {};
  h.forEach((r) => r.fails.forEach((f) => { reasons[f.reason] = (reasons[f.reason] || 0) + 1; }));
  const top = Object.entries(reasons).sort((a, b) => b[1] - a[1]);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="PPC per minggu">
    ${[0, 0.5, 0.8, 1].map((v) => `<line x1="${L}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0.8 ? '#7FD6AE' : 'rgba(255,255,255,.10)'}" ${v === 0.8 ? 'stroke-dasharray="4 4"' : ''}/><text x="${L - 4}" y="${y(v) + 4}" font-size="10.5" text-anchor="end" fill="#A3AECB">${v * 100}%</text>`).join('')}
    ${h.map((r, i) => { const v = r.done / r.committed; return `<rect x="${L + i * bw + 2}" y="${y(v)}" width="${Math.max(2, bw - 4)}" height="${y(0) - y(v)}" rx="2" fill="${v >= 0.8 ? '#7FD6AE' : v >= 0.5 ? '#F2C98A' : '#F09A9A'}"><title>Minggu ${r.week}: ${r.done}/${r.committed}</title></rect><text x="${L + i * bw + bw / 2}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#A3AECB">${r.week}</text>`; }).join('')}
  </svg>
  <div class="small">${top.length ? `Penyebab komitmen gagal: ${top.map(([k, n]) => `${esc(k)} (${n})`).join(', ')}.` : 'Semua komitmen mingguan tuntas.'} Hambatan dibereskan terencana ${g.constraints.filter((c) => c.how === 'terencana').length}, mendadak ${g.constraints.filter((c) => c.how === 'mendadak').length}. Clash desain: ${g.constraints.filter((c) => c.how === 'model BIM').length} beres di model BIM, ${g.constraints.filter((c) => c.how === 'rework').length} jadi rework di lapangan.</div>`;
}

/* ---------------- berbagi skor ---------------- */

/** Gambar level di kartu hasil. Ikon gedung 4 lantai terlalu kecil bila berdiri sendiri, jadi Level 1 punya gambar sendiri. */
function cardArt(scn) {
  if (scn !== 'gedung') return levelIcon(scn);
  const win = [0, 1, 2, 3].map((f) => [0, 1, 2, 3].filter((i) => f < 3 || i === 0 || i === 3).map((i) => `<rect x="${17.5 + i * 8}" y="${16 + f * 9}" width="5" height="4.5" rx=".6"/>`).join('')).join('');
  return `<svg viewBox="0 0 64 64"><rect class="i-b" x="14" y="12" width="36" height="38" rx="1.5"/><rect class="i-b" x="24" y="8" width="16" height="4" rx="1"/><g fill="#2B3768">${win}<rect x="28.5" y="42" width="7" height="8" rx=".6"/></g><line class="i-g" x1="6" y1="50" x2="58" y2="50"/></svg>`;
}
/** Bagian kartu yang sama untuk simulasi mingguan dan Penataan Site Facility. */
function shareBase(scn, sc, ids) {
  const { path, level } = levelInfo(scn);
  return { ...APPS.ps, track: `Jalur ${path.name}`, level, title: SCENARIOS[scn].scenario.title, total: sc.total, grade: sc.grade, badges: cardBadges(ids, achievementById), art: cardArt(scn) };
}
function shareInfo(g, sc) {
  const scn = g.scn || 'gedung';
  return {
    ...shareBase(scn, sc, achievementsFor({ scn, state: g, sc, levels: levels() })),
    role: ROLES[g.role].name.split(' (')[0], passed: sc.total >= PASS_SCORE && !sc.unfinished,
    ms: g.time ? g.time.ms : null,
    stats: [...timeStats(g.time), ['Selesai minggu', `${sc.finish} / ${g.deadline}`], ['Margin', `${sc.marginPct >= 0 ? '+' : ''}${sc.marginPct.toFixed(1).replace('.', ',')}%`], ['Insiden K3', `${g.incidents}`]],
  };
}
/** Waktu pemeriksaan terakhir; null juga untuk hasil yang tersimpan sebelum waktu dicatat. */
const siteMs = () => (S.siteTime ? S.siteTime.ms : null);
const siteShareInfo = (scn, res) => ({ ...shareBase(scn, res, siteAchievementsFor({ scn, res, levels: levels() })), passed: res.passed, ms: siteMs(), stats: timeStats(S.siteTime) });

/* ---------------- debriefing ---------------- */

/** Kembang api setelah lulus level (js/celebrate.js). */
function cheer(scn, total) {
  const { level, next, path } = levelInfo(scn);
  celebrate({ level, total, last: !next, path: `Jalur ${path.name}`, trial: isTrial(scn) }, { onBurst: () => play('burst') });
}
/** Suara penutup proyek, ditambah kembang api bila lulus. */
function finishFx(g) {
  const sc = score(g);
  setTimeout(() => play(sc.grade === 'A' || sc.grade === 'B' ? 'finishGood' : sc.grade === 'C' ? 'finishOk' : 'finishBad'), 350);
  if (sc.total >= PASS_SCORE && !sc.unfinished) cheer(g.scn || 'gedung', sc.total);
}

/** Kartu hasil level: lulus (membuka level berikutnya) atau belum, plus status sinkron dan pencapaian baru. */
function levelResult(g, sc, weakest) {
  const { level, next, path } = levelInfo(g.scn);
  const pass = sc.total >= PASS_SCORE && !sc.unfinished;
  const R = S.result || {};
  const nextOpen = next && unlocked(next);
  const trial = R.state === 'trial';
  const sync = {
    ok: '<span class="pill green">☁ Skor tervalidasi server dan tersimpan di akun</span>',
    sending: '<span class="pill gray">Mengirim hasil ke akun…</span>',
    pending: '<span class="pill amber">Hasil disimpan di perangkat dan akan dikirim ke akun saat koneksi tersedia</span>',
    local: '<span class="pill gray">💾 Tersimpan di perangkat ini</span>',
    guest: `<span class="pill amber">👤 Skor tamu tersimpan di perangkat ini</span> <span class="small">Masuk dengan Google untuk menyimpan skor ini ke Wall of Fame${pass && next ? ` dan membuka Level ${level + 1}` : ''}.</span> <a class="btn" href="${esc(loginUrl())}">${pass ? 'Masuk & simpan skor' : 'Masuk dengan Google'}</a>`,
    trial: `<span class="pill amber">⚔️ Percobaan</span> <span class="small">${esc(trialText({ level, guest: isGuest() }))}</span>`,
    legacy: '<span class="pill gray">Permainan versi lama: skor hanya tersimpan di perangkat ini</span>',
    error: `<span class="pill red">${esc(R.msg || 'Hasil ditolak server.')}</span>`,
  }[R.state] || '';
  const fresh = (R.newAchievements || []).map((id) => achievementById(id)).filter(Boolean);
  const head = pass && trial
    ? `<h2 style="margin:0">✓ Skor Anda ${sc.total}, cukup untuk lulus Level ${level}</h2>`
    : pass
    ? `<h2 style="margin:0">✓ Lulus Level ${level}</h2><p style="margin:4px 0 0">${next ? (nextOpen ? `Level ${level + 1} · <b>${esc(SCENARIOS[next].scenario.short)}</b> sudah terbuka.` : isGuest() ? `Level ${level + 1} · <b>${esc(SCENARIOS[next].scenario.short)}</b> terbuka setelah Anda masuk dengan Google.` : `Level ${level + 1} akan terbuka setelah hasil ini tersimpan.`) : `Anda menuntaskan level terakhir jalur ${esc(path.name)}.`}</p>`
    : `<h2 style="margin:0">Belum lulus Level ${level}</h2><p style="margin:4px 0 0">Butuh skor minimal ${PASS_SCORE}${next ? ` untuk membuka Level ${level + 1}` : ''}. Skor Anda ${sc.total}, kurang ${Math.max(1, PASS_SCORE - sc.total)} poin.${sc.unfinished ? ' Proyek juga belum tuntas.' : ''} Perbaiki komponen yang paling kurang: ${weakest.map((k) => `<b>${COMPONENT_LABEL[k]}</b> (${Math.round(sc.parts[k])})`).join(' dan ')}.</p>`;
  return `<section class="card level-result ${pass ? 'pass' : 'fail'}">
    <div class="row" style="gap:16px;align-items:flex-start"><div style="flex:1">${head}${timeLine(g.scn, g.time, { trial })}<div style="margin-top:8px">${sync}</div></div>
    ${pass && !trial && next && nextOpen ? `<button class="btn big" data-action="next-level" data-scn="${next}">Lanjut ke Level ${level + 1} →</button>` : ''}</div>
    ${fresh.length ? `<div class="new-ach"><b>Pencapaian baru!</b>${fresh.map((a) => `<span class="badge big" title="${esc(a.desc)}">${a.icon} ${esc(a.name)}</span>`).join('')}</div>` : ''}
  </section>`;
}

function viewDebrief() {
  const g = S.game;
  const sc = score(g);
  const weakest = Object.keys(sc.parts).sort((a, b) => sc.parts[a] - sc.parts[b]).slice(0, 2);
  return `<div class="stack">
    <section class="card row" style="gap:24px">
      <div class="grade ${sc.grade}">${sc.grade}</div>
      <div><h1 style="margin:0">${esc(sc.gradeText)}</h1><div class="muted">Skor ${sc.total} dari 100 sebagai ${esc(ROLES[g.role].name)} · nilai kesiapan rencana ${g.readiness}</div></div>
      <span class="spacer"></span>
      <button class="btn" data-action="again">Main lagi</button>
      <button class="btn ghost" data-action="home">Ganti peran</button>
    </section>
    ${levelResult(g, sc, weakest)}
    ${duelAfter(g.scn || 'gedung', g.role, sc.total, { pass: sc.total >= PASS_SCORE && !sc.unfinished, done: !sc.unfinished, ms: g.time ? g.time.ms : null })}
    ${sc.total >= PASS_SCORE && !sc.unfinished ? socialNudge(C.state, C.me, { button: true }) : ''}
    ${shareCard(shareInfo(g, sc))}
    <div class="grid2">
      <div class="stack">
        <section class="card">
          <h3>Komponen skor</h3>
          ${Object.keys(sc.parts).map((k) => `<div class="comp"><span>${COMPONENT_LABEL[k]} <span class="w">bobot ${sc.weights[k]}%</span></span><div class="bar"><i style="width:${sc.parts[k]}%;background:${sc.parts[k] >= 80 ? 'var(--green)' : sc.parts[k] >= 60 ? 'var(--blue)' : 'var(--red)'}"></i></div><b>${Math.round(sc.parts[k])}</b></div>`).join('')}
        </section>
        ${S.game.constraints ? `<section class="card chart"><h3>Keandalan rencana mingguan (PPC ${ppc(g) === null ? '–' : pct(ppc(g))})</h3>${ppcChart(g)}</section>` : ''}
        <section class="card"><h3>Model 3D akhir</h3><div id="v3d-slot"></div></section>
        <section class="card chart"><h3>Kurva S akhir (Rp jt)</h3>${sCurve(g)}</section>
        <section class="card"><h3>Linimasa keputusan</h3>
          <ul class="log">${g.log.map((l) => `<li><span class="wk">M${l.week}</span><b>${esc(l.title)}</b><div>${esc(l.choice)}</div><div class="muted small">${esc(l.feedback)}</div><div class="small muted">Dampak: ${esc(l.impact)}</div></li>`).join('')}</ul>
        </section>
      </div>
      <aside class="stack">
        <section class="card">
          <h3>Hasil proyek</h3>
          <div class="costline"><span>Selesai</span><span>minggu ${sc.finish}${sc.unfinished ? ' (belum tuntas)' : ''}</span></div>
          <div class="costline"><span>Batas waktu</span><span>minggu ${g.deadline}</span></div>
          <div class="costline"><span>Keterlambatan</span><span>${sc.delay} minggu</span></div>
          <div class="costline"><span>Denda</span><span>Rp${fmt(sc.penalty)} jt</span></div>
          <div class="costline"><span>Biaya aktual total</span><span>Rp${fmt(sc.totalCost)} jt</span></div>
          <div class="costline"><span>Nilai kontrak akhir</span><span>Rp${fmt(g.contract)} jt</span></div>
          <div class="costline total"><span>Margin</span><span style="color:${sc.margin >= 0 ? 'var(--green)' : 'var(--red)'}">Rp${fmt(sc.margin)} jt (${sc.marginPct.toFixed(1).replace('.', ',')}%)</span></div>
          <div class="costline"><span>CPI akhir</span><span>${num2(sc.cpi)}</span></div>
          <div class="costline"><span>BIM</span><span>${esc(BIM_LEVELS[g.plan.bim || 'tanpa'].label.split(':')[0])} · Rp${fmt(g.bimCost || 0)} jt</span></div>
          <div class="costline"><span>Insiden K3</span><span>${g.incidents}</span></div>
          <div class="costline"><span>Minggu lembur</span><span>${g.otWeeks}</span></div>
        </section>
        ${g.lift ? liftReport(g, sc) : ''}
        ${sc.key ? `<section class="card"><h3>Momen kunci</h3><p><b>Minggu ${sc.key.week}: ${esc(sc.key.title)}</b></p><p>Anda memilih: ${esc(sc.key.choice)}.</p><p class="muted small">${esc(sc.key.feedback)}</p>${sc.key.best ? `<div class="feedback">Alternatif yang lebih baik saat itu: <b>${esc(sc.key.best)}</b></div>` : ''}${sc.key.locked.length ? `<p class="small">Opsi yang terkunci karena rencana: ${sc.key.locked.map(esc).join('; ')}</p>` : ''}</section>` : ''}
        <section class="card">
          <h3>Materi yang disarankan</h3>
          <ul>${weakest.map((k) => `<li><a href="${MATERI[COMPONENT_MATERI[k]].url}" target="_blank" rel="noopener">${esc(MATERI[COMPONENT_MATERI[k]].name)}</a> <span class="muted small">(${COMPONENT_LABEL[k]} ${Math.round(sc.parts[k])})</span></li>`).join('')}</ul>
        </section>
      </aside>
    </div>
  </div>`;
}

/* ---------------- grafik SVG ---------------- */

function sCurve(g, compact = false) {
  const W = compact ? 440 : 680, H = compact ? 300 : 260, L = 54, R = 16, T = 14, B = 34;
  const maxW = Math.max(g.deadline, g.planFinish, g.week) + 1;
  const maxY = Math.max(g.bac, ...g.history.map((h) => h.ac)) * 1.05;
  const x = (w) => L + (w / maxW) * (W - L - R);
  const y = (v) => T + (1 - v / maxY) * (H - T - B);
  const pvPts = [];
  for (let w = 0; w <= maxW; w++) pvPts.push(`${x(w).toFixed(1)},${y(pvAt(g, w)).toFixed(1)}`);
  const line = (key) => g.history.map((h) => `${x(h.week).toFixed(1)},${y(h[key]).toFixed(1)}`).join(' ');
  const yt = [];
  // sekitar 5 garis bantu berapa pun nilai proyeknya (kelipatan 1, 2, atau 5)
  const mag = 10 ** Math.floor(Math.log10(maxY / 5));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((v) => maxY / v <= 6);
  for (let v = 0; v <= maxY; v += step) yt.push(v);
  const xt = [];
  for (let w = 0; w <= maxW; w += 4) xt.push(w);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Kurva S rencana, nilai hasil, dan biaya aktual">
    ${yt.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(255,255,255,.10)"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#A3AECB">${fmt(v)}</text>`).join('')}
    ${xt.map((w) => `<text x="${x(w)}" y="${H - 14}" font-size="11" text-anchor="middle" fill="#A3AECB">${w}</text>`).join('')}
    <text x="${W - R}" y="${H - 2}" font-size="11" text-anchor="end" fill="#A3AECB">minggu</text>
    <line x1="${x(g.deadline)}" x2="${x(g.deadline)}" y1="${T}" y2="${H - B}" stroke="#F09A9A" stroke-dasharray="4 4"/>
    <text x="${x(g.deadline) - 4}" y="${T + 10}" font-size="11" text-anchor="end" fill="#F09A9A">batas</text>
    <polyline points="${pvPts.join(' ')}" fill="none" stroke="#8A93A3" stroke-width="2" stroke-dasharray="6 4"/>
    <polyline points="${line('ac')}" fill="none" stroke="#F4B27E" stroke-width="2.5"/>
    <polyline points="${line('ev')}" fill="none" stroke="#8DB3F5" stroke-width="2.5"/>
  </svg>
  <div class="legend"><span><i style="background:#8A93A3"></i>PV rencana</span><span><i style="background:#8DB3F5"></i>EV nilai hasil</span><span><i style="background:#F4B27E"></i>AC biaya aktual</span></div>`;
}

function gantt(acts, week, deadline, compact = false) {
  const W = compact ? 460 : 720, L = compact ? 172 : 250, R = 12, rowH = compact ? 32 : 26, T = 22;
  const maxW = Math.max(deadline, ...acts.map((a) => a.end), week || 0) + 1;
  const H = T + acts.length * rowH + 8;
  const x = (w) => L + (w / maxW) * (W - L - R);
  const ticks = [];
  for (let w = 0; w <= maxW; w += 2) ticks.push(w);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gantt jadwal">
    ${ticks.map((w) => `<line x1="${x(w)}" x2="${x(w)}" y1="${T - 4}" y2="${H - 6}" stroke="rgba(255,255,255,.07)"/><text x="${x(w)}" y="${T - 8}" font-size="10.5" text-anchor="middle" fill="#A3AECB">${w}</text>`).join('')}
    <line x1="${x(deadline)}" x2="${x(deadline)}" y1="${T - 4}" y2="${H - 6}" stroke="#F09A9A" stroke-dasharray="4 4"/>
    ${week ? `<line x1="${x(week)}" x2="${x(week)}" y1="${T - 4}" y2="${H - 6}" stroke="#F3D59B" stroke-width="1.5"/>` : ''}
    ${acts.map((a, i) => {
      const yy = T + i * rowH + 4;
      const plan = `<rect x="${x(a.start)}" y="${yy}" width="${x(a.end) - x(a.start)}" height="${rowH - 10}" rx="4" fill="${week === null && a.critical ? 'rgba(255,107,107,.22)' : 'rgba(255,255,255,.10)'}" stroke="${week === null && a.critical ? '#F09A9A' : 'rgba(255,255,255,.22)'}"/>`;
      const prog = week !== null && a.progress > 0 ? `<rect x="${x(a.start)}" y="${yy + 3}" width="${(x(a.end) - x(a.start)) * a.progress}" height="${rowH - 16}" rx="3" fill="${a.progress >= 1 ? '#7FD6AE' : '#8DB3F5'}"/>` : '';
      return `<text x="4" y="${yy + 13}" font-size="12" fill="#E6EAF5">${esc(a.name)}</text>${plan}${prog}${week !== null && a.progress > 0 && a.progress < 1 ? `<text x="${x(a.end) + 4}" y="${yy + 13}" font-size="10.5" fill="#C9D6F5">${Math.round(a.progress * 100)}%</text>` : ''}`;
    }).join('')}
  </svg>`;
}

/* ---------------- interaksi ---------------- */

/** Masuk ke fase perencanaan level terpilih dengan peran ini. */
function startPlan(role) {
  S.role = role;
  useScenario(S.scn);
  S.plan = clone(DEFAULT_PLAN);
  S.tab = LIFT ? 'angkat' : ROLES[S.role].plans[0];
  S.visited = [S.tab];
  S.confirm = false;
  S.screen = 'plan';
  S.game = null;
  S.clock = { plan: 0, play: 0 };
}

let justPicked = false;
app.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action]');
  if (!t || t.disabled) return;
  if (S.siteNoClick && t.dataset.action.startsWith('site-')) return;
  if (t.getAttribute('aria-disabled') === 'true') { play('locked'); return; }
  const a = t.dataset.action;
  if (a.startsWith('share-')) { play('click'); handleShare(a, t); return; }
  if (handleDuelShare(t)) { play('click'); return; }
  if (a === 'role') {
    if (!unlocked(S.scn)) { play('locked'); return; }
    play('select');
    startPlan(t.dataset.role);
  } else if (a === 'duel-play') {
    const ch = Duel.get();
    if (!ch) return;
    play('start');
    S.scn = ch.scn;
    useScenario(S.scn);
    if (SITE) openSite();
    else if (ch.peran) startPlan(ch.peran);
    else {
      S.plan = clone(DEFAULT_PLAN);
      render();
      document.getElementById('pilih-peran').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    window.scrollTo({ top: 0 });
  } else if (a === 'duel-close') {
    play('click');
    Duel.close();
  } else if (a === 'social-open') {
    play('click');
    S.screen = 'fame';
    loadFame(); loadModeration();
    render();
    focusProfile();
    return;
  } else if (a === 'social-later') {
    play('click');
    snoozeSocial();
  } else if (a === 'links-save') {
    play('click');
    const links = readLinkDraft() || {};
    C.linkDraft = links;
    saveProfile({ links }, 'Tautan tersimpan.');
    return;
  } else if (a === 'del-ask') {
    play('warn');
    C.delAsk = { ref: t.dataset.ref, name: t.dataset.name };
    C.delMsg = null;
    render();
    const box = app.querySelector('.del-confirm');
    if (box) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  } else if (a === 'del-no') {
    play('click');
    C.delAsk = null; C.delMsg = null;
  } else if (a === 'del-yes') {
    play('click');
    deletePlayer();
    return;
  } else if (a === 'mod-ok' || a === 'mod-no') {
    play(a === 'mod-ok' ? 'select' : 'click');
    moderatePhoto(t.dataset.pid, a === 'mod-ok');
    return;
  } else if (a === 'photo-del') {
    play('click');
    C.linkDraft = readLinkDraft();
    saveProfile({ photo: null }, 'Foto dihapus.');
    return;
  } else if (a === 'avatar-pick') {
    const id = t.dataset.avatar;
    if (C.profBusy || id === (C.me.avatar || '')) return;
    play('select');
    C.linkDraft = readLinkDraft();
    saveProfile({ avatar: id || null }, id ? 'Avatar tersimpan.' : 'Avatar dilepas, inisial nama yang tampil.').then(() => focusAvatar(id));
    return;
  } else if (a === 'to-roles') {
    play('click');
    const h = document.getElementById('pilih-peran');
    if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  } else if (a === 'scn' || a === 'fame-play') {
    // fame-play: tombol ajakan di Wall of Fame yang kosong, membuka menu dengan level itu terpilih
    if (a === 'fame-play') { if (!SCENARIOS[t.dataset.scn]) return; S.screen = 'home'; }
    justPicked = true;
    play(unlocked(t.dataset.scn) ? 'select' : 'locked');
    C.note = null;
    S.scn = t.dataset.scn;
    useScenario(S.scn);
    S.plan = clone(DEFAULT_PLAN);
    if (S.game && S.game.finished) S.game = null;
  } else if (a === 'fame-role') {
    play('click');
    fameRole = t.dataset.role;
    renderKeepLinks();
    const on = app.querySelector('.fame-filter .tab.on');
    if (on) on.focus({ preventScroll: true });
    return;
  } else if (a === 'resume-cloud') {
    play('click');
    resumeCloud(t.dataset.scn);
    return;
  } else if (a === 'fame') {
    play('click');
    S.screen = 'fame';
    loadFame(); loadModeration();
    window.scrollTo({ top: 0 });
  } else if (a === 'next-level') {
    play('select');
    S.scn = t.dataset.scn;
    useScenario(S.scn);
    S.plan = clone(DEFAULT_PLAN);
    S.game = null; S.result = null; S.fb = null;
    S.screen = 'home';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (a === 'ffwd') {
    const before = snap(S.game);
    play(S.game.overtime ? 'overtime' : 'week');
    let n = 0;
    do { advanceWeek(S.game); n += 1; } while (!S.game.finished && !S.game.currentEvent && n < 6);
    S.fb = null;
    if (S.game.finished) {
      submitResult(S.game);
      finishFx(S.game);
    } else {
      syncSave();
      const delay = statusSounds(before, snap(S.game), 300);
      if (S.game.currentEvent) setTimeout(() => play('event'), delay + 150);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (a === 'resume') {
    play('start');
    S.scn = S.game.scn || 'gedung';
    useScenario(S.scn);
    S.role = S.game.role;
    S.screen = 'play';
  } else if (a === 'site-open') {
    if (!unlocked(S.scn) || !SCENARIOS[S.scn].site) { play('locked'); return; }
    play('start');
    useScenario(S.scn);
    openSite();
    window.scrollTo({ top: 0 });
  } else if (a.startsWith('site-') && SITE && S.screen === 'site') {
    if (!siteAction(a, t)) return;
  } else if (a === 'tab') {
    play('click');
    S.tab = t.dataset.tab;
    S.visited = [...new Set([...(S.visited || []), S.tab])];
  } else if (a === 'start') {
    const sum = planSummary(effectivePlan(S.role, S.plan));
    const unseen = Object.keys(tabs()).filter((k) => ROLES[S.role].plans.includes(k) || k === 'risiko').filter((k) => !(S.visited || []).includes(k));
    play(unseen.length || sum.checks.some((c) => !c.ok) ? 'warn' : 'select');
    S.confirm = true;
  } else if (a === 'start-cancel') {
    play('click');
    S.confirm = false;
  } else if (a === 'gm-cancel') {
    play('click');
    S.menu = null;
  } else if (a === 'gm-same') {
    S.menu = null;
    if (S.clock) S.clock.play = 0;
    S.game = newGame(S.role, S.plan);
    S.fb = null; S.result = null;
    syncSave();
    play('start');
    if (S.game.currentEvent) setTimeout(() => play('event'), 450);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (a === 'gm-plan') {
    play('click');
    S.menu = null; S.game = null; S.fb = null; S.confirm = false;
    if (S.clock) S.clock.play = 0;
    S.screen = 'plan';
  } else if (a === 'gm-stop') {
    play('toggleOff');
    dropCloudSave(S.game.scn);
    S.menu = null; S.game = null; S.fb = null;
    S.screen = 'home';
  } else if (a === 'start-go') {
    S.confirm = false;
    if (S.clock) S.clock.play = 0;
    S.game = newGame(S.role, S.plan);
    S.fb = null; S.result = null;
    S.screen = 'play';
    syncSave();
    play('start');
    if (S.game.currentEvent) setTimeout(() => play('event'), 450);
  } else if (a === 'opt') {
    const before = snap(S.game);
    decide(S.game, Number(t.dataset.i));
    S.fb = S.game.log[S.game.log.length - 1];
    syncSave();
    play(S.fb.harm < 8 ? 'decideGood' : 'decideBad');
    statusSounds(before, snap(S.game), 250);
  } else if (a === 'run') {
    const before = snap(S.game);
    play(S.game.overtime ? 'overtime' : 'week');
    advanceWeek(S.game);
    S.fb = null;
    if (S.game.finished) {
      submitResult(S.game);
      finishFx(S.game);
    } else {
      syncSave();
      const delay = statusSounds(before, snap(S.game), 300);
      if (S.game.currentEvent) setTimeout(() => play('event'), delay + 150);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (a === 'mr') {
    try { makeReady(S.game, t.dataset.id); play('complete'); syncSave(); } catch (err) { play('locked'); }
  } else if (a === 'again') {
    play('click');
    S.screen = 'plan';
    S.game = null; S.result = null;
    S.clock = { plan: 0, play: 0 };
  } else if (a === 'home') {
    play('click');
    S.screen = 'home';
  } else return;
  render();
  if (justPicked) {
    // setelah memilih level, arahkan pemain ke petunjuk langkah berikutnya (atau catatan kunci)
    justPicked = false;
    const el = document.querySelector('.next-step') || document.querySelector('.lock-note');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
});

app.addEventListener('change', (e) => {
  const t = e.target;
  const a = t.dataset.action;
  if (a === 'mode') { S.plan.modes[t.dataset.id] = t.value; play('select'); }
  else if (a === 'bim') { S.plan.bim = t.value; play('select'); }
  else if (a === 'lift' && LIFT) {
    const k = t.dataset.k;
    const v = k === 'radius' || k === 'nights' ? Number(t.value) : t.value;
    const next = { ...(S.plan.lift || DEFAULT_PLAN.lift), [k]: v };
    // ganti alat: metode menyesuaikan jenis alat (crane tunggal atau tandem, launcher, gantry)
    if (k === 'equip' && !methodFits(next.method, EQUIP[v])) next.method = LIFT.methods.find((m) => methodFits(m, EQUIP[v]));
    S.plan.lift = cleanLift(LIFT, next);
    play('select');
  }
  else if (a === 'buffer') { S.plan.buffers[t.dataset.id] = t.value; play('select'); }
  else if (a === 'risk') {
    const set = new Set(S.plan.risks);
    if (t.checked && set.size < MAX_RISKS) { set.add(t.dataset.id); play('toggleOn'); } else { set.delete(t.dataset.id); play('toggleOff'); }
    S.plan.risks = [...set];
  } else if (a === 'cont') S.plan.contingencyPct = Number(t.value);
  else if (a === 'commit') {
    const g = S.game;
    const set = new Set(g.commit || workable(g).map((x) => x.id));
    if (t.checked) set.add(t.dataset.id); else set.delete(t.dataset.id);
    g.commit = [...set];
    play(t.checked ? 'toggleOn' : 'toggleOff');
  } else if (a === 'ot') { S.game.overtime = t.checked; play(t.checked ? 'toggleOn' : 'toggleOff'); save(); renderTop(); return; }
  else if (a === 'show-fame') {
    const v = t.checked;
    play(v ? 'toggleOn' : 'toggleOff');
    if (C.me) C.me.showInFame = v;
    cloud.api('/api/profile', { showInFame: v }).then(() => { C.fame = null; loadFame(); }).catch(() => {});
  } else if (a === 'photo-file') {
    const f = t.files && t.files[0];
    if (!f) return;
    C.linkDraft = readLinkDraft();
    shrinkPhoto(f).then((url) => saveProfile({ photo: url }, C.me && C.me.owner ? 'Foto tersimpan.' : 'Foto terkirim dan menunggu persetujuan pengelola.')).catch((err) => { C.profMsg = { err: true, text: err.message }; render(); });
    return;
  } else return;
  render();
});
app.addEventListener('input', (e) => {
  if (e.target.dataset.action === 'cont') { S.plan.contingencyPct = Number(e.target.value); render(); const r = app.querySelector('[data-action=cont]'); if (r) r.focus(); }
});
top.addEventListener('click', (e) => {
  if (e.target.closest('[data-action=top-run]')) { const b = app.querySelector('[data-action=run]'); if (b) b.click(); return; }
  if (e.target.closest('[data-action=top-wait]')) { const ev = app.querySelector('.event'); if (ev) { play('click'); ev.scrollIntoView({ behavior: 'smooth', block: 'center' }); } return; }
  const gm = e.target.closest('[data-action=gm-restart],[data-action=gm-quit]');
  if (gm && S.game && !S.game.finished) { play('warn'); S.menu = gm.dataset.action === 'gm-restart' ? 'restart' : 'stop'; render(); return; }
  if (e.target.closest('[data-action=sound]')) { setSound(!soundOn()); play('select'); renderTop(); return; }
  if (e.target.closest('[data-action=fame]')) { play('click'); S.screen = 'fame'; loadFame(); loadModeration(); render(); window.scrollTo({ top: 0 }); return; }
  if (e.target.closest('[data-action=home]')) { play('click'); S.screen = 'home'; render(); }
});


/* ---------------- suara status ---------------- */

function snap(g) {
  const ind = indicators(g);
  return { spi: ind.spi, cpi: ind.cpi, quality: g.quality, owner: g.owner, morale: g.morale, incidents: g.incidents, done: g.acts.filter((a) => a.progress >= 1).length, week: g.week };
}

/** Bunyikan perubahan status penting. Mengembalikan jeda (ms) setelah suara terakhir. */
function statusSounds(b, a, delay) {
  const q = [];
  if (a.incidents > b.incidents) q.push('alarm');
  if (a.done > b.done) q.push('complete');
  const worse = (a.week > 0 && ((b.spi >= 0.9 && a.spi < 0.9) || (b.cpi >= 0.92 && a.cpi < 0.92)))
    || (b.quality >= 65 && a.quality < 65) || (b.owner >= 55 && a.owner < 55) || (b.morale >= 50 && a.morale < 50);
  const better = a.week > 0 && ((b.spi < 0.9 && a.spi >= 0.9) || (b.cpi < 0.92 && a.cpi >= 0.92));
  if (worse) q.push('warn');
  else if (better) q.push('recover');
  q.forEach((n, i) => setTimeout(() => play(n), delay + i * 450));
  return delay + q.length * 450;
}

/* ---------------- Penataan Site Facility (gaya ArsitekSim) ---------------- */

function openSite() {
  S.screen = 'site';
  if (!S.siteDraft || S.siteDraft.scn !== S.scn) S.siteDraft = { scn: S.scn, site: clone(SITE.default), ms: 0 };
  if (S.siteDraft.ms === undefined && JSON.stringify(S.siteDraft.site) === JSON.stringify(SITE.default)) S.siteDraft.ms = 0;
  S.sitePick = null; S.siteMsg = null; S.siteRes = null; S.siteSend = null;
}

const siteNow = () => cleanSite(SITE, (S.siteDraft && S.siteDraft.scn === S.scn && S.siteDraft.site) || SITE.default);
/** ms = waktu bermain untuk denah ini; diteruskan selama denahnya tidak dikembalikan ke awal. */
function setSite(site, ms = S.siteDraft && S.siteDraft.scn === S.scn ? S.siteDraft.ms : 0) { S.siteDraft = { scn: S.scn, site, ms }; S.siteRes = null; S.siteSend = null; }

/** Taruh fasilitas id di posisi pos bila sah. Mengembalikan alasan penolakan (atau null). */
function placeFac(id, pos) {
  const cur = siteNow();
  const r = rectOf(id, pos);
  const why = blockedReason(SITE, id, r, cur.gate) || (Object.entries(cur.fac).some(([o, p]) => o !== id && overlapR(rectOf(o, p), r)) ? 'bertabrakan dengan fasilitas lain' : null);
  if (why) return why;
  setSite(cleanSite(SITE, { gate: cur.gate, fac: { ...cur.fac, [id]: pos } }));
  return null;
}
const fitPos = (id, x, y, rot) => { const r = rectOf(id, [0, 0, rot]); return [Math.max(0, Math.min(x, SITE.cols - r.w)), Math.max(0, Math.min(y, SITE.rows - r.h)), rot]; };

function siteAction(a, t) {
  const cur = siteNow();
  const id = S.sitePick;
  const tryPut = (pos) => { const why = placeFac(id, pos); if (why) { S.siteMsg = `${FAC[id].short} tidak bisa diletakkan di sana: ${why}.`; play('locked'); } else play('select'); };
  if (a === 'site-pick') { S.sitePick = t.dataset.id || null; play('click'); }
  else if (a === 'site-cell' && id) tryPut(fitPos(id, Number(t.dataset.x), Number(t.dataset.y), cur.fac[id] ? cur.fac[id][2] : 0));
  else if (a === 'site-rot' && id && cur.fac[id]) { const [x, y, rot] = cur.fac[id]; tryPut(fitPos(id, x, y, rot ? 0 : 1)); }
  else if (a === 'site-del' && id) { const fac = { ...cur.fac }; delete fac[id]; setSite({ gate: cur.gate, fac }); play('click'); }
  else if (a === 'site-gate') {
    const next = cleanSite(SITE, { gate: Number(t.dataset.x), fac: cur.fac });
    const lost = Object.keys(cur.fac).filter((k) => !next.fac[k]);
    if (lost.length) S.siteMsg = `${lost.map((k) => FAC[k].short).join(', ')} dilepas karena menutup jalur truk dari gerbang baru.`;
    setSite(next); play('select');
  } else if (a === 'site-reset') { setSite(clone(SITE.default), 0); S.sitePick = null; play('click'); }
  else if (a === 'site-clear') { setSite({ gate: cur.gate, fac: {} }); S.sitePick = null; play('click'); }
  else if (a === 'site-check') {
    const res = siteScore(SITE, cur);
    S.siteRes = res; S.sitePick = null;
    play(res.passed ? 'finishGood' : res.total >= 60 ? 'finishOk' : 'finishBad');
    submitSite(cur, res);
    if (res.passed) cheer(S.scn, res.total);
    setTimeout(() => { const el = document.getElementById('site-hasil'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  } else if (a === 'site-next') {
    const { next } = levelInfo(S.scn);
    if (!next || !unlocked(next)) { play('locked'); return false; }
    S.scn = next; useScenario(next);
    if (SCENARIOS[next].site) openSite(); else S.screen = 'home';
    play('start'); window.scrollTo({ top: 0 });
  } else return false;
  return true;
}

/** Catat hasil: skor terbaik lokal, lalu kirim tata letak ke server (server menilai ulang). */
async function submitSite(site, res) {
  const scn = S.scn;
  tick();
  const ms = cleanMs(clockTotal());
  S.siteTime = runTime(scn, ms, res.passed, levels()[scn], clockTotal() === null);
  Duel.record(scn, res.total, true, ms);
  if (isTrial(scn)) { S.siteSend = { state: 'trial' }; return; }
  const lvBefore = levels();
  const b = best();
  const k = bestKey(scn, SITE_ROLE);
  const attempts = ((b[k] && b[k].attempts) || 0) + 1;
  const time = mergeBest(b[k], scn, S.siteTime, res.total);
  b[k] = !b[k] || res.total > b[k].total ? { total: res.total, grade: res.grade, attempts, ...time } : { ...b[k], attempts, ...time };
  try { localStorage.setItem(BEST, JSON.stringify(b)); } catch (e) { /* abaikan */ }
  const rec = { scn, site, ms };
  const { next } = levelInfo(scn);
  if (C.state !== 'on') {
    const lv = levels();
    const have = new Set(localAch().map((a) => a.id));
    const fresh = siteAchievementsFor({ scn, res, levels: lv }).filter((id) => !have.has(id));
    try { localStorage.setItem(LOCAL_ACH, JSON.stringify([...localAch(), ...fresh.map((id) => ({ id, scn, earned_at: Date.now() }))])); } catch (e) { /* abaikan */ }
    S.siteSend = { state: C.state === 'loading' ? 'pending' : isGuest() ? 'guest' : 'local', newAchievements: fresh, unlocked: next && isUnlocked(next, lv) && !isUnlocked(next, lvBefore) ? next : null };
    if (C.state === 'loading' || isGuest()) cloud.addPending(rec);
    return;
  }
  S.siteSend = { state: 'sending' };
  try {
    const r = await cloud.api('/api/result', rec);
    if (r.status === 200) { applyResult(r.json); S.siteSend = { state: 'ok', ...r.json }; }
    else if (r.status >= 500 || r.status === 429) { cloud.addPending(rec); S.siteSend = { state: 'pending' }; }
    else S.siteSend = { state: 'error', msg: (r.json && r.json.error) || 'Hasil ditolak server.' };
  } catch (e) { cloud.addPending(rec); S.siteSend = { state: 'pending' }; }
  if (S.screen === 'site' && S.siteRes === res) render();
}

function viewSite() {
  const cur = pathOf(S.scn);
  const site = siteNow();
  const res = S.siteRes;
  const sd = S.siteSend || {};
  const { next } = levelInfo(S.scn);
  const msg = S.siteMsg; S.siteMsg = null;
  const status = sd.state === 'sending' ? 'Menyimpan hasil ke akun…' : sd.state === 'ok' ? 'Hasil tersimpan di akun Anda.' : sd.state === 'pending' ? 'Hasil akan dikirim ke akun saat koneksi pulih.' : sd.state === 'local' ? 'Hasil tersimpan di perangkat ini.' : sd.state === 'guest' ? 'Skor tamu tersimpan di perangkat ini. Masuk dengan Google untuk menyimpan skor ini ke Wall of Fame dan membuka level berikutnya.' : sd.state === 'trial' ? trialText({ level: cur.level, guest: isGuest() }) : sd.state === 'error' ? sd.msg : '';
  const ach = (sd.newAchievements || []).map((id) => achievementById(id)).filter(Boolean);
  const extra = `${timeLine(S.scn, S.siteTime, { trial: sd.state === 'trial', retry: 'Tekan <b>Kembalikan denah awal</b>' })}${status ? `<p class="small muted" style="margin:8px 0 0">${esc(status)}</p>` : ''}
    ${ach.length ? `<div class="row small" style="gap:6px;margin-top:8px">${ach.map((a) => `<span class="pill green">${a.icon} ${esc(a.name)}</span>`).join('')}</div>` : ''}
    ${sd.state === 'guest' ? `<div class="row" style="margin-top:10px">${loginBtn(res && res.passed ? 'Masuk & simpan skor' : 'Masuk dengan Google')}</div>` : ''}
    ${res && res.passed && next && unlocked(next) ? `<div class="row" style="margin-top:10px"><button class="btn" data-action="site-next">Lanjut ke Level ${cur.level + 1} →</button></div>` : ''}`;
  return `<div class="stack">
    <section class="card">
      <div class="row" style="align-items:flex-start;gap:10px"><div style="flex:1 1 320px"><span class="pill">Jalur ${esc(cur.path.name)} · Level ${cur.level} · ${esc(SCENARIO.location)}</span> ${targetPill(S.scn)}
        <h2 style="margin:8px 0 4px">${esc(SCENARIO.title)}</h2>
        <p class="muted small" style="margin:0">${esc(SCENARIO.tagline)}</p></div>
        <button class="btn ghost" data-action="home">← Menu</button></div>
    </section>
    <section class="card">
      <h3 style="margin:0 0 6px">Tata letak site facility</h3>
      ${siteEditor(SITE, site, { pick: S.sitePick, msg, checked: !!res })}
      <div class="row site-check-row"><button class="btn" data-action="site-check">✓ Periksa tata letak</button><span class="small muted">${res ? 'Geser fasilitas lagi lalu periksa ulang untuk memperbaiki skor.' : 'Penilaian per kriteria muncul di bawah setelah diperiksa. Lulus dengan skor 80.'}</span></div>
    </section>
    ${res ? siteResult(SITE, res, extra) : ''}
    ${res ? duelAfter(S.scn, SITE_ROLE, res.total, { pass: res.passed, ms: siteMs() }) : ''}
    ${res && res.passed ? socialNudge(C.state, C.me, { button: true }) + shareCard(siteShareInfo(S.scn, res)) : ''}
  </div>`;
}

/* seret dan lepas fasilitas di denah (pointer: mouse, pena, dan sentuh) */
let siteDrag = null;
function svgCell(svg, ev) {
  const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
  const m = svg.getScreenCTM(); if (!m) return null;
  const p = pt.matrixTransform(m.inverse());
  return { x: p.x / 10, y: p.y / 10, inside: p.x >= 0 && p.y >= 0 && p.x <= Number(svg.dataset.cols) * 10 && p.y <= Number(svg.dataset.rows) * 10 };
}
app.addEventListener('pointerdown', (e) => {
  if (S.screen !== 'site' || !SITE || e.button > 0) return;
  const el = e.target.closest('[data-drag]');
  if (!el) return;
  const id = el.dataset.drag;
  const cur = siteNow();
  const svg = app.querySelector('svg.site-plan.edit');
  if (!svg) return;
  const onMap = !!el.closest('svg');
  const c = svgCell(svg, e);
  const pos = cur.fac[id];
  siteDrag = { id, svg, x0: e.clientX, y0: e.clientY, moved: false, rot: pos ? pos[2] : 0, dx: onMap && pos && c ? c.x - pos[0] : null, dy: onMap && pos && c ? c.y - pos[1] : null, target: null };
});
window.addEventListener('pointermove', (e) => {
  const d = siteDrag;
  if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return;
  d.moved = true;
  e.preventDefault();
  const c = svgCell(d.svg, e);
  const g = d.svg.querySelector('#sp-ghost');
  if (!c || !g) return;
  const r0 = rectOf(d.id, [0, 0, d.rot]);
  const x = Math.round(c.x - (d.dx !== null ? d.dx : r0.w / 2)), y = Math.round(c.y - (d.dy !== null ? d.dy : r0.h / 2));
  const pos = fitPos(d.id, x, y, d.rot);
  const r = rectOf(d.id, pos);
  const cur = siteNow();
  const bad = !c.inside || blockedReason(SITE, d.id, r, cur.gate) || Object.entries(cur.fac).some(([o, p]) => o !== d.id && overlapR(rectOf(o, p), r));
  d.target = c.inside ? pos : null;
  g.setAttribute('x', r.x * 10); g.setAttribute('y', r.y * 10); g.setAttribute('width', r.w * 10); g.setAttribute('height', r.h * 10);
  g.setAttribute('visibility', 'visible'); g.setAttribute('class', `sp-ghost ${bad ? 'bad' : 'ok'}`);
}, { passive: false });
window.addEventListener('pointerup', () => {
  const d = siteDrag;
  siteDrag = null;
  if (!d || !d.moved) return;
  // seret selesai: abaikan klik yang menyusul agar fasilitas tidak ikut terpilih ulang
  S.siteNoClick = true; setTimeout(() => { S.siteNoClick = false; }, 0);
  if (d.target) {
    const why = placeFac(d.id, d.target);
    if (why) { S.siteMsg = `${FAC[d.id].short} tidak bisa diletakkan di sana: ${why}.`; play('locked'); } else { S.sitePick = d.id; play('select'); }
  }
  render();
});
window.addEventListener('pointercancel', () => { siteDrag = null; const g = document.getElementById('sp-ghost'); if (g) g.setAttribute('visibility', 'hidden'); });

/** Gabungkan waktu permainan (hasil runTime) ke rekor lokal b = { total, best_ms, fast_ms, bonus }. */
const mergeBest = (b, scn, t, total) => mergeTime(b ? { ...b, best: b.total } : {}, scn, { total, ms: t.ms, passed: t.passed });

function recordBest() {
  const sc = score(S.game);
  const b = best();
  const k = bestKey(S.game.scn || 'gedung', S.game.role);
  const attempts = ((b[k] && b[k].attempts) || (b[k] ? 1 : 0)) + 1;
  const time = mergeBest(b[k], S.game.scn, S.game.time, sc.total);
  if (!b[k] || sc.total > b[k].total) b[k] = { total: sc.total, grade: sc.grade, attempts, ...time };
  else Object.assign(b[k], { attempts, ...time });
  try { localStorage.setItem(BEST, JSON.stringify(b)); } catch (e) { /* abaikan */ }
}

// /?profil=sosmed (dari ajakan di ArsitekSim dan BIMSim): langsung buka kartu profil di Wall of Fame
const toProfile = new URLSearchParams(location.search).has(PROFILE_PARAM);
if (toProfile) { S.screen = 'fame'; history.replaceState(null, '', location.pathname); }
render();
initCloud().then(() => { if (toProfile && S.screen === 'fame') focusProfile(); });

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (S.confirm || S.menu)) { S.confirm = false; S.menu = null; render(); }
});
