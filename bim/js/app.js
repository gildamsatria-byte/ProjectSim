// Antarmuka BIMSim. Tanpa framework dan tanpa skrip inline (sesuai CSP); semua tombol memakai data-action.
// Isian disimpan di perangkat (localStorage). Hasil pemeriksaan dikirim ke /api/bim-result, lalu server menilai ulang
// isian dengan mesin yang sama (engine.js) sebelum mencatat skor terbaik, membuka level, dan memberi pencapaian.
import {
  SCENARIOS, PATHS, ALL_SCNS, PASS_SCORE, score, levelInfo, isUnlocked, isPassed, summarizeLevels,
  ACHIEVEMENTS, achievementById, achievementsFor, colsOf, colActive, clean,
} from './engine.js';
import { LEVEL_3D, DISIPLIN } from './level3d.js';
import * as cloud from '/js/cloud.js';
import { loginUrl, cloudState, guestOpen, queue } from '/js/guest.js';
import { celebrate } from '/js/celebrate.js';
import { socialNudge, snoozeSocial } from '/js/social-nudge.js';
import { shareCard, handleShare, cardBadges, APPS } from '/js/share.js';
import { cleanMs, mergeTime, runTime, stopwatch, clockChip, targetPill, timeLine, timeStats, fastLine, champTime, fmtClock } from '/js/speed.js';
import { openDuel, duelBanner, duelResult, duelCard, duelOutcome, bestRun, trialText, handleDuelShare, DUEL_PARAM } from '/js/challenge.js';

const KEY = 'bimsim_v1';
// Mode tamu: bila server menjawab 401 (belum masuk), hanya Level 1 tiap peran yang bisa dimainkan dan skor disimpan
// di perangkat. Login diminta saat pemain ingin menyimpan skor ke Wall of Fame. Alamat halaman masuk mengikuti
// mekanisme tamu bersama Project Sim dan ArsitekSim (js/guest.js): /masuk?next=<halaman ini>.
const LOGIN_URL = loginUrl('/bim/' + (new URLSearchParams(location.search).has(DUEL_PARAM) ? location.search : ''));
// Isian yang diperiksa tamu. Dikirim ke /api/bim-result setelah login; server menilai ulang.
const GUEST_RESULTS = queue('bimsim_pending_v1');
const app = document.getElementById('app');
const top = document.getElementById('topinfo');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------------- penyimpanan lokal ---------------- */
function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
const L = Object.assign({ drafts: {}, rows: [], ach: [], times: {} }, load());
function save() { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch (e) { /* penyimpanan penuh */ } }

/* ---------------- keadaan ---------------- */
const C = { state: 'loading', levels: {}, achievements: [], me: null, fame: null, fameState: null };
const S = { screen: 'home', scn: null, result: null, time: null, sent: null, stale: false, focus: null };

// Tantangan dari teman (?tantang=...): levelnya langsung terbuka di layar main.
const Duel = openDuel('bim', { known: (k) => ALL_SCNS.includes(k) });

const levels = () => (C.state === 'on' ? C.levels : summarizeLevels(L.rows));
const owner = () => C.state === 'on' && !!(C.me && C.me.owner);
const guest = () => C.state === 'guest';
const unlocked = (scn) => Duel.opens(scn) || (guest() ? guestOpen(levelInfo(scn).level) : isUnlocked(scn, levels(), owner()));
/** Percobaan tantangan di level yang syarat skornya belum terpenuhi: tidak dicatat di perangkat maupun di akun. */
const isTrial = (scn) => C.state !== 'loading' && Duel.covers(scn) && !isUnlocked(scn, levels(), owner());
const myAch = () => (C.state === 'on' ? C.achievements.map((a) => a.id) : L.ach.map((a) => a.id));
/** Isian level aktif. L.times[scn] = waktu bermain (ms) untuk isian ini; tidak ada bila isiannya dimulai sebelum waktu dicatat. */
function draft() {
  const d = L.drafts[S.scn] || (L.drafts[S.scn] = clean(SCENARIOS[S.scn], {}));
  if (L.times[S.scn] === undefined && JSON.stringify(d) === JSON.stringify(clean(SCENARIOS[S.scn], {}))) L.times[S.scn] = 0;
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
    const r = await cloud.api('/api/bim-progress');
    C.state = cloudState(r);
    if (C.state === 'on') {
      C.levels = r.json.levels || {}; C.achievements = r.json.achievements || []; C.me = r.json.me || null;
      // skor yang diraih sebagai tamu sebelum masuk
      const done = await GUEST_RESULTS.flush((rec) => cloud.api('/api/bim-result', rec));
      const last = done[done.length - 1];
      if (last) { C.levels = last.levels || C.levels; C.achievements = last.achievements || C.achievements; }
    }
  } catch (e) { C.state = 'off'; }
  render();
}

async function loadFame() {
  if (C.state !== 'on' && !guest()) return; // tamu melihat versi publik (nama tampilan dan skor)
  C.fameState = 'loading';
  try {
    const r = await cloud.api('/api/bim-fame');
    if (r.status === 200) { C.fame = r.json; C.fameState = 'ok'; } else C.fameState = 'error';
  } catch (e) { C.fameState = 'error'; }
  if (S.screen === 'fame') render();
}

function recordLocal(scn, res) {
  const row = L.rows.find((r) => r.scn === scn);
  const time = mergeTime(row || {}, scn, { total: res.total, ms: S.time.ms, passed: res.passed });
  if (row) { row.attempts++; Object.assign(row, time); if (res.total > row.best) { row.best = res.total; row.grade = res.grade; } } else L.rows.push({ scn, role: 'bim', best: res.total, grade: res.grade, attempts: 1, ...time });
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
  S.sent = { status: C.state === 'on' ? 'sending' : guest() ? 'guest' : 'local', fresh, unlocked: !guest() && next && isUnlocked(next, after) && !isUnlocked(next, before, owner()) ? next : null };
  if (guest()) GUEST_RESULTS.add({ scn, design: JSON.parse(JSON.stringify(design)), ms });
  if (C.state !== 'on') return;
  try {
    const r = await cloud.api('/api/bim-result', { scn, design, ms });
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
  else if (S.screen === 'play' && S.scn) { app.innerHTML = viewPlay(); renderResult(); draw3d(); }
  else app.innerHTML = viewHome();
  window.scrollTo({ top: 0 });
}

const cloudDot = () => (C.state === 'on' ? '<span class="cloud-dot on" title="Skor tersimpan di akun Anda">☁ akun</span>' + (owner() ? ' <span class="cloud-dot on" title="Akun pemilik: semua level terbuka">🔓 mode pemilik</span>' : '') : C.state === 'off' ? '<span class="cloud-dot" title="Skor hanya tersimpan di perangkat ini">💾 lokal</span>' : guest() ? `<a class="cloud-dot" href="${LOGIN_URL}" title="Masuk untuk menyimpan skor ke Wall of Fame">👤 tamu · masuk</a>` : '');
const guestNote = (lead) => `<section class="card bim-guest row"><span style="font-size:24px">👤</span><div style="flex:1 1 300px"><b>${lead}</b><div class="muted small">Sebagai tamu, Level 1 tiap peran bisa dimainkan dan skor tersimpan di perangkat ini. Masuk dengan akun Google untuk menyimpan skor ke Wall of Fame dan membuka level berikutnya.</div></div><a class="btn" href="${LOGIN_URL}">Masuk dengan Google</a></section>`;
const fameBtn = () => '<button class="linkbtn" data-action="fame" title="Wall of Fame dan pencapaian">🏆 Wall of Fame</button>';
function renderTop() {
  const chip = S.screen === 'play' && S.scn ? clockChip(S.scn, playMs()) : '';
  top.innerHTML = chip + cloudDot() + (S.screen === 'home' ? fameBtn() : S.screen === 'fame' ? '<button class="linkbtn" data-action="home">Menu</button>' : '<button class="linkbtn" data-action="home">Menu</button>' + fameBtn());
}

const KIND_NAME = { ifc: 'Kelas & properti IFC', review: 'Review model', naming: 'Penamaan container', qc: 'Quality control', clash: 'Koordinasi desain', bep: 'Menyusun BEP', midp: 'TIDP & MIDP', cde: 'Alur CDE' };

/** Ilustrasi garis bergaya model BIM untuk hero beranda: gedung isometrik bertingkat, grid, dan penanda clash. */
const HERO_ART = `<svg class="ars-hero-art bim-hero-art" viewBox="0 0 420 230" fill="none" aria-hidden="true">
  <g class="ha-thin"><path d="M20 200 210 120l190 80" /><path d="M20 200 210 280" stroke-dasharray="2 4"/><path d="M60 183 250 263M100 166l190 80M140 149l190 80M180 132l190 80" stroke-dasharray="2 5"/></g>
  <g class="ha-main"><path d="M150 160V70l60-26 60 26v90l-60 26z"/><path d="M210 186V96M150 70l60 26 60-26"/>
    <path d="M150 100l60 26 60-26M150 130l60 26 60-26"/></g>
  <g class="ha-dim"><path d="M290 70v90M285 70h10M285 160h10"/></g>
  <circle class="ha-sun" cx="236" cy="118" r="9"/><path class="ha-sun" d="M226 108l20 20M246 108l-20 20"/>
  <text class="ha-t" x="300" y="118">CLASH</text><text class="ha-t" x="40" y="60">IFC4 · ISO 19650</text>
</svg>`;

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
    + (R.passed ? duelCard({ app: 'bim', scn, ...bestRun(R.total, S.time.ms, (lv[scn] || {}).best || 0, (lv[scn] || {}).ms || null), me: C.state === 'on' ? C.me : null, ...duelInfo(scn), back: ch && duelOutcome(ch.skor, R.total, true, ch.waktu, S.time.ms) === 'menang' ? ch : null }) : '');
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
    const stat = !ok ? `<span class="tile-lock">🔒 ${guest() ? 'Masuk untuk membuka' : `Skor ${PASS_SCORE} di Level ${n - 1}`}</span>` : l && l.best >= 0 ? `<span class="tile-score ${pass ? 'pass' : ''}">${pass ? '✓ Lulus' : 'Belum lulus'} · terbaik ${l.best}</span>` : '<span class="tile-score">Belum dimainkan</span>';
    return `<button class="ars-tile ${ok ? '' : 'is-locked'}" data-action="play" data-scn="${k}" ${ok ? '' : 'aria-disabled="true"'} aria-label="${ok ? 'Mainkan' : 'Terkunci:'} Level ${n} ${esc(sc.title)}">
      ${has3d(k) ? `<img class="ars-tile-img" src="/assets/bim3d/${k}.jpg" alt="" width="480" height="270" loading="lazy">` : `<span class="ars-tile-img bim-tile-doc" aria-hidden="true">${sc.icon}</span>`}<span class="tile-badge">Level ${n}</span><span class="ars-tile-t">${esc(sc.title)}</span><span class="muted small">${esc(KIND_NAME[sc.kind])} · ${esc(sc.short)}</span>${stat}</button>`;
  };
  const pathCard = (p) => {
    const done = p.scns.filter((k) => isPassed(k, lv)).length;
    return `<section class="path long"><div class="path-h"><span class="path-k">${p.icon} Peran · ${done} dari ${p.scns.length} level lulus</span><h3>${esc(p.name)}</h3><p class="muted small">${esc(p.desc)}</p>
      <div class="bar path-bar"><i style="width:${(done / p.scns.length) * 100}%"></i></div></div>
      <div class="path-levels">${p.scns.map((k, i) => tile(k, i + 1)).join('')}</div></section>`;
  };
  const badges = ach.map((id) => achievementById(id)).filter(Boolean);
  return `<div class="stack">
    ${duelTop('Terima tantangan →')}
    <section class="ars-hero">${HERO_ART}
      <div class="kicker">OCTONAUT ACADEMY · BIM ACADEMY · ISO 19650</div>
      <h1>BIMSim</h1>
      <p>Latihan pekerjaan BIM sesuai peran: review model, quality control, membuat BEP, menyusun MIDP dan TIDP, dan koordinasi desain. Setiap level berisi keputusan nyata. Sistem menilainya 0 sampai 100 dan menjelaskan setiap jawaban beserta acuannya.</p>
      <div class="row small"><span class="pill">${passed} dari ${ALL_SCNS.length} level lulus</span><span class="pill">${badges.length} lencana</span>${C.state === 'off' ? '<span class="pill gray">Skor tersimpan di perangkat ini</span>' : ''}<span class="spacer"></span><button class="btn ghost" data-action="fame">🏆 Wall of Fame</button></div>
    </section>
    ${guest() ? guestNote('Coba dulu tanpa login.') : ''}
    <p class="muted small" style="margin:0">Pilih peran, lalu mulai dari Level 1. Raih skor minimal <b>${PASS_SCORE}</b> untuk membuka level berikutnya di peran itu. Skor terbaik yang dipakai, jadi percobaan ulang tidak mengunci kembali level.</p>
    <div class="paths bim-paths">${PATHS.map(pathCard).join('')}</div>
    ${badges.length ? `<section class="card"><h3>Lencana saya</h3><div class="jr-badges">${badges.map((a) => `<span class="pill" title="${esc(a.desc)}">${a.icon} ${esc(a.name)}</span>`).join('')}</div></section>` : ''}
    <section class="card small muted">Kode penamaan, status, dan revisi mengikuti pola ISO 19650-2 dan Lampiran Nasional Inggris yang lazim dipakai di Indonesia. Nama proyek, perusahaan, dan isi EIR adalah contoh. Ingin berlatih manajemen proyek atau skenario arsitek? Buka <a href="/">Project Sim</a> atau <a href="/arsitek/">ArsitekSim</a>.</section>
  </div>`;
}

/* ---------------- layar main ---------------- */
function namePreview(sc, v) {
  const part = (f) => (v[f] ? esc(v[f]) : '<i>__</i>');
  return `<code class="bim-name">${esc(sc.naming.proyek)}-${esc(sc.naming.pembuat)}-${part('vol')}-${part('lvl')}-${part('tipe')}-${part('peran')}-000${esc(String(sc.rows.findIndex((r) => r.id === v._id) + 1))}</code>`;
}

const has3d = (scn) => LEVEL_3D.includes(scn);

function rowMark(row) {
  if (!S.result || S.stale) return '';
  const R = S.result;
  const bad = R.kriteria.some((k) => k.salahRows.includes(row.id));
  return bad ? '<span class="bim-mark bad" title="Ada yang belum tepat, lihat pembahasan">✗</span>' : '<span class="bim-mark ok" title="Tepat">✓</span>';
}

function rowHtml(sc, row, i) {
  const v = draft()[row.id];
  const fields = colsOf(sc, row).map((c) => {
    const opts = c.f === 'pilih' ? row.opts : c.opts;
    const on = colActive(sc, c, v);
    return `<label class="bim-f ${on ? '' : 'off'}"><span>${esc(c.label)}</span><select data-row="${row.id}" data-f="${c.f}" ${on ? '' : 'disabled'}><option value="">Pilih…</option>${opts.map(([k, t]) => `<option value="${esc(k)}" ${v[c.f] === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  }).join('');
  const filled = colsOf(sc, row).filter((c) => colActive(sc, c, v)).every((c) => v[c.f]);
  return `<div class="bim-row ${filled ? 'done' : ''} ${S.focus === row.id ? 'focus' : ''}" id="row-${row.id}" data-action="focus" data-row="${row.id}">
    <div class="bim-rh"><span class="bim-no">${i + 1}</span><div><b>${esc(row.name)}</b>${row.meta ? `<div class="muted small">${esc(row.meta)}</div>` : ''}${sc.kind === 'naming' ? namePreview(sc, { ...v, _id: row.id }) : ''}</div>${has3d(S.scn) ? `<button type="button" class="linkbtn bim-see" data-action="see" data-row="${row.id}" aria-label="Lihat nomor ${i + 1} di model 3D">Lihat 3D</button>` : ''}${rowMark(row)}</div>
    <div class="bim-fields">${fields}</div></div>`;
}

function planSvg(sc) {
  const P = sc.plan;
  const pad = 1.2, k = 22;
  const W = (P.W + pad * 2) * k, H = (P.D + pad * 2) * k;
  const X = (x) => ((x + pad) * k).toFixed(1), Y = (y) => ((y + pad) * k).toFixed(1);
  const rooms = P.rooms.map(([x, y, w, h, n]) => `<rect class="bim-room" x="${X(x)}" y="${Y(y)}" width="${(w * k).toFixed(1)}" height="${(h * k).toFixed(1)}"/><text class="bim-rt" x="${X(x + w / 2)}" y="${Y(y + h / 2)}">${esc(n)}</text>`).join('');
  const marks = sc.rows.map((r, i) => {
    if (!r.at) return '';
    const v = draft()[r.id];
    const flagged = sc.kind === 'clash' ? v.status === 'asli' : v.temuan && v.temuan !== 'ok';
    const done = sc.kind === 'clash' ? !!v.status : !!v.temuan;
    return `<g class="bim-pin ${done ? 'done' : ''} ${flagged ? 'flag' : ''} ${S.focus === r.id ? 'focus' : ''}" data-action="focus" data-row="${r.id}"><circle cx="${X(r.at[0])}" cy="${Y(r.at[1])}" r="11"/><text x="${X(r.at[0])}" y="${Y(r.at[1])}">${i + 1}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Denah dengan penanda temuan"><rect class="bim-site" x="${X(0)}" y="${Y(0)}" width="${(P.W * k).toFixed(1)}" height="${(P.D * k).toFixed(1)}"/>${rooms}${marks}</svg>`;
}

const TASK = {
  ifc: 'Tetapkan kelas IFC dan properti yang diminta EIR untuk setiap elemen.',
  review: 'Tandai setiap elemen: tidak ada masalah, atau jenis masalahnya. Lokasinya ada di model 3D.',
  naming: 'Lengkapi kode nama setiap file. Pratinjau nama tampil di bawah judul file.',
  qc: 'Putuskan setiap container. Bila ditolak atau ditahan, pilih alasannya.',
  cde: 'Setujui atau tolak setiap permintaan. Bila ditolak, pilih alasannya.',
  clash: 'Pilah setiap clash. Untuk clash asli, tunjuk tim yang memperbaiki' + ' dan prioritasnya bila diminta. Lokasinya ada di model 3D.',
  bep: 'Pilih isi BEP yang paling sesuai EIR untuk setiap butir.',
  midp: 'Tentukan deliverable mana yang masuk jadwal, siapa penyusunnya, dan di milestone mana. Ingat urutan: informasi yang dipakai harus siap lebih dulu.',
};

/** Keterangan elemen yang sedang disorot di model, dengan tombol ke barisnya. */
function pickHtml() {
  const sc = SCENARIOS[S.scn], i = sc.rows.findIndex((r) => r.id === S.focus);
  if (i < 0) return '';
  const r = sc.rows[i];
  return `<div class="bim-pick"><span class="bim-no">${i + 1}</span><div><b>${esc(r.name)}</b>${r.meta ? `<div class="muted small">${esc(r.meta)}</div>` : ''}</div><button type="button" class="linkbtn" data-action="to-row" data-row="${r.id}">Ke jawaban</button></div>`;
}

// Model 3D dimuat hanya saat level yang memakainya dibuka (three.js sekitar 580 KB), jadi beranda tetap ringan.
let view3d = null;
const load3d = () => view3d || (view3d = import('./view3d.js').catch(() => { view3d = null; return null; }));
/** Perbarui model 3D; focus = arahkan kamera ke elemen yang dipilih. Hasil: modul penampil, atau null bila tidak ada. */
async function draw3d(focus = false) {
  if (!has3d(S.scn)) return null;
  const V = await load3d();
  const slot = document.getElementById('a3d-slot');
  if (!slot || S.screen !== 'play' || !has3d(S.scn)) return null;
  const plan2d = () => { const p = document.getElementById('bim-2d'); if (p) p.open = true; };
  if (!V) { slot.innerHTML = '<p class="small muted">Model 3D tidak bisa dimuat. Muat ulang halaman untuk mencoba lagi. Soal tetap bisa dikerjakan dari keterangan tiap baris.</p>'; plan2d(); return null; }
  const ok = V.show3d(slot, { scn: S.scn, design: draft(), result: S.stale ? null : S.result, focus: S.focus, onPick: (id) => { S.focus = id; refreshPlay(); draw3d(true); } });
  if (!ok) { plan2d(); return null; }
  if (focus && S.focus) V.focus3d(S.focus);
  return V;
}

function viewPlay() {
  const sc = SCENARIOS[S.scn];
  const { path, level } = levelInfo(S.scn);
  const d = draft();
  const total = sc.rows.length;
  const filled = sc.rows.filter((r) => colsOf(sc, r).filter((c) => colActive(sc, c, d[r.id])).every((c) => d[r.id][c.f])).length;
  const head = `<section class="card ars-brief"><div class="row"><span class="pill">${path.icon} ${esc(path.name)} · Level ${level}</span><span class="pill gray">${esc(KIND_NAME[sc.kind])}</span>${targetPill(S.scn)}<span class="spacer"></span><button class="btn ghost" data-action="home">Kembali ke menu</button></div>
    <h2 class="ars-brief-h" style="margin:10px 0 4px"><span class="brief-ico bim-ico">${sc.icon}</span>${esc(sc.title)}</h2><p style="margin:0">${esc(sc.brief)}</p></section>`;
  const info = sc.info && sc.info.length ? `<section class="card bim-info"><h3>Ketentuan proyek</h3><dl>${sc.info.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>` : '';
  const d3 = has3d(S.scn);
  const planBody = sc.plan ? `<div class="ars-svg bim-plan" id="bim-plan">${planSvg(sc)}</div><p class="muted small" style="margin:6px 0 0">Penanda abu-abu belum diputuskan. ${sc.kind === 'clash' ? 'Merah: clash asli.' : 'Merah: ditandai bermasalah.'}</p>` : '';
  const planName = `Denah ${sc.kind === 'clash' ? 'lokasi clash' : 'lokasi temuan'}`;
  const plan = planBody && !d3 ? `<section class="card"><h3>${planName}</h3>${planBody}</section>` : '';
  const legend = sc.kind === 'clash' ? `<div class="bim-legend small muted">${DISIPLIN.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>` : '';
  const card3d = d3 ? `<section class="card a3d-card bim-3d"><h3>Model 3D</h3><p class="muted small" style="margin-top:0">Ketuk nomor di model, atau pilih barisnya, untuk menyorot elemennya. Tekan <b>Periksa jawaban</b> untuk melihat animasi pemeriksaannya.</p><div id="a3d-slot"><p class="small muted">Memuat model 3D…</p></div><div id="bim-pick">${pickHtml()}</div>${legend}${planBody ? `<details class="bim-2d" id="bim-2d"><summary>${planName} (2D)</summary>${planBody}</details>` : ''}</section>` : '';
  const side = `<div class="stack">${d3 ? '' : info}${plan}</div>`;
  const table = `<section class="card"><div class="row"><h3 style="margin:0">Keputusan Anda</h3><span class="spacer"></span><span class="pill" id="bim-count">${filled} dari ${total} terisi</span></div>
    <p class="muted small">${esc(TASK[sc.kind])}</p>
    <div class="bim-rows" id="bim-rows">${sc.rows.map((r, i) => rowHtml(sc, r, i)).join('')}</div>
    <div class="row" style="margin-top:12px"><button class="btn" data-action="test">Periksa jawaban</button><button class="btn ghost" data-action="reset">Ulang dari awal</button><span class="spacer"></span><span class="muted small">Ambang lulus ${PASS_SCORE}</span></div></section>`;
  return `<div class="stack">${Duel.opens(S.scn) ? duelTop('') : ''}${head}${d3 ? `<div class="bim-work3d">${card3d}<div class="stack">${info}${table}</div></div>` : `<div class="ars-work bim-work">${table}${side}</div>`}<div id="ars-result" aria-live="polite"></div></div>`;
}

function refreshPlay(rowId) {
  const sc = SCENARIOS[S.scn];
  const d = draft();
  if (rowId) {
    const el = document.getElementById('row-' + rowId);
    if (el) { const i = sc.rows.findIndex((r) => r.id === rowId); el.outerHTML = rowHtml(sc, sc.rows[i], i); }
  } else {
    const box = document.getElementById('bim-rows');
    if (box) box.innerHTML = sc.rows.map((r, i) => rowHtml(sc, r, i)).join('');
  }
  const plan = document.getElementById('bim-plan');
  if (plan && sc.plan) plan.innerHTML = planSvg(sc);
  const pick = document.getElementById('bim-pick');
  if (pick) pick.innerHTML = pickHtml();
  const cnt = document.getElementById('bim-count');
  if (cnt) cnt.textContent = `${sc.rows.filter((r) => colsOf(sc, r).filter((c) => colActive(sc, c, d[r.id])).every((c) => d[r.id][c.f])).length} dari ${sc.rows.length} terisi`;
}

function shareInfo(R) {
  const { path, level } = levelInfo(S.scn);
  return { ...APPS.bim, track: `Peran ${path.name}`, level, title: SCENARIOS[S.scn].title, total: R.total, grade: R.grade, passed: R.passed, ms: S.time.ms, stats: timeStats(S.time), badges: cardBadges(achievementsFor(S.scn, R, levels()), achievementById), art: SCENARIOS[S.scn].icon };
}

function renderResult() {
  const box = document.getElementById('ars-result');
  if (!box) return;
  if (!S.result) { box.innerHTML = ''; return; }
  if (S.stale) { box.innerHTML = '<section class="card ars-stale">Jawaban berubah. Tekan <b>Periksa jawaban</b> lagi untuk melihat skor terbaru.</section>'; return; }
  const R = S.result;
  const sent = S.sent || {};
  const next = sent.unlocked;
  const fresh = (sent.fresh || []).map(achievementById).filter(Boolean);
  const status = sent.status === 'trial' ? `<span class="pill amber">⚔️ Percobaan</span> <span>${esc(trialText({ level: levelInfo(S.scn).level, guest: guest() }))}</span>` : sent.status === 'sending' ? '<span class="pill gray">Mengirim ke akun…</span>' : sent.status === 'ok' ? `<span class="pill green">☁ Tercatat di akun${sent.total != null && sent.total !== R.total ? ` (skor server ${sent.total})` : ''}</span>` : sent.status === 'error' ? `<span class="pill red">${esc(sent.error)}</span>` : '<span class="pill gray">💾 Tersimpan di perangkat ini</span>';
  const nextScn = levelInfo(S.scn).next;
  box.innerHTML = (sent.status === 'guest' ? guestNote(R.passed ? `Skor ${R.total}: lulus! Simpan ke Wall of Fame dan lanjut ke Level 2.` : `Skor ${R.total}. Masuk untuk menyimpan skor dan mencoba level lain.`) : '') + `<section class="card ars-score ${R.passed ? 'pass' : 'fail'}">
    <div class="row"><div class="ars-big">${R.total}<small>/100</small></div><div><div class="ars-grade">Nilai ${R.grade} · ${R.passed ? '✓ Lulus' : `Belum lulus (ambang ${PASS_SCORE})`}</div><div class="row small" style="margin-top:4px">${status}</div></div><span class="spacer"></span>
      ${nextScn && unlocked(nextScn) ? `<button class="btn" data-action="play" data-scn="${nextScn}">Level berikutnya →</button>` : ''}${R.passed && C.state === 'on' ? '<button class="btn ghost" data-action="fame">🏆 Wall of Fame</button>' : ''}<button class="btn ghost" data-action="home">Menu</button></div>
    ${timeLine(S.scn, S.time, { trial: sent.status === 'trial', retry: 'Tekan <b>Ulang dari awal</b>' })}
    ${R.capped ? `<p class="ars-cap">⚠ ${esc(R.capped)}</p>` : ''}
    ${next ? `<p class="ars-unlock">🔓 Level ${levelInfo(next).level} terbuka: <b>${esc(SCENARIOS[next].title)}</b></p>` : ''}
    ${fresh.length ? `<div class="new-ach">${fresh.map((a) => `<span class="pill" title="${esc(a.desc)}">${a.icon} ${esc(a.name)}</span>`).join('')}</div>` : ''}
  </section>
  ${duelAfter(S.scn, R)}
  ${R.passed ? socialNudge(C.state, C.me) + shareCard(shareInfo(R)) : ''}
  <section class="card"><h3>Pembahasan per kriteria</h3><div class="ars-crit">${R.kriteria.map((k) => `<details ${k.poin < k.maks ? 'open' : ''} class="${k.poin === k.maks ? 'ok' : k.poin > 0 ? 'mid' : 'bad'}"><summary><span class="ars-cn">${esc(k.judul)}</span><span class="ars-cp">${k.poin}/${k.maks}</span></summary>
      <div class="ars-cd"><div><span class="k">Jawaban Anda</span>${esc(k.anda)}</div><div><span class="k">Syarat</span>${esc(k.syarat)}</div><p>${esc(k.dasar)}</p>${k.salah.length ? `<ul class="bim-salah">${k.salah.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}<p class="small muted">Acuan: ${esc(k.acuan)}</p></div></details>`).join('')}</div>
    <p class="small muted" style="margin-bottom:0">Latihan mandiri, bukan sertifikasi. Kode penamaan, status, dan revisi mengikuti pola ISO 19650-2 dan Lampiran Nasional Inggris; kode proyek, perusahaan, dan isi EIR adalah contoh. Untuk proyek nyata ikuti EIR dan BEP proyek.</p></section>`;
}

function runTest() {
  const sc = SCENARIOS[S.scn];
  const design = JSON.parse(JSON.stringify(draft()));
  const res = score(S.scn, design);
  S.result = res; S.stale = false; S.sent = null;
  submit(S.scn, design, res);
  refreshPlay();
  renderResult();
  const empty = sc.rows.length - sc.rows.filter((r) => colsOf(sc, r).filter((c) => colActive(sc, c, design[r.id])).every((c) => design[r.id][c.f])).length;
  if (empty) alertNote(`${empty} baris belum lengkap dan dihitung salah.`);
  const scn = S.scn;
  const still = () => S.result === res && !S.stale && S.scn === scn && S.screen === 'play'; // belum pindah layar atau memeriksa ulang
  const finale = (scroll) => {
    if (!still()) return;
    if (scroll) document.getElementById('ars-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (res.passed) {
      const { level, next, path } = levelInfo(scn);
      celebrate({ level, total: res.total, last: !next, path: `Peran ${path.name}`, trial: isTrial(scn) });
    }
  };
  if (!has3d(scn)) { finale(true); return; }
  // animasi pemeriksaan di model 3D dulu, lalu skor. Bila pemain menggulir sendiri selama animasi, layarnya tidak dipindahkan lagi.
  S.focus = null; refreshPlay();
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

/** Level untuk tombol ajakan: level yang sedang dipilih bila terbuka dan belum lulus, kalau tidak level terbuka pertama yang belum lulus, kalau semua lulus Level 1 peran pertama. */
const fameStartScn = () => {
  const lv = levels();
  if (S.scn && SCENARIOS[S.scn] && unlocked(S.scn) && !isPassed(S.scn, lv)) return S.scn;
  return ALL_SCNS.find((k) => unlocked(k) && !isPassed(k, lv)) || PATHS[0].scns[0];
};
const startLabel = (k) => { const { path, level } = levelInfo(k); return `${path.name} · Level ${level}`; };

/** Papan peringkat yang belum berisi pemain: ajakan bermain, tanpa data contoh. */
function fameEmpty() {
  const k = fameStartScn();
  return `<div class="fame-empty"><span class="fame-empty-ic" aria-hidden="true">🏆</span><div><b>Belum ada profesional BIM yang tercatat di papan peringkat.</b>
    <p class="muted small">Jadilah yang pertama! Selesaikan satu level dengan skor minimal ${PASS_SCORE}, dan nama Anda tampil di sini.</p>
    <button class="btn" data-action="play" data-scn="${k}">Mulai bermain →</button> <span class="muted small">${esc(startLabel(k))}</span></div></div>`;
}

/** Ajakan di bawah papan yang sudah berisi: tantang pemain untuk naik peringkat. */
function fameChallenge() {
  const k = fameStartScn();
  return `<div class="fame-empty fame-cta"><span class="fame-empty-ic" aria-hidden="true">🧱</span><div><b>Mau namamu ada di sini?</b>
    <p class="muted small">Setiap level yang lulus (skor minimal ${PASS_SCORE}) menaikkan peringkat Anda. Skor terbaik yang dipakai, jadi coba lagi kapan saja.</p>
    <button class="btn" data-action="play" data-scn="${k}">Main sekarang →</button> <span class="muted small">${esc(startLabel(k))}</span></div></div>`;
}

/** Baris juara level yang masih kosong: ajak bermain level itu, atau tunjukkan syarat bukanya. */
function fameLevelEmpty(k) {
  if (!unlocked(k)) { const { level } = levelInfo(k); return `<span class="muted small">Belum ada yang tercatat. 🔒 Raih skor ${PASS_SCORE} di Level ${level - 1} untuk membuka.</span>`; }
  return `<span class="fame-lv-empty"><span class="muted small">Belum ada yang tercatat. Jadilah yang pertama!</span> <button class="linkbtn" data-action="play" data-scn="${k}">Main level ini →</button></span>`;
}

function viewFame() {
  if ((C.state === 'on' || guest()) && !C.fame && C.fameState !== 'loading' && C.fameState !== 'error') loadFame();
  const F = C.fame;
  let board;
  const guestCta = guest() ? guestNote('Mau namamu ada di sini?') : '';
  if (C.state !== 'on' && !guest()) board = `<section class="card"><h3>Papan peringkat</h3><p class="muted small">Wall of Fame membutuhkan penyimpanan akun. Saat ini skor hanya tersimpan di perangkat ini.</p><button class="btn" data-action="play" data-scn="${fameStartScn()}">Mulai bermain →</button></section>`;
  else if (!F) board = `<section class="card"><h3>Papan peringkat</h3><p class="muted small">${C.fameState === 'error' ? 'Wall of Fame tidak bisa dimuat. Coba lagi nanti.' : 'Memuat Wall of Fame…'}</p></section>`;
  else {
    const players = F.players.length ? `<table class="fame-table"><thead><tr><th>#</th><th>Pemain</th><th class="num">Level lulus</th><th class="num">Total poin</th><th class="num" title="Bonus kecepatan dari semua level. Tidak menambah skor">⚡ Bonus</th><th class="num">Lencana</th></tr></thead><tbody>
      ${F.players.map((p) => `<tr class="${p.me ? 'me' : ''}"><td>${p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : p.rank}</td><td><span class="fame-who">${avatarHtml(p.photo, p.name)}<span>${esc(p.name)}${p.me ? ' <span class="pill">Anda</span>' : ''}</span>${socialLinks(p.links)}</span></td><td class="num">${p.passed}</td><td class="num">${p.points}</td><td class="num">${p.bonus ? `+${p.bonus}` : ''}</td><td class="num">${p.badges}</td></tr>`).join('')}</tbody></table>${fameChallenge()}` : fameEmpty();
    const champs = PATHS.map((p) => `<div class="fame-path"><h4>${p.icon} ${esc(p.name)}</h4>${p.scns.map((k, i) => { const list = F.levels[k] || []; return `<div class="fame-lv"><span class="fame-lvn">Level ${i + 1} · ${esc(SCENARIOS[k].short)}</span>${list.length ? list.map((x, j) => `<span class="fame-champ ${x.me ? 'me' : ''}">${['🥇', '🥈', '🥉'][j]} ${avatarHtml(x.photo, x.name, 'xs')} ${esc(x.name)} <b>${x.best}</b>${champTime(x.ms)}</span>`).join('') : fameLevelEmpty(k)}${fastLine(F.fast && F.fast[k])}</div>`; }).join('')}</div>`).join('');
    const recent = F.recent.length ? `<ul class="log">${F.recent.map((r) => { const a = achievementById(r.id); return a ? `<li><span class="wk">${a.icon}</span><b>${esc(r.name)}</b> meraih <b>${esc(a.name)}</b> <span class="muted small">${esc(when(r.at))}</span></li>` : ''; }).join('')}</ul>` : '<p class="muted small">Belum ada pencapaian yang tercatat. Lencana pertama bisa jadi milik Anda.</p>';
    board = `<section class="card"><h3>Papan peringkat BIMSim</h3><p class="muted small" style="margin-top:0">Diurutkan menurut jumlah level lulus (skor minimal ${PASS_SCORE}), lalu total skor terbaik di semua level. Bila sama, bonus kecepatan ⚡ yang menentukan. Di tiap level, skor yang sama diurutkan menurut waktu bermain.</p>${players}</section><div class="grid2"><section class="card"><h3>Juara tiap level</h3>${champs}</section><section class="card"><h3>Pencapaian terbaru</h3>${recent}</section></div>`;
  }
  const show = !C.me || C.me.showInFame;
  const mine = new Set(myAch());
  const lv = levels();
  return `<div class="stack">
    <section class="card row fame-head"><div><div class="kicker">OCTONAUT BIMSIM</div><h1 style="margin:2px 0">🏆 Wall of Fame</h1><p class="muted" style="margin:0">Profesional BIM terbaik, juara tiap level, dan pencapaian terbaru. Yang tampil hanya nama depan dan inisial, serta foto bila Anda mengisinya. Email tidak pernah ditampilkan.</p></div><span class="spacer"></span><button class="btn ghost" data-action="home">Kembali ke menu</button></section>
    ${C.state === 'on' ? `<label class="toggle fame-opt"><input type="checkbox" data-action="show-fame" ${show ? 'checked' : ''}><span><b>Tampilkan saya di Wall of Fame</b><br><span class="small muted">Pengaturan ini berlaku juga di Project Sim dan ArsitekSim. Foto dan tautan media sosial diatur di <a href="/">Wall of Fame Project Sim</a>.</span></span></label>` : ''}
    ${guestCta}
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
  if (!b || b.tagName === 'INPUT' || e.target.closest('select')) return;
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
    if (!unlocked(scn)) { const { level } = levelInfo(scn); alertNote(guest() ? `Level ${level} terbuka setelah Anda masuk dengan Google.` : `Level ${level} masih terkunci. Raih skor ${PASS_SCORE} di Level ${level - 1} lebih dulu.`); return; }
    S.screen = 'play'; S.scn = scn; S.result = null; S.stale = false; S.sent = null; S.focus = null; render();
  } else if (a === 'test') runTest();
  else if (a === 'reset') { L.drafts[S.scn] = clean(SCENARIOS[S.scn], {}); L.times[S.scn] = 0; save(); S.result = null; S.focus = null; render(); }
  else if (a === 'to-row') { const el = document.getElementById('row-' + b.dataset.row); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  else if (a === 'see') {
    S.focus = b.dataset.row;
    refreshPlay();
    draw3d(true);
    document.getElementById('a3d-slot').scrollIntoView({ behavior: 'smooth', block: 'center' });
  } else if (a === 'focus') {
    const id = b.dataset.row;
    const fromPlan = !!b.closest('svg');
    S.focus = id;
    refreshPlay();
    draw3d(true);
    if (fromPlan) { const el = document.getElementById('row-' + id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  }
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
  const id = el.dataset && el.dataset.row, f = el.dataset && el.dataset.f;
  if (!id || !f || S.screen !== 'play') return;
  const d = draft();
  if (!d[id]) return;
  d[id][f] = el.value;
  save();
  S.focus = id;
  if (S.result) { S.stale = true; renderResult(); }
  refreshPlay(id);
  refreshPlay(); // penanda denah dan hitungan baris
  draw3d(true);
});

/* ---------------- mulai ---------------- */
const q = new URLSearchParams(location.search).get('level');
if (q && SCENARIOS[q]) { S.scn = q; }
if (Duel.fresh) { S.scn = Duel.get().scn; S.screen = 'play'; }
render();
initCloud().then(() => { if (q && SCENARIOS[q] && unlocked(q)) { S.screen = 'play'; render(); } });
