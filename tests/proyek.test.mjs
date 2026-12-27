// Uji proyek buatan pemain: hitungan crane, batas keselamatan, syarat pembuat lulus Level 5, kode undangan, dan penilaian di server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as E from '../proyek/js/engine.js';
import { handle } from '../functions/api/[[path]].js';
import { signSession, COOKIE } from '../functions/_lib/auth.js';
import { resetRateLimit } from '../functions/_lib/ratelimit.js';
import * as store from '../functions/_lib/store.js';
import { famePageHtml } from '../functions/_lib/famePage.js';
import { proyekOffer } from '../js/proyek-offer.js';
import { PATHS } from '../js/data.js';

const copy = (o) => JSON.parse(JSON.stringify(o));
const KEYS = Object.keys(E.TEMPLATES);
const crit = (r, id) => r.kriteria.find((k) => k.id === id);

test('empat template: gedung dan jembatan, Level 1 dan 2, contohnya lengkap dan bisa lulus', () => {
  assert.deepEqual(KEYS.map((k) => [E.TEMPLATES[k].jenis, E.TEMPLATES[k].level]), [['gedung', 1], ['gedung', 2], ['jembatan', 1], ['jembatan', 2]]);
  for (const k of KEYS) {
    const P = E.starter(k);
    assert.deepEqual(E.problems(P), [], k);
    assert.deepEqual(E.cleanProject(copy(P)), P, 'pembersihan idempoten');
    for (const [f, v] of Object.entries(E.TEMPLATES[k].awal)) assert.equal(P.data[f], v, `${k}.${f} di dalam rentang`);
    const s = E.solve(P);
    assert.ok(s.best.passed && s.lulus > 0 && s.lulus < s.semua * 0.2, `${k}: ${s.lulus}/${s.semua}`);
    const r = E.score(P, s.best.plan, s.best.answers);
    assert.equal(r.total, s.best.total);
    assert.equal(Math.round(r.kriteria.reduce((x, c) => x + c.max, 0) + r.soal.reduce((x, c) => x + c.max, 0)), 100);
    // rencana awal dan jawaban kosong tidak boleh lulus
    assert.equal(E.score(P, {}, []).passed, false);
    // rencana sempurna saja tidak cukup tanpa menjawab soal
    assert.equal(E.score(P, s.best.plan, []).passed, false);
  }
});

test('kapasitas crane: 2,5 t + alat angkat di atas batas langsung gagal, crane lebih besar lulus', () => {
  const P = E.starter('gedung1');
  Object.assign(P.data, { beban: 2.5, tetangga: 'tidak', anggaran: 9000, durasi: 80 });
  const ans = E.solve(P).best.answers;
  const plan = { crane: 'tc40', pos: 'selatan', bagi: 'utuh', jam: 8, batas: 30, zona: 'tidak', kru: 'lengkap' };
  const kecil = E.score(P, plan, ans);
  assert.equal(crit(kecil, 'kapasitas').fatal, true);
  assert.equal(kecil.passed, false);
  assert.ok(kecil.total <= 60);
  assert.equal(E.score(P, { ...plan, crane: 'tc50' }, ans).passed, true);
  // radius = sudut gedung terjauh dari tiang di sisi selatan (4 m dari gedung): hypot(12, 14 + 4)
  assert.equal(E.hitung(P, E.cleanPlan(P, plan)).radius, 21.6);
});

test('pelanggaran fatal: angin di atas 38 km/jam, kru tanpa lisensi, zona larangan, jawaban berbahaya', () => {
  const P = E.starter('gedung1');
  const { plan, answers } = E.solve(P).best;
  assert.equal(E.score(P, plan, answers).passed, true);
  for (const [ubah, title] of [[{ batas: 45 }, 'Batas angin'], [{ kru: 'operator' }, 'Kru berlisensi'], [{ zona: 'tidak' }, 'Zona larangan']]) {
    const r = E.score(P, { ...plan, ...ubah }, answers);
    assert.ok(r.fatal.includes(title) && !r.passed && r.total <= 60, title);
  }
  const bahaya = [...answers];
  bahaya[1] = P.soal[1].opsi.findIndex((x) => x.nilai === 'bahaya');
  assert.deepEqual(E.score(P, plan, bahaya).fatal, ['Soal 2']);
});

test('dampak jawaban menambah biaya dan hari', () => {
  const P = E.starter('jembatan1');
  const { plan, answers } = E.solve(P).best;
  const a = E.score(P, plan, answers);
  const lain = [...answers];
  lain[1] = P.soal[1].opsi.findIndex((x) => x.nilai === 'kurang');
  const b = E.score(P, plan, lain);
  assert.equal(b.biaya - a.biaya, 15);
  assert.ok(b.minggu > a.minggu && b.total < a.total);
});

test('pembuat tidak bisa melonggarkan batas keselamatan, dan isian aneh dibersihkan', () => {
  const P = E.cleanProject({ tpl: 'gedung1', data: { ...E.starter('gedung1').data, batasUtil: 150, angin: 90, lantai: 'abc', beban: '', nama: '  A\u0000B\u202e  ' + 'x'.repeat(200), tetangga: 'constructor' }, soal: [{ teks: 5, opsi: [{ nilai: 'toString', biaya: -9, hari: 1e9 }] }, null] });
  assert.equal(P.data.batasUtil, 85);
  assert.equal(P.data.angin, 38);
  assert.equal(P.data.lantai, 4);
  assert.equal(P.data.beban, 2.3);
  assert.equal(P.data.tetangga, 'timur');
  assert.ok(P.data.nama.startsWith('A B x') && P.data.nama.length <= 80);
  assert.deepEqual(P.soal[0], { teks: '', opsi: [{ teks: '', nilai: 'salah', alasan: '', biaya: 0, hari: 30 }] });
  assert.ok(E.problems(P).length > 3);
  assert.equal(E.cleanProject({ tpl: '__proto__' }), null);
  assert.equal(E.cleanProject({ ...E.starter('jembatan2'), data: { batasUtil: 90 } }).data.batasUtil, 75);
  // rencana aneh jatuh ke pilihan yang sah
  for (const k of KEYS) assert.ok(Number.isFinite(E.score(E.starter(k), { crane: 'x', radius: {}, nights: [], method: 'gantry', batas: 'NaN' }, 'x').total));
});

test('kode undangan: 6 karakter tanpa huruf mirip, bisa ditempel sebagai tautan', () => {
  for (let i = 0; i < 200; i++) assert.match(E.newCode(), /^[A-HJKMNP-Z2-9]{6}$/);
  assert.equal(E.cleanCode(' k7m-2qx '), 'K7M2QX');
  assert.equal(E.cleanCode('https://projectsim.octonaut.id/proyek/?kode=K7M2QX'), 'K7M2QX');
  for (const v of ['', 'K7M2Q', 'K7M2Q0', "' OR 1=1", null]) assert.equal(E.cleanCode(v), '');
});

test('syarat pembuat: lulus Level 5 di jalur mana pun, atau pemilik', () => {
  assert.equal(E.canCreate({ gedung24: { best: 79 }, gedung18: { best: 95 } }), false);
  assert.equal(E.canCreate({ gedung24: { best: 80 } }), true);
  assert.equal(E.canCreate({ jembatan5: { best: 88 } }), true);
  assert.equal(E.canCreate({}, true), true);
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
  return { prepare: (q) => stmt(q), batch: async (list) => { for (const s of list) await s.run(); } };
}
const SECRET = 'rahasia-uji-yang-cukup-panjang-1234567890';
let clock = Date.UTC(2026, 11, 27, 1, 0, 0);
const session = async (email, name) => `${COOKIE}=${encodeURIComponent(await signSession({ email, name }, { SESSION_SECRET: SECRET }, clock))}`;
async function api(env, cookie, route, body) {
  const h = { 'cf-connecting-ip': '9.9.9.9', ...(cookie ? { cookie } : {}) };
  const init = { method: body ? 'POST' : 'GET', headers: h };
  if (body) { h['x-requested-with'] = 'projectsim'; init.body = JSON.stringify(body); }
  clock += 1000;
  const res = await handle(new Request('https://projectsim.test/api/' + route, init), env, { now: clock });
  return { status: res.status, json: await res.json() };
}

test('API: buat, undang, main sebagai tamu dan pemain, tutup, hapus', async () => {
  resetRateLimit();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', OWNER_EMAILS: 'bos@example.com', DB: d1() };
  const sari = await session('sari@example.com', 'Sari Wulandari'), budi = await session('budi@example.com', 'Budi Santoso'), bos = await session('bos@example.com', 'Bos');
  const project = E.starter('gedung1');
  const { plan, answers } = E.solve(project).best;
  const solusi = { plan, answers };

  assert.equal((await api(env, null, 'proyek-saya')).status, 401);
  assert.equal((await api(env, null, 'proyek-buat', { project, solusi })).status, 401);
  let r = await api(env, sari, 'proyek-saya');
  assert.equal(r.json.canCreate, false);
  r = await api(env, sari, 'proyek-buat', { project, solusi });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /Level 5/);

  await store.recordResult(env.DB, 'sari@example.com', { scn: 'gedung24', role: 'pm', total: 84, grade: 'B', passed: true }, clock);
  assert.equal((await api(env, sari, 'proyek-saya')).json.canCreate, true);
  assert.equal((await api(env, sari, 'proyek-buat', { project, solusi: { plan: {}, answers: [] } })).status, 400, 'tanpa bukti bisa lulus');
  assert.equal((await api(env, sari, 'proyek-buat', { project: { ...project, soal: [] }, solusi })).status, 400);
  r = await api(env, sari, 'proyek-buat', { project, solusi });
  assert.equal(r.status, 200);
  const kode = r.json.kode;

  // tamu membuka dengan kode; kunci jawaban tidak ikut
  r = await api(env, null, 'proyek?kode=' + kode.toLowerCase());
  assert.equal(r.status, 200);
  assert.equal(r.json.pembuat, 'Sari W.');
  assert.doesNotMatch(JSON.stringify(r.json), /alasan|"nilai"|tepat"|example\.com/);
  assert.equal((await api(env, budi, `proyek?kode=${kode}&penuh=1`)).status, 403);
  assert.equal((await api(env, sari, `proyek?kode=${kode}&penuh=1`)).json.project.soal[0].opsi[0].nilai, 'tepat');
  assert.equal((await api(env, null, 'proyek?kode=ZZZZZZ')).status, 404);

  // tamu dinilai tanpa dicatat, Budi (belum lulus level apa pun) dicatat, pembuat tidak dicatat
  r = await api(env, null, 'proyek-nilai', { kode, plan, answers });
  assert.equal(r.json.hasil.passed, true);
  assert.equal(r.json.dicatat, false);
  assert.deepEqual(r.json.papan, []);
  await api(env, budi, 'proyek-nilai', { kode, plan, answers });
  r = await api(env, budi, 'proyek-nilai', { kode, plan: {}, answers: [], total: 100 });
  assert.equal(r.json.hasil.passed, false);
  assert.deepEqual(r.json.papan, [{ name: 'Budi S.', best: 100, passed: true, me: true, attempts: 2 }]);
  assert.equal((await api(env, sari, 'proyek-nilai', { kode, plan, answers })).json.dicatat, false);
  assert.equal('attempts' in (await api(env, null, 'proyek?kode=' + kode)).json.papan[0], false);
  r = await api(env, sari, 'proyek-saya');
  assert.deepEqual([r.json.projects[0].pemain, r.json.projects[0].lulus], [1, 1]);
  // terpisah dari progres dan Wall of Fame
  assert.deepEqual((await api(env, budi, 'progress')).json.levels, {});

  // tutup undangan dan hapus: hanya pembuat atau pemilik
  assert.equal((await api(env, budi, 'proyek-ubah', { kode, open: false })).status, 403);
  assert.equal((await api(env, sari, 'proyek-ubah', { kode, open: false })).status, 200);
  assert.equal((await api(env, budi, 'proyek?kode=' + kode)).status, 410);
  assert.equal((await api(env, budi, 'proyek-nilai', { kode, plan, answers })).status, 410);
  assert.equal((await api(env, budi, 'proyek-hapus', { kode })).status, 403);
  assert.equal((await api(env, bos, 'proyek-hapus', { kode })).status, 200);
  assert.equal((await api(env, sari, 'proyek?kode=' + kode)).status, 404);

  // batas jumlah proyek, dan penghapusan data pemain ikut menghapus proyeknya
  for (let i = 0; i < E.MAX_PROJECTS; i++) assert.equal((await api(env, sari, 'proyek-buat', { project, solusi })).status, 200);
  assert.equal((await api(env, sari, 'proyek-buat', { project, solusi })).status, 409);
  await store.deletePlayerData(env.DB, 'sari@example.com');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM custom_projects').first()).n, 0);

  assert.equal((await api({ ...env, GUEST_PLAY: 'off' }, null, 'proyek?kode=' + kode)).status, 401);
});

test('ajakan proyek di beranda dan Wall of Fame: formulir kode, tombol sesuai syarat Level 5, hanya di Project Sim', () => {
  const lv5 = { [PATHS.find((p) => p.scns.length >= 5).scns[4]]: { best: 80 } };
  for (const html of [proyekOffer({}), proyekOffer(lv5), famePageHtml('ps', null, 'https://x.test')]) {
    assert.match(html, /<form [^>]*action="\/proyek\/" method="get"><input name="kode"/);
    assert.match(html, /href="\/proyek\/"/);
  }
  assert.match(proyekOffer({}), /Lulus Level 5/);
  assert.doesNotMatch(proyekOffer({}), />Buat proyek</);
  assert.match(proyekOffer(lv5), />Buat proyek</);
  assert.match(proyekOffer({}, true), />Buat proyek</);
  for (const k of ['ars', 'bim']) assert.doesNotMatch(famePageHtml(k, null, 'https://x.test'), /\/proyek\//);
});
