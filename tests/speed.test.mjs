// Uji waktu penyelesaian: bonus kecepatan, waktu yang mustahil, rekor, urutan Wall of Fame, dan tantangan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { TARGET_MIN, DEFAULT_MIN, speedBonus, cleanMs, fmtDur, fmtClock, mergeTime, runTime } from '../js/speed.js';
import { PATHS } from '../js/data.js';
import * as ARS from '../arsitek/js/engine.js';
import * as BIM from '../bim/js/engine.js';
import { summarizeLevels } from '../js/progress.js';
import { duelOutcome, parseDuel, duelUrl, bestRun } from '../js/challenge.js';
import * as store from '../functions/_lib/store.js';
import { famePageHtml } from '../functions/_lib/famePage.js';

const MIN = 60000;

/** node:sqlite dibungkus menyerupai D1. */
function fakeD1(raw = new DatabaseSync(':memory:')) {
  const prepare = (q) => {
    const st = (args = []) => ({
      bind: (...a) => st(a),
      run: async () => { const r = raw.prepare(q).run(...named(q, args)); return { meta: { changes: Number(r.changes) } }; },
      all: async () => ({ results: raw.prepare(q).all(...named(q, args)) }),
      first: async () => raw.prepare(q).get(...named(q, args)) || null,
    });
    return st();
  };
  return { prepare, batch: async (l) => { for (const s of l) await s.run(); } };
}
const named = (q, args) => (/\?\d/.test(q) ? [Object.fromEntries(args.map((v, i) => [`?${i + 1}`, v]))] : args);

test('waktu target naik di setiap jalur, dan level yang belum ada di tabel memakai nilai bawaan', () => {
  const all = [...PATHS, ...ARS.PATHS, ...BIM.PATHS];
  for (const p of all) p.scns.forEach((k, i) => {
    if (!TARGET_MIN[k]) return; // level baru memakai DEFAULT_MIN
    if (i && TARGET_MIN[p.scns[i - 1]]) assert.ok(TARGET_MIN[k] > TARGET_MIN[p.scns[i - 1]], k);
  });
  assert.equal(speedBonus('level_baru', DEFAULT_MIN * MIN, true), 10);
});

test('bonus: +10 sampai target, +5 sampai 25 persen di atasnya, 0 bila lebih lama atau tidak lulus', () => {
  assert.equal(speedBonus('gedung', 10 * MIN, true), 10);
  assert.equal(speedBonus('gedung', 10 * MIN + 1, true), 5);
  assert.equal(speedBonus('gedung', 12.5 * MIN, true), 5);
  assert.equal(speedBonus('gedung', 12.5 * MIN + 1, true), 0);
  assert.equal(speedBonus('gedung', MIN, false), 0);
  assert.equal(speedBonus('gedung', null, true), 0);
});

test('waktu yang mustahil atau bukan angka diabaikan', () => {
  assert.equal(cleanMs(6 * MIN), 6 * MIN);
  for (const v of [undefined, null, '60000', NaN, Infinity, -5, 0, 900, 25 * 3600 * 1000]) assert.equal(cleanMs(v), null, String(v));
  const acts = [...Array(30).fill(['d', 0]), ...Array(20).fill(['w', 0])];
  assert.equal(cleanMs(8000, acts), null);
  assert.equal(cleanMs(14000, acts), 14000);
});

test('format waktu', () => {
  assert.equal(fmtDur(400000), '6 menit 40 detik');
  assert.equal(fmtDur(45000), '45 detik');
  assert.equal(fmtDur(3780000), '1 jam 3 menit');
  assert.equal(fmtClock(400000), '6:40');
  assert.equal(fmtClock(0), '0:00');
  assert.equal(fmtClock(3800000), '1:03:20');
});

test('server dan perangkat mencatat waktu dengan aturan yang sama', async () => {
  const db = fakeD1();
  await store.ensureSchema(db);
  await store.upsertPlayer(db, { email: 'a@x.id', name: 'Ani Baru' }, 1);
  let row = {};
  const runs = [
    { total: 70, ms: 3 * MIN }, { total: 85, ms: null }, { total: 85, ms: 14 * MIN }, { total: 82, ms: 9 * MIN },
    { total: 90, ms: 12 * MIN }, { total: 90, ms: 13 * MIN }, { total: 90, ms: 11 * MIN }, { total: 60, ms: 2 * MIN },
  ];
  const seen = [];
  for (const [i, r] of runs.entries()) {
    const passed = r.total >= 80;
    await store.recordResult(db, 'a@x.id', { scn: 'gedung', role: 'pm', grade: 'A', ...r, passed }, i + 1);
    row = { ...mergeTime(row, 'gedung', { ...r, passed }), best: Math.max(row.best ?? -1, r.total) };
    const [s] = await store.progressRows(db, 'a@x.id');
    assert.deepEqual({ best: s.best, best_ms: s.best_ms, fast_ms: s.fast_ms, bonus: s.bonus }, { best: row.best, best_ms: row.best_ms, fast_ms: row.fast_ms, bonus: row.bonus }, `langkah ${i}`);
    seen.push([s.best_ms && s.best_ms / MIN, s.fast_ms && s.fast_ms / MIN, s.bonus]);
  }
  assert.deepEqual(seen, [[3, null, 0], [null, null, 0], [14, 14, 0], [14, 9, 10], [12, 9, 10], [12, 9, 10], [11, 9, 10], [11, 9, 10]]);
  const l = summarizeLevels(await store.progressRows(db, 'a@x.id')).gedung;
  assert.deepEqual([l.best, l.ms, l.fast, l.bonus], [90, 11 * MIN, 9 * MIN, 10]);
});

test('Wall of Fame: skor tetap yang utama, waktu hanya penentu saat seri', async () => {
  const db = fakeD1();
  await store.ensureSchema(db);
  const add = async (name, total, ms, at) => {
    const email = `${name}@x.id`;
    await store.upsertPlayer(db, { email, name }, 1);
    await store.recordResult(db, email, { scn: 'gedung', role: 'pm', total, grade: 'A', ms, passed: total >= 80 }, at);
  };
  await add('Lama', 90, null, 1);
  await add('Lambat', 90, 20 * MIN, 2);
  await add('Cepat', 90, 8 * MIN, 3);
  await add('Tinggi', 95, 30 * MIN, 4);
  await add('Gagal', 60, MIN, 5);
  const F = await store.publicFame(db, ['gedung']);
  assert.deepEqual(F.players.map((p) => [p.name, p.points, p.bonus]), [['Tinggi', 95, 0], ['Cepat', 90, 10], ['Lama', 90, 0], ['Lambat', 90, 0], ['Gagal', 60, 0]]);
  assert.deepEqual(F.levels.gedung.map((x) => x.name), ['Tinggi', 'Cepat', 'Lambat']);
  assert.deepEqual(F.fast.gedung.map((x) => [x.name, x.ms / MIN]), [['Cepat', 8], ['Lambat', 20], ['Tinggi', 30]]);
  assert.doesNotMatch(JSON.stringify(F), /@x\.id/);
  const html = famePageHtml('ps', F, 'https://x.test');
  assert.match(html, /⚡ Tercepat: <span class="champ">Cepat <b>8:00<\/b>/);
  await store.setShowInFame(db, 'Cepat@x.id', false);
  assert.ok(!JSON.stringify(await store.publicFame(db, ['gedung'])).includes('Cepat'), 'pemain tersembunyi tidak ikut daftar tercepat');
});

test('rekor hanya bila lulus dan lebih cepat dari sebelumnya', () => {
  assert.equal(runTime('gedung', 5 * MIN, true, { fast: 6 * MIN }).record, true);
  assert.equal(runTime('gedung', 5 * MIN, false, { fast: 6 * MIN }).record, false);
  assert.equal(runTime('gedung', 5 * MIN, true, undefined).record, false);
});

test('tantangan: waktu ikut di tautan dan menentukan saat skor sama', () => {
  const opts = { known: () => true, roles: ['pm'] };
  const d = { scn: 'gedung', skor: 92, peran: 'pm', dari: 'Dana S.', waktu: 400 };
  assert.deepEqual(parseDuel(new URL(duelUrl('https://x.test', 'ps', d)).search, opts), d);
  for (const w of ['0', '-4', '1e3', '999999', 'abc']) assert.equal(parseDuel(`?tantang=gedung&skor=90&waktu=${w}`, opts).waktu, undefined);
  assert.equal(duelOutcome(80, 80, true, 400, 399000), 'menang');
  assert.equal(duelOutcome(80, 80, true, 400, 401000), 'kalah');
  assert.equal(duelOutcome(80, 80, true, 400, 400200), 'seri');
  assert.equal(duelOutcome(80, 80, true, 400, null), 'seri');
  assert.equal(duelOutcome(80, 81, true, 400, 999000), 'menang');
  assert.deepEqual(bestRun(85, 9, 90, 12), { skor: 90, ms: 12 });
  assert.deepEqual(bestRun(90, 9, 90, 12), { skor: 90, ms: 9 });
  assert.deepEqual(bestRun(90, null, 0, null), { skor: 90, ms: null });
});
