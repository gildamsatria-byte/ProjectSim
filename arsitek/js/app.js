// Antarmuka ArsitekSim. Tanpa framework dan tanpa skrip inline (sesuai CSP); semua tombol memakai data-action.
// Rancangan disimpan di perangkat (localStorage). Hasil uji dikirim ke /api/ars-result, lalu server menilai ulang
// rancangan dengan mesin yang sama (engine.js) sebelum mencatat skor terbaik, membuka level, dan memberi pencapaian.
import {
  SCENARIOS, PATHS, ALL_SCNS, PASS_SCORE, score, levelInfo, isUnlocked, isPassed, summarizeLevels,
  ACHIEVEMENTS, achievementById, achievementsFor, cleanTapak, cleanAkses, tapakNumbers, envelope, rampGeom, AKSES_STD, fm,
  cleanHijau, hijauNumbers, SIDES, SIDE_NAME, SF, GLASS, WALL, COLOR, ROOF, SHADE, FIXTURE, WELL, OTTV_MAX,
} from './engine.js';
import * as cloud from '/js/cloud.js';
import { loginUrl, cloudState, guestOpen, GUEST_LOCK, queue } from '/js/guest.js';
import { celebrate } from '/js/celebrate.js';
import { socialNudge, snoozeSocial } from '/js/social-nudge.js';
import { shareCard, handleShare, cardBadges, APPS } from '/js/share.js';
import { cleanMs, mergeTime, runTime, stopwatch, clockChip, targetPill, timeLine, timeStats, fastLine, champTime, fmtClock } from '/js/speed.js';
import { openDuel, duelBanner, duelResult, duelCard, duelOutcome, bestRun, trialText, handleDuelShare } from '/js/challenge.js';
import { SCN_ICON, HERO_ART } from './icons.js';
import { mountKebakaran, showResult as showKebakaran, petaKanvas } from './kebakaran-ui.js';

const KEY = 'arsiteksim_v1';
const app = document.getElementById('app');
const top = document.getElementById('topinfo');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------------- penyimpanan lokal ---------------- */
function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
const L = Object.assign({ drafts: {}, rows: [], ach: [], times: {} }, load());
function save() { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch (e) { /* penyimpanan penuh */ } }

/* ---------------- keadaan ---------------- */
const C = { state: 'loading', levels: {}, achievements: [], me: null, fame: null, fameState: null };
const S = { screen: 'home', scn: null, result: null, time: null, sent: null, drag: null, stale: false };
// Rancangan yang diuji tamu (belum masuk). Dikirim ke /api/ars-result setelah login; server menilai ulang.
const GUEST_RESULTS = queue('arsiteksim_pending_v1');

// Tantangan dari teman (?tantang=...): levelnya langsung terbuka di layar main.
const Duel = openDuel('ars', { known: (k) => ALL_SCNS.includes(k) });

const levels = () => (C.state === 'on' ? C.levels : summarizeLevels(L.rows));
const owner = () => C.state === 'on' && !!(C.me && C.me.owner);
// C.state 'guest' = belum masuk: Level 1 setiap jalur terbuka, skor disimpan di perangkat dan dikirim setelah login.
const isGuest = () => C.state === 'guest';
const unlocked = (scn) => Duel.opens(scn) || (isGuest() ? guestOpen(levelInfo(scn).level) : isUnlocked(scn, levels(), owner()));
const lockMsg = (scn) => { const { level } = levelInfo(scn); return isGuest() && isUnlocked(scn, levels()) ? GUEST_LOCK : `Raih skor ${PASS_SCORE} di Level ${level - 1}${isGuest() ? ', lalu masuk dengan Google' : ''}`; };
const loginBtn = (label = 'Masuk dengan Google') => `<a class="btn" href="${esc(loginUrl())}">${esc(label)}</a>`;
/** Percobaan tantangan di level yang syarat skornya belum terpenuhi: tidak dicatat di perangkat maupun di akun. */
const isTrial = (scn) => C.state !== 'loading' && Duel.covers(scn) && !isUnlocked(scn, levels(), owner());
const myAch = () => (C.state === 'on' ? C.achievements.map((a) => a.id) : L.ach.map((a) => a.id));

function blankDesign(scn) {
  const sc = SCENARIOS[scn];
  if (sc.kind === 'kebakaran') return { penghuni: '', pintu: [], titik: null, jarakTitik: '', apar: [] };
  if (sc.kind === 'hijau') return { orient: 'tb', wwrU: 20, wwrS: 20, wwrT: 20, wwrB: 20, shU: 0, shS: 0, shT: 0, shB: 0, glass: 'bening', wall: 'bata', color: 'hitam', roof: 'genteng-gelap', fixture: 'standar', vent: 0, cross: false, rainV: '', wells: 0, tank: 0, green: 0 };
  if (sc.kind === 'tapak') {
    const w = Math.round(sc.W * 0.5), d = Math.round(sc.D * 0.4);
    return { x: Math.round((sc.W - w) / 2), y: Math.round((sc.D - d) / 2), w, d, floors: 1, surface: 0, basement: 0, kdbArea: '', klbArea: '' };
  }
  return { slope: 8, width: 90, curb: false, bordes: 0, bordesLen: 120, layout: 'lurus', rail: false, door: 80, wcW: 150, wcD: 200, wcDoor: 80, wcOpen: 'dalam', grab: false, sink: 85, wcCount: 0, parkCount: 0, parkW: 250, parkAt: '', corridor: 120, riser: 20, tread: 25, stairRail: false, guideLine: false, guideWarn: false, guideColor: false };
}
/** Isian level aktif. L.times[scn] = waktu bermain (ms) untuk isian ini; tidak ada bila isiannya dimulai sebelum waktu dicatat. */
function draft() {
  const d = L.drafts[S.scn] || (L.drafts[S.scn] = blankDesign(S.scn));
  if (L.times[S.scn] === undefined && JSON.stringify(d) === JSON.stringify(blankDesign(S.scn))) L.times[S.scn] = 0;
  return d;
}
const playMs = () => (L.times[S.scn] === undefined ? null : L.times[S.scn]);
/** Waktu mengikuti isian, bukan percobaan: memeriksa ulang isian yang sudah jadi tidak menghasilkan waktu baru yang singkat. */
const tick = stopwatch({
  running: () => S.screen === 'play' && !!S.scn && !(S.result && S.result.passed && !S.stale),
  add: (ms) => { if (S.scn && playMs() !== null) L.times[S.scn] += ms; },
  total: playMs,
  persist: save,
});

/* ---------------- cloud ---------------- */
async function initCloud() {
  try {
    const r = await cloud.api('/api/ars-progress');
    C.state = cloudState(r);
    if (C.state === 'on') {
      C.levels = r.json.levels || {}; C.achievements = r.json.achievements || []; C.me = r.json.me || null;
      // skor yang diraih sebagai tamu sebelum masuk
      const done = await GUEST_RESULTS.flush((rec) => cloud.api('/api/ars-result', rec));
      const last = done[done.length - 1];
      if (last) { C.levels = last.levels || C.levels; C.achievements = last.achievements || C.achievements; }
    }
  } catch (e) { C.state = 'off'; }
  render();
}

async function loadFame() {
  if (C.state !== 'on' && C.state !== 'guest') return; // tamu melihat versi publik (nama tampilan dan skor)
  C.fameState = 'loading';
  try {
    const r = await cloud.api('/api/ars-fame');
    if (r.status === 200) { C.fame = r.json; C.fameState = 'ok'; } else C.fameState = 'error';
  } catch (e) { C.fameState = 'error'; }
  if (S.screen === 'fame') render();
}

function recordLocal(scn, res) {
  const row = L.rows.find((r) => r.scn === scn);
  const time = mergeTime(row || {}, scn, { total: res.total, ms: S.time.ms, passed: res.passed });
  if (row) { row.attempts++; Object.assign(row, time); if (res.total > row.best) { row.best = res.total; row.grade = res.grade; } } else L.rows.push({ scn, role: 'arsitek', best: res.total, grade: res.grade, attempts: 1, ...time });
  const after = summarizeLevels(L.rows);
  const have = new Set(L.ach.map((a) => a.id));
  const fresh = achievementsFor(scn, res, after).filter((id) => !have.has(id));
  for (const id of fresh) L.ach.push({ id, scn, earned_at: Date.now() });
  save();
  return { fresh, after };
}

async function submit(scn, design, res) {
  tick();
  const ms = cleanMs(playMs());
  S.time = runTime(scn, ms, res.passed, levels()[scn], playMs() === null);
  Duel.record(scn, res.total, true, ms);
  if (isTrial(scn)) { S.sent = { status: 'trial' }; return; }
  const before = levels();
  const { fresh, after } = recordLocal(scn, res);
  const next = levelInfo(scn).next;
  S.sent = { status: C.state === 'on' ? 'sending' : isGuest() ? 'guest' : 'local', fresh, unlocked: next && isUnlocked(next, after) && !isUnlocked(next, before, owner()) ? next : null };
  if (isGuest()) GUEST_RESULTS.add({ scn, design: JSON.parse(JSON.stringify(design)), ms });
  if (C.state !== 'on') return;
  try {
    const r = await cloud.api('/api/ars-result', { scn, design, ms });
    if (r.status === 200 && r.json) {
      C.levels = r.json.levels || C.levels; C.achievements = r.json.achievements || C.achievements;
      S.sent = { status: 'ok', fresh: r.json.newAchievements || [], unlocked: r.json.unlocked, total: r.json.total };
      C.fame = null;
    } else S.sent = { ...S.sent, status: 'error', error: (r.json && r.json.error) || 'Skor belum tercatat di akun.' };
  } catch (e) { S.sent = { ...S.sent, status: 'error', error: 'Tidak bisa terhubung ke server. Skor tersimpan di perangkat ini.' }; }
  if (S.screen === 'play' && S.result) renderResult();
}

/* ---------------- kerangka tampilan ---------------- */
function render() {
  if (S.screen === 'play' && S.scn) draft(); // menyiapkan isian dan waktunya sebelum bilah atas digambar
  tick();
  renderTop();
  if (S.screen === 'fame') app.innerHTML = viewFame();
  else if (S.screen === 'play' && S.scn) {
    app.innerHTML = viewPlay();
    const sc = SCENARIOS[S.scn];
    if (sc.kind === 'kebakaran') mountKebakaran(document.getElementById('ks-root'), sc.idx, { plan: draft(), extra: CARD_3D, onChange: changed, onTest: runTest, onReset: () => { L.times[S.scn] = 0; tick(); } });
    drawAll(); renderResult();
  }
  else app.innerHTML = viewHome();
  window.scrollTo({ top: 0 });
}

const cloudDot = () => (C.state === 'on' ? '<span class="cloud-dot on" title="Skor tersimpan di akun Anda">☁ akun</span>' + (owner() ? ' <span class="cloud-dot on" title="Akun pemilik: semua level terbuka">🔓 mode pemilik</span>' : '') : C.state === 'off' ? '<span class="cloud-dot" title="Skor hanya tersimpan di perangkat ini">💾 lokal</span>' : isGuest() ? `<a class="cloud-dot" href="${esc(loginUrl())}" title="Anda bermain sebagai tamu. Masuk untuk menyimpan skor dan tampil di Wall of Fame">👤 tamu · masuk</a>` : '');
const fameBtn = () => '<button class="linkbtn" data-action="fame" title="Wall of Fame dan pencapaian">🏆 Wall of Fame</button>';
function renderTop() {
  const chip = S.screen === 'play' && S.scn ? clockChip(S.scn, playMs()) : '';
  top.innerHTML = chip + cloudDot() + (S.screen === 'home' ? fameBtn() : S.screen === 'fame' ? '<button class="linkbtn" data-action="home">Menu</button>' : '<button class="linkbtn" data-action="home">Menu</button>' + fameBtn());
}

/* ---------------- tantangan dari dan ke teman (js/challenge.js) ---------------- */
const duelInfo = (scn) => { const { level, path } = levelInfo(scn); return { level, pathName: path.name, title: SCENARIOS[scn].title }; };
const duelTop = (button) => { const ch = Duel.get(); return ch ? duelBanner(ch, { ...duelInfo(ch.scn), locked: isTrial(ch.scn), button }) : ''; };

/** Setelah diperiksa: hasil tantangan yang diterima, lalu ajakan menantang teman bila lulus. */
function duelAfter(scn, R) {
  const ch = Duel.opens(scn) ? Duel.get() : null;
  const lv = levels();
  const from = levelInfo(scn).path.scns.find((k) => !isPassed(k, lv));
  const start = isTrial(scn) && from ? `<button class="btn" data-action="play" data-scn="${from}">Buka Level ${levelInfo(from).level} →</button>` : '';
  return (ch ? duelResult(ch, { total: R.total, done: true, ms: S.time.ms, start }) : '')
    + (R.passed ? duelCard({ app: 'ars', scn, ...bestRun(R.total, S.time.ms, (lv[scn] || {}).best || 0, (lv[scn] || {}).ms || null), me: C.state === 'on' ? C.me : null, ...duelInfo(scn), back: ch && duelOutcome(ch.skor, R.total, true, ch.waktu, S.time.ms) === 'menang' ? ch : null }) : '');
}

/* ---------------- beranda ---------------- */
function viewHome() {
  const lv = levels();
  const ach = myAch();
  const passed = ALL_SCNS.filter((k) => isPassed(k, lv)).length;
  const tile = (k, n) => {
    const sc = SCENARIOS[k];
    const ok = unlocked(k);
    const l = lv[k];
    const pass = isPassed(k, lv);
    const stat = !ok ? `<span class="tile-lock" title="${esc(lockMsg(k))}">🔒 ${isGuest() && isUnlocked(k, lv) ? 'Masuk untuk membuka' : `Skor ${PASS_SCORE} di Level ${n - 1}`}</span>` : l && l.best >= 0 ? `<span class="tile-score ${pass ? 'pass' : ''}">${pass ? '✓ Lulus' : 'Belum lulus'} · terbaik ${l.best}</span>` : '<span class="tile-score">Belum dimainkan</span>';
    return `<button class="ars-tile ${ok ? '' : 'is-locked'}" data-action="play" data-scn="${k}" ${ok ? '' : 'aria-disabled="true"'} aria-label="${ok ? 'Mainkan' : 'Terkunci:'} Level ${n} ${esc(sc.title)}">
      <img class="ars-tile-img" src="/assets/ars3d/${k}.jpg" alt="" width="480" height="270" loading="lazy"><span class="tile-badge">Level ${n}</span><span class="tile-ico">${SCN_ICON[k] || ''}</span><span class="ars-tile-t">${esc(sc.title)}</span><span class="muted small">${esc(sc.short)}</span>${stat}</button>`;
  };
  const pathCard = (p) => {
    const done = p.scns.filter((k) => isPassed(k, lv)).length;
    return `<section class="path"><div class="path-h"><span class="path-k">${p.icon} Jalur · ${done} dari ${p.scns.length} level lulus</span><h3>${esc(p.name)}</h3><p class="muted small">${esc(p.desc)}</p>
      <div class="bar path-bar"><i style="width:${(done / p.scns.length) * 100}%"></i></div></div>
      <div class="path-levels">${p.scns.map((k, i) => tile(k, i + 1)).join('')}</div></section>`;
  };
  const badges = ach.map((id) => achievementById(id)).filter(Boolean);
  return `<div class="stack">
    ${duelTop('Terima tantangan →')}
    <section class="ars-hero">${HERO_ART}
      <div class="kicker">OCTONAUT ACADEMY · JALUR ARSITEK · PERSIAPAN STRA</div>
      <h1>ArsitekSim</h1>
      <p>Latihan skenario arsitek: Anda menerima brief dan aturan, lalu merancang sendiri. Sistem memeriksa rancangan terhadap KRK dan Permen PUPR, memberi skor 0 sampai 100, dan menjelaskan setiap kriteria beserta acuannya.</p>
      <div class="row small"><span class="pill">${passed} dari ${ALL_SCNS.length} level lulus</span><span class="pill">${badges.length} lencana</span>${C.state === 'off' ? '<span class="pill gray">Skor tersimpan di perangkat ini</span>' : ''}<span class="spacer"></span><button class="btn ghost" data-action="fame">🏆 Wall of Fame</button></div>
    </section>
    ${isGuest() ? `<section class="card row guest-cta"><div style="flex:1 1 320px"><span class="pill amber">👤 Main sebagai tamu</span><div class="muted small" style="margin-top:4px">Level 1 setiap jalur bisa langsung dimainkan tanpa login. Masuk dengan Google untuk menyimpan skor ke Wall of Fame, membuka level berikutnya, dan lanjut di perangkat lain. Rancangan dan skor Anda sebagai tamu ikut tersimpan.</div></div>${loginBtn()}</section>` : ''}
    <p class="muted small" style="margin:0">Raih skor minimal <b>${PASS_SCORE}</b> untuk membuka level berikutnya. Skor terbaik yang dipakai, jadi percobaan ulang tidak mengunci kembali level. Jalurnya mengikuti modul kisi-kisi DAI: tapak dan regulasi, aksesibilitas, keselamatan kebakaran, dan sustainability.</p>
    <div class="paths ars-paths">${PATHS.map(pathCard).join('')}</div>
    ${badges.length ? `<section class="card"><h3>Lencana saya</h3><div class="jr-badges">${badges.map((a) => `<span class="pill" title="${esc(a.desc)}">${a.icon} ${esc(a.name)}</span>`).join('')}</div></section>` : ''}
    <section class="card small muted">Simulasi uji keselamatan kebakaran dari Jalur Arsitek octonaut.id kini menjadi jalur Keselamatan Kebakaran di sini, jadi skornya tersimpan di akun dan ikut Wall of Fame. Segera hadir: tata ruang dan zoning, struktur dan utilitas, serta praktik profesi. Ingin berlatih manajemen proyek atau BIM? Buka <a href="/">Project Sim</a> atau <a href="/bim/">BIMSim</a>.</section>
  </div>`;
}

/* ---------------- layar main ---------------- */
function viewPlay() {
  const sc = SCENARIOS[S.scn];
  const { path, level } = levelInfo(S.scn);
  const head = `<section class="card ars-brief"><div class="row"><span class="pill">${path.icon} ${esc(path.name)} · Level ${level}</span>${targetPill(S.scn)}<span class="spacer"></span><button class="btn ghost" data-action="home">Kembali ke menu</button></div>
    <h2 class="ars-brief-h" style="margin:10px 0 4px"><span class="brief-ico">${SCN_ICON[S.scn] || ''}</span>${esc(sc.title)}</h2><p style="margin:0">${esc(sc.brief)}</p></section>`;
  const body = sc.kind === 'tapak' ? viewTapak(sc) : sc.kind === 'kebakaran' ? '<div id="ks-root" class="ks-app"></div>' : sc.kind === 'hijau' ? viewHijau(sc) : viewAkses(sc);
  return `<div class="stack">${Duel.opens(S.scn) ? duelTop('') : ''}${head}${body}<div id="ars-result" aria-live="polite"></div></div>`;
}

/** Tempat model 3D (js/view3d.js). Kanvasnya satu dan dipindahkan ke sini setiap kali layar digambar ulang. */
const CARD_3D = '<section class="card a3d-card"><h3>Model 3D</h3><p class="muted small" style="margin-top:0">Model mengikuti rancangan Anda. Tekan <b>Uji rancangan</b> untuk melihat animasinya.</p><div id="a3d-slot"><p class="small muted">Memuat model 3D…</p></div></section>';
const field = (f, label, v, attrs = '', unit = '') => `<label class="ars-f"><span>${label}</span><span class="ars-in"><input type="number" data-f="${f}" value="${esc(v)}" ${attrs}>${unit ? `<i>${unit}</i>` : ''}</span></label>`;
const check = (f, label, v) => `<label class="ars-c"><input type="checkbox" data-f="${f}" ${v ? 'checked' : ''}><span>${label}</span></label>`;
const select = (f, label, v, opts, attrs = '') => `<label class="ars-f"><span>${label}</span><select data-f="${f}" ${attrs}>${opts.map(([k, t]) => `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;

function viewTapak(sc) {
  const d = draft();
  const A = sc.W * sc.D;
  const krk = [
    ['Luas lahan', `${sc.W} × ${sc.D} m = ${fm(A, 0)} m²`],
    ['Fungsi', sc.fungsi],
    ['KDB maksimum', `${fm(sc.kdb * 100, 0)}%`],
    ['KLB maksimum', fm(sc.klb, 2)],
    ['KDH minimum', `${fm(sc.kdh * 100, 0)}%`],
    ['GSB depan (jalan selatan)', `${fm(sc.gsb)} m`],
    ...(sc.corner ? [['GSB samping (jalan timur)', `${fm(sc.gsbSide)} m`]] : []),
    ['Jarak bebas samping', sc.sideRule ? `${fm(sc.sideRule.base)} m + ${fm(sc.sideRule.step)} m per lantai di atas lantai ${sc.sideRule.from}` : `${fm(sc.side)} m`],
    ['Jarak bebas belakang', sc.sideRule ? 'sama dengan samping' : `${fm(sc.rear)} m`],
    ['Ketinggian maksimum', `${sc.maxFloors} lantai`],
    ['Parkir', sc.parkRatio ? `1 mobil per ${sc.parkRatio} m² luas lantai, ${sc.stallArea} m² per mobil di permukaan` : `${sc.parkFixed} carport ${sc.stallArea} m²`],
    ['Perkerasan lain', sc.otherPavedNote],
  ];
  return `<div class="grid2 ars-work">
    <div class="stack"><section class="card"><h3>Rencana tapak</h3><p class="muted small" style="margin-top:0">Seret massa bangunan untuk memindahkan, seret titik di pojok kanan bawah untuk mengubah ukuran (kelipatan 0,5 m). Utara di atas, jalan di sisi selatan${sc.corner ? ' dan timur' : ''}.</p>
      <div class="ars-svg" id="ars-svg"></div>
      <div class="kpis ars-live" id="ars-live"></div></section>
      ${CARD_3D}</div>
    <aside class="stack">
      <section class="card"><h3>KRK dan brief</h3><table class="ars-krk">${krk.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table><p class="small muted" style="margin-bottom:0">${esc(sc.notes)}</p></section>
      <section class="card"><h3>Hitung batas KRK</h3><div class="ars-fields">
        ${field('kdbArea', 'Luas dasar bangunan maksimum', d.kdbArea, 'min="0" step="1"', 'm²')}
        ${field('klbArea', 'Luas total lantai maksimum', d.klbArea, 'min="0" step="1"', 'm²')}</div></section>
      <section class="card"><h3>Massa bangunan</h3><div class="ars-fields">
        ${field('x', 'Jarak dari batas barat', d.x, 'min="0" step="0.5"', 'm')}
        ${field('y', 'Jarak dari batas utara (belakang)', d.y, 'min="0" step="0.5"', 'm')}
        ${field('w', 'Lebar (barat-timur)', d.w, 'min="1" step="0.5"', 'm')}
        ${field('d', 'Kedalaman (utara-selatan)', d.d, 'min="1" step="0.5"', 'm')}
        ${field('floors', 'Jumlah lantai', d.floors, 'min="1" max="40" step="1"')}
        ${field('surface', 'Parkir di permukaan', d.surface, 'min="0" step="1"', 'mobil')}
        ${sc.basementMax ? field('basement', 'Lapis basement parkir', d.basement, `min="0" max="${sc.basementMax}" step="1"`, 'lapis') : ''}</div>
        <div class="row" style="margin-top:12px"><button class="btn big" data-action="test">Uji rancangan</button><button class="btn ghost" data-action="reset">Mulai ulang</button></div></section>
    </aside></div>`;
}

function viewAkses(sc) {
  const d = draft();
  const S2 = AKSES_STD;
  const sec = (t, body, extra = '') => `<section class="card"><h3>${t}</h3>${extra}<div class="ars-fields">${body}</div></section>`;
  return `<div class="grid2 ars-work">
    <div class="stack">
      ${CARD_3D}
      <section class="card"><h3>Ram masuk</h3><p class="muted small" style="margin-top:0">Beda tinggi <b>${sc.rise} cm</b>, ram ${sc.outdoor ? 'di luar' : 'di dalam'} bangunan, ruang ${esc(sc.spaceName || 'di depan teras')} <b>${fm(sc.space / 100)} m</b>. Gambar diperbarui saat Anda mengubah isian.</p>
        <div class="ars-svg" id="ars-ramp"></div></section>
      <section class="card"><h3>Denah toilet disabilitas</h3><div class="ars-svg ars-svg-sm" id="ars-wc"></div></section>
    </div>
    <aside class="stack">
      <section class="card"><h3>Brief</h3><table class="ars-krk">
        <tr><th>Beda tinggi lantai</th><td>${sc.rise} cm</td></tr>
        <tr><th>Ruang untuk ram</th><td>${fm(sc.space / 100)} m ${esc(sc.spaceName || 'di depan teras')}</td></tr>
        <tr><th>Kelompok toilet</th><td>${sc.toiletGroups}</td></tr>
        <tr><th>Total parkir mobil</th><td>${sc.totalParking}</td></tr>
        ${sc.corridor ? `<tr><th>Koridor</th><td>${esc(sc.corridor.label)}</td></tr>` : ''}
        ${sc.stairs ? '<tr><th>Tangga</th><td>tangga umum ke lantai 2</td></tr>' : ''}
        ${sc.guide ? '<tr><th>Tunanetra</th><td>dipandu dari drop-off ke lobi</td></tr>' : ''}</table></section>
      ${sec('Ram', `${field('slope', 'Kemiringan 1 :', d.slope, 'min="4" max="30" step="0.5"')}
        ${field('width', 'Lebar efektif', d.width, 'min="50" step="5"', 'cm')}
        ${field('bordes', 'Jumlah bordes', d.bordes, 'min="0" max="8" step="1"')}
        ${field('bordesLen', 'Panjang bordes', d.bordesLen, 'min="50" step="10"', 'cm')}
        ${select('layout', 'Bentuk ram', d.layout, [['lurus', 'Lurus'], ['balik', 'Berbalik (U)']])}
        ${check('curb', 'Tepi pengaman (low curb) di kedua sisi', d.curb)}
        ${check('rail', 'Pegangan rambat 2 lapis di kedua sisi', d.rail)}`)}
      ${sec('Pintu dan toilet', `${field('door', 'Lebar pintu masuk utama', d.door, 'min="50" step="5"', 'cm')}
        ${field('wcCount', 'Jumlah toilet disabilitas', d.wcCount, 'min="0" step="1"', 'unit')}
        ${field('wcW', 'Lebar ruang toilet', d.wcW, 'min="80" step="2.5"', 'cm')}
        ${field('wcD', 'Panjang ruang toilet', d.wcD, 'min="80" step="2.5"', 'cm')}
        ${field('wcDoor', 'Lebar pintu toilet', d.wcDoor, 'min="50" step="5"', 'cm')}
        ${select('wcOpen', 'Bukaan pintu toilet', d.wcOpen, [['dalam', 'Membuka ke dalam'], ['luar', 'Membuka ke luar'], ['geser', 'Pintu geser']])}
        ${field('sink', 'Tinggi wastafel', d.sink, 'min="50" step="5"', 'cm')}
        ${check('grab', 'Pegangan rambat di samping kloset', d.grab)}`)}
      ${sec('Parkir disabilitas', `${field('parkCount', 'Jumlah lot', d.parkCount, 'min="0" step="1"', 'lot')}
        ${field('parkW', 'Lebar lot', d.parkW, 'min="150" step="10"', 'cm')}
        ${select('parkAt', 'Lokasi', d.parkAt, [['', 'Pilih lokasi'], ...sc.parkOptions.map((o) => [o.id, `${o.label} (${o.dist} m ke pintu)`])])}`)}
      ${sc.corridor || sc.stairs ? sec('Koridor dan tangga', `${sc.corridor ? field('corridor', 'Lebar efektif koridor', d.corridor, 'min="60" step="2"', 'cm') : ''}
        ${sc.stairs ? `${field('riser', 'Tinggi anak tangga', d.riser, 'min="10" max="30" step="0.5"', 'cm')}${field('tread', 'Lebar injakan', d.tread, 'min="15" step="1"', 'cm')}${check('stairRail', 'Pegangan rambat di sisi tangga', d.stairRail)}` : ''}`) : ''}
      ${sc.guide ? sec('Jalur pemandu', `${check('guideLine', 'Ubin pengarah (motif garis) dari drop-off ke lobi', d.guideLine)}${check('guideWarn', 'Ubin peringatan (motif bulat) di awal/akhir ram, tangga, dan pintu', d.guideWarn)}${check('guideColor', 'Warna kontras (kuning atau jingga)', d.guideColor)}`) : ''}
      <section class="card"><div class="row"><button class="btn big" data-action="test">Uji rancangan</button><button class="btn ghost" data-action="reset">Mulai ulang</button></div><p class="small muted" style="margin-bottom:0">Tidak tahu angkanya? Itu inti latihannya. Setelah diuji, setiap kriteria dijelaskan lengkap dengan butir Permen PUPR 14/2017.</p></section>
    </aside></div>`;
}

/* ---------------- jalur Sustainability ---------------- */
const opt = (list, fmt) => list.map((o) => [o.id, fmt(o)]);
function viewHijau(sc) {
  const d = draft();
  const sec = (t, body, extra = '') => `<section class="card"><h3>${t}</h3>${extra}<div class="ars-fields">${body}</div></section>`;
  const H = sc.floors * sc.floorH;
  const rows = [
    ['Lokasi', 'Jakarta (faktor radiasi matahari SNI 6389:2020)'],
    ['Fungsi', sc.fungsi],
    ['Denah massa', `${sc.L} × ${sc.Wd} m, ${sc.floors} lantai × ${fm(sc.floorH)} m (tinggi fasad ${fm(H)} m)`],
    ['Luas lantai', `${fm(sc.L * sc.Wd * sc.floors, 0)} m²`],
    ...(sc.site ? [['Tapak', `${sc.site.W} × ${sc.site.D} m = ${fm(sc.site.W * sc.site.D, 0)} m², jalan dan parkir min. ${fm(sc.site.pavedMin, 0)} m²`]] : sc.paved ? [['Perkerasan halaman', `${fm(sc.paved, 0)} m²`]] : []),
    ...(sc.rainDepth ? [['Hujan rencana', `${fm(sc.rainDepth * 1000, 0)} mm dari atap dan perkerasan`]] : []),
    ...(sc.envelope ? [['Batas OTTV', `${OTTV_MAX} W/m²`]] : []),
    ...(sc.existingWall ? [['Kondisi lama', 'Dinding bata diplester 15 cm dipertahankan; kaca dan peneduh boleh diganti']] : []),
    ...(sc.budget ? [['Anggaran', `Rp ${fm(sc.budget, 0)} juta${sc.site ? ' (fasad, air hujan, fixture)' : sc.fixtureCost ? ' (kaca, peneduh, fixture)' : ' (fasad)'}`]] : []),
  ];
  const side = (s) => `<div class="hj-side"><b>Fasad ${SIDE_NAME[s]}</b>${field('wwr' + s, 'WWR', d['wwr' + s], 'min="0" max="90" step="1"', '%')}${select('sh' + s, 'Peneduh', d['sh' + s], SHADE.map((o) => [o.v, sc.budget ? `${o.label}${o.price ? ` · Rp ${fm(o.price, 2)} jt/m² kaca` : ''}` : o.label]))}</div>`;
  const money = (p) => (sc.budget ? ` · Rp ${fm(p, 2)} jt/m²` : '');
  return `<div class="grid2 ars-work">
    <div class="stack">
      ${CARD_3D}
      <section class="card"><h3>Denah massa dan fasad</h3><p class="muted small" style="margin-top:0">Garis biru adalah jendela (panjangnya sebanding WWR), garis kuning putus-putus adalah peneduh. Utara di atas. Gambar diperbarui saat Anda mengubah isian.</p>
        <div class="ars-svg" id="hj-svg"></div>
        <div class="kpis ars-live" id="hj-live"></div></section>
      <section class="card small muted">P/H adalah kedalaman peneduh horizontal dibagi tinggi jendela. WWR adalah luas kaca dibagi luas fasad. ${sc.envelope ? 'OTTV dihitung per fasad lalu dirata-rata menurut luas fasad; nilainya dibuka setelah rancangan diuji.' : 'Rumah ini tanpa AC di ruang keluarga, jadi yang dinilai adalah strategi pasif: orientasi, peneduh, cahaya, dan angin.'}</section>
    </div>
    <aside class="stack hj-form">
      <section class="card"><h3>Brief</h3><table class="ars-krk">${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table></section>
      ${sec('Massa', select('orient', 'Fasad panjang menghadap', sc.fixedOrient || d.orient, [['us', 'Utara dan selatan'], ['tb', 'Timur dan barat']], sc.fixedOrient ? 'disabled' : ''), sc.fixedOrient ? `<p class="small muted" style="margin-top:0">${esc(sc.orientNote || 'Arah massa sudah ditentukan.')}</p>` : '')}
      ${sec('Jendela dan peneduh', SIDES.map(side).join(''))}
      ${sec(sc.envelope ? 'Material selubung' : 'Warna', `${sc.envelope ? select('glass', 'Kaca', d.glass, opt(GLASS, (o) => `${o.label} (SC ${fm(o.sc, 2)}, Uf ${fm(o.u)})${money(o.price)}`)) + select('wall', sc.existingWall ? 'Dinding (lama, dipertahankan)' : 'Dinding', sc.existingWall || d.wall, opt(WALL, (o) => `${o.label} (Uw ${fm(o.u)}, ${o.mass} kg/m²)${sc.existingWall ? '' : money(o.price)}`), sc.existingWall ? 'disabled' : '') : ''}
        ${select('color', 'Cat dinding luar', d.color, opt(COLOR, (o) => `${o.label} (α ${fm(o.a, 2)})`))}
        ${sc.envelope && !sc.site ? '' : select('roof', 'Penutup atap', d.roof, opt(ROOF, (o) => `${o.label} (albedo ${fm(o.albedo, 2)})`))}`)}
      ${sc.weights.vent ? sec('Ventilasi alami', `${field('vent', 'Luas bukaan ventilasi', d.vent, 'min="0" step="0.5"', 'm²')}${check('cross', 'Bukaan di dua sisi berseberangan (ventilasi silang)', d.cross)}`) : ''}
      ${sc.site || sc.fixtures ? sec(sc.site ? 'Tapak dan air bersih' : 'Air bersih', `${sc.site ? field('green', 'Taman (ruang terbuka hijau)', d.green, 'min="0" step="10"', 'm²') : ''}${sc.fixtures ? select('fixture', 'Fixture sanitasi', d.fixture, opt(FIXTURE, (o) => `${o.label}${sc.fixtureCost && sc.fixtureCost[o.id] ? ` · Rp ${fm(sc.fixtureCost[o.id], 0)} jt` : ''}`)) : ''}`) : ''}
      ${sc.rainDepth ? sec('Air hujan', `${field('rainV', 'Volume hujan rencana yang harus dikelola', d.rainV, 'min="0" step="0.1"', 'm³')}
        ${field('wells', `Sumur resapan Ø ${WELL.dia} m, dalam ${WELL.depth} m${sc.site ? ` · Rp ${WELL.price} jt` : ''}`, d.wells, 'min="0" step="1"', 'buah')}
        ${sc.site ? field('tank', `Tangki air hujan · Rp ${fm(sc.tankPrice, 1)} jt/m³`, d.tank, 'min="0" step="1"', 'm³') : ''}`) : ''}
      <section class="card"><div class="row"><button class="btn big" data-action="test">Uji rancangan</button><button class="btn ghost" data-action="reset">Mulai ulang</button></div><p class="small muted" style="margin-bottom:0">Setelah diuji, setiap kriteria dijelaskan lengkap dengan hitungan dan acuan SNI atau Permen PUPR.</p></section>
    </aside></div>`;
}

function drawHijau() {
  const sc = SCENARIOS[S.scn];
  const d = cleanHijau(sc, draft());
  const n = hijauNumbers(sc, d);
  const R = tested() ? S.result.numbers : null;
  const bw = d.orient === 'us' ? sc.L : sc.Wd, bd = d.orient === 'us' ? sc.Wd : sc.L;
  const siteW = sc.site ? sc.site.W : Math.max(sc.L, sc.Wd) + 10, siteD = sc.site ? sc.site.D : Math.max(sc.L, sc.Wd) + 10;
  const k = 420 / Math.max(siteW, siteD);
  const ox = 70, oy = 50, W = siteW * k, D = siteD * k;
  const bx = ox + (W - bw * k) / 2, by = oy + (D - bd * k) / 2 - (sc.site ? D * 0.08 : 0), BW = bw * k, BD = bd * k;
  const off = 6;
  const parts = [];
  parts.push(`<rect x="${ox}" y="${oy}" width="${W}" height="${D}" class="hj-site"/>`);
  if (sc.site && d.green) {
    const gH = Math.min(D - 4, (d.green * k * k) / W);
    parts.push(`<rect x="${ox}" y="${oy + D - gH}" width="${W}" height="${gH}" class="hj-green"/><text x="${ox + 8}" y="${oy + D - 8}" class="rt start">taman ${fm(d.green, 0)} m²</text>`);
  }
  parts.push(`<rect x="${bx}" y="${by}" width="${BW}" height="${BD}" class="hj-mass"/><text x="${bx + BW / 2}" y="${by + BD / 2 + 4}" class="rt">${sc.floors} lt · ${fm(bw)} × ${fm(bd)} m</text>`);
  // jendela dan peneduh per sisi: U atas, S bawah, B kiri, T kanan
  const edge = { U: [bx, by, BW, 'h', -1], S: [bx, by + BD, BW, 'h', 1], B: [bx, by, BD, 'v', -1], T: [bx + BW, by, BD, 'v', 1] };
  for (const s of SIDES) {
    const [x, y, len, dir, sgn] = edge[s];
    const f = n.F[s];
    const gl = len * f.wwr, a = (len - gl) / 2;
    const depth = f.shade.v ? 6 + f.shade.v * 16 : 0;
    if (dir === 'h') {
      if (gl) parts.push(`<line x1="${x + a}" y1="${y}" x2="${x + a + gl}" y2="${y}" class="hj-win"/>`);
      if (gl && depth) parts.push(`<line x1="${x + a - 4}" y1="${y + sgn * depth}" x2="${x + a + gl + 4}" y2="${y + sgn * depth}" class="hj-shade"/>`);
    } else {
      if (gl) parts.push(`<line x1="${x}" y1="${y + a}" x2="${x}" y2="${y + a + gl}" class="hj-win"/>`);
      if (gl && depth) parts.push(`<line x1="${x + sgn * depth}" y1="${y + a - 4}" x2="${x + sgn * depth}" y2="${y + a + gl + 4}" class="hj-shade"/>`);
    }
    const lab = `${SIDE_NAME[s]} · WWR ${fm(f.wwr * 100, 0)}%${R && sc.envelope ? ` · OTTV ${fm(R.F[s].ottv)}` : ''}`;
    const bad = R && sc.envelope && R.F[s].ottv > OTTV_MAX ? ' bad' : '';
    if (s === 'U') parts.push(`<text x="${bx + BW / 2}" y="${by - 30}" class="rt${bad}">${lab}</text>`);
    if (s === 'S') parts.push(`<text x="${bx + BW / 2}" y="${by + BD + 40}" class="rt${bad}">${lab}</text>`);
    if (s === 'B') parts.push(`<text x="${bx - 30}" y="${by + BD / 2}" class="rt${bad}" transform="rotate(-90 ${bx - 30} ${by + BD / 2})">${lab}</text>`);
    if (s === 'T') parts.push(`<text x="${bx + BW + 30}" y="${by + BD / 2}" class="rt${bad}" transform="rotate(90 ${bx + BW + 30} ${by + BD / 2})">${lab}</text>`);
  }
  // matahari pagi dan sore
  parts.push(`<g class="hj-sun"><circle cx="${ox + W + 34}" cy="${oy + 18}" r="10"/><text x="${ox + W + 34}" y="${oy + 44}" class="rt">pagi</text><text x="${ox + W + 34}" y="${oy + 58}" class="rt">SF ${SF.T}</text></g>`);
  parts.push(`<g class="hj-sun hot"><circle cx="${ox - 34}" cy="${oy + 18}" r="10"/><text x="${ox - 34}" y="${oy + 44}" class="rt">sore</text><text x="${ox - 34}" y="${oy + 58}" class="rt">SF ${SF.B}</text></g>`);
  parts.push(`<g transform="translate(${ox + W / 2} ${oy - 30})"><path d="M0 -12 L7 6 L0 2 L-7 6Z" class="hj-north"/><text x="0" y="20" class="rt">U</text></g>`);
  // sumur dan tangki digambar di bawah tapak sebagai daftar, supaya tidak menutupi label fasad
  if (sc.rainDepth) {
    const r = 5, y = oy + D + 24, m = Math.min(d.wells, Math.floor((W - 48 - (sc.site ? 110 : 30)) / (r * 2 + 2)));
    parts.push(`<text x="${ox}" y="${y + 4}" class="rt start">sumur</text>`);
    for (let i = 0; i < m; i++) parts.push(`<circle cx="${ox + 48 + i * (r * 2 + 2)}" cy="${y}" r="${r}" class="hj-well"/>`);
    if (d.wells > m) parts.push(`<text x="${ox + 48 + m * (r * 2 + 2) + 4}" y="${y + 4}" class="rt start">+${d.wells - m}</text>`);
    if (!d.wells) parts.push(`<text x="${ox + 48}" y="${y + 4}" class="rt start">belum ada</text>`);
    if (sc.site) parts.push(`<rect x="${ox + W - 60}" y="${y - 10}" width="60" height="20" rx="4" class="hj-tank"/><text x="${ox + W - 30}" y="${y + 4}" class="rt">tangki ${fm(d.tank, 0)} m³</text>`);
  }
  const svg = `<svg viewBox="0 -10 ${W + 140} ${D + (sc.rainDepth ? 100 : 70)}" role="img" aria-label="Denah massa ${fm(bw)} × ${fm(bd)} m, fasad panjang menghadap ${d.orient === 'us' ? 'utara dan selatan' : 'timur dan barat'}">${parts.join('')}</svg>`;
  const box = document.getElementById('hj-svg');
  if (box) box.innerHTML = svg;
  const live = document.getElementById('hj-live');
  const kpi = [
    ['Luas kaca', `${fm(n.Ag, 0)} m²`],
    ['WWR bangunan', `${fm(n.wwr * 100, 0)}%`],
    ...(sc.envelope ? [['OTTV', R ? `${fm(R.ottv)} W/m²` : 'diuji dulu']] : [['Luas lantai', `${fm(n.floorArea, 0)} m²`]]),
    ...(sc.budget ? [['Biaya', `Rp ${fm(n.cost, 0)} jt`]] : []),
    ...(sc.rainDepth ? [['Tampungan', `${fm(n.capacity, 1)} m³`]] : []),
  ];
  if (live) live.innerHTML = kpi.map(([a, b]) => `<div class="kpi"><div class="k">${a}</div><div class="v">${b}</div></div>`).join('');
}

/* ---------------- gambar ---------------- */
const tested = () => !!S.result && !S.stale;
function drawAll() {
  const sc = SCENARIOS[S.scn];
  if (sc.kind === 'tapak') drawTapak();
  else if (sc.kind === 'kebakaran') showKebakaran(tested() ? S.result.nilai : null);
  else if (sc.kind === 'hijau') drawHijau();
  else { drawRamp(); drawWc(); }
  draw3d();
}

// Model 3D dimuat hanya saat sebuah soal dibuka (three.js sekitar 580 KB), jadi beranda tetap ringan.
let view3d = null;
const load3d = () => view3d || (view3d = import('./view3d.js').catch(() => { view3d = null; return null; }));
/** Perbarui model 3D. Resolusi: modul penampil, atau null bila 3D tidak tersedia. */
async function draw3d() {
  const V = await load3d();
  const slot = document.getElementById('a3d-slot');
  if (!slot || S.screen !== 'play') return null;
  if (!V) { slot.innerHTML = '<p class="small muted">Model 3D tidak bisa dimuat. Muat ulang halaman untuk mencoba lagi.</p>'; return null; }
  const result = tested() ? S.result : null;
  const heat = result && result.nilai && result.nilai.evakuasi.adaSumber ? petaKanvas(result.nilai) : null;
  return V.show3d(slot, { scn: S.scn, design: draft(), result, heat }) ? V : null;
}

function drawTapak() {
  const sc = SCENARIOS[S.scn];
  const d = cleanTapak(sc, draft());
  const n = tapakNumbers(sc, d);
  const M = Math.max(sc.W, sc.D);
  const fs = M / 28, road = M * 0.14, pad = M * 0.06;
  const vbW = sc.W + pad * 2 + (sc.corner ? road : pad * 0), vbH = sc.D + pad + road + pad * 0.6;
  const showEnv = tested();
  const env = envelope(sc, d.floors);
  const dim = (x1, y1, x2, y2, t, tx, ty) => (Math.hypot(x2 - x1, y2 - y1) < 0.01 ? '' : `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="dim"/><text x="${tx}" y="${ty}" class="dimt" font-size="${fs * 0.8}">${t}</text>`);
  const cx = d.x + d.w / 2, cy = d.y + d.d / 2;
  const parts = [
    `<rect x="-${pad}" y="${sc.D}" width="${sc.W + pad * 2 + (sc.corner ? road : 0)}" height="${road}" class="road"/>`,
    `<text x="${sc.W / 2}" y="${sc.D + road * 0.62}" class="roadt" font-size="${fs}">JALAN</text>`,
    sc.corner ? `<rect x="${sc.W}" y="-${pad}" width="${road}" height="${sc.D + pad}" class="road"/><text x="${sc.W + road / 2}" y="${sc.D / 2}" class="roadt" font-size="${fs}" transform="rotate(90 ${sc.W + road / 2} ${sc.D / 2})">JALAN</text>` : '',
    `<rect x="0" y="0" width="${sc.W}" height="${sc.D}" class="lot"/>`,
    showEnv ? `<rect x="${env.x0}" y="${env.y0}" width="${Math.max(0, env.x1 - env.x0)}" height="${Math.max(0, env.y1 - env.y0)}" class="env ${n.over > 0 ? 'bad' : ''}"/><text x="${env.x0 + fs * 0.3}" y="${env.y0 + fs}" class="envt" font-size="${fs * 0.85}">amplop sempadan ${d.floors} lantai</text>` : '',
    `<rect x="${d.x}" y="${d.y}" width="${d.w}" height="${d.d}" class="mass" data-drag="move"/>`,
    `<text x="${cx}" y="${cy - fs * 0.2}" class="masst" font-size="${fs * 1.05}">${d.floors} lt</text><text x="${cx}" y="${cy + fs}" class="masst2" font-size="${fs * 0.8}">${fm(d.w)} × ${fm(d.d)} m</text>`,
    dim(0, cy, d.x, cy, `${fm(d.x)} m`, d.x / 2, cy - fs * 0.3),
    dim(d.x + d.w, cy, sc.W, cy, `${fm(sc.W - d.x - d.w)} m`, (d.x + d.w + sc.W) / 2, cy - fs * 0.3),
    dim(cx, 0, cx, d.y, `${fm(d.y)} m`, cx + fs * 1.4, d.y / 2 + fs * 0.3),
    dim(cx, d.y + d.d, cx, sc.D, `${fm(sc.D - d.y - d.d)} m`, cx + fs * 1.4, (d.y + d.d + sc.D) / 2 + fs * 0.3),
    `<circle cx="${d.x + d.w}" cy="${d.y + d.d}" r="${fs * 0.55}" class="handle" data-drag="size"/>`,
    `<text x="${sc.W / 2}" y="-${pad * 0.25}" class="dimt" font-size="${fs * 0.8}">${sc.W} m</text>`,
    `<g transform="translate(${-pad * 0.55} ${fs * 1.2})"><path d="M0 ${-fs} L${fs * 0.45} ${fs * 0.3} L0 0 L${-fs * 0.45} ${fs * 0.3}Z" class="north"/><text x="0" y="${fs * 1.3}" class="dimt" font-size="${fs * 0.7}">U</text></g>`,
  ];
  // Teks bertitik koordinat meter punya ukuran huruf < 1 satuan; Chrome lalu menghilangkan spasi. Teks digambar
  // dengan huruf 20 kali lebih besar lalu diperkecil lewat transform, supaya spasi dan kerning tetap benar.
  const fixText = (h) => h.replace(/<text x="([-\d.e]+)" y="([-\d.e]+)" class="([^"]+)" font-size="([\d.e]+)"(?: transform="rotate\(90 [^)]*\)")?/g,
    (m, x, y, c, f) => `<text transform="translate(${x} ${y})${m.includes('rotate(90') ? ' rotate(90)' : ''} scale(0.05)" class="${c}" font-size="${Number(f) * 20}"`);
  const svg = `<svg viewBox="${-pad} ${-pad} ${vbW} ${vbH}" role="img" aria-label="Rencana tapak: kavling ${sc.W} × ${sc.D} m, massa bangunan ${fm(d.w)} × ${fm(d.d)} m, ${d.floors} lantai" data-sc="tapak">${fixText(parts.join(''))}</svg>`;
  const box = document.getElementById('ars-svg');
  if (box) box.innerHTML = svg;
  const live = document.getElementById('ars-live');
  if (live) live.innerHTML = [
    ['Luas tapak bangunan', `${fm(n.foot, 0)} m²`],
    ['Luas total lantai', `${fm(n.gfa, 0)} m²`],
    ['Tinggi kira-kira', `${fm(n.height)} m`],
    ['Perkerasan', `${fm(n.paved, 0)} m²`],
  ].map(([k, v]) => `<div class="kpi"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
}

function drawRamp() {
  const sc = SCENARIOS[S.scn];
  const d = cleanAkses(sc, draft());
  const g = rampGeom(sc, d);
  const flat = AKSES_STD.flat;
  // potongan (tampak samping): permukaan datar awal, lintasan dan bordes berselang, permukaan datar akhir
  const total = g.run + d.bordes * g.bl + flat * 2;
  const W = Math.max(total, sc.space) * 1.04;
  const H = sc.rise * 3.2 + 60;
  const sx = 640 / W, sy = Math.min(2.2, 150 / (sc.rise + 10));
  const y0 = 30 + sc.rise * sy + 20;
  let x = 0, h = 0;
  const pts = [[0, 0], [flat, 0]];
  x = flat;
  for (let i = 0; i < g.runs; i++) {
    x += g.each; h += sc.rise / g.runs; pts.push([x, h]);
    if (i < g.runs - 1) { x += g.bl; pts.push([x, h]); }
  }
  pts.push([x + flat, h]);
  const P = pts.map(([a, b]) => `${(a * sx).toFixed(1)},${(y0 - b * sy).toFixed(1)}`).join(' ');
  const labels = [];
  let lx = flat;
  for (let i = 0; i < g.runs; i++) {
    const bad = tested() && g.each >= AKSES_STD.rampRun;
    labels.push(`<text x="${((lx + g.each / 2) * sx).toFixed(1)}" y="${(y0 + 16).toFixed(1)}" class="rt ${bad ? 'bad' : ''}">${fm(g.each / 100, 2)} m</text>`);
    lx += g.each + g.bl;
  }
  const spaceX = sc.space * sx;
  const usedX = Number.isFinite(g.used) ? Math.min(g.used, W) * sx : 640;
  const fit = g.used <= sc.space;
  const svg = `<svg viewBox="-10 0 680 ${y0 + 70}" role="img" aria-label="Potongan ram: beda tinggi ${sc.rise} cm, kemiringan 1:${fm(d.slope)}, ${d.bordes} bordes">
    <line x1="0" y1="${y0}" x2="660" y2="${y0}" class="ground"/>
    <polygon points="${P} ${(x + flat) * sx},${y0}" class="rampfill"/>
    <polyline points="${P}" class="rampline"/>
    ${labels.join('')}
    <text x="${((x + flat) * sx - 4).toFixed(1)}" y="${(y0 - h * sy - 8).toFixed(1)}" class="rt end">+${sc.rise} cm</text>
    <text x="4" y="${y0 - 8}" class="rt start">±0</text>
    <g transform="translate(0 ${y0 + 34})"><rect x="0" y="0" width="${spaceX}" height="10" class="space"/><rect x="0" y="0" width="${usedX}" height="10" class="used ${fit ? '' : 'bad'}"/>
      <text x="0" y="26" class="rt start">Ruang tersedia ${fm(sc.space / 100)} m · dipakai ${Number.isFinite(g.used) ? fm(g.used / 100, 2) + ' m' : '—'} (${d.layout === 'balik' ? 'berbalik' : 'lurus'})</text></g>
  </svg>`;
  const box = document.getElementById('ars-ramp');
  if (box) box.innerHTML = svg + `<p class="small muted" style="margin:6px 0 0">Panjang horizontal ${fm(g.run / 100, 2)} m dalam ${g.runs} lintasan · kemiringan ${fm(100 / d.slope)}%${d.layout === 'balik' ? ' · potongan digambar dibentangkan; di lapangan lintasan berbalik di bordes' : ''}</p>`;
}

function drawWc() {
  const sc = SCENARIOS[S.scn];
  const d = cleanAkses(sc, draft());
  const s = 1.1;
  const w = d.wcW * s, h = d.wcD * s, r = 76.25 * s;
  const door = d.wcDoor * s;
  // warna merah (tidak memenuhi syarat) baru tampil setelah diuji, supaya gambar tidak membocorkan jawaban
  const ok = !tested() || (d.wcW >= AKSES_STD.wcW && d.wcD >= AKSES_STD.wcD);
  const dx = Math.max(6, (w - door) / 2);
  const swing = d.wcOpen === 'luar' ? `<path d="M${dx} ${h} A${door} ${door} 0 0 0 ${dx + door} ${h + door}" class="swing"/><line x1="${dx}" y1="${h}" x2="${dx}" y2="${h + door}" class="leaf"/>`
    : d.wcOpen === 'dalam' ? `<path d="M${dx} ${h} A${door} ${door} 0 0 1 ${dx + door} ${h - door}" class="swing"/><line x1="${dx}" y1="${h}" x2="${dx}" y2="${h - door}" class="leaf"/>`
      : `<line x1="${dx + door}" y1="${h + 5}" x2="${dx + door * 2}" y2="${h + 5}" class="leaf"/>`;
  const svg = `<svg viewBox="-40 -30 ${Math.max(w, 260) + 80} ${h + door + 70}" role="img" aria-label="Denah toilet ${fm(d.wcW)} × ${fm(d.wcD)} cm">
    <rect x="0" y="0" width="${w}" height="${h}" class="room ${ok ? '' : 'bad'}"/>
    <line x1="${dx}" y1="${h}" x2="${dx + door}" y2="${h}" class="gap"/>
    ${swing}
    <rect x="${w - 48 * s}" y="8" width="${40 * s}" height="${62 * s}" rx="14" class="fix"/><text x="${w - 28 * s}" y="${8 + 75 * s}" class="rt">kloset</text>
    ${d.grab ? `<line x1="${w - 4}" y1="10" x2="${w - 4}" y2="${10 + 80 * s}" class="grab"/>` : ''}
    <rect x="8" y="8" width="${50 * s}" height="${40 * s}" rx="6" class="fix"/><text x="${8 + 25 * s}" y="${8 + 55 * s}" class="rt">wastafel</text>
    <circle cx="${w / 2}" cy="${h * 0.58}" r="${r}" class="turn ${!tested() || Math.min(d.wcW, d.wcD) >= 152.5 ? '' : 'bad'}"/>
    <text x="${w / 2}" y="${h * 0.58 + 4}" class="rt">putar Ø 152,5 cm</text>
    <text x="${w / 2}" y="-10" class="rt">${fm(d.wcW, 1)} cm</text>
    <text x="-8" y="${h / 2}" class="rt" transform="rotate(-90 -8 ${h / 2})">${fm(d.wcD, 1)} cm</text>
  </svg>`;
  const box = document.getElementById('ars-wc');
  if (box) box.innerHTML = svg;
}

/* ---------------- hasil ---------------- */
function shareInfo(R) {
  const { path, level } = levelInfo(S.scn);
  return { ...APPS.ars, track: `Jalur ${path.name}`, level, title: SCENARIOS[S.scn].title, total: R.total, grade: R.grade, passed: R.passed, ms: S.time.ms, stats: timeStats(S.time), badges: cardBadges(achievementsFor(S.scn, R, levels()), achievementById), art: SCN_ICON[S.scn] };
}

function renderResult() {
  const box = document.getElementById('ars-result');
  if (!box) return;
  if (!S.result) { box.innerHTML = ''; return; }
  if (S.stale) { box.innerHTML = '<section class="card ars-stale">Rancangan berubah. Tekan <b>Uji rancangan</b> lagi untuk melihat skor terbaru.</section>'; return; }
  const R = S.result;
  const sent = S.sent || {};
  const next = sent.unlocked;
  const fresh = (sent.fresh || []).map(achievementById).filter(Boolean);
  const status = sent.status === 'trial' ? `<span class="pill amber">⚔️ Percobaan</span> <span>${esc(trialText({ level: levelInfo(S.scn).level, guest: isGuest() }))}</span>` : sent.status === 'sending' ? '<span class="pill gray">Mengirim ke akun…</span>' : sent.status === 'ok' ? `<span class="pill green">☁ Tercatat di akun${sent.total != null && sent.total !== R.total ? ` (skor server ${sent.total})` : ''}</span>` : sent.status === 'error' ? `<span class="pill red">${esc(sent.error)}</span>` : sent.status === 'guest' ? `<span class="pill amber">👤 Skor tamu tersimpan di perangkat ini</span> <span>Masuk dengan Google untuk menyimpan skor ini ke Wall of Fame${R.passed && levelInfo(S.scn).next ? ` dan membuka Level ${levelInfo(S.scn).level + 1}` : ''}.</span>` : '<span class="pill gray">💾 Tersimpan di perangkat ini</span>';
  const nextScn = levelInfo(S.scn).next;
  box.innerHTML = `<section class="card ars-score ${R.passed ? 'pass' : 'fail'}">
    <div class="row"><div class="ars-big">${R.total}<small>/100</small></div><div><div class="ars-grade">Nilai ${R.grade} · ${R.passed ? '✓ Lulus' : `Belum lulus (ambang ${PASS_SCORE})`}</div><div class="row small" style="margin-top:4px">${status}</div></div><span class="spacer"></span>
      ${nextScn && (next || isUnlocked(nextScn, levels(), owner())) ? `<button class="btn" data-action="play" data-scn="${nextScn}">Level berikutnya →</button>` : ''}${sent.status === 'guest' ? loginBtn(R.passed ? 'Masuk & simpan skor' : 'Masuk dengan Google') : ''}${R.passed && C.state === 'on' ? '<button class="btn ghost" data-action="fame">🏆 Wall of Fame</button>' : ''}<button class="btn ghost" data-action="home">Menu</button></div>
    ${timeLine(S.scn, S.time, { trial: sent.status === 'trial', retry: SCENARIOS[S.scn].kind === 'kebakaran' ? 'Tekan <b>Kosongkan</b>' : 'Tekan <b>Mulai ulang</b>' })}
    ${R.capped ? `<p class="ars-cap">⚠ ${esc(R.capped)}</p>` : ''}
    ${next ? `<p class="ars-unlock">🔓 Level ${levelInfo(next).level} terbuka: <b>${esc(SCENARIOS[next].title)}</b></p>` : ''}
    ${fresh.length ? `<div class="new-ach">${fresh.map((a) => `<span class="pill" title="${esc(a.desc)}">${a.icon} ${esc(a.name)}</span>`).join('')}</div>` : ''}
  </section>
  ${duelAfter(S.scn, R)}
  ${R.passed ? socialNudge(C.state, C.me) + shareCard(shareInfo(R)) : ''}
  <section class="card"><h3>Pembahasan per kriteria</h3><div class="ars-crit">${R.kriteria.map((k) => `<details ${k.poin < k.maks ? 'open' : ''} class="${k.poin === k.maks ? 'ok' : k.poin > 0 ? 'mid' : 'bad'}"><summary><span class="ars-cn">${esc(k.judul)}</span><span class="ars-cp">${k.poin}/${k.maks}</span></summary>
      <div class="ars-cd"><div><span class="k">Rancangan Anda</span>${esc(k.anda)}</div><div><span class="k">Syarat</span>${esc(k.syarat)}</div><p>${esc(k.jelas)}</p><p class="small muted">Acuan: ${esc(k.acuan)}</p></div></details>`).join('')}</div>
    <p class="small muted" style="margin-bottom:0">${SCENARIOS[S.scn].kind === 'hijau' ? 'Latihan mandiri, bukan pemeriksaan resmi. OTTV memakai rumus dan faktor radiasi matahari Jakarta dari SNI 6389:2020, dengan penyederhanaan: SC efektif peneduh diringkas menjadi empat pilihan P/H, nilai U dan SC kaca serta harga material adalah contoh. Untuk proyek nyata pakai data produk dan perhitungan lengkap.' : SCENARIOS[S.scn].kind === 'kebakaran' ? 'Latihan mandiri, bukan pemeriksaan resmi. Penilaian memakai angka Permen PU 26/PRT/M/2008, Permenaker 04/1980, dan NFPA 10 dengan penyederhanaan: satu lantai di permukaan tanah dan jarak tempuh dihitung pada grid 25 cm. Garis putus-putus di denah adalah jalur dari titik terjauh ke eksit.' : 'Latihan mandiri, bukan pemeriksaan resmi. Angka KRK di skenario ini adalah contoh; untuk proyek nyata pakai KRK/RDTR daerah dan peraturan terbaru.'}</p></section>`;
}

function runTest() {
  const design = JSON.parse(JSON.stringify(draft()));
  const res = score(S.scn, design);
  S.result = res; S.stale = false; S.sent = null;
  submit(S.scn, design, res);
  drawAll();
  renderResult();
  const scn = S.scn;
  const still = () => S.result === res && S.scn === scn && S.screen === 'play'; // belum pindah layar atau menguji ulang
  const finale = (scroll) => {
    if (!still()) return;
    if (scroll) document.getElementById('ars-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (res.passed) {
      const { level, next, path } = levelInfo(scn);
      celebrate({ level, total: res.total, last: !next, path: `Jalur ${path.name}`, trial: isTrial(scn) });
    }
  };
  // animasi di model 3D dulu, lalu skor. Bila pemain menggulir sendiri selama animasi, layarnya tidak dipindahkan lagi.
  draw3d().then((V) => {
    if (!still()) return;
    let moved = false;
    const mark = () => { moved = true; };
    const off = () => ['wheel', 'touchmove'].forEach((t) => window.removeEventListener(t, mark));
    if (!V || !V.play3d((ok) => { off(); if (ok) finale(!moved); })) { finale(true); return; }
    ['wheel', 'touchmove'].forEach((t) => window.addEventListener(t, mark, { passive: true }));
    document.getElementById('a3d-slot').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

function changed() {
  save();
  if (S.result) { S.stale = true; renderResult(); }
  if (SCENARIOS[S.scn].kind !== 'kebakaran') drawAll(); else draw3d(); // editor kebakaran menggambar ulang denahnya sendiri
}

/* ---------------- Wall of Fame ---------------- */
const initials = (name) => esc(String(name || '?').trim().charAt(0).toUpperCase() || '?');
const avatarHtml = (photo, name, cls = '') => (photo ? `<img class="ava-s ${cls}" src="${esc(photo)}" alt="" loading="lazy">` : `<span class="ava-s ava-i ${cls}" aria-hidden="true">${initials(name)}</span>`);
const when = (ts) => { const d = new Date(ts); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : ''; };
const SOCIALS = [{ k: 'ig', name: 'Instagram', short: 'IG' }, { k: 'fb', name: 'Facebook', short: 'FB' }, { k: 'x', name: 'X', short: 'X' }, { k: 'li', name: 'LinkedIn', short: 'in' }];
const socialLinks = (links) => {
  const l = links || {};
  const out = SOCIALS.filter((s) => typeof l[s.k] === 'string' && /^https:\/\/(www\.)?(instagram\.com|facebook\.com|x\.com|linkedin\.com)\//.test(l[s.k]))
    .map((s) => `<a class="soc soc-${s.k}" href="${esc(l[s.k])}" target="_blank" rel="noopener noreferrer nofollow ugc" title="${s.name}" aria-label="${s.name}">${s.short}</a>`);
  return out.length ? `<span class="socs">${out.join('')}</span>` : '';
};

/** Level untuk tombol ajakan: level yang sedang dipilih bila terbuka dan belum lulus, kalau tidak level terbuka pertama yang belum lulus, kalau semua lulus Level 1 jalur pertama. */
const fameStartScn = () => {
  const lv = levels();
  if (S.scn && SCENARIOS[S.scn] && unlocked(S.scn) && !isPassed(S.scn, lv)) return S.scn;
  return ALL_SCNS.find((k) => unlocked(k) && !isPassed(k, lv)) || PATHS[0].scns[0];
};
const startLabel = (k) => { const { path, level } = levelInfo(k); return `${path.name} · Level ${level}`; };

/** Papan peringkat yang belum berisi arsitek: ajakan bermain, tanpa data contoh. */
function fameEmpty() {
  const k = fameStartScn();
  return `<div class="fame-empty"><span class="fame-empty-ic" aria-hidden="true">🏆</span><div><b>Belum ada arsitek yang tercatat di papan peringkat.</b>
    <p class="muted small">Jadilah yang pertama! Selesaikan satu level dengan skor minimal ${PASS_SCORE}, dan nama Anda tampil di sini.</p>
    <button class="btn" data-action="play" data-scn="${k}">Mulai bermain →</button> <span class="muted small">${esc(startLabel(k))}</span></div></div>`;
}

/** Ajakan di bawah papan yang sudah berisi: tantang pemain untuk naik peringkat. */
function fameChallenge() {
  const k = fameStartScn();
  return `<div class="fame-empty fame-cta"><span class="fame-empty-ic" aria-hidden="true">📐</span><div><b>Mau namamu ada di sini?</b>
    <p class="muted small">Setiap level yang lulus (skor minimal ${PASS_SCORE}) menaikkan peringkat Anda. Skor terbaik yang dipakai, jadi coba lagi kapan saja.</p>
    <button class="btn" data-action="play" data-scn="${k}">Main sekarang →</button> <span class="muted small">${esc(startLabel(k))}</span></div></div>`;
}

/** Baris juara level yang masih kosong: ajak bermain level itu, atau tunjukkan syarat bukanya. */
function fameLevelEmpty(k) {
  if (!unlocked(k)) return `<span class="muted small">Belum ada yang tercatat. 🔒 ${esc(lockMsg(k))}.</span>`;
  return `<span class="fame-lv-empty"><span class="muted small">Belum ada yang tercatat. Jadilah yang pertama!</span> <button class="linkbtn" data-action="play" data-scn="${k}">Main level ini →</button></span>`;
}

function viewFame() {
  if ((C.state === 'on' || isGuest()) && !C.fame && C.fameState !== 'loading' && C.fameState !== 'error') loadFame();
  const F = C.fame;
  let board;
  if (C.state !== 'on' && !isGuest()) board = `<section class="card"><h3>Papan peringkat</h3><p class="muted small">Wall of Fame membutuhkan penyimpanan akun. Saat ini skor hanya tersimpan di perangkat ini.</p><button class="btn" data-action="play" data-scn="${fameStartScn()}">Mulai bermain →</button></section>`;
  else if (!F) board = `<section class="card"><h3>Papan peringkat</h3><p class="muted small">${C.fameState === 'error' ? 'Wall of Fame tidak bisa dimuat. Coba lagi nanti.' : 'Memuat Wall of Fame…'}</p></section>`;
  else {
    const players = F.players.length ? `<table class="fame-table"><thead><tr><th>#</th><th>Arsitek</th><th class="num">Level lulus</th><th class="num">Total poin</th><th class="num" title="Bonus kecepatan dari semua level. Tidak menambah skor">⚡ Bonus</th><th class="num">Lencana</th></tr></thead><tbody>
      ${F.players.map((p) => `<tr class="${p.me ? 'me' : ''}"><td>${p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : p.rank}</td><td><span class="fame-who">${avatarHtml(p.photo, p.name)}<span>${esc(p.name)}${p.me ? ' <span class="pill">Anda</span>' : ''}</span>${socialLinks(p.links)}</span></td><td class="num">${p.passed}</td><td class="num">${p.points}</td><td class="num">${p.bonus ? `+${p.bonus}` : ''}</td><td class="num">${p.badges}</td></tr>`).join('')}</tbody></table>${fameChallenge()}` : fameEmpty();
    const champs = PATHS.map((p) => `<div class="fame-path"><h4>${p.icon} ${esc(p.name)}</h4>${p.scns.map((k, i) => { const list = F.levels[k] || []; return `<div class="fame-lv"><span class="fame-lvn">Level ${i + 1} · ${esc(SCENARIOS[k].short)}</span>${list.length ? list.map((x, j) => `<span class="fame-champ ${x.me ? 'me' : ''}">${['🥇', '🥈', '🥉'][j]} ${avatarHtml(x.photo, x.name, 'xs')} ${esc(x.name)} <b>${x.best}</b>${champTime(x.ms)}</span>`).join('') : fameLevelEmpty(k)}${fastLine(F.fast && F.fast[k])}</div>`; }).join('')}</div>`).join('');
    const recent = F.recent.length ? `<ul class="log">${F.recent.map((r) => { const a = achievementById(r.id); return a ? `<li><span class="wk">${a.icon}</span><b>${esc(r.name)}</b> meraih <b>${esc(a.name)}</b> <span class="muted small">${esc(when(r.at))}</span></li>` : ''; }).join('')}</ul>` : '<p class="muted small">Belum ada pencapaian yang tercatat. Lencana pertama bisa jadi milik Anda.</p>';
    board = `<section class="card"><h3>Papan peringkat ArsitekSim</h3><p class="muted small" style="margin-top:0">Diurutkan menurut jumlah level lulus (skor minimal ${PASS_SCORE}), lalu total skor terbaik di semua level. Bila sama, bonus kecepatan ⚡ yang menentukan. Di tiap level, skor yang sama diurutkan menurut waktu bermain.</p>${players}</section><div class="grid2"><section class="card"><h3>Juara tiap level</h3>${champs}</section><section class="card"><h3>Pencapaian terbaru</h3>${recent}</section></div>`;
  }
  const show = !C.me || C.me.showInFame;
  const mine = new Set(myAch());
  const lv = levels();
  return `<div class="stack">
    <section class="card row fame-head"><div><div class="kicker">OCTONAUT ARSITEKSIM</div><h1 style="margin:2px 0">🏆 Wall of Fame</h1><p class="muted" style="margin:0">Arsitek terbaik, juara tiap level, dan pencapaian terbaru. Yang tampil hanya nama depan dan inisial, serta foto bila Anda mengisinya (foto hanya terlihat oleh pemain yang masuk). Email tidak pernah ditampilkan. Papan ini juga bisa dibuka tanpa login di <a href="/arsitek/wall-of-fame">projectsim.octonaut.id/arsitek/wall-of-fame</a>.</p></div><span class="spacer"></span><button class="btn ghost" data-action="home">Kembali ke menu</button></section>
    ${isGuest() ? `<section class="card row guest-cta"><div style="flex:1 1 320px"><b>Mau namamu ada di sini?</b><div class="muted small">Mainkan Level 1 tanpa login, raih skor minimal ${PASS_SCORE}, lalu masuk dengan Google untuk menyimpan skor ke Wall of Fame.</div></div>${loginBtn()}</section>` : ''}
    ${C.state === 'on' ? `<label class="toggle fame-opt"><input type="checkbox" data-action="show-fame" ${show ? 'checked' : ''}><span><b>Tampilkan saya di Wall of Fame</b><br><span class="small muted">Pengaturan ini berlaku juga di Project Sim. Foto dan tautan media sosial diatur di <a href="/">Wall of Fame Project Sim</a>.</span></span></label>` : ''}
    ${board}
    <section class="card"><h3>Semua lencana (${mine.size} dari ${ACHIEVEMENTS.length})</h3><div class="ars-badges">${ACHIEVEMENTS.map((a) => `<div class="ars-badge ${mine.has(a.id) ? 'on' : ''}"><span class="ico">${a.icon}</span><div><b>${esc(a.name)}</b><div class="small muted">${esc(a.desc)}</div></div></div>`).join('')}</div></section>
    <section class="card"><h3>Skor terbaik saya per level</h3>
      ${PATHS.map((p) => `<div class="fame-path"><h4>${p.icon} ${esc(p.name)}</h4>${p.scns.map((k, i) => { const l = lv[k]; return `<div class="costline"><span>Level ${i + 1} · ${esc(SCENARIOS[k].short)}</span><span>${!unlocked(k) ? '🔒 terkunci' : l && l.best >= 0 ? `${isPassed(k, lv) ? '✓' : '✗'} ${l.best} (${esc(l.grade || '-')})${l.fast ? ` · ⏱ ${fmtClock(l.fast)}` : ''}${l.bonus ? ` · ⚡ +${l.bonus}` : ''}${l.attempts ? ` · ${l.attempts} percobaan` : ''}` : `<button class="linkbtn" data-action="play" data-scn="${k}">Mainkan →</button>`}</span></div>`; }).join('')}</div>`).join('')}
    </section>
  </div>`;
}

/* ---------------- interaksi ---------------- */
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b || b.tagName === 'INPUT') return;
  const a = b.dataset.action;
  if (handleDuelShare(b)) return;
  if (a === 'duel-close') { Duel.close(); if (S.screen === 'play' && !unlocked(S.scn)) { S.screen = 'home'; S.result = null; } render(); return; }
  if (a === 'home') { S.screen = 'home'; S.result = null; render(); }
  else if (a.startsWith('share-')) handleShare(a, b);
  else if (a === 'social-later') { snoozeSocial(); renderResult(); }
  else if (a === 'fame') { S.screen = 'fame'; C.fame = null; C.fameState = null; render(); }
  else if (a === 'play' || a === 'duel-play') {
    const scn = a === 'play' ? b.dataset.scn : Duel.get().scn;
    if (!SCENARIOS[scn]) return;
    if (!unlocked(scn)) {
      const { level } = levelInfo(scn);
      if (isGuest()) { S.screen = 'home'; render(); alertNote(`Level ${level} terbuka untuk pemain yang sudah masuk. Sebagai tamu, Anda bisa memainkan Level 1 setiap jalur. Masuk dengan Google untuk membuka level berikutnya.`); return; }
      alertNote(`Level ${level} masih terkunci. Raih skor ${PASS_SCORE} di Level ${level - 1} lebih dulu.`); return;
    }
    S.screen = 'play'; S.scn = scn; S.result = null; S.stale = false; S.sent = null; render();
  } else if (a === 'test') runTest();
  else if (a === 'reset') { L.drafts[S.scn] = blankDesign(S.scn); L.times[S.scn] = 0; save(); S.result = null; render(); }
});

function alertNote(t) {
  let n = document.getElementById('ars-note');
  if (!n) { n = document.createElement('div'); n.id = 'ars-note'; n.className = 'ars-toast'; n.setAttribute('role', 'status'); document.body.appendChild(n); }
  n.textContent = t; n.classList.add('on');
  clearTimeout(alertNote.t); alertNote.t = setTimeout(() => n.classList.remove('on'), 3200);
}

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.action === 'show-fame') {
    const v = el.checked;
    if (C.me) C.me.showInFame = v;
    cloud.api('/api/profile', { showInFame: v }).then(() => { C.fame = null; loadFame(); }).catch(() => {});
    return;
  }
  onField(el);
});
document.addEventListener('input', (e) => { if (e.target.type === 'number') onField(e.target); });

function onField(el) {
  const f = el.dataset && el.dataset.f;
  if (!f || S.screen !== 'play') return;
  const d = draft();
  if (el.type === 'checkbox') d[f] = el.checked;
  else if (el.tagName === 'SELECT') d[f] = el.value;
  else d[f] = el.value === '' ? '' : Number(el.value);
  changed();
}

// seret massa bangunan di rencana tapak (pointer events; elemen SVG digambar ulang, jadi pendengar ada di dokumen)
function svgPoint(svg, ev) {
  const pt = svg.createSVGPoint();
  pt.x = ev.clientX; pt.y = ev.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}
document.addEventListener('pointerdown', (e) => {
  const t = e.target.closest && e.target.closest('[data-drag]');
  if (!t || S.screen !== 'play') return;
  const svg = t.ownerSVGElement;
  const p = svgPoint(svg, e);
  const d = draft();
  S.drag = { mode: t.dataset.drag, sx: p.x, sy: p.y, x: Number(d.x), y: Number(d.y), w: Number(d.w), d: Number(d.d) };
  e.preventDefault();
});
document.addEventListener('pointermove', (e) => {
  if (!S.drag) return;
  const svg = document.querySelector('#ars-svg svg');
  if (!svg) return;
  const sc = SCENARIOS[S.scn];
  const p = svgPoint(svg, e);
  const g = S.drag, d = draft();
  const step = (v) => Math.round(v * 2) / 2;
  const dx = p.x - g.sx, dy = p.y - g.sy;
  if (g.mode === 'move') {
    d.x = Math.min(Math.max(step(g.x + dx), 0), sc.W - g.w);
    d.y = Math.min(Math.max(step(g.y + dy), 0), sc.D - g.d);
  } else {
    d.w = Math.min(Math.max(step(g.w + dx), 1), sc.W - g.x);
    d.d = Math.min(Math.max(step(g.d + dy), 1), sc.D - g.y);
  }
  for (const k of ['x', 'y', 'w', 'd']) { const inp = document.querySelector(`[data-f="${k}"]`); if (inp && Number(inp.value) !== d[k]) inp.value = d[k]; }
  changed();
});
const endDrag = () => { S.drag = null; };
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);

/* ---------------- mulai ---------------- */
const q = new URLSearchParams(location.search).get('level');
if (q && SCENARIOS[q]) { S.scn = q; }
if (Duel.fresh) { S.scn = Duel.get().scn; S.screen = 'play'; }
render();
initCloud().then(() => { if (q && SCENARIOS[q] && unlocked(q)) { S.screen = 'play'; render(); } });
