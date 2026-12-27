// Uji jalur Gedung Tinggi 7 level, aturan naik level skor 80, simpan dan lanjut lewat rekaman, serta Wall of Fame.
// Database memakai SQLite bawaan Node (node:sqlite) yang dibungkus menyerupai API Cloudflare D1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { newGame, advanceWeek, decide, optionStatus, score, planSummary, buildSchedule, lookahead, makeReady, workable, openConstraints, harm, mrCapacity } from '../js/engine.js';
import { useScenario } from '../js/scenario.js';
import * as D from '../js/data.js';
import { eventById } from '../js/events.js';
import { TOWER_EVENTS } from '../js/events-tower.js';
import { replay, recordOf } from '../js/replay.js';
import { PASS_SCORE, isUnlocked, summarizeLevels, achievementsFor, levelInfo, ACHIEVEMENTS } from '../js/progress.js';
import { handle } from '../functions/api/[[path]].js';
import { signSession, COOKIE } from '../functions/_lib/auth.js';
import { resetRateLimit } from '../functions/_lib/ratelimit.js';
import * as store from '../functions/_lib/store.js';
import { publicName } from '../functions/_lib/store.js';
import { famePageHandler } from '../functions/_lib/famePage.js';
import { needsSocial, SNOOZE_MS } from '../js/social-nudge.js';
import { AVATARS, avatarUrl } from '../js/avatars.js';
import { existsSync } from 'node:fs';

const LEVELS = D.PATHS.find((p) => p.id === 'gedung').scns;
const dp = () => JSON.parse(JSON.stringify(D.DEFAULT_PLAN));

/** Pemain ahli: risiko yang relevan, BIM koordinasi, Last Planner disiplin, dan keputusan yang menimbang dampak lanjutan. */
const expertHarm = (o, s) => { const e = o.effect(s) || {}; return harm(e) + (e.chain ? 60 : 0) + Math.max(0, -(e.quality || 0)) * 2 + (e.incidents || 0) * 60 + Math.max(0, -(e.owner || 0)) + (e.fatigue > 0 ? 15 : 0) - (o.requires ? 5 : 0); };
const expert = (avail, s) => avail.reduce((b, x) => (expertHarm(x[0], s) < expertHarm(b[0], s) ? x : b));
const first = (avail) => avail[0];
const rnd = (avail) => avail[Math.floor(Math.random() * avail.length)];

function play(role, plan, pick, lean) {
  const s = newGame(role, plan);
  let guard = 0;
  while (!s.finished && guard++ < 300) {
    if (s.currentEvent) {
      const ev = eventById(s.currentEvent);
      const avail = ev.options.map((o, i) => [o, i]).filter(([o]) => optionStatus(s, o).ok);
      decide(s, pick(avail, s)[1]);
    }
    if (lean) {
      for (const l of lookahead(s).sort((a, b) => a.start - b.start)) for (const c of l.constraints) if (!c.cleared && s.mrUsed < mrCapacity(s)) makeReady(s, c.id);
      s.commit = workable(s).filter((a) => !openConstraints(s, a.id).length).map((a) => a.id);
    }
    advanceWeek(s);
  }
  return s;
}
const expertPlan = () => {
  if (D.SCENARIO.key === 'gedung') return { ...dp(), risks: ['r_besi', 'r_cuaca', 'r_bim', 'r_tanah'], bim: 'koordinasi' };
  const td = D.RISKS.some((r) => r.id === 'r_gas');
  return { ...dp(), risks: td ? ['r_dewater', 'r_gas', 'r_crane', 'r_cuaca'] : ['r_tanah', 'r_dewater', 'r_crane', 'r_cuaca'], bim: 'koordinasi' };
};

/* ---------------- 7 level gedung tinggi ---------------- */

test('jalur Gedung Tinggi punya 7 level, naik sampai 36 lantai + 4 basement top-down', () => {
  assert.equal(LEVELS.length, 7);
  assert.deepEqual(LEVELS, ['gedung', 'gedung8', 'gedung12', 'gedung18', 'gedung24', 'gedung30', 'gedung36']);
  const top = D.SCENARIOS.gedung36;
  assert.equal(top.tower.floors, 36);
  assert.equal(top.tower.basements, 4);
  assert.equal(top.tower.method, 'top-down');
  // top-down: struktur atas dan galian basement sama-sama bergantung pada pelat lantai dasar (berjalan paralel)
  const acts = Object.fromEntries(top.activities.map((a) => [a.id, a]));
  assert.deepEqual(acts.P3.deps, ['P11']);
  assert.deepEqual(acts.P4.deps, ['P11']);
  // semi top-down: zona tengah menunggu basement selesai
  assert.ok(D.SCENARIOS.gedung30.activities.find((a) => a.id === 'P5').deps.includes('P12'));
  let prev = 0;
  for (const k of LEVELS) {
    const c = D.SCENARIOS[k].scenario.contract;
    assert.ok(c > prev, `kontrak ${k} harus naik`);
    prev = c;
  }
});

test('setiap level tower: rencana bawaan sah, jadwal di bawah batas waktu, kejadian unik per level', () => {
  for (const k of LEVELS.slice(1)) {
    useScenario(k);
    try {
      const sum = planSummary(dp());
      assert.ok(sum.valid, `${k} rencana bawaan melebihi kontrak`);
      assert.ok(sum.finish <= D.SCENARIO.deadline, `${k} jadwal normal melewati batas`);
      assert.ok(buildSchedule(dp()).some((a) => a.critical));
      // setiap kejadian berawalan kunci level dan setiap risiko yang dirujuk ada di risk register level itu
      const ids = new Set(D.RISKS.map((r) => r.id));
      for (const ev of TOWER_EVENTS[k]) {
        assert.ok(ev.id.startsWith(k + '_'), ev.id);
        for (const o of ev.options) if (o.requires && o.requires.risk) assert.ok(ids.has(o.requires.risk), `${ev.id} merujuk ${o.requires.risk}`);
      }
    } finally { useScenario('gedung'); }
  }
});

test('setiap level bisa diselesaikan semua peran dengan pilihan acak', () => {
  for (const k of LEVELS.slice(1)) {
    useScenario(k);
    try {
      for (const role of ['pm', 'pelaksana', 'gudang']) for (let i = 0; i < 4; i++) {
        const s = play(role, { ...dp(), risks: ['r_besi', 'r_k3'] }, rnd, i % 2 === 0);
        assert.ok(s.finished, `${k} ${role} tidak selesai`);
        assert.ok(s.log.every((l) => l.eventId.startsWith(k + '_')), `${k} memakai kejadian level lain`);
        const sc = score(s);
        assert.ok(sc.total >= 0 && sc.total <= 100);
      }
    } finally { useScenario('gedung'); }
  }
});

test('keseimbangan: pemain ahli bisa lulus (skor >= 80) di setiap level, pemain asal-asalan tidak', () => {
  const rows = [];
  for (const k of LEVELS) {
    useScenario(k);
    try {
      const good = score(play('pm', expertPlan(), expert, true));
      const careless = score(play('pm', dp(), first, false));
      rows.push(`${k}: ahli ${good.total} / asal ${careless.total}`);
      assert.ok(good.total >= PASS_SCORE, `${k}: pemain ahli hanya ${good.total}`);
      assert.ok(careless.total < PASS_SCORE, `${k}: pemain asal-asalan ${careless.total} sudah lulus`);
    } finally { useScenario('gedung'); }
  }
  console.log(rows.join(' | '));
});

/* ---------------- rekaman dan putar ulang ---------------- */

test('putar ulang rekaman menghasilkan keadaan dan skor yang sama persis', () => {
  for (const k of ['gedung', 'gedung18', 'gedung36']) {
    useScenario(k);
    const s = play('pelaksana', expertPlan(), expert, true);
    const rec = JSON.parse(JSON.stringify(recordOf(s)));
    const r = replay(rec);
    assert.equal(r.week, s.week);
    assert.equal(score(r).total, score(s).total);
    assert.deepEqual(r.actions, s.actions);
    // separuh rekaman = permainan yang bisa dilanjutkan
    const half = replay({ ...rec, actions: rec.actions.slice(0, Math.floor(rec.actions.length / 2)) });
    assert.equal(half.finished, false);
    useScenario('gedung');
  }
});

test('rekaman palsu ditolak', () => {
  useScenario('gedung8');
  const s = play('pm', expertPlan(), expert, true);
  const rec = recordOf(s);
  useScenario('gedung');
  assert.throws(() => replay({ ...rec, scn: 'tidak-ada' }));
  assert.throws(() => replay({ ...rec, role: 'direktur' }));
  // memilih opsi yang terkunci (risiko tidak direncanakan)
  const locked = JSON.parse(JSON.stringify(rec));
  locked.plan.risks = [];
  assert.throws(() => replay(locked));
  // tindakan setelah proyek selesai
  assert.throws(() => replay({ ...rec, actions: [...rec.actions, ['w', 0, null]] }));
  // melewati keputusan
  const i = rec.actions.findIndex((a) => a[0] === 'd');
  assert.throws(() => replay({ ...rec, actions: rec.actions.filter((_, j) => j !== i) }));
  // rencana melebihi kontrak
  const pricey = JSON.parse(JSON.stringify(rec));
  pricey.plan.modes = Object.fromEntries(Object.keys(pricey.plan.modes).map((k2) => [k2, 'cepat']));
  pricey.plan.contingencyPct = 10;
  assert.throws(() => replay(pricey));
});

/* ---------------- aturan buka level ---------------- */

test('Level 1 selalu terbuka; Level N+1 terbuka bila skor terbaik Level N minimal 80', () => {
  assert.equal(isUnlocked('gedung', {}), true);
  assert.equal(isUnlocked('gedung8', {}), false);
  assert.equal(isUnlocked('gedung8', { gedung: { best: 79 } }), false);
  assert.equal(isUnlocked('gedung8', { gedung: { best: 80 } }), true);
  assert.equal(isUnlocked('gedung12', { gedung: { best: 95 } }), false);
  // skor terbaik dari peran mana pun dipakai, percobaan buruk tidak mengunci kembali
  const lv = summarizeLevels([{ scn: 'gedung', role: 'pm', best: 82, grade: 'B', attempts: 3 }, { scn: 'gedung', role: 'gudang', best: 60, grade: 'C', attempts: 1 }]);
  assert.equal(lv.gedung.best, 82);
  assert.equal(lv.gedung.attempts, 4);
  assert.equal(isUnlocked('gedung8', lv), true);
  // jalur lain memakai aturan yang sama
  assert.equal(isUnlocked('seawall', {}), false);
  assert.equal(isUnlocked('jalan', {}), true);
  assert.equal(levelInfo('gedung36').level, 7);
});

test('pencapaian: lulus level, grade A, nihil kecelakaan, dan Last Planner', () => {
  useScenario('gedung');
  const s = play('pm', expertPlan(), expert, true);
  const sc = score(s);
  const levels = summarizeLevels([{ scn: 'gedung', role: 'pm', best: sc.total, grade: sc.grade, attempts: 1 }]);
  const got = achievementsFor({ scn: 'gedung', state: s, sc, levels });
  assert.ok(got.includes('lulus:gedung'));
  assert.ok(got.includes('nihil_kecelakaan'));
  assert.ok(got.includes('last_planner'));
  for (const id of got) assert.ok(ACHIEVEMENTS.some((a) => a.id === id), id);
});

/* ---------------- API: database, simpan, hasil, Wall of Fame ---------------- */

/** Pembungkus node:sqlite dengan bentuk API Cloudflare D1 yang dipakai store.js. */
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
let clock = Date.UTC(2026, 11, 15, 1, 0, 0);
async function session(email, name) { return `${COOKIE}=${encodeURIComponent(await signSession({ email, name }, { SESSION_SECRET: SECRET }, clock))}`; }
async function api(env, cookie, route, body, method) {
  const m = method || (body !== undefined ? 'POST' : 'GET');
  const h = { cookie, 'cf-connecting-ip': '9.9.9.9' };
  const init = { method: m, headers: h };
  if (m === 'POST') { h['content-type'] = 'application/json'; h['x-requested-with'] = 'projectsim'; init.body = JSON.stringify(body); }
  clock += 1000;
  const res = await handle(new Request('https://projectsim.test/api/' + route, init), env, { now: clock });
  const t = await res.text();
  return { status: res.status, json: t ? JSON.parse(t) : null };
}
function finishedRecord(scn, role, pick = expert) {
  useScenario(scn);
  try { return recordOf(play(role, expertPlan(), pick, pick === expert)); } finally { useScenario('gedung'); }
}

test('API progres: level terkunci, hasil divalidasi server, level berikutnya terbuka, pencapaian tercatat', async () => {
  resetRateLimit();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1() };
  const sari = await session('sari@example.com', 'Sari Wulandari');

  let r = await api(env, sari, 'progress');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.levels, {});
  assert.equal(r.json.me.name, 'Sari W.');

  // Level 2 belum boleh dimainkan
  r = await api(env, sari, 'result', finishedRecord('gedung8', 'pm'));
  assert.equal(r.status, 403);

  // hasil buruk di Level 1: tercatat tetapi tidak membuka Level 2
  const bad = finishedRecord('gedung', 'gudang', first);
  r = await api(env, sari, 'result', bad);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.passed, false);
  assert.equal(r.json.unlocked, null);

  // skor dihitung server: mengirim skor palsu tidak berpengaruh
  r = await api(env, sari, 'result', { ...bad, total: 100, grade: 'A' });
  assert.ok(r.json.total < PASS_SCORE);

  // hasil baik membuka Level 2
  r = await api(env, sari, 'result', finishedRecord('gedung', 'pm'));
  assert.equal(r.status, 200);
  assert.equal(r.json.passed, true);
  assert.equal(r.json.unlocked, 'gedung8');
  assert.ok(r.json.newAchievements.includes('lulus:gedung'));
  assert.equal(r.json.levels.gedung.attempts, 3);

  // pencapaian yang sama tidak dicatat dua kali
  r = await api(env, sari, 'result', finishedRecord('gedung', 'pm'));
  assert.ok(!r.json.newAchievements.includes('lulus:gedung'));

  // percobaan buruk berikutnya tidak menurunkan skor terbaik
  r = await api(env, sari, 'result', bad);
  assert.ok(r.json.levels.gedung.best >= PASS_SCORE);

  r = await api(env, sari, 'progress');
  assert.ok(r.json.levels.gedung.best >= PASS_SCORE);
  assert.ok(r.json.achievements.some((a) => a.id === 'lulus:gedung'));

  // rekaman belum selesai ditolak sebagai hasil, rekaman rusak ditolak
  const half = finishedRecord('gedung8', 'pm');
  r = await api(env, sari, 'result', { ...half, actions: half.actions.slice(0, 10) });
  assert.equal(r.status, 409);
  r = await api(env, sari, 'result', { ...half, actions: [['d', 99]] });
  assert.equal(r.status, 400);
});

test('API simpan: journey dilanjutkan di perangkat lain lewat rekaman', async () => {
  resetRateLimit();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1() };
  const budi = await session('budi@example.com', 'Budi');
  const full = finishedRecord('gedung', 'pelaksana');
  const part = { ...full, actions: full.actions.slice(0, 12) };

  let r = await api(env, budi, 'save', part);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const week = r.json.week;
  assert.ok(week > 0);

  r = await api(env, budi, 'progress');
  assert.equal(r.json.saves.length, 1);
  assert.equal(r.json.saves[0].scn, 'gedung');
  assert.equal(r.json.saves[0].week, week);

  // "perangkat lain": ambil rekaman lalu putar ulang
  r = await api(env, budi, 'save?scn=gedung', undefined, 'GET');
  assert.equal(r.status, 200);
  const st = replay(r.json.save);
  assert.equal(st.week, week);
  assert.equal(st.role, 'pelaksana');

  // simpanan tidak bisa dibaca akun lain
  const ani = await session('ani@example.com', 'Ani');
  r = await api(env, ani, 'save?scn=gedung', undefined, 'GET');
  assert.equal(r.status, 404);

  // menyimpan level terkunci ditolak; permainan selesai harus dikirim sebagai hasil
  r = await api(env, budi, 'save', { ...finishedRecord('gedung12', 'pm'), actions: [] });
  assert.equal(r.status, 403);
  r = await api(env, budi, 'save', full);
  assert.equal(r.status, 409);

  // hasil akhir menghapus simpanan level itu
  r = await api(env, budi, 'result', full);
  assert.equal(r.status, 200);
  r = await api(env, budi, 'progress');
  assert.equal(r.json.saves.length, 0);

  r = await api(env, budi, 'save', part);
  r = await api(env, budi, 'save-delete', { scn: 'gedung' });
  assert.equal(r.status, 200);
  r = await api(env, budi, 'save?scn=gedung', undefined, 'GET');
  assert.equal(r.status, 404);
});

test('API Wall of Fame: peringkat tanpa email, bisa memilih tidak tampil', async () => {
  resetRateLimit();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1() };
  const sari = await session('sari@example.com', 'Sari Wulandari');
  const budi = await session('budi@example.com', 'Budi Santoso');
  await api(env, sari, 'result', finishedRecord('gedung', 'pm'));
  await api(env, budi, 'result', finishedRecord('gedung', 'gudang', first));

  let r = await api(env, budi, 'fame');
  assert.equal(r.status, 200);
  const text = JSON.stringify(r.json);
  assert.ok(!text.includes('@'), 'email tidak boleh muncul');
  assert.equal(r.json.players[0].name, 'Sari W.');
  assert.equal(r.json.players[0].passed, 1);
  assert.equal(r.json.players[1].me, true);
  assert.equal(r.json.levels.gedung[0].name, 'Sari W.');
  assert.ok(r.json.recent.some((x) => x.id === 'lulus:gedung' && x.name === 'Sari W.'));

  r = await api(env, sari, 'profile', { showInFame: false });
  assert.equal(r.status, 200);
  r = await api(env, budi, 'fame');
  assert.ok(!JSON.stringify(r.json).includes('Sari'));
  r = await api(env, sari, 'progress');
  assert.equal(r.json.me.showInFame, false);
  r = await api(env, sari, 'profile', { showInFame: 'ya' });
  assert.equal(r.status, 400);
});

test('Wall of Fame per peran: papan terpisah, gelar juara, dan halaman publik ?peran=', async () => {
  resetRateLimit();
  const db = d1();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: db };
  await store.ensureSchema(db);
  const add = async (email, name, rows) => {
    await store.upsertPlayer(db, { email, name }, 1);
    for (const [scn, role, total, ms] of rows) await store.recordResult(db, email, { scn, role, total, grade: 'A', ms, passed: total >= PASS_SCORE }, 1);
  };
  await add('sari@example.com', 'Sari Wulandari', [['gedung', 'pm', 95, 600000], ['gedung', 'gudang', 60, 500000]]);
  await add('budi@example.com', 'Budi Santoso', [['gedung', 'pm', 85, 400000], ['gedung', 'pelaksana', 88, 700000], ['gedung8', 'pelaksana', 82, 700000]]);
  await add('tono@example.com', 'Tono Hadi', [['gedung', 'pelaksana', 99, 300000]]);
  await store.setShowInFame(db, 'tono@example.com', false);

  let r = await api(env, await session('budi@example.com', 'Budi Santoso'), 'fame');
  const names = (role) => r.json.byRole[role].players.map((p) => [p.rank, p.name, p.passed, p.points]);
  assert.deepEqual(names('pm'), [[1, 'Sari W.', 1, 95], [2, 'Budi S.', 1, 85]]);
  assert.deepEqual(names('pelaksana'), [[1, 'Budi S.', 2, 170]], 'pemain tersembunyi tidak ikut');
  assert.deepEqual(names('gudang'), [[1, 'Sari W.', 0, 60]]);
  // peringkat 1 yang belum lulus level apa pun tidak mendapat gelar
  assert.deepEqual(r.json.players.map((p) => [p.name, p.titles]), [['Budi S.', ['pelaksana']], ['Sari W.', ['pm']]]);
  assert.deepEqual(r.json.byRole.pm.levels.gedung.map((x) => x.best), [95, 85]);
  assert.equal(r.json.byRole.pm.fast.gedung[0].name, 'Budi S.');
  assert.equal(r.json.byRole.gudang.fast.gedung, undefined);
  assert.equal(r.json.byRole.pelaksana.players[0].me, true);

  r = await api(env, '', 'fame');
  for (const bad of ['@', 'photo', 'links', 'ref', 'Tono']) assert.ok(!JSON.stringify(r.json).includes(bad), bad);

  const page = async (q) => (await famePageHandler('ps')({ request: new Request('https://projectsim.test/wall-of-fame' + q), env })).text();
  const pm = await page('?peran=pm');
  assert.ok(pm.includes('Peringkat pemain Project Sim sebagai Project Manager'));
  assert.ok(pm.includes('<link rel="canonical" href="https://projectsim.test/wall-of-fame">'));
  assert.ok(!pm.includes('<h3>Penataan Site Facility'), 'Site Facility hanya untuk Site Manager');
  assert.ok((await page('?peran=pelaksana')).includes('Site Facility</h3>'));
  const odd = await page('?peran=%3Cscript%3E');
  assert.ok(odd.includes('<caption>Peringkat pemain Project Sim</caption>') && !odd.includes('sebagai Project Manager</caption>'));
  assert.ok(odd.includes('👑 Site Manager Terbaik'));
});

test('API progres: tanpa database dijawab 503, tanpa login 401, tanpa header CSRF 403', async () => {
  resetRateLimit();
  const sari = await session('sari@example.com', 'Sari');
  let r = await api({ SESSION_SECRET: SECRET }, sari, 'progress');
  assert.equal(r.status, 503);
  const env = { SESSION_SECRET: SECRET, DB: d1() };
  r = await api(env, '', 'progress');
  assert.equal(r.status, 401);
  const res = await handle(new Request('https://projectsim.test/api/save', { method: 'POST', headers: { cookie: sari, 'content-type': 'application/json' }, body: '{}' }), env, { now: clock });
  assert.equal(res.status, 403);
  r = await api(env, sari, 'fame', {});
  assert.equal(r.status, 405);
});

test('nama publik Wall of Fame', () => {
  assert.equal(publicName('Gildam Satria'), 'Gildam S.');
  assert.equal(publicName('Budi'), 'Budi');
  assert.equal(publicName(''), 'Pemain Octonaut');
  assert.equal(publicName('  ani   nur   hasanah '), 'ani H.');
});

test('API progres: akun pemilik (OWNER_EMAILS) boleh memainkan semua level', async () => {
  resetRateLimit();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1(), OWNER_EMAILS: 'lain@example.com, Pemilik@Example.com' };
  const owner = await session('pemilik@example.com', 'Pemilik Game');
  const biasa = await session('biasa@example.com', 'Pemain Biasa');

  let r = await api(env, owner, 'progress');
  assert.equal(r.json.me.owner, true);
  r = await api(env, biasa, 'progress');
  assert.equal(r.json.me.owner, false);

  r = await api(env, owner, 'result', finishedRecord('gedung8', 'pm'));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  r = await api(env, biasa, 'result', finishedRecord('gedung8', 'pm'));
  assert.equal(r.status, 403);
});

test('API profil: foto JPEG kecil, tautan media sosial dinormalisasi, tampil di Wall of Fame', async () => {
  resetRateLimit();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1() };
  const sari = await session('sari@example.com', 'Sari Wulandari');
  const budi = await session('budi@example.com', 'Budi Santoso');

  // foto bukan JPEG atau terlalu besar ditolak
  let r = await api(env, sari, 'profile', { photo: 'data:image/png;base64,iVBORw0KGgo=' });
  assert.equal(r.status, 400);
  const jpeg = (n) => 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n)]).toString('base64');
  r = await api(env, sari, 'profile', { photo: jpeg(60 * 1024) });
  assert.equal(r.status, 400);

  // tautan dari domain lain ditolak
  r = await api(env, sari, 'profile', { links: { ig: 'https://evil.example/sari' } });
  assert.equal(r.status, 400);
  r = await api(env, sari, 'profile', { links: { li: 'javascript:alert(1)' } });
  assert.equal(r.status, 400);

  r = await api(env, sari, 'profile', { photo: jpeg(4000), links: { ig: '@sari.w', fb: 'https://m.facebook.com/sari.wulandari', x: 'twitter.com/sari_w', li: 'https://www.linkedin.com/in/sari-wulandari/' } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(r.json.handles, { ig: 'sari.w', fb: 'sari.wulandari', x: 'sari_w', li: 'sari-wulandari' });
  assert.equal(r.json.links.x, 'https://x.com/sari_w');
  // foto pemain menunggu moderasi: belum tampil, tetapi bisa dilihat pemiliknya sendiri
  assert.equal(r.json.photo, null);
  assert.equal(r.json.photoStatus, 'pending');
  const pendUrl = r.json.pendingPhoto;
  assert.match(pendUrl, /^\/api\/avatar\?p=[0-9a-f]{18}&pending=1&v=\d+$/);
  const pid = /p=([0-9a-f]+)/.exec(pendUrl)[1];
  const get = (u, c) => handle(new Request('https://projectsim.test' + u, { headers: { cookie: c } }), env, { now: clock });
  assert.equal((await get(pendUrl, sari)).status, 200);
  assert.equal((await get(pendUrl, budi)).status, 404);

  // hanya pemilik yang bisa memoderasi
  r = await api(env, budi, 'moderation');
  assert.equal(r.status, 403);
  r = await api(env, budi, 'moderate', { pid, approve: true });
  assert.equal(r.status, 403);
  const owner = await session('pemilik@example.com', 'Pemilik Game');
  env.OWNER_EMAILS = 'pemilik@example.com';
  r = await api(env, owner, 'moderation');
  assert.equal(r.json.queue.length, 1);
  assert.equal(r.json.queue[0].name, 'Sari W.');
  assert.equal((await get(r.json.queue[0].url, owner)).status, 200);

  // ditolak: pemain diberi tahu
  r = await api(env, owner, 'moderate', { pid, approve: false });
  assert.equal(r.status, 200);
  assert.equal(r.json.queue.length, 0);
  r = await api(env, sari, 'progress');
  assert.equal(r.json.me.photoStatus, 'rejected');
  assert.equal(r.json.me.pendingPhoto, null);

  // unggah lagi lalu disetujui
  r = await api(env, sari, 'profile', { photo: jpeg(4000) });
  assert.equal(r.json.photoStatus, 'pending');
  r = await api(env, owner, 'moderate', { pid, approve: true });
  assert.equal(r.status, 200);
  r = await api(env, sari, 'progress');
  assert.equal(r.json.me.photoStatus, null);
  assert.match(r.json.me.photo, /^\/api\/avatar\?p=[0-9a-f]{18}&v=\d+$/);
  const photoUrl = r.json.me.photo;

  // foto pemilik langsung tampil tanpa moderasi
  r = await api(env, owner, 'profile', { photo: jpeg(3000) });
  assert.ok(r.json.photo);
  assert.equal(r.json.photoStatus, null);

  // progres memuat profil sendiri
  r = await api(env, sari, 'progress');
  assert.equal(r.json.me.handles.ig, 'sari.w');

  // muncul di Wall of Fame setelah menyelesaikan level
  r = await api(env, sari, 'result', finishedRecord('gedung', 'pm'));
  assert.equal(r.status, 200);
  r = await api(env, budi, 'fame');
  const row = r.json.players.find((p) => p.name === 'Sari W.');
  assert.equal(row.photo, photoUrl);
  assert.equal(row.links.li, 'https://www.linkedin.com/in/sari-wulandari');
  assert.equal(r.json.levels.gedung[0].photo, photoUrl);

  // tanpa login: Wall of Fame publik hanya nama tampilan dan skor, tanpa foto, tautan, atau email
  r = await api(env, '', 'fame');
  assert.equal(r.status, 200);
  assert.equal(r.json.public, true);
  const pub = r.json.players.find((p) => p.name === 'Sari W.');
  assert.ok(pub && pub.passed === 1);
  const pubText = JSON.stringify(r.json);
  for (const bad of ['@', 'photo', 'links', 'linkedin', 'avatar', 'ref', 'sari.w']) assert.ok(!pubText.includes(bad), bad);
  assert.equal((await api(env, '', 'avatar?p=x')).status, 401, 'foto tetap butuh login');
  const page = await famePageHandler('ps')({ request: new Request('https://projectsim.test/wall-of-fame'), env });
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.ok(html.includes('<link rel="canonical" href="https://projectsim.test/wall-of-fame">'));
  assert.ok(html.includes('application/ld+json'));
  assert.ok(html.includes('Sari W.'));
  for (const bad of ['@example.com', 'avatar', 'linkedin.com/in']) assert.ok(!html.includes(bad), bad);

  // foto bisa diambil pemain lain sebagai image/jpeg
  const res = await handle(new Request('https://projectsim.test' + photoUrl, { headers: { cookie: budi } }), env, { now: clock });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/jpeg');
  assert.equal((await res.arrayBuffer()).byteLength, 4004);

  // pemain yang disembunyikan: foto tidak bisa diambil
  r = await api(env, sari, 'profile', { showInFame: false });
  assert.equal(r.status, 200);
  const hidden = await handle(new Request('https://projectsim.test' + photoUrl, { headers: { cookie: budi } }), env, { now: clock });
  assert.equal(hidden.status, 404);

  // hapus foto dan tautan
  r = await api(env, sari, 'profile', { photo: null, links: { ig: '', fb: '', x: '', li: '' } });
  assert.equal(r.json.photo, null);
  assert.deepEqual(r.json.links, {});
});

test('API profil: avatar bawaan tampil tanpa moderasi, kalah dari foto yang disetujui, dan muncul lagi saat foto dihapus', async () => {
  resetRateLimit();
  for (const a of AVATARS) assert.ok(existsSync(new URL('..' + avatarUrl(a.id), import.meta.url)), a.id);
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1(), OWNER_EMAILS: 'pemilik@example.com' };
  // tabel profiles dari sebelum kolom avatar ada
  await env.DB.prepare(store.SCHEMA.find((q) => q.includes('EXISTS profiles')).replace('avatar TEXT,', '')).run();
  const owner = await session('pemilik@example.com', 'Pemilik Game');
  const sari = await session('sari@example.com', 'Sari Wulandari');
  await api(env, sari, 'result', finishedRecord('gedung', 'pm'));
  const shown = async () => (await api(env, owner, 'fame')).json.players[0].photo;

  for (const bad of ['tidak-ada', '../hero', '', 5, {}]) assert.equal((await api(env, sari, 'profile', { avatar: bad })).status, 400, String(bad));
  assert.equal(await shown(), null);

  let r = await api(env, sari, 'profile', { avatar: 'gurita' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.avatar, 'gurita');
  assert.equal(r.json.photo, null, 'avatar bukan foto');
  assert.equal(r.json.photoStatus, null);
  assert.equal(await shown(), '/assets/avatar/gurita.svg');
  assert.equal((await api(env, owner, 'moderation')).json.queue.length, 0);

  // menyimpan tautan tidak mengubah avatar; foto yang menunggu belum menggantikannya
  await api(env, sari, 'profile', { links: { ig: 'sari' } });
  const jpeg = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 7)]).toString('base64');
  await api(env, sari, 'profile', { photo: jpeg });
  assert.equal(await shown(), '/assets/avatar/gurita.svg');
  const { queue } = (await api(env, owner, 'moderation')).json;
  await api(env, owner, 'moderate', { pid: queue[0].pid, approve: true });
  assert.match(await shown(), /^\/api\/avatar\?p=/);

  r = await api(env, sari, 'profile', { photo: null });
  assert.equal(r.json.avatar, 'gurita');
  assert.equal(await shown(), '/assets/avatar/gurita.svg');
  r = await api(env, sari, 'profile', { avatar: null });
  assert.equal(r.json.avatar, null);
  assert.equal(await shown(), null);
});

test('API admin: pemilik bisa menghapus data peringkat pemain, pemain biasa tidak', async () => {
  resetRateLimit();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1(), OWNER_EMAILS: 'pemilik@example.com' };
  const owner = await session('pemilik@example.com', 'Pemilik Game');
  const sari = await session('sari@example.com', 'Sari Wulandari');
  const budi = await session('budi@example.com', 'Budi Santoso');

  for (const c of [sari, budi]) {
    const r = await api(env, c, 'result', finishedRecord('gedung', 'pm'));
    assert.equal(r.status, 200);
  }
  await api(env, sari, 'profile', { links: { ig: '@sari.w' } });

  // pemain biasa: tidak ada ref dan tidak boleh menghapus
  let r = await api(env, budi, 'fame');
  assert.equal(r.json.admin, false);
  assert.ok(r.json.players.every((p) => p.ref === undefined));
  r = await api(env, budi, 'player-delete', { ref: '0'.repeat(24) });
  assert.equal(r.status, 403);

  // pemilik: ref tersedia, tanpa email
  r = await api(env, owner, 'fame');
  assert.equal(r.json.admin, true);
  const row = r.json.players.find((p) => p.name === 'Sari W.');
  assert.match(row.ref, /^[0-9a-f]{24}$/);
  assert.ok(!JSON.stringify(r.json).includes('@example.com'));
  assert.equal(r.json.levels.gedung.find((x) => x.name === 'Sari W.').ref, row.ref);

  r = await api(env, owner, 'player-delete', { ref: 'f'.repeat(24) });
  assert.equal(r.status, 404);
  r = await api(env, owner, 'player-delete', { ref: row.ref });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.name, 'Sari W.');

  r = await api(env, budi, 'fame');
  assert.ok(!r.json.players.some((p) => p.name === 'Sari W.'));
  assert.ok(r.json.players.some((p) => p.name === 'Budi S.'));
  r = await api(env, sari, 'progress');
  assert.deepEqual(r.json.levels, {});
  assert.deepEqual(r.json.achievements, []);
  assert.deepEqual(r.json.me.handles, { ig: '', fb: '', x: '', li: '' });
  // level 2 terkunci lagi untuk pemain itu
  r = await api(env, sari, 'result', finishedRecord('gedung8', 'pm'));
  assert.equal(r.status, 403);
});

test('ajakan sosmed: hanya untuk pemain masuk yang tampil di Wall of Fame dan belum mengisi satu akun pun', () => {
  const none = { ig: '', fb: '', x: '', li: '' };
  const me = { showInFame: true, handles: none };
  const now = 1e12;
  assert.equal(needsSocial('on', me, now, 0), true);
  assert.equal(needsSocial('guest', null, now, 0), false);
  assert.equal(needsSocial('off', me, now, 0), false);
  assert.equal(needsSocial('on', { ...me, handles: { ...none, li: 'nama' } }, now, 0), false);
  assert.equal(needsSocial('on', { ...me, showInFame: false }, now, 0), false);
  assert.equal(needsSocial('on', me, now, now - 1000), false, 'ditunda lewat "Nanti saja"');
  assert.equal(needsSocial('on', me, now, now - SNOOZE_MS), true, 'muncul lagi setelah 7 hari');
});

/* ---------------- percobaan hingga lolos (khusus pemilik) ---------------- */

const attempt = (db, email, scn, role, total, at) => store.recordResult(db, email, { scn, role, total, grade: 'X' }, at);

test('percobaan hingga lolos: dihitung dari semua peran dan tidak berubah setelah lulus', async () => {
  const db = d1();
  await store.ensureSchema(db);
  await store.upsertPlayer(db, { email: 'sari@example.com', name: 'Sari Wulandari' }, 1);
  await store.upsertPlayer(db, { email: 'budi@example.com', name: 'Budi Santoso' }, 1);
  await store.upsertPlayer(db, { email: 'ani@example.com', name: 'Ani' }, 1);
  await store.setShowInFame(db, 'ani@example.com', false);
  await attempt(db, 'sari@example.com', 'gedung', 'pm', 60, 10);
  await attempt(db, 'sari@example.com', 'gedung', 'gudang', 70, 20);
  await attempt(db, 'sari@example.com', 'gedung', 'pm', 82, 30); // lolos, percobaan ke-3
  await attempt(db, 'sari@example.com', 'gedung', 'pm', 90, 40);
  await attempt(db, 'sari@example.com', 'gedung', 'pelaksana', 85, 50);
  await attempt(db, 'sari@example.com', 'gedung8', 'pm', 50, 60); // belum lolos
  await attempt(db, 'sari@example.com', 'ars-tapak1', 'arsitek', 95, 70); // aplikasi lain
  await attempt(db, 'budi@example.com', 'gedung', 'pm', 40, 10); // belum pernah lolos
  await attempt(db, 'ani@example.com', 'gedung', 'pm', 90, 10); // memilih tidak tampil
  assert.deepEqual(await store.passTries(db, LEVELS), [
    { name: 'Sari W.', levels: [{ scn: 'gedung', tries: { min: 3, max: 3, at: 30 } }] },
  ]);
});

test('percobaan hingga lolos: tabel lama ditambah kolomnya, data lama tetap dan menjadi rentang', async () => {
  const db = d1();
  await db.prepare(`CREATE TABLE level_progress (email TEXT NOT NULL, scn TEXT NOT NULL, role TEXT NOT NULL, best INTEGER NOT NULL,
    grade TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, best_at INTEGER NOT NULL, first_pass_at INTEGER, PRIMARY KEY (email, scn, role))`).run();
  const old = (scn, best, attempts, bestAt, pass) => db.prepare('INSERT INTO level_progress VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)').bind('sari@example.com', scn, 'pm', best, 'B', attempts, bestAt, pass).run();
  await old('gedung', 85, 1, 10, 10); // sekali coba: pasti 1
  await old('gedung8', 88, 4, 20, 20); // 1 sampai 4
  await old('gedung12', 90, 2, 40, 30); // skor terbaik setelah lulus: pasti 1
  await old('gedung18', 70, 2, 50, null); // belum lulus
  await store.ensureSchema(db);
  await store.upsertPlayer(db, { email: 'sari@example.com', name: 'Sari' }, 1);
  const tries = async () => Object.fromEntries((await store.passTries(db, LEVELS))[0].levels.map((l) => [l.scn, [l.tries.min, l.tries.max]]));
  assert.deepEqual(await tries(), { gedung: [1, 1], gedung8: [1, 4], gedung12: [1, 1] });
  // main lagi setelah lulus tidak melebarkan rentang; yang belum lulus kini tercatat pasti
  await attempt(db, 'sari@example.com', 'gedung8', 'pm', 60, 60);
  await attempt(db, 'sari@example.com', 'gedung8', 'gudang', 95, 61);
  await attempt(db, 'sari@example.com', 'gedung18', 'pm', 84, 70);
  assert.deepEqual(await tries(), { gedung: [1, 1], gedung8: [1, 4], gedung12: [1, 1], gedung18: [3, 3] });
});

test('halaman Wall of Fame: percobaan hingga lolos hanya untuk pemilik dan tidak di-cache', async () => {
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1(), OWNER_EMAILS: 'pemilik@example.com' };
  await store.ensureSchema(env.DB);
  await store.upsertPlayer(env.DB, { email: 'sari@example.com', name: 'Sari <b>' }, 1);
  await attempt(env.DB, 'sari@example.com', 'gedung', 'pm', 60, 10);
  await attempt(env.DB, 'sari@example.com', 'gedung', 'pm', 82, 20);
  const open = async (email) => {
    const cookie = email ? COOKIE + '=' + await signSession({ email, name: 'X' }, env) : '';
    const res = await famePageHandler('ps')({ request: new Request('https://projectsim.test/wall-of-fame', { headers: { cookie } }), env });
    return { cc: res.headers.get('cache-control'), html: await res.text() };
  };
  const mine = await open('pemilik@example.com');
  assert.equal(mine.cc, 'private, no-store');
  assert.match(mine.html, /Percobaan hingga lolos/);
  assert.match(mine.html, /Level 1: [^<]+<\/td><td class="n"><b>2<\/b>/);
  assert.ok(!mine.html.includes('@example.com'));
  assert.ok(!mine.html.includes('Sari <b>'));
  for (const e of ['', 'sari@example.com']) {
    const r = await open(e);
    assert.equal(r.cc, 'public, max-age=300');
    assert.ok(!r.html.includes('Percobaan hingga lolos'));
  }
});
