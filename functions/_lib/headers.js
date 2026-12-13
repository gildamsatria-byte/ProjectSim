// Header keamanan untuk semua respons. Dipasang dari middleware (bukan dari _headers) supaya berlaku
// seragam pada berkas statis, halaman login, dan API.
//
// CSP memakai nonce per respons: skrip inline resmi diberi nonce oleh middleware (HTMLRewriter), sedangkan
// skrip yang disisipkan penyerang tidak punya nonce dan diblokir. Daftar domain di bawah adalah semua layanan
// luar yang dipakai Project Sim; tambahkan di sini bila ada layanan baru.

export function buildCsp(nonce) {
  return [
    "default-src 'self'",
    "script-src 'self' 'nonce-" + nonce + "' https://accounts.google.com https://static.cloudflareinsights.com",
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "img-src 'self' data: https://*.googleusercontent.com",
    "connect-src 'self' https://accounts.google.com https://cloudflareinsights.com",
    'frame-src https://accounts.google.com',
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function newNonce() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  let s = '';
  b.forEach((c) => { s += String.fromCharCode(c); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Header yang dipasang pada setiap respons. `csp` dilewati untuk API (JSON). */
export function securityHeaders({ nonce, csp = true, env } = {}) {
  const h = {
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), xr-spatial-tracking=()',
    'cross-origin-opener-policy': 'same-origin-allow-popups', // Google Sign-In memakai popup
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
  };
  if (csp && nonce) {
    // CSP_REPORT_ONLY=1: hanya melaporkan pelanggaran di konsol browser, tidak memblokir (untuk masa uji).
    const name = env && env.CSP_REPORT_ONLY === '1' ? 'content-security-policy-report-only' : 'content-security-policy';
    h[name] = buildCsp(nonce);
  }
  return h;
}

/** Salin respons dan timpa headernya (respons dari next() tidak boleh diubah langsung). */
export function withHeaders(res, extra) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(extra)) out.headers.set(k, v);
  return out;
}
