// API Project Sim (Cloudflare Pages Functions). Satu-satunya jalan browser untuk masuk dan keluar.
// Prinsip: browser tidak dipercaya. Identitas selalu diverifikasi di sini, bukan dibaca dari localStorage.
//
//   GET  /api/me       siapa yang sedang masuk (dari cookie sesi)
//   POST /api/login    tukar ID token Google dengan cookie sesi
//   POST /api/logout   hapus cookie sesi
//   POST /api/login-google  form dari Google (mode redirect, dipakai di HP)

import { readSession, signSession, sessionCookie, verifyGoogleIdToken, isAllowed, secretReady } from '../_lib/auth.js';
import { allow } from '../_lib/ratelimit.js';
import { securityHeaders } from '../_lib/headers.js';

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

  const GETS = ['me'];
  const POSTS = ['login', 'logout'];
  if (!GETS.includes(route) && !POSTS.includes(route)) return fail(404, 'Rute tidak dikenal.');
  if (GETS.includes(route) && method !== 'GET') return fail(405, 'Metode tidak diizinkan.', { allow: 'GET' });
  if (POSTS.includes(route) && method !== 'POST') return fail(405, 'Metode tidak diizinkan.', { allow: 'POST' });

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
    if (text.length > 6000) return fail(413, 'Permintaan terlalu besar.');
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
      location: code ? '/?login_error=' + code : '/',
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
