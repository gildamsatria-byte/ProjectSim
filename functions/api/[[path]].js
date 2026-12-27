// API Project Sim (Cloudflare Pages Functions). Satu-satunya jalan browser untuk masuk dan keluar.
// Prinsip: browser tidak dipercaya. Identitas selalu diverifikasi di sini, bukan dibaca dari localStorage.
//
//   GET  /api/me       siapa yang sedang masuk (dari cookie sesi)
//   POST /api/login    tukar ID token Google dengan cookie sesi
//   POST /api/logout   hapus cookie sesi
//   POST /api/login-google  form dari Google (mode redirect, dipakai di HP)
//
// Progres pemain (butuh binding D1 bernama DB; tanpa itu dijawab 503 dan game memakai penyimpanan lokal saja):
//   GET  /api/progress      progres level, pencapaian, dan daftar simpanan milik pemain yang masuk
//   GET  /api/save?scn=...  rekaman permainan tersimpan untuk satu level (lanjut di perangkat lain)
//   POST /api/save          simpan rekaman permainan yang sedang berjalan
//   POST /api/save-delete   hapus simpanan satu level
//   POST /api/result        kirim rekaman permainan selesai; server memutar ulang dan menghitung skor sendiri.
//                           Level Penataan Site Facility mengirim { scn, site } dan dinilai ulang dengan js/site.js.
//                           Isian ms (waktu bermain) opsional; hanya untuk bonus dan rekor waktu (js/speed.js), bukan skor.
//   POST /api/profile       tampil atau sembunyi di Wall of Fame, foto, avatar bawaan, dan tautan media sosial
//   GET  /api/fame          Wall of Fame (tanpa login: versi publik, nama tampilan dan skor saja)
//
// ArsitekSim (/arsitek/) memakai login, profil, dan database yang sama, dengan papan peringkat sendiri:
//   GET  /api/ars-progress  progres level dan pencapaian ArsitekSim
//   POST /api/ars-result    kirim rancangan { scn, design }; server menilai ulang dengan arsitek/js/engine.js
//   GET  /api/ars-fame      Wall of Fame ArsitekSim (tanpa login: versi publik)
//
// BIMSim (/bim/) memakai pola yang sama dengan awalan bim-:
//   GET  /api/bim-progress  progres level dan pencapaian BIMSim
//   POST /api/bim-result    kirim isian { scn, design }; server menilai ulang dengan bim/js/engine.js
//   GET  /api/bim-fame      Wall of Fame BIMSim (tanpa login: versi publik)
//
// Proyek buatan pemain (/proyek/), lihat functions/_lib/proyek.js:
//   GET  /api/proyek?kode=...   proyek untuk dimainkan, tanpa kunci jawaban (tamu boleh); &penuh=1 untuk pembuatnya
//   GET  /api/proyek-saya       proyek milik pemain, dan apakah ia sudah boleh membuat
//   POST /api/proyek-buat       { project, solusi }; solusi dinilai ulang dan harus lulus
//   POST /api/proyek-nilai      { kode, plan, answers }; dinilai di server, dicatat bila pemain sudah masuk
//   POST /api/proyek-ubah       { kode, open } buka atau tutup undangan
//   POST /api/proyek-hapus      { kode }

import { readSession, signSession, sessionCookie, verifyGoogleIdToken, isAllowed, isOwner, playerRef, secretReady } from '../_lib/auth.js';
import { allow } from '../_lib/ratelimit.js';
import { securityHeaders } from '../_lib/headers.js';
import * as store from '../_lib/store.js';
import { replay, recordOf, cleanPlan } from '../../js/replay.js';
import { score } from '../../js/engine.js';
import { PATHS, SCENARIOS, ROLES } from '../../js/data.js';
import { cleanSite, siteScore, SITE_ROLE } from '../../js/site.js';
import { isUnlocked, summarizeLevels, achievementsFor, siteAchievementsFor, levelInfo, PASS_SCORE } from '../../js/progress.js';
import { cleanMs } from '../../js/speed.js';
import { isAvatar } from '../../js/avatars.js';
import * as ARS from '../../arsitek/js/engine.js';
import * as BIM from '../../bim/js/engine.js';
import { proyek, PROYEK_GETS, PROYEK_POSTS } from '../_lib/proyek.js';

export const CSRF_VALUE = 'projectsim';
const DEFAULT_LOG_ENDPOINT = 'https://script.google.com/macros/s/AKfycbyL2XdFI2n0DGYWjF5h5wM2t-OiPKqnIg6pzfW4eg4S3oFUarSuhFxQdYftr2kDbxhF/exec';
const APP_NAME = 'ProjectSim';

const respond = (obj, status = 200, extra = {}, env) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...securityHeaders({ csp: false, env }),
      ...extra,
    },
  });

export async function onRequest({ request, env, waitUntil }) {
  return handle(request, env, { waitUntil });
}

export async function handle(request, env, { fetchImpl = fetch, waitUntil = () => {}, now } = {}) {
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\//, '').replace(/\/+$/, '');
  const method = request.method.toUpperCase();
  const fail = (status, error, extra) => respond({ error }, status, extra, env);
  const ok = (obj, extra) => respond(obj, 200, extra, env);

  // Login mode redirect (dipakai di HP): Google mengirim form POST lintas situs ke sini, jadi tidak lewat
  // pemeriksaan header CSRF JSON di bawah. Pertahanannya: cookie g_csrf_token harus sama dengan isian form.
  if (route === 'login-google') {
    if (method !== 'POST') return fail(405, 'Metode tidak diizinkan.', { allow: 'POST' });
    return loginRedirect(request, env, { fetchImpl, waitUntil, now });
  }

  const GETS = ['me', 'progress', 'save', 'fame', 'avatar', 'moderation', 'ars-progress', 'ars-fame', 'bim-progress', 'bim-fame', ...PROYEK_GETS];
  const POSTS = ['login', 'logout', 'save', 'save-delete', 'result', 'profile', 'moderate', 'player-delete', 'ars-result', 'bim-result', ...PROYEK_POSTS];
  if (!GETS.includes(route) && !POSTS.includes(route)) return fail(404, 'Rute tidak dikenal.');
  if (!(GETS.includes(route) && method === 'GET') && !(POSTS.includes(route) && method === 'POST')) {
    const allowed = [GETS.includes(route) && 'GET', POSTS.includes(route) && 'POST'].filter(Boolean).join(', ');
    return fail(405, 'Metode tidak diizinkan.', { allow: allowed });
  }

  let body = {};
  if (method === 'POST') {
    // Pertahanan CSRF: harus dari situs ini sendiri dan membawa header khusus yang tidak bisa dikirim form lintas situs.
    const origin = request.headers.get('origin');
    if (origin) {
      let same = false;
      try { same = new URL(origin).host === url.host; } catch (e) { same = false; }
      if (!same) return fail(403, 'Asal permintaan tidak diizinkan.');
    }
    if (request.headers.get('x-requested-with') !== CSRF_VALUE) return fail(403, 'Permintaan tidak valid.');
    const text = await request.text();
    if (text.length > (route === 'save' || route === 'result' || route === 'profile' || route === 'proyek-buat' ? 96000 : route === 'ars-result' || route === 'bim-result' ? 12000 : 6000)) return fail(413, 'Permintaan terlalu besar.');
    if (text) { try { body = JSON.parse(text); } catch (e) { return fail(400, 'Format permintaan tidak valid.'); } }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'Format permintaan tidak valid.');
  }

  if (route === 'me') {
    const s = await readSession(request, env, now);
    if (!s) return fail(401, 'Belum masuk.');
    return ok({ email: s.email, name: s.name });
  }

  if (route === 'logout') {
    return ok({ ok: true }, { 'set-cookie': sessionCookie('', 0) });
  }

  if (PROYEK_GETS.includes(route) || PROYEK_POSTS.includes(route)) return proyek(route, request, env, url, body, { fail, ok, now });

  if (route !== 'login') return data(route, request, env, url, body, { fail, ok, now });

  /* ----- login ----- */
  const r = await doLogin(request, env, body.credential, { fetchImpl, waitUntil, now });
  if (r.error) return fail(r.status, r.error, r.extra);
  return ok({ ok: true, email: r.who.email, name: r.who.name }, { 'set-cookie': r.cookie });
}

/** Verifikasi ID token Google lalu buat cookie sesi. Dipakai mode popup (JSON) dan mode redirect (form). */
async function doLogin(request, env, credential, { fetchImpl, waitUntil, now }) {
  if (!secretReady(env)) return { status: 503, error: 'Server belum dikonfigurasi (SESSION_SECRET).' };
  const ip = request.headers.get('cf-connecting-ip') || 'anon';
  if (!allow('login|' + ip, { limit: 20, windowMs: 10 * 60 * 1000, now })) {
    return { status: 429, error: 'Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.', extra: { 'retry-after': '600' } };
  }
  let who;
  try {
    who = await verifyGoogleIdToken(credential, env, fetchImpl, now);
  } catch (e) {
    if (e && e.message === 'jwks') return { status: 503, error: 'Layanan verifikasi Google sedang tidak tersedia. Coba lagi.' };
    return { status: 401, error: 'Login Google tidak dapat diverifikasi.' };
  }
  if (!isAllowed(who.email, env)) return { status: 403, error: 'Akun ini belum diizinkan memakai Project Sim.' };

  // Pencatatan pengunjung (file "Data Visitor" di Google Drive) dilakukan dari server, tidak lagi dari browser.
  const endpoint = env.LOGIN_LOG_ENDPOINT === undefined ? DEFAULT_LOG_ENDPOINT : env.LOGIN_LOG_ENDPOINT;
  if (endpoint && endpoint !== 'off') {
    waitUntil(
      fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ credential, app: APP_NAME }),
      }).catch(() => {}),
    );
  }
  return { who, cookie: sessionCookie(await signSession(who, env, now)) };
}

function readCookie(request, name) {
  const all = request.headers.get('cookie') || '';
  for (const part of all.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

/** POST form dari Google (ux_mode redirect). Selalu dijawab 303 kembali ke halaman utama. */
async function loginRedirect(request, env, opts) {
  const back = (code, cookie) => new Response(null, {
    status: 303,
    headers: {
      location: code ? '/masuk?login_error=' + code : '/',
      'cache-control': 'no-store',
      ...securityHeaders({ csp: false, env }),
      ...(cookie ? { 'set-cookie': cookie } : {}),
    },
  });
  const type = (request.headers.get('content-type') || '').toLowerCase();
  if (!type.startsWith('application/x-www-form-urlencoded')) return back('format');
  const text = await request.text();
  if (text.length > 8000) return back('format');
  const form = new URLSearchParams(text);
  const credential = form.get('credential') || '';
  const csrfBody = form.get('g_csrf_token') || '';
  const csrfCookie = readCookie(request, 'g_csrf_token');
  if (!csrfBody || (csrfCookie && csrfCookie !== csrfBody)) return back('csrf');
  const r = await doLogin(request, env, credential, opts);
  if (r.error) return back(r.status === 403 ? 'akun' : r.status === 429 ? 'batas' : r.status === 503 ? 'server' : 'verifikasi');
  return back('', r.cookie);
}

/* ---------------- progres pemain, simpanan, dan Wall of Fame ---------------- */

const ALL_SCNS = PATHS.flatMap((p) => p.scns);
/** Waktu bermain di simpanan: { plan, play } dalam ms, atau null bila tidak dicatat. */
const cleanClock = (c) => { const ok = (v) => typeof v === 'number' && v >= 0 && v <= 864e5; return c && ok(c.plan) && ok(c.play) ? { plan: Math.round(c.plan), play: Math.round(c.play) } : null; };
const nowMs = (now) => (now === undefined ? Date.now() : now);

async function data(route, request, env, url, body, { fail, ok, now }) {
  const who = await readSession(request, env, now);
  if (!who && (route === 'fame' || route === 'ars-fame' || route === 'bim-fame')) return publicFameRoute(route, request, env, { fail, ok, now });
  if (!who) return fail(401, 'Belum masuk.');
  const db = env && env.DB;
  if (!db || typeof db.prepare !== 'function') return fail(503, 'Penyimpanan cloud belum diaktifkan. Progres disimpan di perangkat ini saja.', { 'x-cloud': 'off' });
  if (route === 'avatar') return avatarResponse(db, url, env, fail, now, who.email, isOwner(who.email, env));
  if (!allow('data|' + who.email, { limit: 240, windowMs: 60 * 1000, now })) return fail(429, 'Terlalu banyak permintaan. Coba lagi sebentar lagi.', { 'retry-after': '60' });
  const t = nowMs(now);
  const email = who.email;
  const owner = isOwner(email, env);
  try {
    await store.ensureSchema(db);

    if (route === 'progress') {
      await store.upsertPlayer(db, who, t);
      const [allRows, allAch, saves, me, prof] = await Promise.all([store.progressRows(db, email), store.listAchievements(db, email), store.listSaves(db, email), store.getPlayer(db, email), store.getProfile(db, email)]);
      const rows = allRows.filter((r) => !store.isSub(r.scn));
      const ach = allAch.filter((a) => !store.isSub(a.id));
      const pendingCount = owner ? (await store.moderationQueue(db)).length : 0;
      return ok({ cloud: true, passScore: PASS_SCORE, me: { name: store.publicName(who.name), showInFame: !me || me.show_in_fame === 1, owner, ...store.ownProfile(prof), pendingCount }, levels: summarizeLevels(rows), achievements: ach, saves });
    }

    if (route.startsWith('ars-')) return companion(ARS, 'ars', route.slice(4), db, who, body, { ok, fail, t, owner, env });
    if (route.startsWith('bim-')) return companion(BIM, 'bim', route.slice(4), db, who, body, { ok, fail, t, owner, env });

    if (route === 'fame') {
      return ok({ cloud: true, admin: owner, ...(await store.fame(db, email, ALL_SCNS, { roles: Object.keys(ROLES), ...(owner ? { refOf: (e) => playerRef(e, env) } : {}) })) });
    }

    if (route === 'player-delete') {
      // hanya pemilik/editor: hapus data peringkat seorang pemain (skor, pencapaian, simpanan, foto, tautan)
      if (!owner) return fail(403, 'Hanya pemilik yang bisa menghapus data peringkat pemain.');
      if (typeof body.ref !== 'string') return fail(400, 'Format permintaan tidak valid.');
      const target = await store.emailByRef(db, body.ref, (e) => playerRef(e, env));
      if (!target) return fail(404, 'Pemain tidak ditemukan atau datanya sudah dihapus.');
      await store.deletePlayerData(db, target.email);
      return ok({ ok: true, name: store.publicName(target.name) });
    }

    if (route === 'profile') {
      // showInFame (boolean), photo (data URL JPEG, atau null untuk menghapus), avatar (id dari js/avatars.js, atau null untuk inisial), links { ig, fb, x, li }
      const changes = {};
      if ('showInFame' in body && typeof body.showInFame !== 'boolean') return fail(400, 'Format permintaan tidak valid.');
      if ('photo' in body) {
        if (body.photo === null) changes.photo = null;
        else {
          const ph = store.cleanPhoto(body.photo);
          if (!ph) return fail(400, 'Foto harus berupa gambar JPEG kecil (maksimal 48 KB).');
          changes.photo = ph;
        }
      }
      if ('avatar' in body) {
        if (body.avatar !== null && !isAvatar(body.avatar)) return fail(400, 'Avatar tidak dikenal.');
        changes.avatar = body.avatar;
      }
      if ('links' in body) {
        if (!body.links || typeof body.links !== 'object' || Array.isArray(body.links)) return fail(400, 'Format permintaan tidak valid.');
        const NAMES = { ig: 'Instagram', fb: 'Facebook', x: 'X', li: 'LinkedIn' };
        for (const k of store.SOCIAL) {
          if (!(k in body.links)) continue;
          const v = store.normalizeSocial(k, body.links[k]);
          if (v === null) return fail(400, `Tautan ${NAMES[k]} tidak valid. Isi nama pengguna atau URL profil ${NAMES[k]}.`);
          changes[k] = v;
        }
      }
      if (!('showInFame' in body) && !Object.keys(changes).length) return fail(400, 'Format permintaan tidak valid.');
      await store.upsertPlayer(db, who, t);
      if (typeof body.showInFame === 'boolean') await store.setShowInFame(db, email, body.showInFame);
      let prof = null;
      // foto dari pemain menunggu moderasi; foto dari pemilik/editor langsung tampil
      if (Object.keys(changes).length) prof = await store.saveProfile(db, email, changes, t, { approve: owner });
      else prof = await store.getProfile(db, email);
      const me = await store.getPlayer(db, email);
      return ok({ ok: true, showInFame: !me || me.show_in_fame === 1, ...store.ownProfile(prof) });
    }

    if (route === 'moderation') {
      if (!owner) return fail(403, 'Hanya pemilik yang bisa memoderasi foto.');
      return ok({ queue: await store.moderationQueue(db) });
    }

    if (route === 'moderate') {
      if (!owner) return fail(403, 'Hanya pemilik yang bisa memoderasi foto.');
      if (typeof body.pid !== 'string' || typeof body.approve !== 'boolean') return fail(400, 'Format permintaan tidak valid.');
      const done = await store.moderate(db, body.pid, body.approve, t);
      if (!done) return fail(404, 'Foto ini sudah tidak menunggu moderasi.');
      return ok({ ok: true, queue: await store.moderationQueue(db) });
    }

    if (route === 'save' && request.method.toUpperCase() === 'GET') {
      const scn = url.searchParams.get('scn') || '';
      if (!ALL_SCNS.includes(scn)) return fail(400, 'Level tidak dikenal.');
      const rec = await store.getSave(db, email, scn);
      return rec ? ok({ save: rec }) : fail(404, 'Belum ada simpanan untuk level ini.');
    }

    if (route === 'save-delete') {
      if (!ALL_SCNS.includes(body.scn)) return fail(400, 'Level tidak dikenal.');
      await store.deleteSave(db, email, body.scn);
      return ok({ ok: true });
    }

    // save dan result: rekaman diputar ulang di server
    if (!ALL_SCNS.includes(body.scn)) return fail(400, 'Level tidak dikenal.');
    const levels = summarizeLevels((await store.progressRows(db, email)).filter((r) => !store.isSub(r.scn)));
    if (!isUnlocked(body.scn, levels, owner)) {
      const { level } = levelInfo(body.scn);
      return fail(403, `Level ini masih terkunci. Raih skor ${PASS_SCORE} di Level ${level - 1} lebih dulu.`);
    }
    const siteSpec = SCENARIOS[body.scn].site;
    if (siteSpec) {
      // Penataan Site Facility: tidak ada permainan mingguan, tata letak dinilai ulang di server
      if (route !== 'result') return fail(400, 'Level penataan tidak memakai simpanan permainan.');
      const res = siteScore(siteSpec, cleanSite(siteSpec, body.site));
      await store.upsertPlayer(db, who, t);
      await store.recordResult(db, email, { scn: body.scn, role: SITE_ROLE, total: res.total, grade: res.grade, ms: cleanMs(body.ms), passed: res.passed }, t);
      const after = summarizeLevels((await store.progressRows(db, email)).filter((r) => !store.isSub(r.scn)));
      const fresh = await store.addAchievements(db, email, siteAchievementsFor({ scn: body.scn, res, levels: after }), body.scn, t);
      const { next } = levelInfo(body.scn);
      return ok({
        total: res.total, grade: res.grade, passed: res.passed,
        unlocked: next && isUnlocked(next, after) && !isUnlocked(next, levels) ? next : null,
        levels: after, newAchievements: fresh, achievements: (await store.listAchievements(db, email)).filter((a) => !store.isSub(a.id)),
      });
    }
    let st;
    try {
      st = replay({ scn: body.scn, role: body.role, plan: cleanPlan(body.scn, body.plan), actions: body.actions });
    } catch (e) {
      return fail(400, 'Rekaman permainan tidak valid: ' + String((e && e.message) || 'galat').slice(0, 120));
    }
    await store.upsertPlayer(db, who, t);

    if (route === 'save') {
      if (st.finished) return fail(409, 'Permainan sudah selesai. Kirim sebagai hasil.');
      const rec = { ...recordOf(st), clock: cleanClock(body.clock) };
      await store.putSave(db, email, { scn: st.scn, role: st.role, week: st.week, data: JSON.stringify(rec) }, t);
      return ok({ ok: true, week: st.week, updated_at: t });
    }

    // result
    if (!st.finished) return fail(409, 'Permainan belum selesai.');
    const sc = score(st);
    await store.recordResult(db, email, { scn: st.scn, role: st.role, total: sc.total, grade: sc.grade, ms: cleanMs(body.ms, body.actions), passed: sc.total >= PASS_SCORE && !sc.unfinished }, t);
    await store.deleteSave(db, email, st.scn);
    const after = summarizeLevels((await store.progressRows(db, email)).filter((r) => !store.isSub(r.scn)));
    const fresh = await store.addAchievements(db, email, achievementsFor({ scn: st.scn, state: st, sc, levels: after }), st.scn, t);
    const { next } = levelInfo(st.scn);
    return ok({
      total: sc.total, grade: sc.grade, passed: sc.total >= PASS_SCORE,
      unlocked: next && isUnlocked(next, after) && !isUnlocked(next, levels) ? next : null,
      levels: after, newAchievements: fresh, achievements: (await store.listAchievements(db, email)).filter((a) => !store.isSub(a.id)),
    });
  } catch (e) {
    console.error('projectsim data', route, e && e.message);
    return fail(500, 'Penyimpanan cloud sedang bermasalah. Progres tetap tersimpan di perangkat ini.');
  }
}

/** Wall of Fame tanpa login: nama tampilan dan skor saja (lihat store.publicFame). */
async function publicFameRoute(route, request, env, { fail, ok, now }) {
  const db = env && env.DB;
  if (!db || typeof db.prepare !== 'function') return fail(503, 'Wall of Fame belum tersedia.', { 'x-cloud': 'off' });
  const ip = request.headers.get('cf-connecting-ip') || 'anon';
  if (!allow('fame|' + ip, { limit: 60, windowMs: 60 * 1000, now })) return fail(429, 'Terlalu banyak permintaan. Coba lagi sebentar lagi.', { 'retry-after': '60' });
  try {
    await store.ensureSchema(db);
    const F = route === 'ars-fame' ? await store.publicFame(db, ARS.ALL_SCNS, 'ars') : route === 'bim-fame' ? await store.publicFame(db, BIM.ALL_SCNS, 'bim') : await store.publicFame(db, ALL_SCNS, 'ps', Object.keys(ROLES));
    return ok({ cloud: true, public: true, admin: false, ...F });
  } catch (e) {
    return fail(500, 'Wall of Fame tidak bisa dimuat.');
  }
}

/* ---------------- ArsitekSim dan BIMSim ---------------- */

// Aplikasi pendamping memakai login, profil, dan tabel yang sama dengan Project Sim. Mesin penilaiannya (E) murni dan
// sama dengan yang dipakai browser; awalan (app) memisahkan progres, lencana, dan Wall of Fame masing-masing.
async function companion(E, app, sub, db, who, body, { ok, fail, t, owner, env }) {
  const email = who.email;
  const mine = (k) => String(k || '').slice(0, 4) === app + '-';
  const myLevels = async () => E.summarizeLevels(await store.progressRows(db, email));
  const myAch = async () => (await store.listAchievements(db, email)).filter((a) => mine(a.id));

  if (sub === 'progress') {
    await store.upsertPlayer(db, who, t);
    const [levels, achievements, me, prof] = await Promise.all([myLevels(), myAch(), store.getPlayer(db, email), store.getProfile(db, email)]);
    return ok({ cloud: true, passScore: E.PASS_SCORE, me: { name: store.publicName(who.name), showInFame: !me || me.show_in_fame === 1, owner, ...store.ownProfile(prof) }, levels, achievements });
  }

  if (sub === 'fame') {
    return ok({ cloud: true, admin: owner, ...(await store.fame(db, email, E.ALL_SCNS, { app, ...(owner ? { refOf: (e) => playerRef(e, env) } : {}) })) });
  }

  // result: isian dinilai ulang di server; skor dari browser tidak dipakai
  if (!E.ALL_SCNS.includes(body.scn)) return fail(400, 'Level tidak dikenal.');
  if (!body.design || typeof body.design !== 'object' || Array.isArray(body.design)) return fail(400, 'Format rancangan tidak valid.');
  const levels = await myLevels();
  if (!E.isUnlocked(body.scn, levels, owner)) {
    const { level } = E.levelInfo(body.scn);
    return fail(403, `Level ini masih terkunci. Raih skor ${E.PASS_SCORE} di Level ${level - 1} lebih dulu.`);
  }
  const res = E.score(body.scn, body.design);
  await store.upsertPlayer(db, who, t);
  await store.recordResult(db, email, { scn: body.scn, role: E.ROLE, total: res.total, grade: res.grade, ms: cleanMs(body.ms), passed: res.passed }, t);
  const after = await myLevels();
  const fresh = await store.addAchievements(db, email, E.achievementsFor(body.scn, res, after), body.scn, t);
  const { next } = E.levelInfo(body.scn);
  return ok({
    total: res.total, grade: res.grade, passed: res.passed,
    unlocked: next && E.isUnlocked(next, after) && !E.isUnlocked(next, levels) ? next : null,
    levels: after, newAchievements: fresh, achievements: await myAch(),
  });
}

/** Foto profil Wall of Fame sebagai image/jpeg. URL memuat versi (v), jadi aman di-cache. */
async function avatarResponse(db, url, env, fail, now, email, owner) {
  if (!allow('avatar|' + email, { limit: 600, windowMs: 60 * 1000, now })) return fail(429, 'Terlalu banyak permintaan.', { 'retry-after': '60' });
  try {
    await store.ensureSchema(db);
    const pid = url.searchParams.get('p');
    const pending = url.searchParams.get('pending') === '1';
    const b64 = pending ? await store.pendingPhoto(db, pid, email, owner) : await store.avatar(db, pid);
    if (!b64) return fail(404, 'Foto tidak ditemukan.');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(bytes, {
      status: 200,
      headers: {
        'content-type': 'image/jpeg',
        'cache-control': pending ? 'private, no-store' : 'private, max-age=86400',
        'content-security-policy': "default-src 'none'; sandbox",
        ...securityHeaders({ csp: false, env }),
      },
    });
  } catch (e) {
    return fail(500, 'Foto tidak bisa dimuat.');
  }
}
