// Uji jalur Penataan Site Facility: hitungan Tata Letak, integrasi mesin, keseimbangan, kecelakaan, dan putar ulang.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, advanceWeek, decide, optionStatus, score, planSummary, buildSchedule, lookahead, makeReady, workable, openConstraints, harm, mrCapacity, effectivePlan } from '../js/engine.js';
import { useScenario } from '../js/scenario.js';
import * as D from '../js/data.js';
import { eventById } from '../js/events.js';
import { SITE_EVENTS } from '../js/events-site.js';
import { FAC, cleanSite, siteCalc, rectOf, blockedReason } from '../js/site.js';
import { replay, recordOf, cleanPlan } from '../js/replay.js';
import { PASS_SCORE, achievementsFor, summarizeLevels } from '../js/progress.js';

const LV = D.PATHS.find((p) => p.id === 'site').scns;
const dp = () => JSON.parse(JSON.stringify(D.DEFAULT_PLAN));
const ref = () => cleanSite(D.SITE, D.SITE.ref);

const expertHarm = (o, s) => { const e = o.effect(s) || {}; return harm(e) + (e.chain ? 60 : 0) + Math.max(0, -(e.quality || 0)) * 2 + (e.incidents || 0) * 60 + Math.max(0, -(e.owner || 0)) + (e.fatigue > 0 ? 15 : 0) - (o.requires ? 5 : 0) + (e.siteLog ? 40 : 0); };
const expert = (avail, s) => avail.reduce((b, x) => (expertHarm(x[0], s) < expertHarm(b[0], s) ? x : b));
const first = (avail) => avail[0];
const reckless = (avail) => avail[avail.length - 1];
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
  const p = { ...dp(), risks: ['r_banjir', 'r_api', 'r_k3', 'r_kas'], bim: 'koordinasi', site: ref() };
  while (!planSummary(p).valid && p.contingencyPct > 0) p.contingencyPct -= 1;
  return p;
};

test('hitungan tata letak: tabrakan, genangan, jarak api, jarak angkut, dan jangkauan tower crane', () => {
  useScenario('site1');
  try {
    const S = D.SITE;
    // fasilitas di atas tapak gedung, di jalur truk, atau bertumpuk dibuang saat dibersihkan
    assert.ok(blockedReason(S, 'gudang', rectOf('gudang', [3, 1, 0]), 6));
    assert.ok(blockedReason(S, 'pos', rectOf('pos', [6, 7, 0]), 6));
    const c0 = cleanSite(S, { gate: 6, fac: { gudang: [3, 1, 0], kantor: [0, 5, 0], pos: [0, 5, 0], besi: [99, 0, 0] } });
    assert.deepEqual(Object.keys(c0.fac), ['kantor']);
    // gerbang yang tidak dikenal diganti gerbang bawaan
    assert.equal(cleanSite(S, { gate: 4 }).gate, S.default.gate);
    // tata letak acuan bersih, tata letak bawaan NPC punya beberapa masalah
    const good = siteCalc(S, ref());
    assert.ok(good.checks.every((x) => x.ok), good.checks.filter((x) => !x.ok).map((x) => x.text).join('; '));
    assert.equal(good.durF, 1);
    const npc = siteCalc(S, cleanSite(S, S.default));
    for (const k of ['gerbang', 'banjir', 'api', 'pindah']) assert.ok(npc.fails[k], k);
    // gudang dipindah ke ujung tapak: jarak angkut naik dan pekerjaan struktur melambat
    const far = siteCalc(S, cleanSite(S, { ...S.ref, fac: { ...S.ref.fac, gudang: [9, 0, 1], besi: [0, 0, 1] } }));
    assert.ok(far.haul > good.haul && far.durF > 1);
    // fasilitas yang belum ditempatkan dianggap disewa di luar tapak
    const none = siteCalc(S, cleanSite(S, { gate: 6, fac: {} }));
    assert.ok(none.fails.lengkap && none.haul > far.haul);
  } finally { useScenario('gedung'); }
  useScenario('site2');
  try {
    const S = D.SITE;
    const good = siteCalc(S, ref());
    assert.ok(good.checks.every((x) => x.ok), good.checks.filter((x) => !x.ok).map((x) => x.text).join('; '));
    assert.equal(good.tc.cover, 1);
    assert.ok(good.tc.besi && good.tc.sutmGap >= S.tc.sutmClear && !good.tc.over.length);
    // tower crane boleh berdiri di dalam tapak gedung, fasilitas lain tidak
    assert.equal(blockedReason(S, 'tc', rectOf('tc', [9, 5, 0]), 10), null);
    assert.ok(blockedReason(S, 'gudang', rectOf('gudang', [9, 5, 0]), 10));
    // hanya parkir yang boleh di bawah SUTM
    assert.ok(blockedReason(S, 'bbm', rectOf('bbm', [0, 3, 0]), 10));
    assert.equal(blockedReason(S, 'parkir', rectOf('parkir', [0, 3, 0]), 10), null);
    // TC dekat SUTM, dekat RS lama, atau di pojok: masalah keselamatan dan jangkauan
    const west = siteCalc(S, cleanSite(S, { ...S.ref, fac: { ...S.ref.fac, tc: [6, 5, 0] } }));
    assert.ok(west.fails.sutm);
    const east = siteCalc(S, cleanSite(S, { ...S.ref, fac: { ...S.ref.fac, tc: [13, 5, 0] } }));
    assert.ok(east.fails.ayun);
    const corner = siteCalc(S, cleanSite(S, { ...S.ref, fac: { ...S.ref.fac, tc: [16, 12, 0] } }));
    assert.ok(corner.fails.jangkau);
    // material berat di tepi galian basement
    const edge = siteCalc(S, cleanSite(S, { ...S.ref, fac: { ...S.ref.fac, gudang: [7, 8, 0] } }));
    assert.ok(edge.fails.galian);
  } finally { useScenario('gedung'); }
});

test('jalur Penataan Site Facility: level prototipe, kontrak naik, rencana bawaan dan ahli muat di kontrak', () => {
  assert.deepEqual(LV, ['site1', 'site2']);
  let prev = 0;
  for (const k of LV) {
    useScenario(k);
    try {
      assert.ok(D.SCENARIO.contract > prev); prev = D.SCENARIO.contract;
      const sum = planSummary(dp());
      assert.ok(sum.valid, `${k} rencana bawaan melebihi kontrak`);
      assert.ok(sum.site.checks.some((c) => !c.ok), `${k} tata letak bawaan seharusnya punya masalah untuk dibereskan`);
      assert.ok(planSummary(expertPlan()).valid, `${k} rencana ahli tidak muat`);
      // tata letak yang baik memperpendek pekerjaan struktur
      const a = buildSchedule(dp());
      const b = buildSchedule(expertPlan());
      const sumDur = (s) => D.SITE.haulActs.reduce((t, id) => t + s.find((x) => x.id === id).dur, 0);
      assert.ok(sumDur(b) <= sumDur(a));
      const ids = new Set();
      const risks = new Set(D.RISKS.map((r) => r.id));
      for (const ev of SITE_EVENTS[k]) {
        assert.ok(ev.id.startsWith(k + '_'), ev.id);
        assert.ok(!ids.has(ev.id), `${ev.id} ganda`); ids.add(ev.id);
        for (const o of ev.options) if (o.requires && o.requires.risk) assert.ok(risks.has(o.requires.risk), `${ev.id} merujuk ${o.requires.risk}`);
      }
      for (const id of D.SITE.facilities) assert.ok(FAC[id], id);
    } finally { useScenario('gedung'); }
  }
});

test('ketiga peran menata site sendiri', () => {
  useScenario('site1');
  try {
    const mine = { ...dp(), site: ref() };
    for (const r of ['pm', 'pelaksana', 'gudang']) assert.deepEqual(effectivePlan(r, mine).site, ref());
  } finally { useScenario('gedung'); }
});

test('semua level bisa diselesaikan semua peran dengan pilihan acak', () => {
  for (const k of LV) {
    useScenario(k);
    try {
      for (const role of ['pm', 'pelaksana', 'gudang']) for (let i = 0; i < 3; i++) {
        const plan = i === 2 ? expertPlan() : { ...dp(), risks: ['r_k3', 'r_kas'] };
        const s = play(role, plan, rnd, i % 2 === 0);
        assert.ok(s.finished, `${k} ${role} tidak selesai`);
        assert.ok(s.log.every((l) => l.eventId.startsWith(k + '_')), `${k} memakai kejadian level lain`);
        const sc = score(s);
        assert.ok(sc.total >= 0 && sc.total <= 100);
      }
    } finally { useScenario('gedung'); }
  }
});

test('keseimbangan: ahli lulus, tata letak NPC asal-asalan tidak, membiarkan bahaya berujung kecelakaan dan level gagal', () => {
  const rows = [];
  for (const k of LV) {
    useScenario(k);
    try {
      const gs = play('pm', expertPlan(), expert, true);
      const good = score(gs);
      const careless = score(play('pm', dp(), first, false));
      const forced = play('pm', { ...expertPlan(), site: dp().site }, reckless, false);
      const fs = score(forced);
      rows.push(`${k}: ahli ${good.total} / asal ${careless.total} / abaikan ${fs.total}`);
      assert.ok(good.total >= PASS_SCORE, `${k}: pemain ahli hanya ${good.total}`);
      assert.equal(good.parts.tata, 100);
      assert.ok(careless.total < PASS_SCORE, `${k}: pemain asal-asalan ${careless.total} sudah lulus`);
      assert.ok(fs.collapse, `${k}: bahaya yang dibiarkan tidak berujung kecelakaan`);
      assert.ok(fs.total < PASS_SCORE && fs.parts.k3 === 0 && fs.parts.tata === 0);
      const levels = summarizeLevels([{ scn: k, role: 'pm', best: fs.total, grade: fs.grade, attempts: 1 }]);
      assert.ok(!achievementsFor({ scn: k, state: forced, sc: fs, levels }).includes(`lulus:${k}`));
      const lv2 = summarizeLevels([{ scn: k, role: 'pm', best: good.total, grade: good.grade, attempts: 1 }]);
      assert.ok(achievementsFor({ scn: k, state: gs, sc: good, levels: lv2 }).includes('site_planner'));
    } finally { useScenario('gedung'); }
  }
  console.log(rows.join(' | '));
});

test('putar ulang rekaman level site menghasilkan skor yang sama', () => {
  for (const k of LV) {
    useScenario(k);
    try {
      for (const [plan, pick] of [[expertPlan(), expert], [{ ...expertPlan(), site: dp().site }, reckless]]) {
        const s = play('pm', plan, pick, true);
        const r = replay(JSON.parse(JSON.stringify(recordOf(s))));
        assert.equal(score(r).total, score(s).total);
        assert.equal(!!score(r).collapse, !!score(s).collapse);
        useScenario(k);
      }
      // tata letak dari luar dibersihkan sebelum diputar ulang
      assert.deepEqual(cleanPlan(k, { site: { gate: 'x', fac: { kantor: [-5, 0, 0] } } }).site, { gate: D.SCENARIOS[k].site.default.gate, fac: {} });
    } finally { useScenario('gedung'); }
  }
});
