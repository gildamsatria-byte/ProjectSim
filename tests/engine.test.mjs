// Uji mesin simulasi. Jalankan: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, advanceWeek, decide, optionStatus, score, planSummary, buildSchedule } from '../js/engine.js';
import { DEFAULT_PLAN, SCENARIO } from '../js/data.js';
import { eventById } from '../js/events.js';

const plan = (over = {}) => ({ ...JSON.parse(JSON.stringify(DEFAULT_PLAN)), ...over });

function play(role, p, pick) {
  const s = newGame(role, p);
  let guard = 0;
  while (!s.finished && guard++ < 100) {
    if (s.currentEvent) {
      const ev = eventById(s.currentEvent);
      const avail = ev.options.map((o, i) => [o, i]).filter(([o]) => optionStatus(s, o).ok);
      decide(s, pick(avail, s)[1]);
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
