// Uji jalur Erection Girder: hitungan Rencana Angkat, integrasi mesin, keseimbangan, girder jatuh, dan putar ulang.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, advanceWeek, decide, optionStatus, score, planSummary, buildSchedule, lookahead, makeReady, workable, openConstraints, harm, mrCapacity, effectivePlan } from '../js/engine.js';
import { useScenario } from '../js/scenario.js';
import * as D from '../js/data.js';
import { eventById } from '../js/events.js';
import { ERECTION_EVENTS } from '../js/events-erection.js';
import { EQUIP, capacityAt, liftCalc, cleanLift, liftChecks } from '../js/lift.js';
import { replay, recordOf, cleanPlan } from '../js/replay.js';
import { PASS_SCORE, achievementsFor, summarizeLevels } from '../js/progress.js';

const LV = D.PATHS.find((p) => p.id === 'erection').scns;
const dp = () => JSON.parse(JSON.stringify(D.DEFAULT_PLAN));

const expertHarm = (o, s) => { const e = o.effect(s) || {}; return harm(e) + (e.chain ? 60 : 0) + Math.max(0, -(e.quality || 0)) * 2 + (e.incidents || 0) * 60 + Math.max(0, -(e.owner || 0)) + (e.fatigue > 0 ? 15 : 0) - (o.requires ? 5 : 0) + (e.liftLog ? 40 : 0) + (e.flags && e.flags.runtuh ? 300 : 0); };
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

/** Rencana angkat yang dipilih pemain ahli: aman (utilisasi, tanah, angin, rigging) dan termurah. */
function expertLift() {
  let best = null;
  const L = D.LIFT;
  for (const equip of L.equip) for (const method of L.methods) for (const { r } of L.radii) for (const mat of ['tanpa', 'kayu', 'baja']) for (const rig of L.rigs) {
    const lift = cleanLift(L, { equip, method, radius: r, mat, rig, nights: L.window.base });
    if (lift.equip !== equip || lift.method !== method) continue;
    const c = liftCalc(L, lift);
    if (c.reject || c.critical || !c.groundOk || !c.rigOk || c.wind < L.windRef) continue;
    if (!best || c.cost < best.c.cost) best = { lift, c };
  }
  return best.lift;
}
const expertPlan = () => {
  const p = { ...dp(), risks: ['r_angin', 'r_girder', 'r_izin', 'r_alat'], bim: 'koordinasi', lift: expertLift() };
  while (!planSummary(p).valid && p.contingencyPct > 0) p.contingencyPct -= 1;
  return p;
};
/** Rencana angkat ceroboh: alat terkecil, radius terjauh, tanpa alas, sling langsung. */
const carelessLift = () => {
  const L = D.LIFT;
  const equip = L.equip[0];
  return cleanLift(L, { equip, method: EQUIP[equip].kind === 'gantry' ? 'gantry' : 'single', radius: L.radii[L.radii.length - 1].r, mat: 'tanpa', rig: L.rigs[0], nights: L.window.base });
};

test('hitungan angkat: load chart, utilisasi, tekanan tanah, dan batas angin', () => {
  assert.equal(capacityAt(EQUIP.cc250, 12), 122);
  assert.equal(capacityAt(EQUIP.cc250, 13), 112); // interpolasi antara 12 m (122 t) dan 14 m (102 t)
  assert.equal(capacityAt(EQUIP.mc60, 30), 0); // di luar jangkauan tabel
  useScenario('erection3');
  try {
    // PCI 85 t + spreader 3,5 t + hook 3 t = 91,5 t pada crane 250 t radius 14 m (102 t): critical lift
    const c = liftCalc(D.LIFT, cleanLift(D.LIFT, { equip: 'cc250', method: 'single', radius: 14, mat: 'kayu', rig: 'spreader', nights: 4 }));
    assert.equal(c.gross, 91.5);
    assert.ok(c.critical && !c.reject);
    // tandem: setengah beban + 10 persen, tiap crane memikul jauh di bawah 75 persen
    const t = liftCalc(D.LIFT, cleanLift(D.LIFT, { equip: 'cc250', method: 'tandem', radius: 14, mat: 'kayu', rig: 'spreader', nights: 4 }));
    assert.ok(t.util < 0.75 && t.n === 2);
    // girder panjang: bidang angin > 1,2 m2/t sehingga batas angin turun di bawah 35 km/jam, dan lebih rendah lagi saat critical
    assert.ok(t.ratio > 1.2 && t.wind < 35);
    assert.ok(c.wind < t.wind);
    // alas crane menurunkan tekanan tanah
    const tanpa = liftCalc(D.LIFT, cleanLift(D.LIFT, { equip: 'cc400', method: 'single', radius: 16, mat: 'tanpa', rig: 'spreader', nights: 4 }));
    const baja = liftCalc(D.LIFT, cleanLift(D.LIFT, { equip: 'cc400', method: 'single', radius: 16, mat: 'baja', rig: 'spreader', nights: 4 }));
    assert.ok(!tanpa.groundOk && baja.groundOk && baja.pressure < tanpa.pressure);
    // radius terlalu jauh: LMI menolak
    const jauh = liftCalc(D.LIFT, cleanLift(D.LIFT, { equip: 'cc250', method: 'single', radius: 18, mat: 'baja', rig: 'spreader', nights: 4 }));
    assert.ok(jauh.reject);
    // rencana dari luar dibersihkan: alat, metode, dan malam yang tidak ada diganti nilai bawaan
    const bersih = cleanLift(D.LIFT, { equip: 'lg1100', method: 'gantry', radius: 99, nights: 40 });
    assert.deepEqual(bersih, D.DEFAULT_PLAN.lift);
  } finally { useScenario('gedung'); }
});

test('jalur Erection Girder: 5 level, kontrak naik, setiap level punya rencana aman yang muat di kontrak', () => {
  assert.deepEqual(LV, ['erection1', 'erection2', 'erection3', 'erection4', 'erection5']);
  let prev = 0;
  for (const k of LV) {
    useScenario(k);
    try {
      assert.ok(D.SCENARIO.contract > prev); prev = D.SCENARIO.contract;
      const sum = planSummary(dp());
      assert.ok(sum.valid, `${k} rencana bawaan melebihi kontrak`);
      assert.ok(sum.finish <= D.SCENARIO.deadline, `${k} jadwal bawaan melewati batas`);
      const lc = liftChecks(D.LIFT, sum.lift);
      assert.ok(lc.every((c) => c.ok), `${k} rencana angkat bawaan tidak aman: ${lc.filter((c) => !c.ok).map((c) => c.text)}`);
      assert.ok(planSummary(expertPlan()).valid, `${k} rencana ahli tidak muat`);
      // biaya dan durasi erection mengikuti Rencana Angkat
      const a = buildSchedule(dp()).find((x) => x.id === 'E5');
      const b = buildSchedule({ ...dp(), lift: { ...dp().lift, nights: D.LIFT.window.opts[0] } }).find((x) => x.id === 'E5');
      assert.ok(b.dur >= a.dur);
      const ids = new Set();
      const risks = new Set(D.RISKS.map((r) => r.id));
      for (const ev of ERECTION_EVENTS[k]) {
        assert.ok(ev.id.startsWith(k + '_'), ev.id);
        assert.ok(!ids.has(ev.id), `${ev.id} ganda`); ids.add(ev.id);
        for (const o of ev.options) if (o.requires && o.requires.risk) assert.ok(risks.has(o.requires.risk), `${ev.id} merujuk ${o.requires.risk}`);
      }
    } finally { useScenario('gedung'); }
  }
});

test('Manajer Gudang memakai rencana angkat NPC, PM dan Kepala Lapangan memakai rencananya sendiri', () => {
  useScenario('erection2');
  try {
    const mine = { ...dp(), lift: { ...dp().lift, equip: 'mc120', method: 'tandem', radius: 10, mat: 'baja' } };
    assert.equal(effectivePlan('pm', mine).lift.method, 'tandem');
    assert.equal(effectivePlan('pelaksana', mine).lift.method, 'tandem');
    assert.deepEqual(effectivePlan('gudang', mine).lift, dp().lift);
  } finally { useScenario('gedung'); }
});

test('semua level bisa diselesaikan semua peran dengan pilihan acak', () => {
  for (const k of LV) {
    useScenario(k);
    try {
      for (const role of ['pm', 'pelaksana', 'gudang']) for (let i = 0; i < 3; i++) {
        const plan = i === 2 ? { ...dp(), lift: carelessLift() } : { ...dp(), risks: ['r_k3', 'r_kas'] };
        const s = play(role, plan, rnd, i % 2 === 0);
        assert.ok(s.finished, `${k} ${role} tidak selesai`);
        assert.ok(s.log.every((l) => l.eventId.startsWith(k + '_')), `${k} memakai kejadian level lain`);
        const sc = score(s);
        assert.ok(sc.total >= 0 && sc.total <= 100);
      }
    } finally { useScenario('gedung'); }
  }
});

test('keseimbangan: ahli lulus, asal-asalan tidak, dan memaksa angkatan membuat girder jatuh dan level gagal', () => {
  const rows = [];
  for (const k of LV) {
    useScenario(k);
    try {
      const good = score(play('pm', expertPlan(), expert, true));
      const careless = score(play('pm', dp(), first, false));
      const forced = play('pm', { ...expertPlan(), lift: carelessLift() }, reckless, false);
      const fs = score(forced);
      rows.push(`${k}: ahli ${good.total} / asal ${careless.total} / paksa ${fs.total}`);
      assert.ok(good.total >= PASS_SCORE, `${k}: pemain ahli hanya ${good.total}`);
      assert.equal(good.parts.angkat, 100);
      assert.ok(careless.total < PASS_SCORE, `${k}: pemain asal-asalan ${careless.total} sudah lulus`);
      assert.ok(fs.collapse, `${k}: rencana ceroboh yang dipaksa tidak berujung girder jatuh`);
      assert.ok(fs.total < PASS_SCORE && fs.parts.k3 === 0 && fs.parts.angkat === 0);
      assert.ok(forced.log.some((l) => l.eventId === `${k}_runtuh`));
      // girder jatuh tidak pernah memberi lencana lulus
      const levels = summarizeLevels([{ scn: k, role: 'pm', best: fs.total, grade: fs.grade, attempts: 1 }]);
      assert.ok(!achievementsFor({ scn: k, state: forced, sc: fs, levels }).includes(`lulus:${k}`));
    } finally { useScenario('gedung'); }
  }
  console.log(rows.join(' | '));
});

test('LMI menolak beban di atas kapasitas: erection berhenti sampai alat diganti', () => {
  useScenario('erection3');
  try {
    const plan = { ...expertPlan(), lift: { method: 'single', equip: 'cc250', radius: 18, mat: 'baja', rig: 'spreader', nights: 4 } };
    const s = newGame('pm', plan);
    assert.ok(s.lift.reject);
    let guard = 0;
    while (!s.finished && guard++ < 60 && s.currentEvent !== 'erection3_lmi') {
      if (s.currentEvent) { const ev = eventById(s.currentEvent); decide(s, ev.options.findIndex((o) => optionStatus(s, o).ok)); }
      if (s.currentEvent !== 'erection3_lmi') advanceWeek(s);
    }
    assert.equal(s.currentEvent, 'erection3_lmi');
    assert.equal(s.acts.find((a) => a.id === 'E5').progress, 0);
    decide(s, 0); // mobilisasi alat yang sesuai hitungan
    assert.ok(!s.lift.reject && !s.lift.critical);
    assert.equal(s.liftLog.lmi, 1);
    assert.ok(!s.mods.some((m) => m.src === 'lmi'));
    assert.ok(score(s).parts.angkat < 100);
  } finally { useScenario('gedung'); }
});

test('putar ulang rekaman level erection menghasilkan skor yang sama, termasuk girder jatuh', () => {
  for (const k of ['erection2', 'erection5']) {
    useScenario(k);
    try {
      for (const [plan, pick] of [[expertPlan(), expert], [{ ...expertPlan(), lift: carelessLift() }, reckless]]) {
        const s = play('pm', plan, pick, true);
        const r = replay(JSON.parse(JSON.stringify(recordOf(s))));
        assert.equal(score(r).total, score(s).total);
        assert.equal(!!score(r).collapse, !!score(s).collapse);
        useScenario(k);
      }
      // rencana angkat dari luar dibersihkan sebelum diputar ulang
      assert.deepEqual(cleanPlan(k, { lift: { equip: 'crane-palsu' } }).lift, D.SCENARIOS[k].defaultPlan.lift);
    } finally { useScenario('gedung'); }
  }
});
