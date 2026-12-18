// Uji jalur Penataan Site Facility (gaya ArsitekSim): hitungan tata letak, penilaian per kriteria, dan API hasil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as D from '../js/data.js';
import { SITES } from '../js/scn-site.js';
import { FAC, CRITERIA, CRITICAL_CAP, cleanSite, siteCalc, siteScore, rectOf, blockedReason } from '../js/site.js';
import { siteAchievementsFor, summarizeLevels, achievementById } from '../js/progress.js';
import { handle } from '../functions/api/[[path]].js';
import { signSession, COOKIE } from '../functions/_lib/auth.js';
import { resetRateLimit } from '../functions/_lib/ratelimit.js';

const L1 = SITES.site1.site;
const L2 = SITES.site3.site; // rumah sakit + tower crane
const LA = SITES.site2.site; // apartemen + basement
const with_ = (S, fac) => cleanSite(S, { ...S.ref, fac: { ...S.ref.fac, ...fac } });

test('jalur Penataan Site Facility berisi 3 level, tanpa peran dan tanpa permainan mingguan', () => {
  const p = D.PATHS.find((x) => x.id === 'site');
  assert.deepEqual(p.scns, ['site1', 'site2', 'site3']);
  for (const k of p.scns) assert.ok(D.SCENARIOS[k].scenario.site, k);
  assert.ok(LA.building.basement && !LA.tc && L2.tc, 'level 2 basement tanpa TC, level 3 dengan TC');
  for (const id of L1.facilities) assert.ok(FAC[id], id);
  for (const k of Object.keys(CRITERIA)) assert.ok(CRITERIA[k].ref && CRITERIA[k].why && CRITERIA[k].req, k);
});

test('hitungan tata letak: tabrakan, genangan, jarak api, jarak angkut, dan jangkauan tower crane', () => {
  // fasilitas di atas tapak gedung, di jalur truk, atau bertumpuk dibuang saat dibersihkan
  assert.ok(blockedReason(L1, 'gudang', rectOf('gudang', [3, 1, 0]), 6));
  assert.ok(blockedReason(L1, 'pos', rectOf('pos', [6, 7, 0]), 6));
  const c0 = cleanSite(L1, { gate: 6, fac: { gudang: [3, 1, 0], kantor: [0, 5, 0], pos: [0, 5, 0], besi: [99, 0, 0] } });
  assert.deepEqual(Object.keys(c0.fac), ['kantor']);
  assert.equal(cleanSite(L1, { gate: 4 }).gate, L1.default.gate);
  assert.deepEqual(cleanSite(L1, 'sampah'), { gate: L1.default.gate, fac: {} });
  const good = siteCalc(L1, cleanSite(L1, L1.ref));
  assert.ok(good.checks.every((x) => x.ok), good.checks.filter((x) => !x.ok).map((x) => x.text).join('; '));
  const npc = siteCalc(L1, cleanSite(L1, L1.default));
  for (const k of ['gerbang', 'banjir', 'api', 'pindah']) assert.ok(npc.fails[k], k);
  const far = siteCalc(L1, with_(L1, { gudang: [10, 0, 1] }));
  assert.ok(far.haul > good.haul);
  // level 2: tepi galian, ramp, dan permukiman warga
  assert.ok(blockedReason(LA, 'kantor', rectOf('kantor', [0, 2, 0]), 8));
  assert.ok(siteCalc(LA, with_(LA, { gudang: [5, 6, 0] })).fails.galian);
  assert.ok(siteCalc(LA, with_(LA, { mess: [12, 2, 1] })).fails.pindah);
  assert.ok(siteCalc(LA, with_(LA, { bbm: [12, 0, 0] })).fails.api);
  // level 3: tower crane, SUTM, RS lama, tepi galian
  const g2 = siteCalc(L2, cleanSite(L2, L2.ref));
  assert.ok(g2.checks.every((x) => x.ok));
  assert.equal(blockedReason(L2, 'tc', rectOf('tc', [9, 5, 0]), 10), null);
  assert.ok(blockedReason(L2, 'bbm', rectOf('bbm', [0, 3, 0]), 10));
  assert.equal(blockedReason(L2, 'parkir', rectOf('parkir', [0, 3, 0]), 10), null);
  assert.ok(siteCalc(L2, with_(L2, { tc: [6, 5, 0] })).fails.sutm);
  assert.ok(siteCalc(L2, with_(L2, { tc: [13, 5, 0] })).fails.ayun);
  assert.ok(siteCalc(L2, with_(L2, { tc: [16, 12, 0] })).fails.jangkau);
  assert.ok(siteCalc(L2, with_(L2, { gudang: [7, 8, 0] })).fails.galian);
});

test('penilaian per kriteria: total 100, denah awal NPC gagal, pelanggaran K3 berat dibatasi, fasilitas kurang tidak lulus', () => {
  for (const S of [L1, LA, L2]) {
    const ref = siteScore(S, cleanSite(S, S.ref));
    assert.equal(ref.total, 100);
    assert.ok(ref.passed && ref.rows.every((r) => r.ok));
    assert.ok(Math.abs(ref.rows.reduce((s, r) => s + r.w, 0) - 100) < 0.6);
    const npc = siteScore(S, cleanSite(S, S.default));
    assert.ok(!npc.passed && npc.total < 60, `denah NPC ${npc.total}`);
    assert.ok(npc.capped);
    const empty = siteScore(S, cleanSite(S, { gate: S.ref.gate, fac: {} }));
    assert.ok(empty.total <= 60 && !empty.passed);
  }
  // hanya BBM yang salah: semua kriteria lain penuh, tetapi skor dibatasi
  const api = siteScore(L1, with_(L1, { bbm: [5, 6, 0] }));
  assert.ok(api.rows.find((r) => r.key === 'api').got === 0);
  assert.ok(api.capped && api.total === CRITICAL_CAP && !api.passed);
  // pelanggaran ringan (toilet jauh) masih bisa lulus
  const toilet = siteScore(L1, with_(L1, { toilet: [0, 7, 0] }));
  assert.ok(!toilet.rows.find((r) => r.key === 'toilet').ok);
  assert.ok(toilet.passed && toilet.total < 100);
  // jarak angkut: makin jauh makin kecil nilainya
  const far = siteScore(L1, with_(L1, { gudang: [10, 0, 1] }));
  const ang = (r) => r.rows.find((x) => x.key === 'angkut').got;
  assert.ok(ang(far) < ang(siteScore(L1, cleanSite(L1, L1.ref))));
});

test('pencapaian penataan', () => {
  const res = siteScore(L1, cleanSite(L1, L1.ref));
  const levels = summarizeLevels([{ scn: 'site1', role: 'pelaksana', best: 100, grade: 'A', attempts: 1 }]);
  const got = siteAchievementsFor({ scn: 'site1', res, levels });
  for (const id of ['lulus:site1', 'site_planner', 'teladan']) assert.ok(got.includes(id), id);
  assert.ok(!got.includes('tuntas_site'), 'jalur belum tuntas sebelum level 3');
  const all = summarizeLevels(['site1', 'site2', 'site3'].map((scn) => ({ scn, role: 'pelaksana', best: 90, grade: 'A', attempts: 1 })));
  assert.ok(siteAchievementsFor({ scn: 'site3', res, levels: all }).includes('tuntas_site'));
  for (const id of got) assert.ok(achievementById(id), id);
  const bad = siteScore(L1, cleanSite(L1, L1.default));
  assert.deepEqual(siteAchievementsFor({ scn: 'site1', res: bad, levels: {} }), []);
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
let clock = Date.UTC(2026, 11, 18, 1, 0, 0);
async function api(env, cookie, route, body) {
  const m = body !== undefined ? 'POST' : 'GET';
  const h = { cookie, 'cf-connecting-ip': '8.8.8.8' };
  const init = { method: m, headers: h };
  if (m === 'POST') { h['content-type'] = 'application/json'; h['x-requested-with'] = 'projectsim'; init.body = JSON.stringify(body); }
  clock += 1000;
  const res = await handle(new Request('https://projectsim.test/api/' + route, init), env, { now: clock });
  const t = await res.text();
  return { status: res.status, json: t ? JSON.parse(t) : null };
}

test('API: tata letak dinilai ulang di server, skor dari browser diabaikan', async () => {
  resetRateLimit();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1() };
  const sari = `${COOKIE}=${encodeURIComponent(await signSession({ email: 'sari@example.com', name: 'Sari Lestari' }, { SESSION_SECRET: SECRET }, clock))}`;
  let r = await api(env, sari, 'result', { scn: 'site1', site: L1.default, total: 100 });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.passed, false);
  assert.ok(r.json.total < 60);
  r = await api(env, sari, 'result', { scn: 'site1', site: L1.ref });
  assert.equal(r.json.total, 100);
  assert.equal(r.json.levels.site1.attempts, 2);
  assert.equal(r.json.levels.site1.best, 100);
  assert.ok(r.json.newAchievements.includes('lulus:site1'));
  assert.ok(r.json.newAchievements.includes('site_planner'));
  r = await api(env, sari, 'save', { scn: 'site1', site: L1.ref });
  assert.equal(r.status, 400);
  r = await api(env, sari, 'fame');
  assert.equal(r.json.levels.site1[0].best, 100);
});
