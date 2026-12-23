// Uji jalur Penataan Site Facility (gaya ArsitekSim): hitungan tata letak, penilaian per kriteria, dan API hasil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as D from '../js/data.js';
import { SITES } from '../js/scn-site.js';
import { FAC, CRITERIA, CRITICAL_CAP, DUST_GAP, cleanSite, siteCalc, siteScore, rectOf, blockedReason } from '../js/site.js';
import { siteSvg, siteEditor, siteIcon } from '../js/site-ui.js';
import { siteAchievementsFor, summarizeLevels, achievementById } from '../js/progress.js';
import { handle } from '../functions/api/[[path]].js';
import { signSession, COOKIE } from '../functions/_lib/auth.js';
import { resetRateLimit } from '../functions/_lib/ratelimit.js';

const L1 = SITES.site1.site;
const L2 = SITES.site3.site; // rumah sakit + tower crane
const LA = SITES.site2.site; // apartemen + basement
const L4 = SITES.site4.site; // kantor tapak sempit + cuci roda
const L5 = SITES.site5.site; // superblok + 2 tower crane
const L6 = SITES.site6.site; // RSUD + batching plant
const L7 = SITES.site7.site; // IKN: semua tantangan
const ALL = ['site1', 'site2', 'site3', 'site4', 'site5', 'site6', 'site7'];
const with_ = (S, fac) => cleanSite(S, { ...S.ref, fac: { ...S.ref.fac, ...fac } });

test('jalur Penataan Site Facility berisi 7 level, tanpa peran dan tanpa permainan mingguan', () => {
  const p = D.PATHS.find((x) => x.id === 'site');
  assert.deepEqual(p.scns, ALL);
  assert.equal(p.next, null);
  ALL.forEach((k, i) => assert.equal(SITES[k].scenario.level, i + 1, k));
  // tantangan bertambah: cuci roda (4), dua tower crane (5), batching plant (6), semuanya (7)
  assert.ok(L4.facilities.includes('cuci') && !L4.facilities.includes('tc2') && !L4.facilities.includes('bp'));
  assert.ok(L5.facilities.includes('tc2') && !L5.facilities.includes('bp'));
  assert.ok(L6.facilities.includes('bp') && !L6.facilities.includes('tc2'));
  for (const id of ['tc', 'tc2', 'cuci', 'bp', 'mess']) assert.ok(L7.facilities.includes(id), id);
  for (const k of ALL.slice(0, 6)) assert.ok(SITES[k].site.facilities.length < L7.facilities.length, `level 7 paling banyak fasilitas (${k})`);
  for (const k of ALL) {
    const a = SITES[k].activities.map((x) => x.id);
    const S = SITES[k].site;
    for (const id of S.haulActs) assert.ok(a.includes(id), `${k} ${id}`);
    for (const z of S.zones.pindah) assert.ok(a.includes(z.act), `${k} ${z.act}`);
    for (const m of SITES[k].materials) for (const id of m.usedBy) assert.ok(a.includes(id), `${k} ${m.id} ${id}`);
    for (const id of Object.keys(SITES[k].constraints)) assert.ok(a.includes(id), `${k} ${id}`);
    for (const c of SITES[k].clashes) assert.ok(a.includes(c.act), `${k} ${c.act}`);
  }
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

test('level 4 sampai 7: cuci roda, dua tower crane, batching plant, dan gabungan semuanya', () => {
  // level 4: cuci roda menempel jalur gerbang, jib 30 m tidak boleh di atas gedung tetangga
  assert.ok(siteCalc(L4, cleanSite(L4, L4.ref)).checks.every((x) => x.ok));
  assert.ok(siteCalc(L4, with_(L4, { cuci: [12, 8, 0] })).fails.cuci);
  assert.ok(siteCalc(L4, with_(L4, { tc: [8, 3, 0] })).fails.ayun);
  assert.ok(siteCalc(L4, with_(L4, { gudang: [7, 6, 0] })).fails.galian);
  assert.equal(siteCalc(L1, cleanSite(L1, L1.ref)).checks.some((x) => x.key === 'cuci'), false, 'cuci roda hanya di level yang memintanya');
  // level 5: satu crane tidak cukup, tiang terlalu dekat, crane di atas kampung
  const g5 = siteCalc(L5, cleanSite(L5, L5.ref));
  assert.ok(g5.checks.every((x) => x.ok) && g5.tc.multi && g5.tc.centers.length === 2 && g5.tc.mast >= L5.tc.radius + 5);
  const one = siteCalc(L5, cleanSite(L5, { ...L5.ref, fac: Object.fromEntries(Object.entries(L5.ref.fac).filter(([k]) => k !== 'tc2')) }));
  assert.ok(one.fails.jangkau && one.fails.tabrak && one.fails.lengkap);
  const close = siteScore(L5, with_(L5, { tc2: [14, 5, 0] }));
  assert.ok(close.calc.fails.tabrak && close.capped && !close.passed, `tiang dekat ${close.calc.tc.mast} m`);
  assert.ok(siteCalc(L5, with_(L5, { tc2: [6, 5, 0] })).fails.ayun);
  assert.equal(blockedReason(L5, 'tc2', rectOf('tc2', [10, 5, 0]), 15), null, 'TC boleh di dalam tapak gedung');
  // level 6: batching plant dekat permukiman, mess, atau kantor menebar debu
  assert.ok(siteCalc(L6, cleanSite(L6, L6.ref)).checks.every((x) => x.ok));
  const dust = siteCalc(L6, with_(L6, { bp: [2, 6, 0] }));
  assert.ok(dust.fails.debu, dust.checks.map((x) => x.text).join('; '));
  assert.ok(siteCalc(L6, with_(L6, { bp: [3, 11, 0] })).fails.debu);
  assert.ok(siteCalc(L6, with_(L6, { tc: [17, 4, 0] })).fails.sutm);
  // batching plant yang jauh dari gerbang dan gedung menambah jarak angkut
  const farBp = siteScore(L6, with_(L6, { bp: [17, 5, 0] }));
  assert.ok(farBp.calc.R.bp && farBp.calc.haul > siteCalc(L6, cleanSite(L6, L6.ref)).haul && farBp.total < 100);
  assert.ok(DUST_GAP === 20 && CRITERIA.debu && CRITERIA.tabrak.critical && CRITERIA.cuci);
  // level 7: SUTM, gedung kementerian, terowongan utilitas, dua crane, batching plant
  assert.ok(siteCalc(L7, cleanSite(L7, L7.ref)).checks.every((x) => x.ok));
  assert.ok(siteCalc(L7, with_(L7, { tc: [3, 5, 0] })).fails.sutm);
  assert.ok(siteCalc(L7, with_(L7, { tc2: [24, 5, 0] })).fails.ayun);
  assert.ok(siteCalc(L7, with_(L7, { gudang: [12, 10, 1] })).fails.pindah);
  assert.ok(siteCalc(L7, with_(L7, { bp: [27, 13, 0] })).fails.debu);
  for (const k of ['sutm', 'tabrak', 'debu', 'cuci', 'galian']) assert.ok(siteCalc(L7, cleanSite(L7, L7.ref)).checks.some((x) => x.key === k), k);
});

test('tampilan denah level baru: dua lingkaran jib dan semua fasilitas tergambar', () => {
  for (const k of ALL) {
    const S = SITES[k].site;
    const site = cleanSite(S, S.ref);
    const svg = siteSvg(S, site, { facilities: true });
    assert.equal((svg.match(/class="sp-jib/g) || []).length, S.facilities.filter((id) => FAC[id].crane).length, k);
    assert.equal((svg.match(/class="sp-fac/g) || []).length, S.facilities.length, k);
    assert.ok(siteEditor(S, site, {}).includes('Jarak angkut material'));
    assert.ok(siteIcon(S, (b) => `<svg>${b}</svg>`, 40).startsWith('<svg>'));
  }
  assert.ok(siteEditor(L5, cleanSite(L5, L5.ref), {}).includes('Jarak antar tiang TC'));
  assert.ok(siteEditor(L6, cleanSite(L6, L6.ref), {}).includes('batching plant min 20 m'));
});

test('penilaian per kriteria: total 100, denah awal NPC gagal, pelanggaran K3 berat dibatasi, fasilitas kurang tidak lulus', () => {
  for (const S of ALL.map((k) => SITES[k].site)) {
    assert.equal(Object.keys(cleanSite(S, S.ref).fac).length, S.facilities.length, `acuan level ${S.level} lengkap`);
    assert.equal(Object.keys(cleanSite(S, S.default).fac).length, S.facilities.length, `denah NPC level ${S.level} lengkap`);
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
  assert.ok(!got.includes('tuntas_site'), 'jalur belum tuntas sebelum level 7');
  const six = summarizeLevels(ALL.slice(0, 6).map((scn) => ({ scn, role: 'pelaksana', best: 90, grade: 'A', attempts: 1 })));
  assert.ok(!siteAchievementsFor({ scn: 'site6', res, levels: six }).includes('tuntas_site'), 'jalur belum tuntas sebelum level 7');
  const all = summarizeLevels(ALL.map((scn) => ({ scn, role: 'pelaksana', best: 90, grade: 'A', attempts: 1 })));
  assert.ok(siteAchievementsFor({ scn: 'site7', res, levels: all }).includes('tuntas_site'));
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
  // level 2 sampai 7 terbuka berurutan; level 7 yang lulus menuntaskan jalur
  r = await api(env, sari, 'result', { scn: 'site5', site: L5.ref });
  assert.equal(r.status, 403);
  for (const k of ALL.slice(1)) {
    r = await api(env, sari, 'result', { scn: k, site: SITES[k].site.ref });
    assert.equal(r.status, 200, `${k} ${JSON.stringify(r.json)}`);
    assert.equal(r.json.total, 100, k);
  }
  assert.ok(r.json.newAchievements.includes('tuntas_site'));
});
