// Model 3D BIMSim: setiap baris punya elemen di tempat yang sama dengan denahnya, model tidak membocorkan jawaban, dan
// animasi pemeriksaan hanya memperbaiki yang dijawab benar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as B from '../bim/js/engine.js';
import { LEVEL_3D, DISIPLIN } from '../bim/js/level3d.js';

// kanvas tiruan: tekstur dan label tidak diuji di sini
const ctx = new Proxy({}, { get: (o, k) => (k === 'measureText' ? () => ({ width: 100 }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k in o ? o[k] : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
const { SCENES3D, build3d } = await import('../bim/js/scenes3d.js');
const { C } = await import('../bim/js/kit-bim.js');

const API = { sun() {}, explode() {}, look() {} };
const key = (k) => B.answerKey(k);
const run = (k, d) => { const m = build3d(k, d, B.score(k, d), null); for (let s = 0; s < m.anim.dur; s += 0.4) m.anim.step(s, API); m.anim.end(API); return m; };
const fixed = (it) => (it.fix ? it.fix.visible && !it.b.visible : it.o.gone ? !it.b.visible : it.o.move ? it.b.position.length() > 0 : !!it.t1);

test('level 3D hanya kelas IFC, review model, dan clash; tiap level punya adegan dan gambar kartu', () => {
  assert.deepEqual(Object.keys(SCENES3D).sort(), [...LEVEL_3D].sort());
  assert.deepEqual(B.ALL_SCNS.filter((k) => ['ifc', 'review', 'clash'].includes(B.SCENARIOS[k].kind)).sort(), [...LEVEL_3D].sort());
  for (const k of LEVEL_3D) assert.ok(existsSync(new URL(`../assets/bim3d/${k}.jpg`, import.meta.url)), k);
  assert.deepEqual(Object.values(C).map((c) => c.split('|')[0]).sort(), DISIPLIN.map((d) => d[0]).sort());
});

test('setiap baris punya elemen, letaknya sesuai denah, dan semua koordinat sah', () => {
  for (const k of LEVEL_3D) {
    const m = build3d(k, {}, null, null), sc = B.SCENARIOS[k];
    assert.deepEqual(Object.keys(m.items), sc.rows.map((r) => r.id), k);
    for (const row of sc.rows) {
      const it = m.items[row.id]; let mesh = 0;
      it.g.traverse((o) => { if (o.isMesh) { mesh++; assert.ok(o.geometry.attributes.position.array.every(Number.isFinite), `${k} ${row.id}`); } });
      assert.ok(mesh > 0 || m.items[it.o.dup], `${k} ${row.id} tanpa elemen`);
      if (row.at) assert.ok(Math.hypot(it.o.at[0] - row.at[0], it.o.at[2] - row.at[1]) <= 1, `${k} ${row.id} jauh dari denah`);
      assert.ok(m.focus[row.id].at.every(Number.isFinite) && m.focus[row.id].r > 0);
      if (row.ans.status === 'duplikat') assert.ok(it.o.dup, `${k} ${row.id}: duplikat menunjuk clash aslinya`);
    }
    for (const g of Object.values(m.groups)) g.traverse((o) => { if (o.isMesh) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite), k); });
  }
});

test('sebelum diperiksa, isian benar dan salah terlihat sama', () => {
  for (const k of LEVEL_3D) {
    const m = build3d(k, key(k), null, null);
    assert.equal(m.anim, null);
    for (const it of Object.values(m.items)) { assert.equal(it.pin1, null); assert.ok(!it.t1 || !it.t1.visible); assert.ok(!it.fix || !it.fix.visible); }
  }
});

test('setiap masalah punya perbaikan yang terlihat; yang benar tidak berubah', () => {
  for (const k of LEVEL_3D) {
    if (B.SCENARIOS[k].kind === 'ifc') continue;
    for (const [id, it] of Object.entries(run(k, key(k)).items)) {
      if (it.issue) assert.ok(it.o.tagFix && fixed(it), `${k} ${id}`); else assert.ok(!it.fix && !it.o.move, `${k} ${id} bukan masalah`);
    }
  }
});

test('jawaban salah tidak diperbaiki oleh animasi', () => {
  for (const k of LEVEL_3D) {
    const m = run(k, {});
    for (const [id, it] of Object.entries(m.items)) { assert.equal(it.ok, false); assert.ok(!it.fix || !it.fix.visible, `${k} ${id}`); assert.ok(!it.o.move || it.b.position.length() === 0, `${k} ${id}`); }
  }
});
