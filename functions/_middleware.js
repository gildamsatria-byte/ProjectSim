// Gerbang Project Sim. Berjalan sebelum SETIAP permintaan (halaman, .js, js/*, dst.).
// Tanpa cookie sesi yang sah, berkas aplikasi tidak pernah dikirim: pengunjung hanya menerima halaman masuk.
// Sebelumnya gerbang hanya menyembunyikan aplikasi dengan CSS dan semua kodenya tetap terunduh.

import { readSession, secretReady, DEFAULT_CLIENT_ID } from './_lib/auth.js';
import { securityHeaders, withHeaders, newNonce } from './_lib/headers.js';
import { loginPage } from './_lib/loginPage.js';

// Satu-satunya halaman yang boleh dibuka tanpa login. privacy.html wajib publik karena dibaca
// pengguna sebelum masuk dan diminta oleh layar persetujuan Google. Bentuk tanpa .html disertakan
// karena Cloudflare Pages mengalihkan /privacy.html ke /privacy.
const PUBLIC = new Set(['/privacy', '/privacy.html', '/favicon.ico', '/favicon.svg', '/robots.txt', '/assets/hero.svg', '/assets/fonts/plus-jakarta-sans-latin-wght-normal.woff2']);

export async function onRequest(ctx) {
  return gate(ctx.request, ctx.env, () => ctx.next());
}

function addNonceToInlineScripts(res, nonce) {
  if (typeof HTMLRewriter === 'undefined') return res; // lingkungan uji Node
  return new HTMLRewriter()
    .on('script', { element(el) { if (!el.hasAttribute('src')) el.setAttribute('nonce', nonce); } })
    .transform(res);
}

const isHtml = (res) => (res.headers.get('content-type') || '').toLowerCase().startsWith('text/html');

export async function gate(request, env, next) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const nonce = newNonce();
  const sec = securityHeaders({ nonce, env });

  // API menangani autentikasinya sendiri dan menambahkan header-nya sendiri.
  if (path === '/api' || path.startsWith('/api/')) return next();

  // Subdomain arsiteksim.* atau bimsim.* (bila dipasang sebagai custom domain proyek Pages yang sama) langsung membuka ArsitekSim.
  if (url.hostname.startsWith('arsiteksim.') && path === '/' && (method === 'GET' || method === 'HEAD')) {
    return new Response(null, { status: 302, headers: { location: '/arsitek/' + url.search, 'cache-control': 'no-store', ...sec } });
  }
  if (url.hostname.startsWith('bimsim.') && path === '/' && (method === 'GET' || method === 'HEAD')) {
    return new Response(null, { status: 302, headers: { location: '/bim/' + url.search, 'cache-control': 'no-store', ...sec } });
  }
  const app = path === '/arsitek' || path.startsWith('/arsitek/') ? 'ars' : path === '/bim' || path.startsWith('/bim/') ? 'bim' : 'ps';

  if (method !== 'GET' && method !== 'HEAD') {
    return new Response('Metode tidak diizinkan.', { status: 405, headers: { allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8', ...sec } });
  }

  if (PUBLIC.has(path)) {
    const res = await next();
    return withHeaders(isHtml(res) ? addNonceToInlineScripts(res, nonce) : res, sec);
  }

  if (!secretReady(env)) {
    // Gagal tertutup: tanpa SESSION_SECRET tidak ada yang boleh masuk, dan aplikasi tidak dikirim.
    return new Response('Project Sim belum dikonfigurasi: SESSION_SECRET belum diisi di Cloudflare.', {
      status: 503,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...sec },
    });
  }

  const session = await readSession(request, env);
  if (session) {
    const res = await next();
    return withHeaders(isHtml(res) ? addNonceToInlineScripts(res, nonce) : res, { ...sec, 'cache-control': 'private, no-cache' });
  }

  // Belum masuk. Navigasi halaman mendapat halaman login; permintaan lain (skrip, data) langsung 401.
  const dest = (request.headers.get('sec-fetch-dest') || '').toLowerCase();
  const accept = request.headers.get('accept') || '';
  const navigation = dest === 'document' || (!dest && accept.includes('text/html'));
  if (navigation) {
    const html = loginPage({ nonce, clientId: env.GOOGLE_CLIENT_ID || DEFAULT_CLIENT_ID, loginError: url.searchParams.get('login_error') || '', app });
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
