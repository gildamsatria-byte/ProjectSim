// Uji jalur Jalan & Jembatan dan Bendungan & Tanggul Air yang kini masing-masing 7 level.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, advanceWeek, decide, optionStatus, score, planSummary, buildSchedule, lookahead, makeReady, workable, openConstraints, harm, mrCapacity } from '../js/engine.js';
import { useScenario } from '../js/scenario.js';
import * as D from '../js/data.js';
import { eventById } from '../js/events.js';
import { BRIDGE_EVENTS, DAM_EVENTS } from '../js/events-infra.js';
import { replay, recordOf } from '../js/replay.js';
import { PASS_SCORE, isUnlocked, summarizeLevels, achievementsFor, ACHIEVEMENTS } from '../js/progress.js';

const ROAD = D.PATHS.find((p) => p.id === 'jalan').scns;
const WATER = D.PATHS.find((p) => p.id === 'air').scns;
const EVENTS = { ...BRIDGE_EVENTS, ...DAM_EVENTS };
const dp = () => JSON.parse(JSON.stringify(D.DEFAULT_PLAN));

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
/** Risiko yang dipilih pemain ahli: empat risiko paling relevan yang ada di risk register level itu. */
const PREF = ['r_tanah', 'r_geometri', 'r_super', 'r_banjir', 'r_utilitas', 'r_material', 'r_suhu', 'r_cuaca', 'r_lahan', 'r_girder', 'r_k3'];
// Di level atas ruang biaya sempit: pemain ahli menurunkan kontingensi sampai rencana muat di nilai kontrak.
const expertPlan = () => {
  const p = { ...dp(), risks: PREF.filter((id) => D.RISKS.some((r) => r.id === id)).slice(0, 4), bim: 'koordinasi' };
  while (!planSummary(p).valid && p.contingencyPct > 0) p.contingencyPct -= 1;
  return p;
};

test('jalur Jalan & Jembatan dan Bendungan masing-masing punya 7 level dengan kontrak naik', () => {
  assert.deepEqual(ROAD, ['jalan', 'jembatan2', 'jembatan3', 'jembatan4', 'jembatan5', 'jembatan6', 'jembatan7']);
  assert.deepEqual(WATER, ['bendungan', 'seawall', 'bendung3', 'bendungan4', 'bendungan5', 'bendungan6', 'bendungan7']);
  assert.equal(D.SCENARIOS.jembatan7.bridge.type, 'cable');
  assert.equal(D.SCENARIOS.bendungan7.dam.type, 'rcc');
  for (const list of [ROAD, WATER]) {
    let prev = 0;
    for (const k of list) { const c = D.SCENARIOS[k].scenario.contract; assert.ok(c > prev, `kontrak ${k} harus naik`); prev = c; }
  }
  // cable-stayed: gelagar bentang utama menunggu kabel stay; RCC: lapis RCC menunggu batching dan cooling plant
  assert.deepEqual(D.SCENARIOS.jembatan7.activities.find((a) => a.id === 'J5').deps, ['J11']);
  assert.ok(D.SCENARIOS.bendungan7.activities.find((a) => a.id === 'W4').deps.includes('W11'));
});

test('setiap level baru: rencana bawaan sah, jadwal di bawah batas waktu, kejadian unik dan risiko yang dirujuk ada', () => {
  for (const k of Object.keys(EVENTS)) {
    useScenario(k);
    try {
      const sum = planSummary(dp());
      assert.ok(sum.valid, `${k} rencana bawaan melebihi kontrak`);
      assert.ok(sum.finish <= D.SCENARIO.deadline, `${k} jadwal normal melewati batas`);
      assert.ok(buildSchedule(dp()).some((a) => a.critical));
      const risks = new Set(D.RISKS.map((r) => r.id));
      const acts = new Set(D.ACTIVITIES.map((a) => a.id));
      const ids = new Set();
      for (const ev of EVENTS[k]) {
        assert.ok(ev.id.startsWith(k + '_'), ev.id);
        assert.ok(!ids.has(ev.id), `${ev.id} ganda`); ids.add(ev.id);
        for (const o of ev.options) {
          if (o.requires && o.requires.risk) assert.ok(risks.has(o.requires.risk), `${ev.id} merujuk ${o.requires.risk}`);
          const e = o.effect({ plan: dp(), acts: [], flags: {}, quality: 80 }) || {};
          for (const m of e.mods || []) if (m.acts !== 'all') for (const a of m.acts) assert.ok(acts.has(a), `${ev.id} memakai paket ${a} yang tidak ada`);
          if (e.chain) assert.ok(EVENTS[k].some((x) => x.id === e.chain.id), `${ev.id} memicu ${e.chain.id} yang tidak ada`);
        }
      }
      for (const c of D.CLASHES) assert.ok(acts.has(c.act), `clash ${k} merujuk ${c.act}`);
    } finally { useScenario('gedung'); }
  }
});

test('setiap level baru bisa diselesaikan semua peran dengan pilihan acak', () => {
  for (const k of Object.keys(EVENTS)) {
    useScenario(k);
    try {
      for (const role of ['pm', 'pelaksana', 'gudang']) for (let i = 0; i < 2; i++) {
        const s = play(role, { ...dp(), risks: ['r_k3', 'r_kas'] }, rnd, i % 2 === 0);
        assert.ok(s.finished, `${k} ${role} tidak selesai`);
        assert.ok(s.log.every((l) => l.eventId.startsWith(k + '_')), `${k} memakai kejadian level lain`);
        const sc = score(s);
        assert.ok(sc.total >= 0 && sc.total <= 100);
      }
    } finally { useScenario('gedung'); }
  }
});

test('keseimbangan: pemain ahli lulus (skor >= 80) di setiap level baru, pemain asal-asalan tidak', () => {
  const rows = [];
  for (const k of Object.keys(EVENTS)) {
    useScenario(k);
    try {
      const plan = expertPlan();
      assert.ok(planSummary(plan).valid, `${k}: rencana ahli tidak muat di kontrak`);
      const good = score(play('pm', plan, expert, true));
      const careless = score(play('pm', dp(), first, false));
      rows.push(`${k}: ahli ${good.total} / asal ${careless.total}`);
      assert.ok(good.total >= PASS_SCORE, `${k}: pemain ahli hanya ${good.total}`);
      assert.ok(careless.total < PASS_SCORE, `${k}: pemain asal-asalan ${careless.total} sudah lulus`);
    } finally { useScenario('gedung'); }
  }
  console.log(rows.join(' | '));
});

test('putar ulang rekaman level baru menghasilkan skor yang sama', () => {
  for (const k of ['jembatan7', 'bendungan7', 'bendung3']) {
    useScenario(k);
    try {
      const s = play('pelaksana', expertPlan(), expert, true);
      const r = replay(JSON.parse(JSON.stringify(recordOf(s))));
      assert.equal(r.week, s.week);
      assert.equal(score(r).total, score(s).total);
    } finally { useScenario('gedung'); }
  }
});

test('gembok berantai di jalur baru dan pencapaian tuntas jalur', () => {
  assert.equal(isUnlocked('jembatan2', {}), false);
  assert.equal(isUnlocked('jembatan2', { jalan: { best: 80 } }), true);
  assert.equal(isUnlocked('bendung3', { bendungan: { best: 90 } }), false);
  assert.equal(isUnlocked('bendung3', { seawall: { best: 80 } }), true);
  const all = (list) => summarizeLevels(list.map((scn) => ({ scn, role: 'pm', best: 85, grade: 'A', attempts: 1 })));
  const sc = { total: 91, unfinished: false, finish: 40, marginPct: 6 };
  const st = { incidents: 0, peakFatigue: 0, deadline: 50, plan: { bim: 'tanpa' }, constraints: [] };
  const road = achievementsFor({ scn: 'jembatan7', state: st, sc, levels: all(ROAD) });
  assert.ok(road.includes('tuntas_jalan') && road.includes('bentang_sempurna'));
  const water = achievementsFor({ scn: 'bendungan7', state: st, sc, levels: all(WATER) });
  assert.ok(water.includes('tuntas_air') && water.includes('bendungan_sempurna'));
  for (const id of ['tuntas_jalan', 'tuntas_air', 'lulus:jembatan7', 'lulus:bendungan7']) assert.ok(ACHIEVEMENTS.some((a) => a.id === id), id);
});
