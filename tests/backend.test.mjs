// Uji keamanan backend Project Sim. Jalankan: npm test
//   node --test tests/backend.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../functions/api/[[path]].js';
import { gate } from '../functions/_middleware.js';
import { resetJwksCache, signSession, COOKIE, DEFAULT_CLIENT_ID } from '../functions/_lib/auth.js';
import { resetRateLimit } from '../functions/_lib/ratelimit.js';

const SECRET = 'rahasia-uji-yang-cukup-panjang-1234567890';
const ENV = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off' };
const NOW = Date.UTC(2026, 9, 13, 12, 0, 0);
const sec = (ms) => Math.floor(ms / 1000);

const b64u = (b) => Buffer.from(b).toString('base64url');
const rsa = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const good = await crypto.subtle.generateKey(rsa, true, ['sign', 'verify']);
const evil = await crypto.subtle.generateKey(rsa, true, ['sign', 'verify']);
const goodJwk = { ...(await crypto.subtle.exportKey('jwk', good.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };

async function mint(over = {}, { key = good.privateKey, kid = 'k1', alg = 'RS256' } = {}) {
  const claims = {
    iss: 'https://accounts.google.com', aud: DEFAULT_CLIENT_ID, email: 'budi@example.com', email_verified: true,
    name: 'Budi', iat: sec(NOW) - 30, exp: sec(NOW) + 3000, ...over,
  };
  const head = b64u(JSON.stringify({ alg, kid, typ: 'JWT' }));
  const body = b64u(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head + '.' + body));
  return head + '.' + body + '.' + b64u(sig);
}
const googleFetch = async (url) => {
  if (String(url).includes('/oauth2/v3/certs')) return new Response(JSON.stringify({ keys: [goodJwk] }), { status: 200 });
  return new Response('{}', { status: 200 });
};

async function call(route, { method, body, cookie, headers = {}, env = ENV, noCsrf, fetchImpl = googleFetch, ip = '1.1.1.1', waitUntil } = {}) {
  const m = method || (body !== undefined ? 'POST' : 'GET');
  const h = { 'cf-connecting-ip': ip, ...headers };
  if (cookie) h.cookie = cookie;
  const init = { method: m, headers: h };
  if (m === 'POST') {
    h['content-type'] = 'application/json';
    if (!noCsrf) h['x-requested-with'] = 'projectsim';
    init.body = JSON.stringify(body || {});
  }
  const res = await handle(new Request('https://projectsim.test/api/' + route, init), env, { fetchImpl, now: NOW, waitUntil });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
}
const loginOk = async (over, env = ENV) => {
  const r = await call('login', { body: { credential: await mint(over) }, env });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.headers.get('set-cookie').split(';')[0];
};

test.beforeEach(() => { resetJwksCache(); resetRateLimit(); });

/* ---------------- login: verifikasi token Google ---------------- */
test('login sah: cookie sesi HttpOnly + Secure + SameSite, berawalan __Host-', async () => {
  const r = await call('login', { body: { credential: await mint() } });
  assert.equal(r.status, 200);
  const c = r.headers.get('set-cookie');
  assert.ok(c.startsWith(COOKIE + '='));
  assert.match(c, /HttpOnly/);
  assert.match(c, /Secure/);
  assert.match(c, /SameSite=Lax/);
  assert.match(c, /Path=\//);
  assert.doesNotMatch(c, /Domain=/i);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('token yang ditandatangani kunci lain (palsu) ditolak 401', async () => {
  const forged = await mint({}, { key: evil.privateKey });
  assert.equal((await call('login', { body: { credential: forged } })).status, 401);
});

test('token dengan kid tak dikenal ditolak', async () => {
  assert.equal((await call('login', { body: { credential: await mint({}, { kid: 'zzz' }) } })).status, 401);
});

test('algoritma selain RS256 (mis. none/HS256) ditolak', async () => {
  const head = b64u(JSON.stringify({ alg: 'none', kid: 'k1' }));
  const body = b64u(JSON.stringify({ iss: 'https://accounts.google.com', aud: DEFAULT_CLIENT_ID, email: 'a@b.c', email_verified: true, exp: sec(NOW) + 99, iat: sec(NOW) }));
  assert.equal((await call('login', { body: { credential: head + '.' + body + '.' } })).status, 401);
});

for (const [nama, over] of [
  ['audiens salah (token untuk aplikasi lain)', { aud: 'orang-lain.apps.googleusercontent.com' }],
  ['penerbit salah', { iss: 'https://evil.example' }],
  ['sudah kedaluwarsa', { exp: sec(NOW) - 10 }],
  ['terlalu lama sejak diterbitkan (replay)', { iat: sec(NOW) - 3600 }],
  ['email belum terverifikasi', { email_verified: false }],
  ['tanpa email', { email: undefined }],
]) {
  test('token ditolak: ' + nama, async () => {
    const r = await call('login', { body: { credential: await mint(over) } });
    assert.equal(r.status, 401);
    assert.ok(!r.headers.get('set-cookie'));
  });
}

test('credential bukan JWT / terlalu besar ditolak', async () => {
  assert.equal((await call('login', { body: { credential: 'abc' } })).status, 401);
  assert.equal((await call('login', { body: {} })).status, 401);
  assert.equal((await call('login', { body: { credential: 'x'.repeat(7000) } })).status, 413);
});

test('Google tidak terjangkau: 503, bukan lolos', async () => {
  const down = async () => new Response('', { status: 500 });
  assert.equal((await call('login', { body: { credential: await mint() }, fetchImpl: down })).status, 503);
});

/* ---------------- gagal tertutup ---------------- */
test('tanpa SESSION_SECRET: login 503 dan tidak ada cookie', async () => {
  const r = await call('login', { body: { credential: await mint() }, env: { LOGIN_LOG_ENDPOINT: 'off' } });
  assert.equal(r.status, 503);
  assert.ok(!r.headers.get('set-cookie'));
});

test('SESSION_SECRET terlalu pendek diperlakukan sebagai belum diisi', async () => {
  const r = await call('login', { body: { credential: await mint() }, env: { SESSION_SECRET: 'pendek' } });
  assert.equal(r.status, 503);
});

/* ---------------- CSRF ---------------- */
test('POST tanpa header X-Requested-With ditolak 403', async () => {
  assert.equal((await call('login', { body: { credential: await mint() }, noCsrf: true })).status, 403);
  assert.equal((await call('logout', { body: {}, noCsrf: true })).status, 403);
});

test('POST dari asal situs lain ditolak 403', async () => {
  const r = await call('login', { body: { credential: await mint() }, headers: { origin: 'https://evil.example' } });
  assert.equal(r.status, 403);
});

test('POST dari asal sendiri diterima', async () => {
  const r = await call('login', { body: { credential: await mint() }, headers: { origin: 'https://projectsim.test' } });
  assert.equal(r.status, 200);
});

test('metode dan rute salah: 405 / 404', async () => {
  assert.equal((await call('login', { method: 'GET' })).status, 405);
  assert.equal((await call('me', { method: 'POST', body: {} })).status, 405);
  assert.equal((await call('rahasia')).status, 404);
});

/* ---------------- sesi ---------------- */
test('/api/me: tanpa cookie 401; dengan cookie sah mengembalikan email', async () => {
  assert.equal((await call('me')).status, 401);
  const cookie = await loginOk();
  const r = await call('me', { cookie });
  assert.equal(r.status, 200);
  assert.equal(r.json.email, 'budi@example.com');
});

test('cookie yang dipalsukan atau diubah isinya ditolak', async () => {
  const cookie = await loginOk();
  const [name, val] = cookie.split('=');
  const [payload, sig] = decodeURIComponent(val).split('.');
  const admin = b64u(JSON.stringify({ e: 'admin@example.com', n: 'X', x: sec(NOW) + 99999 }));
  assert.equal((await call('me', { cookie: name + '=' + encodeURIComponent(admin + '.' + sig) })).status, 401);
  assert.equal((await call('me', { cookie: name + '=' + encodeURIComponent(payload + '.' + b64u('salah')) })).status, 401);
  assert.equal((await call('me', { cookie: name + '=asal-asalan' })).status, 401);
});

test('cookie yang ditandatangani rahasia lain ditolak', async () => {
  const other = await signSession({ email: 'budi@example.com', name: 'B' }, { SESSION_SECRET: 'rahasia-lain-yang-juga-panjang-0987654321' }, NOW);
  assert.equal((await call('me', { cookie: COOKIE + '=' + encodeURIComponent(other) })).status, 401);
});

test('cookie kedaluwarsa ditolak', async () => {
  const old = await signSession({ email: 'budi@example.com', name: 'B' }, ENV, NOW - 8 * 24 * 3600 * 1000);
  assert.equal((await call('me', { cookie: COOKIE + '=' + encodeURIComponent(old) })).status, 401);
});

test('logout menghapus cookie', async () => {
  const r = await call('logout', { body: {} });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('set-cookie'), /Max-Age=0/);
});

/* ---------------- daftar izin ---------------- */
test('ALLOWED_EMAILS: hanya email terdaftar yang masuk', async () => {
  const env = { ...ENV, ALLOWED_EMAILS: 'ani@example.com, Budi@Example.com' };
  assert.equal((await call('login', { body: { credential: await mint() }, env })).status, 200);
  const r = await call('login', { body: { credential: await mint({ email: 'asing@example.com' }) }, env });
  assert.equal(r.status, 403);
  assert.ok(!r.headers.get('set-cookie'));
});

test('ALLOWED_DOMAINS: domain terdaftar masuk, domain lain ditolak', async () => {
  const env = { ...ENV, ALLOWED_DOMAINS: '@octonaut.id' };
  assert.equal((await call('login', { body: { credential: await mint({ email: 'x@octonaut.id' }) }, env })).status, 200);
  assert.equal((await call('login', { body: { credential: await mint({ email: 'x@gmail.com' }) }, env })).status, 403);
  assert.equal((await call('login', { body: { credential: await mint({ email: 'x@evil-octonaut.id' }) }, env })).status, 403);
});

test('mempersempit daftar izin langsung mencabut sesi lama', async () => {
  const cookie = await loginOk();
  assert.equal((await call('me', { cookie })).status, 200);
  assert.equal((await call('me', { cookie, env: { ...ENV, ALLOWED_EMAILS: 'ani@example.com' } })).status, 401);
});

/* ---------------- pembatas laju ---------------- */
test('lebih dari 20 percobaan login dari satu IP: 429', async () => {
  const bad = await mint({}, { key: evil.privateKey });
  let last;
  for (let i = 0; i < 21; i++) last = await call('login', { body: { credential: bad }, ip: '9.9.9.9' });
  assert.equal(last.status, 429);
  assert.ok(last.headers.get('retry-after'));
  assert.notEqual((await call('login', { body: { credential: bad }, ip: '8.8.8.8' })).status, 429); // IP lain tidak ikut terblokir
});

/* ---------------- pencatatan pengunjung ---------------- */
test('login sah mencatat pengunjung dari server; login gagal tidak', async () => {
  const calls = [];
  const spy = async (url, init) => { if (!String(url).includes('/oauth2/v3/certs')) calls.push({ url, init }); return googleFetch(url); };
  const jobs = [];
  const env = { SESSION_SECRET: SECRET }; // endpoint bawaan aktif
  await call('login', { body: { credential: await mint({}, { key: evil.privateKey }) }, env, fetchImpl: spy, waitUntil: (p) => jobs.push(p) });
  assert.equal(calls.length, 0);
  await call('login', { body: { credential: await mint() }, env, fetchImpl: spy, waitUntil: (p) => jobs.push(p) });
  await Promise.all(jobs);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /^https:\/\/script\.google\.com\//);
  assert.equal(JSON.parse(calls[0].init.body).app, 'ProjectSim');
});

test('kegagalan pencatatan tidak menggagalkan login', async () => {
  const flaky = async (url) => { if (String(url).includes('script.google.com')) throw new Error('jaringan'); return googleFetch(url); };
  const r = await call('login', { body: { credential: await mint() }, env: { SESSION_SECRET: SECRET }, fetchImpl: flaky, waitUntil: (p) => p });
  assert.equal(r.status, 200);
});

/* ---------------- gerbang (middleware) ---------------- */
const APP_HTML = '<!doctype html><title>Project Sim</title><script>window.RAHASIA_APLIKASI=1</script>';
const mkNext = () => {
  const state = { called: 0 };
  const fn = async () => { state.called++; return new Response(APP_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } }); };
  return { fn, state };
};
const page = (path, { cookie, headers = {}, method = 'GET', env = ENV } = {}) => {
  const n = mkNext();
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  return gate(new Request('https://projectsim.test' + path, { method, headers: h }), env, n.fn).then((res) => ({ res, n }));
};
const NAV = { 'sec-fetch-dest': 'document', accept: 'text/html' };
const LOCKED = { ...ENV, GUEST_PLAY: 'off' };

test('gerbang GUEST_PLAY=off: tanpa sesi, aplikasi TIDAK dikirim, hanya halaman login', async () => {
  const { res, n } = await page('/', { headers: NAV, env: LOCKED });
  const html = await res.text();
  assert.equal(n.state.called, 0, 'berkas aplikasi tidak boleh diambil');
  assert.equal(res.status, 200);
  assert.match(html, /gsi\/client/);
  assert.doesNotMatch(html, /RAHASIA_APLIKASI/);
  assert.match(res.headers.get('content-security-policy'), /nonce-/);
});

test('gerbang GUEST_PLAY=off: skrip/data tanpa sesi mendapat 401, bukan isi berkas', async () => {
  for (const p of ['/js/engine.js', '/css/style.css', '/index.html']) {
    const { res, n } = await page(p, { headers: { 'sec-fetch-dest': 'script' }, env: LOCKED });
    assert.equal(res.status, 401, p);
    assert.equal(n.state.called, 0, p);
  }
});

test('gerbang: halaman privasi tetap publik', async () => {
  for (const p of ['/privacy', '/privacy.html']) {
    const { res, n } = await page(p, { headers: NAV });
    assert.equal(res.status, 200);
    assert.equal(n.state.called, 1);
  }
});

test('gerbang GUEST_PLAY=off: variasi alamat tidak melewati penjagaan', async () => {
  for (const p of ['//index.html', '/%69ndex.html', '/privacy/../index.html', '/Privacy', '/privacy.html/', '/wall-of-fame/../index.html', '/masuk/x']) {
    const { res, n } = await page(p, { headers: { 'sec-fetch-dest': 'script' }, env: LOCKED });
    assert.equal(n.state.called, 0, p);
    assert.equal(res.status, 401, p);
  }
});

test('gerbang: dengan sesi sah, aplikasi dikirim dengan header keamanan', async () => {
  // Gerbang memakai jam sungguhan, jadi sesi ditandatangani dengan waktu sekarang (bukan NOW uji).
  const cookie = COOKIE + '=' + encodeURIComponent(await signSession({ email: 'budi@example.com', name: 'Budi' }, ENV));
  const { res, n } = await page('/', { cookie, headers: NAV });
  assert.equal(n.state.called, 1);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(res.headers.get('strict-transport-security'), /max-age=/);
  assert.equal(res.headers.get('cache-control'), 'private, no-cache');
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
});

test('gerbang: nonce berbeda di setiap respons', async () => {
  const a = (await page('/', { headers: NAV })).res.headers.get('content-security-policy');
  const b = (await page('/', { headers: NAV })).res.headers.get('content-security-policy');
  assert.notEqual(a, b);
});

test('gerbang GUEST_PLAY=off: cookie palsu diperlakukan seperti tanpa sesi', async () => {
  const { res, n } = await page('/', { cookie: COOKIE + '=palsu.palsu', headers: NAV, env: LOCKED });
  assert.equal(n.state.called, 0);
  assert.match(await res.text(), /gsi\/client/);
});

test('gerbang GUEST_PLAY=off: tanpa SESSION_SECRET gagal tertutup (503), meski ada cookie', async () => {
  const cookie = await loginOk();
  const { res, n } = await page('/', { cookie, headers: NAV, env: { GUEST_PLAY: 'off' } });
  assert.equal(res.status, 503);
  assert.equal(n.state.called, 0);
});

test('gerbang tamu: tanpa SESSION_SECRET aplikasi tetap untuk tamu, tetapi login ditutup (503)', async () => {
  let { res, n } = await page('/', { headers: NAV, env: {} });
  assert.equal(res.status, 200);
  assert.equal(n.state.called, 1);
  ({ res, n } = await page('/masuk?next=%2F', { headers: NAV, env: {} }));
  assert.equal(res.status, 503);
  assert.equal((await call('me', { cookie: await loginOk(), env: {} })).status, 401);
});

test('gerbang: metode selain GET/HEAD ke berkas statis ditolak 405', async () => {
  const { res } = await page('/', { method: 'POST' });
  assert.equal(res.status, 405);
});

test('gerbang: /api diteruskan ke penangannya sendiri', async () => {
  const { n } = await page('/api/me');
  assert.equal(n.state.called, 1);
});

/* ---------------- main sebagai tamu ---------------- */

test('tamu: tanpa sesi, aplikasi dikirim (Level 1 bisa dimainkan) dengan header keamanan', async () => {
  for (const p of ['/', '/index.html', '/js/engine.js', '/arsitek/', '/arsitek/js/app.js']) {
    const { res, n } = await page(p, { headers: p.endsWith('.js') ? { 'sec-fetch-dest': 'script' } : NAV });
    assert.equal(n.state.called, 1, p);
    assert.equal(res.status, 200, p);
    assert.equal(res.headers.get('x-frame-options'), 'DENY', p);
    assert.match(res.headers.get('content-security-policy'), /nonce-/, p);
  }
});

test('tamu: data akun tetap butuh login (progres, simpanan, hasil)', async () => {
  for (const r of ['progress', 'save?scn=gedung', 'ars-progress', 'me']) assert.equal((await call(r)).status, 401, r);
  assert.equal((await call('result', { body: { scn: 'gedung' } })).status, 401);
  assert.equal((await call('ars-result', { body: { scn: 'ars-tapak1', design: {} } })).status, 401);
});

test('/masuk: halaman login dengan alamat kembali; sudah masuk langsung diarahkan', async () => {
  let { res, n } = await page('/masuk?next=' + encodeURIComponent('/arsitek/?level=ars-api1'), { headers: NAV });
  const html = await res.text();
  assert.equal(n.state.called, 0);
  assert.match(html, /gsi\/client/);
  assert.ok(html.includes('data-home="/arsitek/?level=ars-api1"'));
  assert.ok(html.includes('<h1>ArsitekSim</h1>'));
  assert.ok(html.includes('Kembali bermain tanpa login'));
  assert.equal(res.headers.get('x-robots-tag'), 'noindex');
  const cookie = COOKIE + '=' + encodeURIComponent(await signSession({ email: 'budi@example.com', name: 'Budi' }, ENV));
  ({ res } = await page('/masuk?next=%2Farsitek%2F', { cookie, headers: NAV }));
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/arsitek/');
});

test('/masuk: alamat kembali hanya di situs ini sendiri', async () => {
  for (const bad of ['https://evil.example/', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '/api/logout', '/masuk?next=/x', '']) {
    const { res } = await page('/masuk?next=' + encodeURIComponent(bad), { headers: NAV });
    assert.ok((await res.text()).includes('data-home="/"'), bad);
  }
});

test('Wall of Fame publik: halaman dan sitemap tetap publik saat GUEST_PLAY=off', async () => {
  for (const p of ['/wall-of-fame', '/arsitek/wall-of-fame', '/sitemap.xml', '/robots.txt']) {
    const { res, n } = await page(p, { headers: NAV, env: LOCKED });
    assert.equal(n.state.called, 1, p);
    assert.equal(res.status, 200, p);
  }
  const { res } = await page('/wall-of-fame/', { headers: NAV });
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), '/wall-of-fame');
});

/* ---------------- login mode redirect (HP) ---------------- */
async function formLogin(fields, cookie) {
  const h = { 'cf-connecting-ip': '2.2.2.2', 'content-type': 'application/x-www-form-urlencoded', origin: 'https://accounts.google.com' };
  if (cookie) h.cookie = cookie;
  return handle(new Request('https://projectsim.test/api/login-google', { method: 'POST', headers: h, body: new URLSearchParams(fields).toString() }), ENV, { fetchImpl: googleFetch, now: NOW });
}
test('login redirect sah: 303 ke / dengan cookie sesi', async () => {
  const r = await formLogin({ credential: await mint(), g_csrf_token: 'abc' }, 'g_csrf_token=abc');
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), '/');
  assert.match(r.headers.get('set-cookie') || '', /HttpOnly; Secure; SameSite=Lax/);
});
test('login redirect: g_csrf_token tidak cocok ditolak tanpa cookie sesi', async () => {
  const r = await formLogin({ credential: await mint(), g_csrf_token: 'abc' }, 'g_csrf_token=zzz');
  assert.equal(r.headers.get('location'), '/masuk?login_error=csrf');
  assert.equal(r.headers.get('set-cookie'), null);
  const r2 = await formLogin({ credential: await mint() });
  assert.equal(r2.headers.get('location'), '/masuk?login_error=csrf');
});
test('login redirect: token palsu ditolak', async () => {
  const r = await formLogin({ credential: await mint({}, { key: evil.privateKey }), g_csrf_token: 'a' }, 'g_csrf_token=a');
  assert.equal(r.headers.get('location'), '/masuk?login_error=verifikasi');
  assert.equal(r.headers.get('set-cookie'), null);
});
test('login redirect: GET ditolak', async () => {
  const r = await handle(new Request('https://projectsim.test/api/login-google'), ENV, { fetchImpl: googleFetch, now: NOW });
  assert.equal(r.status, 405);
});

test('SEO: hanya halaman depan tiap jalur di alamat bersih yang boleh diindeks', async () => {
  for (const p of ['/', '/arsitek/', '/bim/']) {
    const { res } = await page(p, { headers: NAV });
    assert.equal(res.status, 200, p);
    assert.equal(res.headers.get('x-robots-tag'), null, p);
  }
  for (const p of ['/arsitek/?level=ars-api1', '/?tantang=abc', '/bim/?level=bim-mod1', '/proyek/']) {
    const { res } = await page(p, { headers: NAV });
    assert.equal(res.headers.get('x-robots-tag'), 'noindex', p);
  }
});

test('SEO: robots.txt, sitemap, dan meta halaman depan selaras', async () => {
  const fs = await import('node:fs');
  const robots = fs.readFileSync(new URL('../robots.txt', import.meta.url), 'utf8');
  for (const a of ['Allow: /$', 'Allow: /arsitek/$', 'Allow: /bim/$', 'Allow: /*.js$', 'Allow: /*.css$', 'Allow: /assets/', 'Allow: /vendor/', 'Disallow: /']) assert.ok(robots.includes(a), a);
  const sm = fs.readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8');
  for (const [file, url] of [['../index.html', 'https://projectsim.octonaut.id/'], ['../arsitek/index.html', 'https://projectsim.octonaut.id/arsitek/'], ['../bim/index.html', 'https://projectsim.octonaut.id/bim/']]) {
    const html = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /name="robots" content="noindex"/, file);
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`), file);
    assert.ok(sm.includes(`<loc>${url}</loc>`), url);
    const title = html.match(/<title>([^<]*)<\/title>/)[1];
    assert.ok(title.length <= 60, file);
  }
  assert.match(fs.readFileSync(new URL('../proyek/index.html', import.meta.url), 'utf8'), /name="robots" content="noindex"/);
});
