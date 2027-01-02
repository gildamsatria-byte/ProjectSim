// Gerbang Project Sim. Berjalan sebelum SETIAP permintaan (halaman, .js, js/*, dst.).
//
// Main sebagai tamu (bawaan): pengunjung tanpa sesi tetap menerima berkas aplikasi, sehingga Level 1 setiap jalur
// bisa langsung dimainkan. Aplikasi sendiri yang membatasi tamu ke Level 1 (lihat js/guest.js). Semua data akun
// (progres, simpanan, Wall of Fame) tetap di balik /api yang mewajibkan cookie sesi, dan skor baru tercatat setelah
// login karena server memutar ulang rekaman permainan. Halaman masuk ada di /masuk?next=/alamat-kembali.
//
// GUEST_PLAY=off mengembalikan perilaku lama: tanpa sesi, berkas aplikasi tidak dikirim sama sekali.

import { readSession, secretReady, DEFAULT_CLIENT_ID } from './_lib/auth.js';
import { securityHeaders, withHeaders, newNonce } from './_lib/headers.js';
import { loginPage } from './_lib/loginPage.js';
import { duelMeta, withDuelMeta } from './_lib/duelMeta.js';

// Satu-satunya halaman yang boleh dibuka tanpa login. privacy.html wajib publik karena dibaca
// pengguna sebelum masuk dan diminta oleh layar persetujuan Google. Bentuk tanpa .html disertakan
// karena Cloudflare Pages mengalihkan /privacy.html ke /privacy.
// Halaman Wall of Fame publik (functions/wall-of-fame, functions/arsitek/wall-of-fame) dan sitemap juga publik,
// juga saat GUEST_PLAY=off, karena dibaca mesin pencari.
const FAME_PAGES = ['/wall-of-fame', '/arsitek/wall-of-fame', '/bim/wall-of-fame'];
const PUBLIC = new Set(['/privacy', '/privacy.html', '/favicon.ico', '/favicon.svg', '/robots.txt', '/sitemap.xml', '/assets/hero.svg', '/assets/og-projectsim.jpg', '/assets/og-arsitek.jpg', '/assets/og-bim.jpg', '/assets/fonts/plus-jakarta-sans-latin-wght-normal.woff2', ...FAME_PAGES]);

/** Halaman masuk. Tamu dibawa ke sini saat ingin menyimpan skor; setelah login kembali ke `next`. */
export const LOGIN_PATH = '/masuk';

export const guestPlay = (env) => !(env && String(env.GUEST_PLAY || '').toLowerCase() === 'off');

/** Alamat kembali setelah login: hanya jalur di situs ini sendiri (bukan //host, bukan /api, bukan /masuk). */
export function safeNext(v) {
  const s = String(v || '');
  if (!s.startsWith('/') || s.startsWith('//') || s.includes('\\') || s.length > 300) return '/';
  if (/[\u0000-\u001f]/.test(s)) return '/';
  let u;
  try { u = new URL(s, 'https://x.invalid'); } catch (e) { return '/'; }
  if (u.origin !== 'https://x.invalid') return '/';
  if (u.pathname === LOGIN_PATH || u.pathname.startsWith('/api')) return '/';
  return u.pathname + u.search + u.hash;
}

export async function onRequest(ctx) {
  return gate(ctx.request, ctx.env, () => ctx.next());
}

function addNonceToInlineScripts(res, nonce) {
  if (typeof HTMLRewriter === 'undefined') return res; // lingkungan uji Node
  return new HTMLRewriter()
    .on('script', { element(el) { if (!el.hasAttribute('src')) el.setAttribute('nonce', nonce); } })
    .transform(res);
}

/** Tautan tantangan (/?tantang=...) mendapat judul dan pratinjau sendiri. */
async function addDuelMeta(res, url) {
  const m = res.status === 200 && isHtml(res) ? duelMeta(url) : null;
  if (!m) return res;
  const out = new Response(withDuelMeta(await res.text(), m), res);
  for (const h of ['content-length', 'content-encoding', 'etag']) out.headers.delete(h);
  return out;
}

// Halaman depan tiap jalur boleh diindeks mesin pencari, tetapi hanya di alamat bersihnya. Alamat level (?level=),
// tantangan (?tantang=), dan halaman aplikasi lain tetap noindex lewat header.
export const INDEXABLE = new Set(['/', '/index.html', '/arsitek/', '/arsitek/index.html', '/bim/', '/bim/index.html']);
export const indexable = (url) => INDEXABLE.has(url.pathname) && !url.search;

const isHtml = (res) => (res.headers.get('content-type') || '').toLowerCase().startsWith('text/html');

export async function gate(request, env, nextFn) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const nonce = newNonce();
  const sec = securityHeaders({ nonce, env });

  // API menangani autentikasinya sendiri dan menambahkan header-nya sendiri.
  if (path === '/api' || path.startsWith('/api/')) return nextFn();

  // Subdomain arsiteksim.* atau bimsim.* (bila dipasang sebagai custom domain proyek Pages yang sama) langsung membuka ArsitekSim.
  if (url.hostname.startsWith('arsiteksim.') && path === '/' && (method === 'GET' || method === 'HEAD')) {
    return new Response(null, { status: 302, headers: { location: '/arsitek/' + url.search, 'cache-control': 'no-store', ...sec } });
  }
  if (url.hostname.startsWith('bimsim.') && path === '/' && (method === 'GET' || method === 'HEAD')) {
    return new Response(null, { status: 302, headers: { location: '/bim/' + url.search, 'cache-control': 'no-store', ...sec } });
  }
  const isLogin = path === LOGIN_PATH;
  const next = isLogin ? safeNext(url.searchParams.get('next')) : path + url.search;
  const under = (pre) => next === pre || next.startsWith(pre + '/') || next.startsWith(pre + '?');
  const app = under('/arsitek') ? 'ars' : under('/bim') ? 'bim' : 'ps';

  if (method !== 'GET' && method !== 'HEAD') {
    return new Response('Metode tidak diizinkan.', { status: 405, headers: { allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8', ...sec } });
  }

  // Satu alamat kanonis untuk halaman Wall of Fame (tanpa garis miring di akhir).
  if (FAME_PAGES.includes(path.replace(/\/+$/, '')) && path.endsWith('/')) {
    return new Response(null, { status: 301, headers: { location: path.replace(/\/+$/, '') + url.search, 'cache-control': 'public, max-age=3600', ...sec } });
  }

  if (PUBLIC.has(path)) {
    const res = await nextFn();
    return withHeaders(isHtml(res) ? addNonceToInlineScripts(res, nonce) : res, sec);
  }

  // Gagal tertutup: tanpa SESSION_SECRET tidak ada yang bisa masuk. Bila tamu boleh bermain, aplikasi tetap dikirim
  // (tanpa sesi apa pun, readSession selalu null), sehingga hanya halaman masuk yang ditutup.
  if (!secretReady(env) && (isLogin || !guestPlay(env))) {
    return new Response('Project Sim belum dikonfigurasi: SESSION_SECRET belum diisi di Cloudflare.', {
      status: 503,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...sec },
    });
  }

  const session = await readSession(request, env);
  const guest = guestPlay(env);

  if (isLogin) {
    // Sudah masuk (mis. kembali dari login): langsung ke tujuan.
    if (session) return new Response(null, { status: 302, headers: { location: next, 'cache-control': 'no-store', ...sec } });
    const html = loginPage({ nonce, clientId: env.GOOGLE_CLIENT_ID || DEFAULT_CLIENT_ID, loginError: url.searchParams.get('login_error') || '', app, home: next, self: LOGIN_PATH + '?next=' + encodeURIComponent(next), guest });
    return new Response(method === 'HEAD' ? null : html, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...sec },
    });
  }

  if (session || guest) {
    const res = method === 'GET' ? await addDuelMeta(await nextFn(), url) : await nextFn();
    const extra = isHtml(res) && !indexable(url) ? { 'x-robots-tag': 'noindex' } : {};
    return withHeaders(isHtml(res) ? addNonceToInlineScripts(res, nonce) : res, { ...sec, 'cache-control': 'private, no-cache', ...extra });
  }

  // Main sebagai tamu dimatikan dan belum masuk. Navigasi halaman mendapat halaman login; permintaan lain langsung 401.
  const dest = (request.headers.get('sec-fetch-dest') || '').toLowerCase();
  const accept = request.headers.get('accept') || '';
  const navigation = dest === 'document' || (!dest && accept.includes('text/html'));
  if (navigation) {
    const html = loginPage({ nonce, clientId: env.GOOGLE_CLIENT_ID || DEFAULT_CLIENT_ID, loginError: url.searchParams.get('login_error') || '', app, home: next, self: next });
    return new Response(method === 'HEAD' ? null : html, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...sec },
    });
  }
  return new Response('Belum masuk.', {
    status: 401,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...sec },
  });
}
