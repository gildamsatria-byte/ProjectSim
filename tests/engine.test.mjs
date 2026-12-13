// Uji mesin simulasi. Jalankan: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, advanceWeek, decide, optionStatus, score, planSummary, buildSchedule, lookahead, makeReady, workable, openConstraints, ppc } from '../js/engine.js';
import { DEFAULT_PLAN, SCENARIO } from '../js/data.js';
import { eventById } from '../js/events.js';

const plan = (over = {}) => ({ ...JSON.parse(JSON.stringify(DEFAULT_PLAN)), ...over });

function play(role, p, pick, leanPlayer = false) {
  const s = newGame(role, p);
  let guard = 0;
  while (!s.finished && guard++ < 100) {
    if (s.currentEvent) {
      const ev = eventById(s.currentEvent);
      const avail = ev.options.map((o, i) => [o, i]).filter(([o]) => optionStatus(s, o).ok);
      decide(s, pick(avail, s)[1]);
    }
    if (leanPlayer) {
      for (const l of lookahead(s).sort((a, b) => a.start - b.start)) for (const c of l.constraints) if (!c.cleared && s.mrUsed < 2) makeReady(s, c.id);
      s.commit = workable(s).filter((a) => !openConstraints(s, a.id).length).map((a) => a.id);
    }
    advanceWeek(s);
  }
  return s;
}

test('jadwal normal selesai minggu 22 dengan jalur kritis', () => {
  const sched = buildSchedule(plan());
  assert.equal(Math.max(...sched.map((x) => x.end)), 22);
  assert.ok(sched.find((x) => x.id === 'A1').critical);
  const sum = planSummary(plan());
  assert.ok(sum.valid);
  assert.equal(sum.direct, 11200);
});

test('semua dipercepat melebihi kontrak', () => {
  const modes = Object.fromEntries(Object.keys(DEFAULT_PLAN.modes).map((k) => [k, 'cepat']));
  assert.equal(planSummary(plan({ modes })).valid, false);
});

test('rencana baik + keputusan baik lebih tinggi daripada rencana buruk + keputusan buruk', () => {
  const good = play('pm', plan({ risks: ['r_besi', 'r_cuaca', 'r_bim', 'r_tanah'], buffers: { besi: 'sedang', semen: 'sedang', finishing: 'sedang' } }), (a) => a[0]);
  const bad = play('pm', plan({ risks: [], buffers: { besi: 'rendah', semen: 'rendah', finishing: 'rendah' }, contingencyPct: 0 }), (a) => a[a.length - 1]);
  const sg = score(good), sb = score(bad);
  console.log('baik', sg.total, sg.grade, sg.finish, Math.round(sg.marginPct * 10) / 10, sg.parts, good.log.map((l) => l.eventId).join(','));
  console.log('buruk', sb.total, sb.grade, sb.finish, Math.round(sb.marginPct * 10) / 10, sb.parts, bad.log.map((l) => l.eventId).join(','));
  assert.ok(sg.total > sb.total + 15);
  assert.ok(good.finished && bad.finished);
});

test('opsi terkunci tanpa risiko yang direncanakan', () => {
  const s = newGame('pm', plan());
  const ev = eventById('besi_telat');
  assert.equal(optionStatus(s, ev.options[1]).ok, false);
});

test('lembur terus memicu kecelakaan', () => {
  const s = newGame('pelaksana', plan());
  let seen = false, guard = 0;
  while (!s.finished && guard++ < 100) {
    s.overtime = true;
    if (s.currentEvent) { if (s.currentEvent === 'kecelakaan') seen = true; decide(s, 0 + eventById(s.currentEvent).options.findIndex((o) => optionStatus(s, o).ok)); }
    advanceWeek(s);
  }
  assert.ok(seen);
});

test('semua peran bisa menyelesaikan permainan dengan pilihan acak', () => {
  for (const role of ['pm', 'pelaksana', 'gudang']) {
    for (let k = 0; k < 20; k++) {
      const s = play(role, plan({ risks: ['r_besi', 'r_k3'] }), (a) => a[Math.floor(Math.random() * a.length)]);
      assert.ok(s.finished);
      const sc = score(s);
      assert.ok(sc.total >= 0 && sc.total <= 100);
    }
  }
});

test('Last Planner: membereskan hambatan lebih awal menaikkan PPC dan mempercepat proyek', () => {
  const p = plan({ risks: ['r_besi', 'r_cuaca', 'r_bim', 'r_tanah'], buffers: { besi: 'sedang', semen: 'sedang', finishing: 'sedang' } });
  const passive = play('pm', p, (a) => a[0]);
  const leanP = play('pm', p, (a) => a[0], true);
  const sp = score(passive), sl = score(leanP);
  console.log('pasif', sp.total, sp.finish, Math.round(ppc(passive) * 100), '| lean', sl.total, sl.finish, Math.round(ppc(leanP) * 100));
  assert.ok(ppc(leanP) > ppc(passive) + 0.15);
  assert.ok(sl.finish < sp.finish);
  assert.ok(sl.total > sp.total);
  assert.ok(leanP.constraints.every((c) => c.cleared));
});

test('make-ready dibatasi kapasitas dan jendela look-ahead', () => {
  const s = newGame('pelaksana', plan());
  assert.throws(() => makeReady(s, 'A7-0'));
  makeReady(s, 'A1-0'); makeReady(s, 'A1-1');
  assert.throws(() => makeReady(s, 'A2-0'));
});

import { useScenario } from '../js/scenario.js';
import { DEFAULT_PLAN as _DP } from '../js/data.js';
import * as D from '../js/data.js';

test('BIM koordinasi menampilkan clash lebih awal dan mempercepat proyek', () => {
  const base = { risks: ['r_besi', 'r_cuaca', 'r_bim', 'r_tanah'], buffers: { besi: 'sedang', semen: 'sedang', finishing: 'sedang' } };
  const no = play('pm', plan({ ...base, bim: 'tanpa' }), (a) => a[0], true);
  const yes = play('pm', plan({ ...base, bim: 'koordinasi' }), (a) => a[0], true);
  const full = play('pm', plan({ ...base, bim: '4d5d' }), (a) => a[0], true);
  const [sn, sy, sf] = [no, yes, full].map(score);
  console.log('tanpa BIM', sn.total, sn.finish, '| koordinasi', sy.total, sy.finish, '| 4D/5D', sf.total, sf.finish);
  assert.ok(no.constraints.some((c) => c.how === 'rework'));
  assert.ok(!yes.constraints.some((c) => c.how === 'rework'));
  assert.ok(sy.finish <= sn.finish && sy.total > sn.total);
});

test('skenario jalan dan jembatan layang bisa dimainkan semua peran', () => {
  useScenario('jalan');
  try {
    const p = () => JSON.parse(JSON.stringify(D.DEFAULT_PLAN));
    assert.equal(Math.max(...buildSchedule(p()).map((x) => x.end)), 25);
    assert.ok(planSummary(p()).valid);
    const good = play('pm', { ...p(), risks: ['r_lahan', 'r_utilitas', 'r_girder', 'r_cuaca'], bim: 'koordinasi' }, (a) => a[0], true);
    const bad = play('pm', { ...p(), buffers: { girder: 'rendah', beton: 'rendah', aspal: 'rendah' }, contingencyPct: 0 }, (a) => a[a.length - 1]);
    const sg = score(good), sb = score(bad);
    console.log('jalan baik', sg.total, sg.grade, sg.finish, good.log.map((l) => l.eventId).join(','));
    console.log('jalan buruk', sb.total, sb.grade, sb.finish, bad.log.map((l) => l.eventId).join(','));
    assert.equal(good.scn, 'jalan');
    assert.ok(good.log.every((l) => l.eventId.startsWith('j_')));
    assert.ok(sg.total > sb.total + 15);
    for (const role of ['pm', 'pelaksana', 'gudang']) for (let k = 0; k < 15; k++) {
      const s = play(role, { ...p(), risks: ['r_girder', 'r_k3'] }, (a) => a[Math.floor(Math.random() * a.length)], k % 2 === 0);
      assert.ok(s.finished);
    }
  } finally { useScenario('gedung'); }
});

test('skenario bendungan bisa dimainkan semua peran', () => {
  useScenario('bendungan');
  try {
    const p = () => JSON.parse(JSON.stringify(D.DEFAULT_PLAN));
    assert.equal(Math.max(...buildSchedule(p()).map((x) => x.end)), 28);
    assert.ok(planSummary(p()).valid);
    const good = play('pm', { ...p(), risks: ['r_banjir', 'r_geologi', 'r_borrow', 'r_cuaca'], bim: 'koordinasi' }, (a) => a[0], true);
    const bad = play('pm', { ...p(), buffers: { timbunan: 'rendah', semen: 'rendah', pintu: 'rendah' }, contingencyPct: 0 }, (a) => a[a.length - 1]);
    const sg = score(good), sb = score(bad);
    console.log('bendungan baik', sg.total, sg.grade, sg.finish, good.log.map((l) => l.eventId).join(','));
    console.log('bendungan buruk', sb.total, sb.grade, sb.finish, bad.log.map((l) => l.eventId).join(','));
    assert.equal(good.scn, 'bendungan');
    assert.ok(good.log.every((l) => l.eventId.startsWith('b_')));
    assert.ok(sg.total > sb.total + 15);
    for (const role of ['pm', 'pelaksana', 'gudang']) for (let k = 0; k < 15; k++) {
      const s = play(role, { ...p(), risks: ['r_pintu', 'r_k3'] }, (a) => a[Math.floor(Math.random() * a.length)], k % 2 === 0);
      assert.ok(s.finished);
    }
  } finally { useScenario('gedung'); }
});

test('skenario giant sea wall bisa dimainkan semua peran', () => {
  useScenario('seawall');
  try {
    const p = () => JSON.parse(JSON.stringify(D.DEFAULT_PLAN));
    assert.equal(Math.max(...buildSchedule(p()).map((x) => x.end)), 29);
    assert.ok(planSummary(p()).valid);
    const good = play('pm', { ...p(), risks: ['r_gelombang', 'r_tanah', 'r_nelayan', 'r_rob'], bim: 'koordinasi' }, (a) => a[0], true);
    const bad = play('pm', { ...p(), buffers: { tiang: 'rendah', armor: 'rendah', beton: 'rendah' }, contingencyPct: 0 }, (a) => a[a.length - 1]);
    const sg = score(good), sb = score(bad);
    console.log('seawall baik', sg.total, sg.grade, sg.finish, good.log.map((l) => l.eventId).join(','));
    console.log('seawall buruk', sb.total, sb.grade, sb.finish, bad.log.map((l) => l.eventId).join(','));
    assert.equal(good.scn, 'seawall');
    assert.ok(good.log.every((l) => l.eventId.startsWith('sw_')));
    assert.ok(sg.total > sb.total + 15);
    for (const role of ['pm', 'pelaksana', 'gudang']) for (let k = 0; k < 15; k++) {
      const s = play(role, { ...p(), risks: ['r_tiang', 'r_k3'] }, (a) => a[Math.floor(Math.random() * a.length)], k % 2 === 0);
      assert.ok(s.finished);
    }
  } finally { useScenario('gedung'); }
});
