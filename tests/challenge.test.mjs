// Uji tautan tantangan skor: isi tautan, penyaringan masukan, hasil, dan pratinjau tautan dari server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDuel, duelUrl, cleanSender, duelOutcome, openDuel } from '../js/challenge.js';
import { gate } from '../functions/_middleware.js';

const OPTS = { known: (k) => ['gedung', 'gedung8'].includes(k), roles: ['pm', 'gudang'] };
const ORIGIN = 'https://projectsim.test';

test('tautan tantangan dibaca kembali persis seperti yang dibuat, dan tidak berakhir dengan titik', () => {
  const d = { scn: 'gedung8', skor: 92, peran: 'pm', dari: 'Dana S.' };
  const url = duelUrl(ORIGIN, 'ps', d);
  assert.deepEqual(parseDuel(new URL(url).search, OPTS), d);
  assert.doesNotMatch(url, /\.$/);
  assert.equal(new URL(duelUrl(ORIGIN, 'bim', { scn: 'x', skor: 80 })).pathname, '/bim/');
});

test('level tidak dikenal atau skor di luar 1 sampai 100 ditolak; peran asing diabaikan', () => {
  for (const q of ['', '?tantang=lain&skor=90', '?tantang=gedung', '?tantang=gedung&skor=0', '?tantang=gedung&skor=101', '?tantang=gedung&skor=9e1', '?tantang=gedung&skor=-5']) assert.equal(parseDuel(q, OPTS), null, q);
  assert.equal(parseDuel('?tantang=gedung&skor=90&peran=bos', OPTS).peran, null);
});

test('nama pengirim hanya bentuk nama tampilan, bukan teks bebas', () => {
  for (const n of ['Dana S.', 'Dana', 'M. R.', "Nur'aini P.", 'Zoë K.']) assert.equal(cleanSender(n), n);
  for (const n of ['<b>x</b>', 'Klik situs ini', 'evil.com', 'a'.repeat(40), 'x@y.id', '']) assert.equal(cleanSender(n), '', n);
});

test('hasil: menang hanya bila skor lebih tinggi dan proyek tuntas', () => {
  assert.equal(duelOutcome(80, 81), 'menang');
  assert.equal(duelOutcome(80, 80), 'seri');
  assert.equal(duelOutcome(80, 79), 'kalah');
  assert.equal(duelOutcome(80, 95, false), 'kalah');
});

test('tantangan membuka hanya level itu, bertahan setelah muat ulang, dan tertutup saat ditutup', () => {
  const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };
  const old = Object.fromEntries(['localStorage', 'sessionStorage', 'location', 'history'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  try {
    set('localStorage', mem()); set('sessionStorage', mem());
    set('location', { search: '?tantang=gedung8&skor=90', pathname: '/' });
    set('history', { replaceState: () => { location.search = ''; } });
    const a = openDuel('ps', OPTS);
    assert.ok(a.fresh && a.opens('gedung8') && !a.opens('gedung'));
    a.record('gedung8', 70); a.record('gedung8', 60); a.record('gedung', 99); a.record('gedung8', 95, false);
    assert.equal(a.get().best, 70);
    const b = openDuel('ps', OPTS);
    assert.equal(b.fresh, false, 'muat ulang tidak memindahkan layar pemain');
    assert.equal(b.get().best, 70);
    b.close();
    assert.ok(!b.opens('gedung8') && b.covers('gedung8') && b.get() === null);
    assert.equal(openDuel('ps', OPTS).get(), null);
  } finally { for (const [k, d] of Object.entries(old)) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } }
});

test('pratinjau tautan: judul sesuai tantangan, tag lama diganti, tautan biasa tidak berubah', async () => {
  const HTML = '<!doctype html><html><head><title>Asli</title><meta property="og:title" content="Lama"><meta property="og:image" content="/g.png"></head></html>';
  const get = async (p) => (await gate(new Request(ORIGIN + p), { SESSION_SECRET: 'x'.repeat(40) }, async () => new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } }))).text();
  const html = await get('/?tantang=gedung8&dari=Dana+S.&skor=92');
  assert.match(html, /<title>Dana S\. menantang Anda: kalahkan skor 92 di Level 2<\/title>/);
  assert.equal(html.match(/og:title/g).length, 1);
  assert.match(html, /og:image/);
  assert.match(await get('/arsitek/?tantang=ars-tapak2&skor=88'), /Kalahkan skor 88 di Level 2/);
  assert.match(await get('/bim/?tantang=bim-mod2&skor=88'), /BIMSim/);
  for (const p of ['/', '/?tantang=toString&skor=50', '/bim/?tantang=constructor&skor=50', '/?tantang=gedung8&skor=500']) assert.equal(await get(p), HTML, p);
  assert.doesNotMatch(await get('/?tantang=gedung8&skor=92&dari=%3Cscript%3E'), /<script>/);
});
