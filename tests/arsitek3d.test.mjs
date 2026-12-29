// Model 3D ArsitekSim: setiap soal bisa dibangun dari rancangan apa pun, dan animasinya berakhir di keadaan yang benar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as A from '../arsitek/js/engine.js';

// kanvas tiruan: tekstur dan label tidak diuji di sini
const ctx = new Proxy({}, { get: (o, k) => (k === 'measureText' ? () => ({ width: 100 }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k in o ? o[k] : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
const { SCENES } = await import('../arsitek/js/scenes3d.js');

const exam = (k) => { const sc = A.SCENARIOS[k]; return sc.kind === 'kebakaran' ? A.KEBAKARAN.SKENARIO[sc.idx].contoh : sc.example; };
const build = (k, d, tested) => { const sc = A.SCENARIOS[k], R = tested ? A.score(k, d) : null; return { R, m: SCENES[sc.kind](sc, d, R, null) }; };
const names = (m) => Object.keys(m.groups);
function finite(m, note) {
  for (const [n, g] of Object.entries(m.groups)) g.traverse((o) => {
    if (o.geometry) for (const v of o.geometry.attributes.position.array) if (!Number.isFinite(v)) assert.fail(`${note}: koordinat tidak sah di ${n}`);
  });
  for (const v of m.views) assert.ok([...v.at, ...(v.pos || v.dir)].every(Number.isFinite) && (v.pos || v.r > 0), `${note}: sudut pandang ${v.id}`);
}

test('semua soal punya model 3D untuk rancangan kosong, contoh, dan ekstrem', () => {
  for (const k of A.ALL_SCNS) {
    const big = { x: 99, y: 99, w: 99, d: 99, floors: 40, surface: 400, basement: 9, slope: 30, width: 400, curb: true, rail: true, bordes: 8, bordesLen: 400, layout: 'balik', parkCount: 60, parkW: 800, parkAt: 'lobi', wcW: 400, wcD: 500, wwrU: 90, wwrB: 90, shB: 1, green: 9999, wells: 400, tank: 2000, cross: true, orient: 'tb' };
    for (const [n, d] of [['kosong', {}], ['contoh', exam(k)], ['ekstrem', big], ['berbalik tanpa bordes', { layout: 'balik', bordes: 0 }]]) for (const t of [false, true]) finite(build(k, d, t).m, `${k} ${n}`);
  }
});

test('model tidak membocorkan jawaban sebelum diuji', () => {
  for (const k of A.ALL_SCNS) {
    const { m } = build(k, exam(k), false);
    assert.equal(m.anim, null, k);
    for (const n of ['env', 'heat', 'path', 'note', 'flood', 'trap', 'crowd']) assert.ok(!names(m).includes(n), `${k}: ${n}`);
  }
});

test('animasi: kursi roda sampai di pintu hanya bila ram memenuhi syarat', () => {
  const at = (d) => { const { m } = build('ars-akses1', { ...exam('ars-akses1'), ...d }, true); m.anim.step(3); m.anim.end(); return m.groups.user.position; };
  assert.ok(Math.abs(at({}).z - 0.4) < 0.01);
  assert.ok(at({ slope: 7 }).z > 2.4, 'ram curam: berhenti di ram');
});

test('animasi: penghuni berjalan ke luar lewat pintu, dan tetap di dalam bila tidak ada pintu', () => {
  const s = A.KEBAKARAN.SKENARIO[2], inside = (o) => o.position.x > 0 && o.position.x < s.W && o.position.z > 0 && o.position.z < s.H;
  const run = (d) => { const { m } = build('ars-api3', d, true), c = m.groups.crowd.children, n = []; for (const t of [0, 2.5]) { m.anim.step(t); n.push(c.filter(inside).length); } m.anim.end(); n.push(c.filter(inside).length); return { n, all: c.length }; };
  const a = run(s.contoh);
  assert.equal(a.n[0], a.all); assert.ok(a.n[1] > 0 && a.n[1] < a.all); assert.equal(a.n[2], 0);
  const b = run({ ...s.contoh, pintu: [] });
  assert.equal(b.n[2], b.all);
});

test('setiap level punya gambar kartu', () => { for (const k of A.ALL_SCNS) assert.ok(existsSync(new URL(`../assets/ars3d/${k}.jpg`, import.meta.url)), k); });
