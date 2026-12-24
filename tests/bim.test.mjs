// Uji BIMSim: mesin penilaian (21 level di tiga peran), keseimbangan level, strategi asal-asalan, dan API (skor dihitung
// server, level terkunci, papan peringkat terpisah dari Project Sim dan ArsitekSim). Database memakai node:sqlite seperti D1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as B from '../bim/js/engine.js';
import { handle } from '../functions/api/[[path]].js';
import { signSession, COOKIE } from '../functions/_lib/auth.js';
import { resetRateLimit } from '../functions/_lib/ratelimit.js';
import { gate } from '../functions/_middleware.js';
import { famePageHandler } from '../functions/_lib/famePage.js';

const key = (k) => B.answerKey(k);
const clone = (x) => JSON.parse(JSON.stringify(x));

test('tiga jalur peran, masing-masing 7 level, semua kode berawalan bim-', () => {
  assert.deepEqual(B.PATHS.map((p) => p.id), ['modeller', 'coordinator', 'manager']);
  assert.deepEqual(B.PATHS.map((p) => p.scns.length), [7, 7, 7]);
  for (const k of B.ALL_SCNS) assert.ok(k.startsWith('bim-'), k);
  for (const a of B.ACHIEVEMENTS) assert.ok(a.id.startsWith('bim-'), a.id);
  // kelima kompetensi yang diminta ada: review model, QC, BEP, MIDP/TIDP, koordinasi desain
  const kinds = new Set(B.ALL_SCNS.map((k) => B.SCENARIOS[k].kind));
  for (const k of ['review', 'qc', 'bep', 'midp', 'clash']) assert.ok(kinds.has(k), k);
});

test('jawaban ahli 100 di setiap level, isian kosong 0, bobot total 100', () => {
  for (const k of B.ALL_SCNS) {
    const good = B.score(k, key(k));
    assert.equal(good.total, 100, k);
    assert.equal(good.kriteria.reduce((s, c) => s + c.maks, 0), 100, `${k}: bobot`);
    assert.equal(B.score(k, {}).total, 0, `${k} kosong`);
    assert.equal(B.score(k, null).total, 0);
  }
});

test('satu kesalahan biasa masih bisa lulus, kesalahan kritis membatasi skor 70', () => {
  for (const k of B.ALL_SCNS) {
    const sc = B.SCENARIOS[k];
    for (const row of sc.rows) {
      for (const c of sc.cols) {
        if (row.ans[c.f] === undefined) continue;
        const opts = c.f === 'pilih' ? row.opts : c.opts;
        for (const [v] of opts) {
          if ([].concat(row.ans[c.f]).includes(v)) continue;
          const d = clone(key(k)); d[row.id][c.f] = v;
          const r = B.score(k, d);
          assert.ok(r.total >= 70 && r.total < 100, `${k} ${row.id}.${c.f}=${v}: ${r.total}`);
          if (row.kritis && [].concat(row.kritis).includes(c.f)) assert.ok(r.capped && r.total === 70, `${k} ${row.id} kritis`);
        }
      }
    }
  }
});

test('strategi asal-asalan tidak lulus: semua clash asli, semua ditolak, semua dimasukkan, semua "tidak ada masalah"', () => {
  for (const k of B.ALL_SCNS) {
    const sc = B.SCENARIOS[k], base = key(k);
    const tryAll = (fn) => { const d = clone(base); for (const r of sc.rows) fn(d[r.id] || (d[r.id] = {}), r); return B.score(k, d).total; };
    if (sc.kind === 'clash') assert.ok(tryAll((v) => { v.status = 'asli'; v.tim = v.tim || 'ars'; v.prio = v.prio || 'rendah'; }) < B.PASS_SCORE, `${k} semua asli`);
    if (sc.kind === 'qc' || sc.kind === 'cde') {
      assert.ok(tryAll((v) => { v.qc = 'tolak'; v.alasan = v.alasan || 'nama'; }) < B.PASS_SCORE, `${k} semua tolak`);
      assert.ok(tryAll((v) => { v.qc = 'terima'; }) < B.PASS_SCORE, `${k} semua terima`);
    }
    if (sc.kind === 'midp') assert.ok(tryAll((v) => { v.masuk = 'ya'; v.tim = v.tim || 'ars'; v.ms = v.ms || 'M1'; }) < B.PASS_SCORE, `${k} semua masuk`);
    if (sc.kind === 'review') assert.ok(tryAll((v) => { v.temuan = 'ok'; }) < B.PASS_SCORE, `${k} semua ok`);
  }
});

test('kolom bersyarat: tim clash dan milestone deliverable yang tidak dimasukkan dihitung kosong', () => {
  const d = clone(key('bim-kor2'));
  d.k1.status = 'toleransi'; // tim mek tetap tersimpan, tetapi tidak aktif
  const r = B.score('bim-kor2', d);
  assert.ok(r.kriteria.find((c) => c.id === 'tim').poin < 40);
  const m = clone(key('bim-man3'));
  m.d5.masuk = 'tidak';
  const rm = B.score('bim-man3', m);
  assert.ok(rm.kriteria.find((c) => c.id === 'ms').poin < 35);
  assert.ok(rm.kriteria.find((c) => c.id === 'urutan').poin < 25);
  assert.ok(rm.kriteria.find((c) => c.id === 'urutan').salah.length > 0);
});

test('MIDP: urutan terbalik antar tim terdeteksi', () => {
  const d = clone(key('bim-man4'));
  d.d2.ms = 'M1'; d.d1.ms = 'M2'; // struktur sebelum grid arsitektur
  const u = B.score('bim-man4', d).kriteria.find((c) => c.id === 'urutan');
  assert.ok(u.poin < u.maks);
  assert.ok(u.salah.some((t) => t.includes('Model struktur pengembangan')));
});

test('isian asing dibersihkan: baris, kolom, dan nilai yang tidak dikenal diabaikan', () => {
  const d = { ...key('bim-mod1'), zz: { kelas: 'IfcWall' } };
  d.e1 = { kelas: 'IfcWall', hack: 1 };
  d.e2 = { kelas: '<script>' };
  const c = B.clean(B.SCENARIOS['bim-mod1'], d);
  assert.equal(c.zz, undefined);
  assert.deepEqual(c.e1, { kelas: 'IfcWall' });
  assert.equal(c.e2.kelas, '');
});

test('pencapaian: lulus, kompetensi penuh, sempurna, tuntas peran', () => {
  const r = B.score('bim-kor1', key('bim-kor1'));
  const got = B.achievementsFor('bim-kor1', r, { 'bim-kor1': { best: 100, attempts: 1 } });
  assert.ok(got.includes('bim-lulus:bim-kor1'));
  assert.ok(got.includes('bim-pemburu-clash'));
  assert.ok(got.includes('bim-sempurna'));
  const all = Object.fromEntries(B.PATHS[2].scns.map((k) => [k, { best: 90, attempts: 1 }]));
  assert.ok(B.achievementsFor('bim-man7', B.score('bim-man7', key('bim-man7')), all).includes('bim-tuntas-manager'));
  for (const id of B.achievementsFor('bim-man7', r, all)) assert.ok(B.achievementById(id), id);
});

/* ---------------- API ---------------- */

function d1() {
  const sql = new DatabaseSync(':memory:');
  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a),
    first: async () => { const r = sql.prepare(q).get(...args); return r ? { ...r } : null; },
    all: async () => ({ results: sql.prepare(q).all(...args).map((r) => ({ ...r })) }),
    run: async () => { const r = sql.prepare(q).run(...args); return { meta: { changes: r.changes } }; },
  });
  return { prepare: (q) => stmt(q), batch: async (list) => Promise.all(list.map((s) => s.run())) };
}
const SECRET = 'rahasia-uji-yang-cukup-panjang-1234567890';
let clock = Date.UTC(2026, 11, 24, 1, 0, 0);
async function session(email, name) { return `${COOKIE}=${encodeURIComponent(await signSession({ email, name }, { SESSION_SECRET: SECRET }, clock))}`; }
async function api(env, cookie, route, body) {
  const m = body !== undefined ? 'POST' : 'GET';
  const h = { cookie, 'cf-connecting-ip': '9.9.9.8' };
  const init = { method: m, headers: h };
  if (m === 'POST') { h['content-type'] = 'application/json'; h['x-requested-with'] = 'projectsim'; init.body = JSON.stringify(body); }
  clock += 1000;
  const res = await handle(new Request('https://projectsim.test/api/' + route, init), env, { now: clock });
  const t = await res.text();
  return { status: res.status, json: t ? JSON.parse(t) : null };
}

test('API BIMSim: skor dari server, level terkunci, papan peringkat terpisah dari Project Sim dan ArsitekSim', async () => {
  resetRateLimit();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1() };
  const budi = await session('budi@example.com', 'Budi Santoso');

  let r = await api(env, budi, 'bim-progress');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.levels, {});

  r = await api(env, budi, 'bim-result', { scn: 'bim-kor2', design: key('bim-kor2') });
  assert.equal(r.status, 403);
  r = await api(env, budi, 'bim-result', { scn: 'ars-tapak1', design: {} });
  assert.equal(r.status, 400);
  r = await api(env, budi, 'bim-result', { scn: 'bim-kor1', design: [] });
  assert.equal(r.status, 400);

  // skor kiriman browser diabaikan
  r = await api(env, budi, 'bim-result', { scn: 'bim-kor1', design: {}, total: 100 });
  assert.equal(r.status, 200);
  assert.equal(r.json.total, 0);
  assert.equal(r.json.unlocked, null);

  r = await api(env, budi, 'bim-result', { scn: 'bim-kor1', design: key('bim-kor1') });
  assert.equal(r.json.total, 100);
  assert.equal(r.json.unlocked, 'bim-kor2');
  assert.ok(r.json.newAchievements.includes('bim-lulus:bim-kor1'));
  assert.ok(r.json.newAchievements.includes('bim-pemburu-clash'));
  assert.equal(r.json.levels['bim-kor1'].attempts, 2);

  r = await api(env, budi, 'bim-result', { scn: 'bim-kor2', design: key('bim-kor2') });
  assert.equal(r.status, 200);
  r = await api(env, budi, 'ars-result', { scn: 'ars-tapak1', design: {} });
  assert.equal(r.status, 200);

  // Project Sim dan ArsitekSim tidak melihat progres maupun lencana BIMSim
  r = await api(env, budi, 'progress');
  assert.deepEqual(r.json.levels, {});
  assert.deepEqual(r.json.achievements, []);
  r = await api(env, budi, 'fame');
  assert.equal(r.json.players.length, 0);
  r = await api(env, budi, 'ars-progress');
  assert.deepEqual(Object.keys(r.json.levels), ['ars-tapak1']);
  assert.ok(r.json.achievements.every((a) => a.id.startsWith('ars-')));
  r = await api(env, budi, 'ars-fame');
  assert.ok(r.json.recent.every((a) => a.id.startsWith('ars-')));

  // Wall of Fame BIMSim
  r = await api(env, budi, 'bim-fame');
  assert.equal(r.status, 200);
  assert.equal(r.json.players.length, 1);
  assert.equal(r.json.players[0].name, 'Budi S.');
  assert.equal(r.json.players[0].passed, 2);
  assert.equal(r.json.levels['bim-kor1'][0].best, 100);
  assert.ok(r.json.recent.length > 0 && r.json.recent.every((a) => a.id.startsWith('bim-')));

  // tanpa login ditolak
  r = await api(env, '', 'bim-progress');
  assert.equal(r.status, 401);

  // Wall of Fame publik: tanpa login hanya nama tampilan dan skor
  r = await api(env, '', 'bim-fame');
  assert.equal(r.status, 200);
  assert.equal(r.json.public, true);
  assert.equal(r.json.players[0].name, 'Budi S.');
  assert.ok(!JSON.stringify(r.json).includes('@'));
  const page = await famePageHandler('bim')({ request: new Request('https://projectsim.test/bim/wall-of-fame'), env });
  const html = await page.text();
  assert.ok(html.includes('<link rel="canonical" href="https://projectsim.test/bim/wall-of-fame">'));
  assert.ok(html.includes('Budi S.'));
  assert.ok(!html.includes('@example.com'));
});

test('halaman masuk untuk /bim/ bermerek BIMSim, subdomain bimsim diarahkan ke /bim/', async () => {
  const env = { SESSION_SECRET: SECRET };
  const nav = (url, e = env) => gate(new Request(url, { headers: { 'sec-fetch-dest': 'document' } }), e, async () => new Response('app'));
  let res = await nav('https://projectsim.octonaut.id/masuk?next=%2Fbim%2F');
  let html = await res.text();
  assert.ok(html.includes('<h1>BIMSim</h1>'));
  assert.ok(html.includes('data-home="/bim/"'));
  // tamu langsung mendapat aplikasi BIMSim (Level 1 bisa dimainkan)
  res = await nav('https://projectsim.octonaut.id/bim/');
  assert.equal(await res.text(), 'app');
  // GUEST_PLAY=off: halaman /bim/ sendiri yang menampilkan login bermerek BIMSim
  res = await nav('https://projectsim.octonaut.id/bim/', { ...env, GUEST_PLAY: 'off' });
  assert.ok((await res.text()).includes('<h1>BIMSim</h1>'));
  const red = await nav('https://bimsim.octonaut.id/');
  assert.equal(red.status, 302);
  assert.equal(red.headers.get('location'), '/bim/');
});
