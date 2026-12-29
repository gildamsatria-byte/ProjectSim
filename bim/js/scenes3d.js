// Model 3D BIMSim untuk level yang soalnya memang soal bentuk dan letak: kelas IFC, review model, dan koordinasi clash.
// Level penamaan, QC container, LOIN, BEP, TIDP/MIDP, dan alur CDE berisi keputusan dokumen, jadi tidak memakai 3D.
//
// Satuan meter. Denah level (at: [x, y] di levels.js) menjadi (x, z) di sini. Elemen a = diam, b = bagian yang
// digeser atau diganti saat jawabannya benar. Perakitan, warna, dan animasi ada di kit-bim.js.
import * as T from '../../vendor/three-lite.min.js';
import { Kit, mat, rng, tree, shrub, car, person, windows, gable, flatRoof } from '../../arsitek/js/kit3d.js';
import { SCENARIOS, clean } from './engine.js';
import { C, assemble, wall, slab, tube, pipe, duct, tray, stair, door, diffuser, sprinkler } from './kit-bim.js';

const BATA = '#B5694A|.95', PLESTER = '#F1ECE0|.9', GHOST = '#BFD4F2|.9|0|.2', KAYU = '#7A4524|.6', ATAP = 'roof:#2C4C86', PELAT = '#D3D7DC|.95|0|0|.42', DAUN = '#8C5A33|.6', RUANG = '#3D8BFF|1|0|.28', SLEEVE = '#E8EDF2|.3|.7';
const q4 = (x0, z0, x1, z1) => ({ x0, z0, x1, z1 });
const V = (id, label, at, dir, r, more = {}) => ({ id, label, at, dir, r, ...more });
const kit = (fn) => { const k = new Kit(); fn(k); return k; };

/** Halaman: rumput, trotoar, jalan di sisi z0 atau z1, pohon. */
function site(k, W, D, front, seed = 5, kanan = 3) {
  const r = rng(seed), s = front < 0 ? -1 : 1, z = front < 0 ? 0 : D, span = (a, b) => [Math.min(z + s * a, z + s * b), Math.max(z + s * a, z + s * b)];
  const strip = (m, a, b, y) => { const [u, v] = span(a, b); k.box(m, -W - 20, 0, u, W * 2 + 20, y, v); };
  strip('paver', 3.6, 5.4, 0.1); strip('asphalt', 5.4, 12, 0.03);
  for (let x = -W - 18; x < W * 2 + 18; x += 5) { const [u, v] = span(8.6, 8.75); k.box('line', x, 0.03, u, x + 2.4, 0.04, v); }
  for (let i = 0; i < 7; i++) { const x = i % 2 ? W + kanan + r() * 6 : -3 - r() * 6; tree(k, x, r() * D * 0.9 + (s < 0 ? D * 0.15 : 0), 4 + r() * 2.5, r); }
  for (let x = 0.6; x < W; x += 1.5) if (Math.abs(x - W / 2) > 2) shrub(k, x, z + s * 0.9, r);
  car(k, W + 4, z + s * 7, Math.PI / 2, r); person(k, -1.5, z + s * 4.4, r, 0.1);
}

/** Rangka gedung: pelat tiap lantai, kolom menurut grid, dan sekat ruang tembus pandang. */
function frame(k, B) {
  for (let i = 0; i <= B.n; i++) k.box(i ? '#D5D9DE|.9' : 'concrete', 0, i * B.H - 0.15, 0, B.W, i * B.H, B.D);
  for (const [x, z] of B.cols) k.box(C.str, x - B.c / 2, 0, z - B.c / 2, x + B.c / 2, B.n * B.H - 0.15, z + B.c / 2);
  for (const [x, y, w, h] of B.rooms || []) for (let i = 0; i < B.n; i++) { const a = i * B.H, b = a + B.H - 0.15; if (x > 0) k.box(GHOST, x - 0.06, a, y, x + 0.06, b, y + h); if (y > 0) k.box(GHOST, x, a, y - 0.06, x + w, b, y + 0.06); }
}
/** Potongan satu lantai di sekitar titik clash: lantai, pelat atas, dan kolom. */
function bay(k, B, lt, cx, cz, h = 5, o = {}) {
  const y = (lt - 1) * B.H, x0 = Math.max(0, cx - h), x1 = Math.min(B.W, cx + h), z0 = Math.max(0, cz - h), z1 = Math.min(B.D, cz + h);
  slab(k, 'carpet', x0, z0, x1, z1, y - 0.15, y, o.lubangBawah); if (!o.terbuka) slab(k, PELAT, x0, z0, x1, z1, y + B.H - 0.15, y + B.H, o.lubang);
  if (!o.tanpaKolom) for (const [x, z] of B.cols) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) k.box(C.str, x - B.c / 2, y, z - B.c / 2, x + B.c / 2, y + B.H - 0.15, z + B.c / 2);
}
const grid = (xs, zs) => xs.flatMap((x) => zs.map((z) => [x, z]));

/* ===================================================================== kelas dan properti IFC */
function rumah36() {
  const base = {
    tapak: kit((k) => { site(k, 6, 6, 1); k.box('paver', 3.5, 0, 7.5, 4.6, 0.06, 9.6); }),
    lantai: kit((k) => { k.box('tile', 0.08, 0, 0.08, 5.92, 0.12, 5.92); }),
    sekat: kit((k) => { wall(k, 'white', 'x', 0.08, 5.92, 3, 0.12, 0.12, 3, [[1.8, 2.6, 0.12, 2.2], [3.6, 5, 0.12, 2.3]]); wall(k, 'white', 'z', 3.06, 5.92, 3, 0.12, 0.12, 3); wall(k, 'white', 'z', 0.08, 2.94, 3, 0.12, 0.12, 3, [[1, 1.8, 0.12, 2.2]]); k.box('wood', 3.6, 0.12, 3.5, 5.4, 0.5, 4.1); k.box('#48658C|1', 3.5, 0.12, 4.6, 5.5, 0.55, 5.3); }),
  };
  const col = [[0, 0], [3, 0], [6, 0], [0, 3], [6, 3], [0, 6], [3, 6], [6, 6]];
  const lift = { lantai: 1.6, sekat: 2.1 };
  const items = {
    e1: { at: [0, 1.9, 4.4], eye: [0.6, 1.6, 4.6], dir: [-1, 0.4, 0.9], r: 3, lift: 2.1, a: (k) => {
      wall(k, PLESTER, 'x', 0, 6, 0, 0.15, 0.12, 3.2, [[0.9, 2.1, 1.1, 2.3]]); wall(k, PLESTER, 'x', 0, 6, 6, 0.15, 0.12, 3.2, [[0.8, 2.2, 1, 2.3], [3.6, 4.5, 0.12, 2.22]]);
      wall(k, PLESTER, 'z', 0.075, 5.925, 0, 0.15, 0.12, 3.2); wall(k, PLESTER, 'z', 0.075, 5.925, 6, 0.15, 0.12, 3.2, [[0.9, 2.1, 1.1, 2.3]]);
      wall(k, BATA, 'z', 0.4, 5.6, -0.085, 0.03, 0.12, 1.0); wall(k, BATA, 'x', 0.3, 3.4, 6.085, 0.03, 0.12, 0.95); k.box('glass', 0.8, 1, 5.98, 2.2, 2.3, 6.02); k.box('white', 1.47, 1, 5.95, 1.53, 2.3, 6.05); k.box('glass', 0.9, 1.1, -0.02, 2.1, 2.3, 0.02); } },
    e2: { at: [6.1, -0.35, 5.2], eye: [4, -0.3, 5], dir: [0.9, 0.35, 1], r: 3.2, lift: 0.85, a: (k) => {
      const s = (ax, p, a, b) => { const v = (w, y) => (ax === 'x' ? [[a, y, p - w], [b, y, p - w], [b, y, p + w], [a, y, p + w]] : [[p - w, y, a], [p + w, y, a], [p + w, y, b], [p - w, y, b]]); k.hex('#8A8478|1', [...v(0.32, -0.75), ...v(0.16, 0)]); };
      for (const p of [0, 3, 6]) { s('x', p, -0.1, 6.1); s('z', p, -0.1, 6.1); } } },
    e3: { at: [6, 1.4, 6], eye: [5.6, 1.6, 5.8], dir: [1, 0.35, 0.8], r: 2.6, lift: 2.1, a: (k) => { for (const [x, z] of col) k.box(C.str, x - 0.09, 0.05, z - 0.09, x + 0.09, 3.2, z + 0.09); } },
    e4: { at: [6, 3.3, 3], eye: [4.5, 3.3, 3.5], dir: [1, 0.5, 0.9], r: 3.2, lift: 3.6, a: (k) => { for (const p of [0, 3, 6]) { k.box(C.str, -0.09, 3.2, p - 0.09, 6.09, 3.4, p + 0.09); k.box(C.str, p - 0.09, 3.2, 0, p + 0.09, 3.4, 6); } } },
    e5: { at: [5.3, 0.15, 7], eye: [4.5, 0.2, 6.8], dir: [0.6, 0.6, 1], r: 2.2, lift: 1.6, a: (k) => k.box('concrete', 3, 0, 6.08, 6.1, 0.12, 7.5) },
    e6: { at: [4.05, 1.3, 6.1], dir: [0.3, 0.25, 1], r: 1.8, lift: 2.1, a: (k) => door(k, KAYU, 3.65, 0.8, 6, 0.12, 2.05, 0) },
    e7: { at: [6.1, 1.7, 1.5], dir: [1, 0.25, 0.4], r: 1.6, lift: 2.1, a: (k) => { const m = 'steel'; k.box(m, 5.95, 1.1, 0.9, 6.05, 1.15, 2.1); k.box(m, 5.95, 2.25, 0.9, 6.05, 2.3, 2.1); for (const z of [0.9, 1.48, 2.05]) k.box(m, 5.95, 1.1, z, 6.05, 2.3, z + 0.05); for (let i = 0; i < 7; i++) { const y = 1.2 + i * 0.15; k.hex('#9CC8D8|.1|.3', [[5.93, y, 0.95], [5.95, y, 0.95], [5.95, y, 2.05], [5.93, y, 2.05], [6.07, y + 0.11, 0.95], [6.09, y + 0.11, 0.95], [6.09, y + 0.11, 2.05], [6.07, y + 0.11, 2.05]]); } } },
    e8: { at: [4.4, 4.6, 4.6], eye: [3, 4.3, 3], dir: [0.7, 0.4, 1], r: 4.4, lift: 4.6, a: (k) => { gable(k, q4(0, 0, 6, 6), 3.42, 1.7, 0.7, ATAP, PLESTER); for (let x = 0.4; x < 6; x += 1.3) { k.bar('steel', [x, 3.25, -0.6], [x, 5.1, 3], 0.05); k.bar('steel', [x, 3.25, 6.6], [x, 5.1, 3], 0.05); }  } },
    e9: { at: [1.4, 3, 6], eye: [2.6, 3, 4], dir: [0.4, 0.55, 1], r: 3.4, lift: 2.75, a: (k) => { k.box('#FBFBF8|.9', 0.1, 2.98, 0.1, 5.9, 3, 5.9); for (let i = 0; i < 9; i++) k.box('steel', 0.1, 3, 0.2 + i * 0.68, 5.9, 3.04, 0.24 + i * 0.68); } },
    e10: { at: [1.5, 1.4, 4.5], dir: [0.35, 1.5, 0.75], r: 2.6, lift: 2.1, clear: ['e4', 'e8', 'e9'], a: (k) => { k.box(RUANG, 0.1, 0.14, 3.08, 2.92, 2.9, 5.9); k.box('wood', 0.3, 0.12, 3.3, 1.5, 0.4, 5.3); k.box('white', 0.32, 0.4, 3.32, 1.48, 0.6, 5.28); k.box('#7FA0C8|1', 0.32, 0.6, 4, 1.48, 0.63, 5.28); } },
  };
  return { base, items, lift, focusEx: 1, still: 'x', end: 'p', r: 13, views: [V('p', 'Rumah', [3, 2, 3], [0.75, 0.42, 1], 5.4), V('x', 'Terurai', [3, 4.7, 3], [0.95, 0.32, 1], 7.4, { ex: 1 }), V('a', 'Belakang', [3, 2, 3], [-0.8, 0.45, -1], 5.4)] };
}

function ruko2() {
  const W = 5, D = 12, H = 3.6, r = rng(3);
  const base = {
    tapak: kit((k) => { site(k, W, D, 1, 9, 14); k.box('context', -5.2, 0, 0, -0.13, 7.6, D); k.box('contextRoof', -5.2, 7.6, 0, -0.13, 7.7, D); windows(k, q4(-5.2, 0, -0.13, D), 'S', { wwr: 0.3, mod: 2.4, y: 3.6, fh: 3.6, floors: 1 }); k.box('#8C949C|.6|.4', -4.8, 0, D, -0.6, 2.9, D + 0.03); }),
    isi: kit((k) => {
      k.box('tile', 0, 0, 0, W, 0.1, D); k.box(C.str, 0, 7.05, 0, W, 7.2, D); k.box('white', 0, 7.2, 0, W, 7.9, 0.15); k.box('white', 0, 7.2, D - 0.15, W, 8.1, D);
      for (const z of [0.2, 6, D - 0.2]) for (const x of [0.2, W - 0.2]) if (!(x > 4 && z > 11)) k.box(C.str, x - 0.2, 3.6, z - 0.2, x + 0.2, 7.05, z + 0.2);
      k.box(C.str, 0, 3.1, 5.85, W, 3.45, 6.15); k.box(C.str, W - 0.3, 3.1, 0, W, 3.45, D);
      for (const z of [6.8, 8.4]) { k.box('wood', 0.5, 0.1, z, 2, 1.7, z + 0.4); for (let i = 0; i < 4; i++) k.box(['#C8553D', '#3E8E6E', '#E0A83A', '#2F6FB5'][i], 0.6 + i * 0.35, 0.6, z + 0.4, 0.85 + i * 0.35, 0.9, z + 0.44); }
      k.box('#E9E2D2|.8', 2.9, 0.1, 8.2, 4.3, 1.1, 8.8); person(k, 3.6, 7.8, r, 0.1); person(k, 2.6, 9.8, r, 0.1);
      k.box('wood', 1, 3.6, 7.5, 3, 4.3, 8.6); k.box('#48658C|1', 3.6, 3.6, 7, 4.4, 4.1, 9.6);
      stair(k, 'concrete', 0.6, 1.7, 3.6, 0.7, 0.1, 3.6);
    }),
  };
  const items = {
    w1: { at: [1.2, 5.2, 12.1], eye: [2.5, 5, 12], dir: [0.5, 0.2, 1], r: 3, a: (k) => { wall(k, BATA, 'x', 0.4, 4.6, 11.9, 0.15, 3.6, 7.05, [[0.9, 2.2, 4.5, 6.3], [2.8, 4.1, 4.5, 6.3]]); for (const x of [0.9, 2.8]) { k.box('glass', x, 4.5, 11.88, x + 1.3, 6.3, 11.92); k.box('white', x + 0.62, 4.5, 11.85, x + 0.68, 6.3, 11.97); } wall(k, BATA, 'x', 0.4, 4.6, 11.9, 0.15, 2.95, 3.45); } },
    w2: { at: [0.1, 2.2, 7.7], eye: [0.6, 3, 7.5], dir: [1, 0.12, 0.45], r: 3.6, a: (k) => wall(k, BATA, 'z', 0, 12, -0.02, 0.23, 0.1, 7.9) },
    w3: { at: [3.6, 1.6, 2.3], dir: [1, 0.45, 0.6], r: 2.2, a: (k) => { wall(k, '#EDEBE4|.9', 'x', 2.9, 4.95, 2.3, 0.1, 0.1, 3, [[3.9, 4.6, 0.1, 2.1]]); wall(k, '#EDEBE4|.9', 'z', 0.1, 2.25, 2.9, 0.1, 0.1, 3); k.box('porcelain', 3.3, 0.1, 0.3, 3.7, 0.5, 0.9); k.box('porcelain', 3.3, 0.5, 0.25, 3.7, 0.9, 0.45); } },
    w4: { at: [2.1, 5.3, 4.2], eye: [1.6, 4, 3.4], dir: [1, 0.25, 0.9], r: 3.6, a: (k) => { wall(k, C.str, 'z', 0.1, 4.2, 2.3, 0.2, 0.1, 7.05); wall(k, C.str, 'x', 0.1, 2.2, 4.2, 0.2, 0.1, 7.05, [[0.7, 1.6, 0.1, 2.25]]); } },
    c1: { at: [4.8, 1.8, 6], dir: [1, 0.25, 0.7], r: 2.2, a: (k) => { for (const z of [0.2, 6, D - 0.2]) for (const x of [0.2, W - 0.2]) k.box('#9BA5B3|.85', x - 0.2, 0.1, z - 0.2, x + 0.2, 3.1, z + 0.2); } },
    s1: { at: [5, 3.5, 9], eye: [4, 3.5, 8.4], dir: [1, 0.4, 0.7], r: 3, a: (k) => slab(k, C.str, 0.1, 0.1, W, D, 3.45, 3.6, [0.2, 0.2, 2.2, 4.1]) },
    d1: { at: [1.15, 1.3, 4.35], dir: [0.6, 0.15, 1], r: 1.7, a: (k) => { door(k, '#B23A2E|.5|.3', 0.75, 0.8, 4.2, 0.1, 2.1, 0, '#5A2A24|.5|.4'); k.box('steel', 0.95, 2.05, 4.24, 1.3, 2.12, 4.3); } },
    d2: { at: [2.5, 1.4, 12.1], dir: [0.4, 0.25, 1], r: 2.8, a: (k) => { for (let i = 0; i < 9; i++) k.box('#8FA1B3|.4|.6', 0.5, 1.5 + i * 0.16, 11.86, 4.5, 1.64 + i * 0.16, 11.92); k.box('steel', 0.42, 0.1, 11.82, 0.5, 2.95, 11.96); k.box('steel', 4.5, 0.1, 11.82, 4.58, 2.95, 11.96); } },
  };
  /** Uji api: asap memenuhi toko; asap naik lewat tangga bila FireRating dinding atau pintu tangga salah. */
  const run = (by, R) => {
    if (!R) return null;
    const salah = R.kriteria.find((c) => c.id === 'fr').salahRows, aman = !salah.includes('w4') && !salah.includes('d1');
    const group = new T.Group(), n = 90, rr = rng(11), geo = new T.SphereGeometry(1, 8, 6);
    const ps = Array.from({ length: n }, (_, i) => { const api = i < 22, m = new T.Mesh(geo, mat(api ? '#FF8A1F|1' : '#6A6F78|1|0|.35')); group.add(m); return { m, api, p: rr(), a: rr(), b: rr(), bocor: !aman && !api && i % 3 === 0 }; });
    return { group, dur: 4.2, view: V('run', '', [2.6, 2.4, 6], [1, 0.22, 0.75], 4.8), step(t) {
      for (const { m, api, p, a, b, bocor } of ps) {
        const f = (t * 5 + p) % 1;
        if (api) { m.position.set(0.8 + a * 1.2, 1.6 + f * 1.1, 8.3 + b * 0.7); m.scale.setScalar(Math.min(1, t * 6) * 0.2 * (1 - f)); continue; }
        const u = Math.min(1, t * 1.5) * (0.3 + 0.7 * p); // melebar di bawah pelat lantai 2
        if (bocor && t > 0.4) { const w = Math.min(1, (t - 0.4) * 2.2) * p; m.position.set(0.6 + a * 1.2, 2.6 + w * 3.8, 4 - b * 3 * Math.min(1, w * 3)); } else m.position.set(0.5 + a * 4 * u + (1 - u) * 0.8, Math.min(2.95, 1.8 + t * 6 * p + p * 0.3), 8.4 + (b - 0.55) * 6.6 * u);
        m.scale.setScalar(0.12 + 0.28 * u);
      }
    } };
  };
  return { base, items, run, r: 15, views: [V('p', 'Ruko', [2.5, 3.2, 6.5], [1, 0.42, 0.95], 6.4), V('d', 'Depan', [2.5, 3.4, 11], [0.35, 0.18, 1], 5), V('a', 'Samping', [2.5, 3.8, 6], [1, 0.1, 0.06], 5.4)] };
}

function ruangOperasi() {
  const D = 7, W = 8;
  const base = { ruang: kit((k) => {
    k.box('#A9C9C4|.35', 0, -0.1, 0, W, 0, D); wall(k, 'wallTile', 'x', 0, W, 0, 0.16, 0, 4.1); wall(k, 'wallTile', 'z', 0, D, 0, 0.16, 0, 4.1);
    k.box('#F7F8F8|.9', 0, 3, 0, W, 3.03, 0.9); k.box('#F7F8F8|.9', 0, 3, 0.9, 0.9, 3.03, D); // tepi plafon, tengahnya dibuka
    k.box('steel', 3.7, 0, 3.2, 4.3, 0.75, 3.8); k.box('#2E7F78|.8', 3.55, 0.78, 2.4, 4.45, 0.92, 4.7); k.box('#BFE3DE|.9', 3.6, 0.92, 3, 4.4, 1.15, 4.65); k.ball('skin', 4, 1.06, 2.72, 0.12, 0.13);
    for (const [x, z] of [[3, 3.4], [5, 3.2], [5, 4.2], [4, 5.4]]) person(k, x, z, () => 0.6);
    k.box('steel', 7.1, 0, 2.6, 7.7, 1.2, 3.2); k.box('#1C2530|.1|.6', 7.36, 1.25, 2.6, 7.42, 1.7, 3.2); k.box('white', 1.4, 0, 5.4, 2.3, 0.9, 6); k.box('#2E7F78|.6', 0.09, 0, 2.2, 0.13, 2.2, 3.8);
  }) };
  const items = {
    h1: { at: [2.6, 3.7, 3.4], dir: [0.9, 0.5, 1], r: 2.4, a: (k) => { duct(k, 'x', 0.1, 4.3, 3.4, 3.6, 0.6, 0.4); k.box('#DCE6F2|.3|.6', 3.7, 3.2, 3.1, 4.3, 3.4, 3.7); } },
    h2: { at: [4.9, 3.15, 3.9], eye: [4, 3, 3.5], dir: [0.8, -0.25, 1], r: 2, a: (k) => { k.box('steel', 3, 3, 2.5, 5, 3.18, 4.5); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.box('white', 3.05 + i * 0.49, 2.97, 2.55 + j * 0.49, 3.48 + i * 0.49, 3, 2.98 + j * 0.49); } },
    h3: { at: [0.25, 0.55, 6.1], eye: [0.4, 0.6, 6], dir: [1, 0.35, 0.5], r: 1.7, a: (k) => { for (const [x, z, ax] of [[0.09, 0.7, 'z'], [0.09, 6.1, 'z'], [0.8, 0.09, 'x'], [7.2, 0.09, 'x']]) for (let i = 0; i < 6; i++) { const y = 0.3 + i * 0.08; if (ax === 'z') k.box('steel', x, y, z - 0.3, x + 0.05, y + 0.05, z + 0.3); else k.box('steel', x - 0.3, y, z, x + 0.3, y + 0.05, z + 0.05); } } },
    h4: { at: [0.15, 3.95, 3.4], eye: [0.3, 3.6, 3.4], dir: [0.8, 0.45, 1], r: 1.5, a: (k) => { k.box('#C0392B|.5|.3', -0.12, 3.36, 3.06, 0.3, 3.84, 3.74); k.box('#F2B31B|.5', 0.05, 3.5, 3.74, 0.28, 3.7, 3.86); k.bar('steel', [0.16, 3.6, 3.86], [0.16, 3.8, 3.95], 0.03); } },
    h5: { at: [6.6, 2.2, 0.2], dir: [-0.3, 0.05, 1], r: 1.7, a: (k) => { pipe(k, C.cw, [6.6, 3.9, 0.14], [6.6, 1.15, 0.14], 0.03); pipe(k, C.cw, [0.2, 3.9, 0.3], [6.6, 3.9, 0.3], 0.03); for (const x of [4.95, 5.6, 6.25]) tube(k, C.cw, [x, 1.3, 0.14], [x, 1.15, 0.14], 0.02); tube(k, C.cw, [4.95, 1.3, 0.14], [6.6, 1.3, 0.14], 0.025); } },
    h6: { at: [5.6, 0.85, 0.5], dir: [0.35, 0.4, 1], r: 1.7, a: (k) => { k.box('steel', 4.6, 0.75, 0.08, 6.5, 1.05, 0.14); k.box('steel', 4.6, 0.6, 0.08, 6.5, 0.72, 0.65); k.box('steel', 4.6, 0.72, 0.6, 6.5, 0.86, 0.65); for (const x of [4.95, 5.6, 6.25]) { tube(k, 'steel', [x, 1.15, 0.12], [x, 1.15, 0.36], 0.018); tube(k, 'steel', [x, 1.15, 0.36], [x, 1.05, 0.36], 0.018); } } },
    h7: { at: [5.6, 2.95, 5.4], dir: [0.5, -0.15, 1], r: 1.2, a: (k) => { for (const [x, z] of [[5.6, 5.4], [2, 5.4], [5.6, 1.8], [2, 1.8]]) { sprinkler(k, x, 3, z); k.box('#F7F8F8|.9', x - 0.3, 3, z - 0.3, x + 0.3, 3.02, z + 0.3); } } },
    h8: { at: [7.2, 3.35, 5.4], eye: [6, 3.25, 5.4], dir: [0.5, 0.45, 1], r: 2, a: (k) => { pipe(k, C.fp, [0.1, 3.25, 5.4], [7.9, 3.25, 5.4], 0.035); pipe(k, C.fp, [0.1, 3.25, 1.8], [7.9, 3.25, 1.8], 0.035); pipe(k, C.fp, [7.4, 3.25, 1.8], [7.4, 3.25, 5.4], 0.045); } },
    h9: { at: [4.6, 2.35, 3], eye: [4, 2.3, 3.4], dir: [0.8, 0.1, 1], r: 1.5, a: (k) => { tube(k, 'white', [4, 2.97, 3.4], [4, 2.6, 3.4], 0.05); for (const [x, z] of [[3.5, 3.1], [4.5, 3.7]]) { k.bar('white', [4, 2.6, 3.4], [x, 2.35, z], 0.05); k.cyl('white', x, 2.2, z, 0.34, 0.12); k.cyl('#FFF3C4|.2', x, 2.185, z, 0.29, 0.02); } } },
    h10: { at: [7.5, 3.75, 3.5], eye: [7, 3.6, 3.5], dir: [0.7, 0.5, 1], r: 2, a: (k) => tray(k, 'z', 0.1, 6.9, 6.7, 3.65, 0.4) },
  };
  /** Udara bersih turun dari diffuser laminar ke meja operasi, lalu diisap grille di bawah dinding. */
  const run = (by) => {
    if (!(by.h1.ok && by.h2.ok && by.h3.ok)) return null;
    const group = new T.Group(), rr = rng(8), geo = new T.SphereGeometry(0.045, 8, 6), G = [[0.15, 0.5, 0.7], [0.15, 0.5, 6.1], [0.8, 0.5, 0.15], [7.2, 0.5, 0.15]], m0 = mat('#4FB3FF|.4'), m1 = mat('#F08A5B|.4');
    const ps = Array.from({ length: 140 }, () => { const m = new T.Mesh(geo, m0); group.add(m); return { m, x: 3.1 + rr() * 1.8, z: 2.6 + rr() * 1.8, p: rr(), g: G[Math.floor(rr() * 4)] }; });
    return { group, dur: 4.5, view: V('run', '', [4, 1.8, 3.4], [0.75, 0.42, 1], 3.8), step(t) {
      for (const o of ps) { const f = (t * 1.8 + o.p) % 1; if (f < 0.4) { o.m.position.set(o.x, 2.95 - f / 0.4 * 1.7, o.z); o.m.material = m0; } else { const u = (f - 0.4) / 0.6; o.m.position.set(o.x + (o.g[0] - o.x) * u, 1.25 + (o.g[1] - 1.25) * Math.sqrt(u), o.z + (o.g[2] - o.z) * u); o.m.material = u > 0.35 ? m1 : m0; } }
    } };
  };
  return { base, items, run, r: 9, sun: false, views: [V('p', 'Ruang operasi', [3.9, 1.9, 3.3], [0.85, 0.6, 1], 4), V('a', 'Atas', [4, 2, 3.5], [0.25, 1.6, 0.6], 4.4)] };
}

/* ===================================================================== review model */
/** Klinik satu lantai tanpa atap: 24 × 14 m, dipakai Modeller Level 3 dan Coordinator Level 4. */
function klinik(k, o = {}) {
  const r = rng(6), h = 3, P = PLESTER;
  site(k, 24, 14, 1, 12, 15); k.box('tile', -0.1, -0.1, -0.1, 24.1, 0, 14.1); k.box('#C9D9D6|.5', 0, 0, 6.1, 24, 0.01, 8.3);
  if (!o.utara) wall(k, P, 'x', 0, 24, 0, 0.15, 0, h, [[2, 4, 1, 2.3], [10, 14, 1, 2.3], [19, 21, 1, 2.3]]);
  wall(k, P, 'x', 0, 24, 14, 0.15, 0, h, [[2, 4.4, 1, 2.3], [7, 9, 1, 2.4], [10, 12, 0, 2.4], [13, 15, 1, 2.4], [18, 22, 1, 2.3]]);
  for (const [a, b] of [[2, 4.4], [7, 9], [13, 15], [18, 22]]) k.box('glass', a, 1, 13.98, b, a === 7 || a === 13 ? 2.4 : 2.3, 14.02);
  if (!o.barat) wall(k, P, 'z', 0, 14, 0, 0.15, 0, h, [[6.6, 7.8, 0, 2.15]]);
  if (!o.timur) wall(k, P, 'z', 0, 14, 24, 0.15, 0, h);
  wall(k, P, 'x', 0, 24, 6, 0.12, 0, h, [...(o.pintu || []), [19.5, 20.4, 0, 2.15]].concat(o.pintuAda ? o.pintuAda.map((x) => [x, x + 0.9, 0, 2.15]) : []));
  wall(k, P, 'x', 0, 24, 8.4, 0.12, 0, h, [[2.5, 3.4, 0, 2.15], [7, 15, 0, 2.6], [19.5, 20.4, 0, 2.15]]);
  for (const [x, a, b] of [[8, 0, 6], [6, 8.4, 14], [16, 8.4, 14], ...(o.partisi ? [] : [[16, 0, 6]])]) wall(k, P, 'z', a + 0.06, b - 0.06, x, 0.12, 0, h);
  for (const x of [1.2, 9.4, 17.4]) { k.box('white', x, 0.45, 1, x + 0.8, 0.75, 2.9); k.box('#8FC1CF|1', x, 0.75, 1, x + 0.8, 0.82, 2.4); k.box('steel', x, 0, 1.1, x + 0.8, 0.45, 2.8); k.box('wood', x + 3, 0, 1.4, x + 4.4, 0.74, 2.1); person(k, x + 3.7, 0.9, r); }
  for (let x = 7.2; x < 9.4; x += 0.8) for (const z of [9.6, 10.8]) { k.box('#3F7FB5|.8', x, 0.4, z, x + 0.6, 0.48, z + 0.55); k.box('#3F7FB5|.8', x, 0.48, z, x + 0.6, 0.95, z + 0.08); }
  person(k, 13.4, 12, r); person(k, 9, 7.3, r); person(k, 20, 7.2, r); k.box('#E9E2D2|.8', 13, 0, 9.4, 15, 1.1, 10);
  for (let i = 0; i < 4; i++) k.box('wood', 17.2 + i * 1.6, 0, 9.4, 18.2 + i * 1.6, 1.9, 9.8);
}
const KLINIK_VIEW = [V('p', 'Klinik', [12, 0.8, 7.4], [0.45, 0.85, 1], 9.4), V('u', 'Sisi utara', [12, 0.8, 7], [-0.5, 0.8, -1], 9.4), V('a', 'Atas', [12, 0, 7], [0, 1.6, 0.35], 9.4)];

function klinikArsitek() {
  const base = { bangunan: kit((k) => klinik(k, { utara: 1, timur: 1, partisi: 1, pintu: [[3.55, 4.45, 0, 2.15], [11.55, 12.45, 0, 2.15]] })) };
  const items = {
    r1: { at: [4.9, 2.2, 0], dir: [-0.4, 0.45, -1], r: 3.2, tag: 'ARS_DND_Bata150', a: (k) => wall(k, '#E9D9BD|.9', 'x', 0, 24, 0, 0.16, 0, 3, [[2, 4, 1, 2.3], [10, 14, 1, 2.3], [19, 21, 1, 2.3]]) },
    r2: { at: [24, 1.8, 3], eye: [24, 1.4, 4], dir: [1, 0.5, 0.7], r: 3.6, tag: 'Generic - 200mm', tagFix: 'IfcWall', a: () => {}, b: (k) => wall(k, '#B98AC9|.7', 'z', 0, 14, 24, 0.2, 0, 3), fix: (k) => wall(k, '#E9D9BD|.9', 'z', 0, 14, 24, 0.15, 0, 3) },
    r3: { at: [4, 2.4, 6], eye: [4, 2.2, 6], dir: [1, 0.35, 0.3], r: 2.9, tag: 'Level Lt2 · offset −4,00', tagFix: 'Level Lt1 · offset 0,00', a: (k) => { door(k, DAUN, 3.6, 0.8, 6, 0, 2.1, 0); k.box('#3D8BFF|1|0|.3', 2.4, 0.01, 6.1, 5.6, 0.03, 7.4); }, b: (k) => { k.box('#F2B31B|1|0|.35', 2.4, 3.98, 5.2, 5.6, 4.02, 6.8); for (let y = 0.2; y < 4; y += 0.4) k.box('#F2B31B|.6', 3.98, y, 6.14, 4.02, y + 0.22, 6.18); }, gone: true, move: [0, -0.01, 0] },
    r4: { at: [12, 2.75, 8.4], eye: [11, 2.6, 8.4], dir: [0.4, 0.6, 1], r: 3, tag: 'W-104 + W-104b', tagFix: 'W-104', a: (k) => k.box('#E9D9BD|.9', 7, 2.6, 8.33, 15, 3.02, 8.47), b: (k) => k.box('#E8762A|.8|0|.6', 6.98, 2.58, 8.3, 15.02, 3.04, 8.5), move: [0, 2.2, 0], gone: true },
    r5: { at: [3, 1, 11], dir: [0.3, 1, 0.8], r: 3.4, tag: 'Room · tanpa nomor', tagFix: 'Gudang · R-105', a: (k) => { k.box(RUANG, 0.1, 0.02, 8.5, 5.9, 2.8, 13.9); } },
    r6: { at: [12, 1.4, 6.1], dir: [0.3, 0.45, 1], r: 2.1, tag: 'FireRating: kosong', tagFix: 'FireRating: 60', b: (k) => door(k, DAUN, 11.6, 0.8, 6, 0, 2.1, 0), fix: (k) => door(k, '#B23A2E|.5|.3', 11.6, 0.8, 6, 0, 2.1, 0, '#5A2A24|.5|.4') },
    r7: { at: [12, 0.1, 4], dir: [0.3, 1.6, 0.7], r: 3, tag: 'ARS_LNT_Keramik', a: (k) => { k.box('#DCE6E4|.3', 8.1, 0, 0.1, 15.9, 0.012, 5.9); for (let x = 8.7; x < 15.9; x += 0.6) k.box('#9FB0AE|.6', x, 0.012, 0.1, x + 0.015, 0.014, 5.9); for (let z = 0.7; z < 5.9; z += 0.6) k.box('#9FB0AE|.6', 8.1, 0.012, z, 15.9, 0.014, z + 0.015); } },
    r8: { at: [20, 1.7, 0], dir: [-0.3, 0.3, -1], r: 2, tag: 'Tipe: Window 1', tagFix: 'ARS_JDL_Nako60', a: (k) => { k.box('glass', 19, 1, -0.02, 21, 2.3, 0.02); for (const x of [19, 19.97, 20.94]) k.box('frame', x, 1, -0.07, x + 0.06, 2.3, 0.07); k.box('frame', 19, 0.95, -0.1, 21, 1, 0.1); k.box('frame', 19, 2.3, -0.07, 21, 2.35, 0.07); } },
    r9: { at: [16, 2.6, 3], eye: [16, 2.3, 3.2], dir: [1, -0.05, -0.25], r: 2, tag: 'Celah 30 cm', tagFix: 'Menerus ke pelat', a: (k) => { wall(k, PLESTER, 'z', 0.06, 5.94, 16, 0.12, 0, 2.7); k.box('#C4CAD2|.9', 14.6, 3, 1.4, 17.4, 3.15, 5.4); }, b: () => {}, fix: (k) => wall(k, '#F3D59B|.9', 'z', 0.06, 5.94, 16, 0.12, 2.7, 3) },
    r10: { at: [10, 2.2, 12], dir: [0.5, 0.5, 1], r: 2.4, tag: 'Kolom arsitektur', a: (k) => { k.cyl('#E9D9BD|.7', 10, 0, 12, 0.22, 3); k.cyl('#D9BE94|.7', 10, 0, 12, 0.32, 0.25); k.cyl('#D9BE94|.7', 10, 2.8, 12, 0.32, 0.2); } },
  };
  return { base, items, r: 19, views: KLINIK_VIEW };
}

const KANTOR = { W: 32, D: 18, H: 4, c: 0.6, cols: grid([0.4, 8, 16, 24, 31.6], [0.4, 9, 17.6]), rooms: [[0, 0, 12, 18], [12, 0, 8, 6], [12, 6, 8, 12], [20, 0, 12, 7], [20, 7, 12, 11]] };
function kantorMep() {
  const r = rng(2), base = { lantai: kit((k) => {
    k.box('carpet', 0, -0.15, 0, 32, 0, 18); for (const [x, z] of KANTOR.cols) k.box(C.str, x - 0.3, 0, z - 0.3, x + 0.3, 3.85, z + 0.3);
    const w = (ax, a, b, q, holes) => wall(k, PLESTER, ax, a, b, q, 0.15, 0, 2.6, holes);
    w('z', 0, 18, 12, [[7, 8, 0, 2.1], [15, 16, 0, 2.1]]); w('z', 0, 18, 20, [[3, 4, 0, 2.1], [15, 16, 0, 2.1]]); w('x', 12, 20, 6, []); w('x', 20, 32, 7, [[25, 26.6, 0, 2.2]]);
    k.box('tile', 12.1, 0, 0.1, 19.9, 0.01, 5.9); for (let i = 0; i < 3; i++) { k.box('white', 13.4 + i * 1.3, 0, 0.1, 13.44 + i * 1.3, 2, 1.7); k.box('porcelain', 13.8 + i * 1.3, 0, 0.3, 14.2 + i * 1.3, 0.42, 0.9); }
    k.box(C.str, 13, 0, 7, 19, 3.85, 7.2); k.box('steel', 13.5, 0, 7.2, 15, 2.2, 7.24); k.box('steel', 16.5, 0, 7.2, 18, 2.2, 7.24);
    for (const [x0, z0, n, m] of [[1.6, 2.6, 4, 5], [22, 9, 3, 2]]) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = x0 + i * 2.5, z = z0 + j * 3; k.box('wood', x, 0.72, z, x + 1.4, 0.76, z + 0.7); k.box('grey', x + 0.05, 0, z + 0.05, x + 0.1, 0.72, z + 0.65); k.box('grey', x + 1.3, 0, z + 0.05, x + 1.35, 0.72, z + 0.65); k.box('dark', x + 0.45, 0.8, z + 0.2, x + 0.95, 1.15, z + 0.23); k.box('#3F5F8F|1', x + 0.45, 0.42, z + 0.85, x + 0.95, 0.5, z + 1.3); }
    for (const [x, z] of [[5, 8.4], [10.6, 12], [23.4, 13.4], [16, 13]]) person(k, x, z, r);
    k.box('glass', -0.05, 0.9, 0.2, 0, 2.6, 17.8); k.box('glass', 0.2, 0.9, -0.05, 31.8, 2.6, 0); // fasad
  }) };
  const Y = 3.2, items = {
    m1: { at: [6, 3.6, 3], dir: [0.5, 0.5, 1], r: 3.4, tag: 'SA-Lt3 · tersambung', a: (k) => { duct(k, 'x', 1.5, 21, 3, Y, 0.7, 0.4); for (const x of [3, 6.5, 10]) { k.box(C.mek, x - 0.1, 2.75, 2.9, x + 0.1, 3, 3.1); diffuser(k, x, 2.75, 3); } } },
    m2: { at: [6, 3.3, 12], dir: [0.4, 0.5, 1], r: 3, tag: 'Generic Model', tagFix: 'IfcPipeSegment', a: (k) => { for (const x of [2, 5, 8, 11]) sprinkler(k, x, 2.95, 12); }, b: (k) => pipe(k, '#B98AC9|.7', [1, Y, 12], [12, Y, 12], 0.05), fix: (k) => pipe(k, C.fp, [1, Y, 12], [12, Y, 12], 0.05) },
    m3: { at: [16, 4.5, 9], eye: [16, 3.6, 9], dir: [0.8, 0.35, 1], r: 3.4, tag: 'Lt3 · offset +4,20', tagFix: 'Lt4 · offset +0,20', a: (k) => { k.box('#C4CAD2|.9|0|.6', 13, 3.85, 7.4, 19, 4, 11); tray(k, 'z', 7.4, 11, 16, 4.25, 0.4); }, b: (k) => { for (let y = 0.1; y < 4.1; y += 0.4) k.box('#F2B31B|.6', 16.3, y, 11, 16.35, y + 0.22, 11.05); k.box('#F2B31B|1|0|.35', 15, 0.02, 10, 17.6, 0.04, 12); }, move: [0, 0.01, 0], gone: true },
    m4: { at: [26, 2.2, 3], dir: [0.5, 0.6, 1], r: 3, tag: 'AHU-02 × 2', tagFix: 'AHU-02', a: (k) => ahu(k, 26, 3), b: (k) => { k.box('#E8762A|.8|0|.5', 24.45, 0.03, 2.15, 27.55, 1.98, 3.85); }, move: [0, 2.6, 0], gone: true },
    m5: { at: [14, 2.6, 2], dir: [0.6, 0.45, 1], r: 2.4, tag: 'System: kosong', tagFix: 'System: CW-01', b: (k) => pipe(k, '#9BA1A8|.6', [14, 0, 2.2], [14, 3.85, 2.2], 0.09), fix: (k) => pipe(k, C.cw, [14, 0, 2.2], [14, 3.85, 2.2], 0.09) },
    m6: { at: [26, 3.4, 12], dir: [0.5, 0.45, 1], r: 2.4, tag: 'MEP_FCU_1200 · CHW', a: (k) => { k.box('#C9D3DE|.4|.4', 25.3, 3, 11.6, 26.7, 3.35, 12.4); k.box(C.mek, 25.4, 3.02, 12.4, 26.6, 3.3, 12.9); diffuser(k, 26, 2.98, 13.2, 0.8); for (const z of [11.75, 11.95]) pipe(k, C.cw, [26.7, 3.2, z], [31, 3.2, z], 0.04); } },
    m7: { at: [24, 3.5, 15], eye: [24, 3.1, 15.6], dir: [1, 0.35, 0.5], r: 2, tag: 'Celah 300 mm', tagFix: 'Tersambung', a: (k) => { duct(k, 'z', 10.5, 15.25, 24, Y, 0.35, 0.3); k.box('#DCE6F2|.3|.6', 23.75, 2.95, 15.55, 24.25, 3.35, 16.05); diffuser(k, 24, 2.93, 15.8); }, b: () => {}, fix: (k) => k.box('#F3D59B|.5|.2', 23.8, 3.03, 15.25, 24.2, 3.37, 15.56) },
    m8: { at: [4, 3, 15], dir: [0.6, -0.12, 1], r: 1.4, tag: 'Family1', tagFix: 'MEP_LMP_Downlight12W', a: (k) => { k.box('#F7F8F8|.9', 3, 2.95, 14, 5, 2.98, 16); k.cyl('white', 4, 2.93, 15, 0.13, 0.03); k.cyl('#FFF1B8|.2', 4, 2.92, 15, 0.1, 0.02); k.cyl('grey', 4, 2.98, 15, 0.1, 0.14); } },
    m9: { at: [16, 3, 4], eye: [16.2, 2.9, 4], dir: [0.25, 0.95, 1], r: 2.4, tag: 'Kemiringan 0%', tagFix: 'Kemiringan ≥ 1%', b: (k) => pipe(k, C.plb, [13.2, 2.95, 4], [19.4, 2.95, 4], 0.06), fix: (k) => pipe(k, C.plb, [13.2, 3.1, 4], [19.4, 2.8, 4], 0.06), a: (k) => { k.box('#F4D35E|.6', 13.2, 3.18, 3.98, 19.4, 3.19, 4.02); } },
    m10: { at: [18, 2.1, 14], dir: [0.6, 0.45, 1], r: 2, tag: 'LP-3 · Lt3', a: (k) => { k.box('#D7DCE2|.4|.4', 17.6, 0.1, 13.8, 18.4, 1.9, 14.1); k.box('#AEB6BF|.4|.5', 17.66, 0.2, 14.1, 18.34, 1.8, 14.12); k.box(C.ele, 17.9, 1.35, 14.12, 18.1, 1.55, 14.13); k.box('dark', 18.26, 0.9, 14.12, 18.3, 1.1, 14.16); } },
  };
  return { base, items, r: 24, views: [V('p', 'Lantai 3', [16, 1.4, 9.4], [0.45, 0.85, 1], 12), V('a', 'Atas', [16, 0, 9], [0, 1.6, 0.35], 12)] };
}
function ahu(k, x, z, y = 0) { k.box('#C9D3DE|.4|.4', x - 1.5, y + 0.1, z - 0.8, x + 1.5, y + 1.9, z + 0.8); for (let i = 0; i < 3; i++) { k.box('#AEBBC9|.4|.5', x - 1.4 + i, y + 0.25, z + 0.8, x - 0.55 + i, y + 1.75, z + 0.83); k.box('dark', x - 0.65 + i, y + 0.95, z + 0.83, x - 0.61 + i, y + 1.1, z + 0.87); } k.box('dark', x - 1.5, y, z - 0.8, x + 1.5, y + 0.1, z + 0.8); }

function klinikFederasi() {
  const base = { bangunan: kit((k) => { klinik(k, { barat: 1, pintuAda: [3.6, 11.6] }); door(k, DAUN, 3.65, 0.8, 6, 0); door(k, DAUN, 11.65, 0.8, 6, 0); }) };
  const mep = (k) => { duct(k, 'x', 1, 23, 7.2, 2.7, 0.6, 0.35); for (const x of [4, 12, 20]) { duct(k, 'z', 3, 6.9, x, 2.7, 0.35, 0.25); diffuser(k, x, 2.5, 3); } pipe(k, C.cw, [1, 2.8, 8], [23, 2.8, 8], 0.05); pipe(k, C.fp, [1, 2.9, 6.5], [23, 2.9, 6.5], 0.05); };
  const items = {
    r1: { at: [16, 3.1, 6], eye: [16, 2, 6], dir: [0.7, 0.75, 1], r: 2.4, tag: 'Grid C bergeser 300 mm', tagFix: 'Grid C sama', a: (k) => { k.box(C.ars, 15.75, 0, 5.75, 16.25, 3.05, 6.25); k.box('#F2B31B|.6', 15.99, 0.02, 4, 16.01, 0.03, 9); }, b: (k) => { k.box('#5D7FB8|.7|0|.75', 16.08, 0, 5.78, 16.52, 3.4, 6.22); k.box('#3D8BFF|.6', 16.29, 0.02, 4, 16.31, 0.04, 9); }, move: [-0.3, 0, 0] },
    r2: { at: [2, 3.9, 2], eye: [2, 3.6, 2.6], dir: [0.9, 0.3, 1], r: 2.4, tag: 'FFL +4,00 · SSL +3,95', a: (k) => { k.box(C.str, 0.4, 3.75, 0.4, 3.6, 3.95, 3.6); k.box('#DDC79F|.5', 0.4, 3.95, 0.4, 2.6, 4, 3.6); for (const [x, z] of [[0.6, 0.6], [3.4, 0.6], [0.6, 3.4], [3.4, 3.4]]) k.box(C.str, x - 0.12, 0, z - 0.12, x + 0.12, 3.75, z + 0.12); } },
    r3: { at: [22, 3.2, 12], eye: [19, 1.5, 7.2], dir: [0.5, 0.9, 1], r: 11, tag: 'Model MEP +12 m', tagFix: 'KLN-SP01', a: (k) => { k.cyl('#F2B31B|.5', 0, 0, 14.8, 0.35, 0.06); k.cyl('red', 0, 0.06, 14.8, 0.06, 1.6); }, b: (k) => { const n = new Kit(); mep(n); for (const [m, p] of n.parts) { const t = k.part(m), s = t.pos.length / 3; p.pos.forEach((v, i) => t.pos.push(i % 3 ? v : v + 12)); t.nor.push(...p.nor); t.uv.push(...p.uv); t.idx.push(...p.idx.map((i) => i + s)); } }, move: [-12, 0, 0] },
    r4: { at: [0, 1.6, 7.2], eye: [0.2, 1.3, 7.2], dir: [-1, 0.45, 0.6], r: 2.4, tag: 'FireRating: kosong', tagFix: 'FireRating: 60', a: (k) => { wall(k, PLESTER, 'z', 0, 14, 0, 0.15, 0, 3, [[6.6, 7.8, 0, 2.15]]); k.box('green', -0.1, 2.3, 6.9, -0.08, 2.5, 7.5); }, b: (k) => { k.box(DAUN, -0.03, 0, 6.65, 0.03, 2.1, 7.18); k.box(DAUN, -0.03, 0, 7.22, 0.03, 2.1, 7.75); }, fix: (k) => { k.box('#B23A2E|.5|.3', -0.03, 0, 6.65, 0.03, 2.1, 7.18); k.box('#B23A2E|.5|.3', -0.03, 0, 7.22, 0.03, 2.1, 7.75); k.box('steel', -0.08, 1, 6.7, -0.04, 1.05, 7.7); } },
    r5: { at: [12, 4, 3], eye: [12, 3.7, 3.6], dir: [0.5, 0.45, 1], r: 3, tag: 'Pelat ARS + STR', tagFix: 'Pelat STR', a: (k) => k.box(C.str, 9.4, 3.75, 0.8, 14.6, 3.95, 5.2), b: (k) => k.box('#E8762A|.8|0|.6', 9.36, 3.73, 0.76, 14.64, 3.97, 5.24), move: [0, 1.6, 0], gone: true },
    r6: { at: [20, 4, 4], eye: [20, 3.7, 4], dir: [0.4, 0.9, 1], r: 2.4, tag: 'Bukaan STR = ARS', a: (k) => { slab(k, C.str, 18, 2.2, 22, 5.6, 3.75, 3.95, [19.4, 3.4, 20.6, 4.6]); for (const [a, b, c, d] of [[19.36, 3.36, 20.64, 3.4], [19.36, 4.6, 20.64, 4.64], [19.36, 3.4, 19.4, 4.6], [20.6, 3.4, 20.64, 4.6]]) k.box('#D9BE94|.7', a, 3.72, b, c, 4.02, d); } },
    r7: { at: [4, 5.4, 10], eye: [4, 4, 10], dir: [0.6, 0.35, 1], r: 4.6, tag: 'Satu dinding 8 m', tagFix: 'Dua dinding, per lantai', b: (k) => k.box(C.ars, 2.4, 0, 9.92, 5.6, 8, 10.08), fix: (k) => { k.box(C.ars, 2.4, 0, 9.92, 5.6, 3.9, 10.08); k.box(C.str, 2.2, 3.93, 9.6, 5.8, 4.07, 10.4); k.box(C.ars, 2.4, 4.1, 9.92, 5.6, 8, 10.08); } },
    r8: { at: [20, 1.2, 11], dir: [0.3, 1, 0.8], r: 3.6, tag: 'Farmasi · R-999', tagFix: 'Farmasi · R-107', a: (k) => k.box(RUANG, 16.1, 0.02, 8.5, 23.9, 2.8, 13.9) },
    r9: { at: [8, 3.3, 6], eye: [8, 3.2, 5], dir: [0.8, 0.35, 0.9], r: 2.8, tag: 'Generic Model', tagFix: 'IfcBeam', a: (k) => { k.box(C.str, 7.8, 0, 7.9, 8.2, 3.05, 8.3); k.box(C.str, 7.8, 0, 2.4, 8.2, 3.05, 2.8); }, b: (k) => k.box('#B98AC9|.7', 7.85, 3.05, 2.4, 8.15, 3.55, 8.3), fix: (k) => k.box(C.str, 7.85, 3.05, 2.4, 8.15, 3.55, 8.3) },
    r10: { at: [11, 2.7, 11], dir: [0.5, 0.25, 1], r: 1.8, tag: 'IfcFireSuppressionTerminal', a: (k) => { pipe(k, C.fp, [9, 2.95, 11], [13, 2.95, 11], 0.03); sprinkler(k, 11, 2.68, 11); } },
  };
  return { base, items, r: 21, views: [V('p', 'Federasi', [14, 1.5, 7.4], [0.45, 0.8, 1], 11), ...KLINIK_VIEW.slice(1)] };
}

/* ===================================================================== koordinasi clash */
/** Balok beton sepanjang x di z; lubang: daftar [x, y, r] dengan sleeve. */
function balok(k, x0, x1, z, y0, y1, b, lubang = []) {
  wall(k, C.str, 'x', x0, x1, z, b, y0, y1, lubang.map(([x, y, r]) => [x - r, x + r, y - r, y + r]));
  for (const [x, y, r] of lubang) for (const [a, c, d, e] of [[-1, -1, 1, -0.8], [-1, 0.8, 1, 1], [-1, -0.8, -0.8, 0.8], [0.8, -0.8, 1, 0.8]]) k.box(SLEEVE, x + a * r, y + c * r, z - b / 2 - 0.03, x + d * r, y + e * r, z + b / 2 + 0.03);
}
const LUAR = ['tapak', 'selubung'], DALAM = ['tapak', 'rangka', 'items'];
const clashViews = (at, dir, r, more = []) => [V('p', 'Bangunan', at, dir, r, { show: [...LUAR, 'items'] }), V('x', 'Tembus pandang', at, dir, r, { show: DALAM }), ...more];

function rumahClash() {
  const B = { W: 10, D: 12, H: 3.2, n: 2, c: 0.3, cols: grid([0.15, 6, 9.85], [0.15, 5, 9, 11.85]), rooms: [[0, 0, 6, 5], [6, 0, 4, 5], [0, 5, 4, 4], [4, 5, 6, 4], [0, 9, 5, 3], [5, 9, 5, 3]] };
  const base = {
    tapak: kit((k) => { site(k, 10, 12, -1, 21); k.box('paver', 1.8, 0, -3.8, 4.2, 0.08, 0); }),
    rangka: kit((k) => { slab(k, 'concrete', 0, 0, 10, 12, -0.1, 0); slab(k, '#D5D9DE|.9', 0, 0, 10, 12, 3.05, 3.2, [0.9, 5.2, 2.9, 7.6]); for (const [x, z] of B.cols) k.box(C.str, x - 0.15, 0, z - 0.15, x + 0.15, 6.25, z + 0.15); for (const [x, y, w, h] of B.rooms) for (const a of [0, 3.2]) { if (x > 0) k.box(GHOST, x - 0.05, a, y, x + 0.05, a + 3.05, y + h); if (y > 0) k.box(GHOST, x, a, y - 0.05, x + w, a + 3.05, y + 0.05); } }),
    selubung: kit((k) => {
      const q = q4(0, 0, 10, 9), w = '#F3EFE6|.9', o = { wwr: 0.2, fh: 3.2, frame: '#23344F|.5|.3' };
      k.box(w, 0, 0, 0, 10, 6.4, 9); k.box(w, 0, 0, 9, 10, 6.25, 12); k.box('#A9A294|1', -0.03, 0, -0.03, 10.03, 0.5, 9.03); gable(k, q, 6.4, 2.5, 0.5, ATAP, w);
      windows(k, q, 'U', { ...o, mod: 3.3, y: 3.2, floors: 1, wwr: 0.24 }); windows(k, q4(6, 0, 10, 9), 'U', { ...o, mod: 4, y: 0, floors: 1, wwr: 0.3 }); for (const s of ['B', 'T']) windows(k, q4(0, 0, 10, 12), s, { ...o, mod: 4, y: 0, floors: 2, wwr: 0.13 });
      k.box(KAYU, 2.4, 0.1, -0.08, 3.5, 2.3, 0); k.box('glass', 3.6, 0.1, -0.05, 4, 2.3, 0); // teras depan
      k.box('concrete', 0, 0, -2, 6, 0.12, 0); for (const x of [0.2, 3, 5.8]) { k.box('#A9A294|1', x - 0.2, 0.12, -1.9, x + 0.2, 0.9, -1.5); k.box(KAYU, x - 0.1, 0.9, -1.8, x + 0.1, 2.75, -1.6); }
      k.hex(ATAP, [[-0.3, 2.75, -2.3], [6.3, 2.75, -2.3], [6.3, 3.5, 0], [-0.3, 3.5, 0], [-0.3, 2.9, -2.3], [6.3, 2.9, -2.3], [6.3, 3.65, 0], [-0.3, 3.65, 0]]);
    }),
  };
  const local = (x, z, o) => (k) => bay(k, B, 1, x, z, 3.6, o);
  const items = {
    k1: { at: [3, 2.85, 2.5], dir: [0.7, -0.12, -0.9], r: 1.5, tag: 'Tanpa sleeve', tagFix: 'Pipa di bawah balok', local: local(3, 2.5), a: (k) => balok(k, 0.2, 6, 2.5, 2.6, 3.05, 0.25), b: (k) => pipe(k, C.plb, [3, 2.82, 0.4], [3, 2.82, 4.6], 0.055), move: [0, -0.32, 0] },
    k2: { at: [6, 1.6, 5], dir: [-0.8, 0.3, -1], r: 1.3, tag: 'Tumpang 10 mm', local: local(6, 5), a: (k) => { wall(k, BATA, 'x', 3.4, 5.86, 5, 0.12, 0, 2.4); k.box(C.str, 5.849, 0, 4.849, 6.151, 3.05, 5.151); k.box('#FF4B4B|.6', 5.84, 0, 4.93, 5.862, 2.42, 5.07); } },
    k3: { at: [2, 1.2, 9], dir: [0.7, 0.25, 1], r: 1.1, tag: 'Ada bukaan', local: local(2, 9), a: (k) => { wall(k, BATA, 'x', 0.3, 4.6, 9, 0.12, 0, 2.6, [[1.93, 2.07, 1.13, 1.27]]); for (const [a, b, c, d] of [[1.91, 1.11, 2.09, 1.13], [1.91, 1.27, 2.09, 1.29], [1.91, 1.13, 1.93, 1.27], [2.07, 1.13, 2.09, 1.27]]) k.box(SLEEVE, a, b, 8.91, c, d, 9.09); pipe(k, C.cw, [2, 1.2, 7.8], [2, 1.2, 10.4], 0.03); } },
    k4: { at: [3.2, 2.7, 2.7], dir: [-0.9, -0.12, 0.8], r: 1.5, tag: 'Tes: Struktur vs Plumbing', local: local(3.2, 2.7), dup: 'k1' },
    k5: { at: [2, 2.5, 7.7], eye: [2, 1.8, 7.5], dir: [1, 0.05, 0.55], r: 2.1, tag: 'Ruang bebas 1,7 m', tagFix: 'Ruang bebas ≥ 2,0 m', local: local(2, 7, { lubang: [0.9, 5.2, 2.9, 7.6], tanpaKolom: true }), a: (k) => { stair(k, 'concrete', 1.1, 2.7, 8.7, 5.3, 0, 3.2); person(k, 1.9, 7.62, () => 0.55, 0.9); k.box('#FFC24A|.5', 2.72, 0.95, 7.68, 2.74, 2.6, 7.7); }, b: (k) => k.box(C.str, 0.2, 2.6, 7.58, 3.6, 3.05, 7.83), move: [0, 0, 1.05] },
    k6: { at: [8, 7.4, 10], eye: [8, 6.9, 10.4], dir: [0.7, 0.5, 1], r: 2.4, tag: 'Placeholder MEP', show: ['tapak', 'selubung'], a: (k) => { k.box(C.str, 0, 6.25, 9.02, 10, 6.4, 12); k.box('#F2B31B|.8|0|.5', 7.3, 6.3, 9.7, 8.7, 7.6, 11.1); for (const [x, z] of [[7.3, 9.7], [8.7, 9.7], [7.3, 11.1], [8.7, 11.1]]) k.box('#8A6410|.6', x - 0.02, 6.4, z - 0.02, x + 0.02, 7.6, z + 0.02); } },
    k7: { at: [7, 2.6, 7], dir: [0.5, -0.9, -0.7], r: 1, tag: 'Lampu tertanam', local: local(7, 7, { tanpaKolom: true }), a: (k) => { slab(k, '#F7F8F8|.9|0|0|.3', 5, 5.4, 9, 8.6, 2.6, 2.612, [6.9, 6.9, 7.1, 7.1]); k.cyl('white', 7, 2.588, 7, 0.14, 0.024); k.cyl('#FFF1B8|.2', 7, 2.58, 7, 0.1, 0.012); k.cyl('grey', 7, 2.61, 7, 0.1, 0.13); } },
  };
  return { base, items, r: 17, month: 'jun', views: clashViews([5, 3.6, 5.4], [-0.75, 0.38, -1], 8.2) };
}

function rukoClash() {
  const B = { W: 12, D: 20, H: 3.6, n: 3, c: 0.4, cols: grid([0.2, 6, 11.8], [0.2, 9, 14, 19.8]).filter(([x, z]) => !(x === 6 && z === 9)), rooms: [[0, 0, 12, 9], [0, 9, 4, 5], [4, 9, 8, 5], [0, 14, 6, 6], [6, 14, 6, 6]] };
  const base = {
    tapak: kit((k) => site(k, 12, 20, -1, 33)), rangka: kit((k) => frame(k, { ...B, cols: B.cols.filter(([x, z]) => !(x > 11 && z === 9)) })),
    selubung: kit((k) => {
      const q = q4(-0.1, -0.1, 12.1, 20.1), T1 = 0.15;
      for (let u = 0; u < 3; u++) { const x = u * 4 + 0.15; k.box('#8FA1B3|.4|.6', x, 0.05, -0.05, x + 3.7, 2.7, 0.02); for (let i = 1; i < 16; i++) k.box('#74879B|.4|.6', x, i * 0.17, -0.065, x + 3.7, i * 0.17 + 0.03, -0.05); k.box(['#C8553D|.7', '#2C6FB5|.7', '#3E8E6E|.7'][u], x, 2.85, -0.35, x + 3.7, 3.5, -0.1); }
      k.box('#EFE9DC|.9', -T1, 3.45, -0.12, 12 + T1, 10.8, 20.1); k.box('#EFE9DC|.9', -T1, 0, 0.1, 12 + T1, 3.45, 20.1); flatRoof(k, q, 10.8, 'concrete', '#EFE9DC|.9', 0.8);
      windows(k, q, 'U', { wwr: 0.32, mod: 2, y: 3.6, fh: 3.6, floors: 2 }); windows(k, q, 'S', { wwr: 0.2, mod: 3, y: 0, fh: 3.6, floors: 3 }); k.box('#D8553D|.7', -1.4, 2.75, -1.5, 13.4, 2.85, -0.1);
    }),
  };
  const local = (lt, x, z, o) => (k) => bay(k, B, lt, x, z, 4.4, o);
  const items = {
    k1: { at: [6, 3.1, 5], dir: [0.75, -0.12, -1], r: 1.8, tag: 'Duct memotong balok', tagFix: 'Duct di bawah balok', local: local(1, 6, 5), a: (k) => balok(k, 1.7, 10.3, 5, 2.75, 3.45, 0.4), b: (k) => duct(k, 'z', 1, 9.2, 6, 3.08, 0.4, 0.25), move: [0, -0.52, 0] },
    k2: { at: [3, 3, 16], dir: [0.7, -0.15, 1], r: 1.2, tag: 'Air kotor × air bersih', tagFix: 'Air bersih mengalah', local: local(1, 3, 16), a: (k) => pipe(k, C.plb, [3, 3, 13.5], [3, 2.9, 19], 0.055), b: (k) => pipe(k, C.cw, [0.6, 2.97, 16], [5.8, 2.97, 16], 0.025), move: [0, 0.16, 0] },
    k3: { at: [9, 3.1, 3.2], dir: [0.8, -0.12, 1], r: 1.5, tag: 'Tray × duct', tagFix: 'Tray di bawah duct', local: local(1, 9, 4), a: (k) => duct(k, 'x', 6.8, 11.6, 3.2, 3.08, 0.4, 0.25), b: (k) => tray(k, 'z', 0.6, 4.5, 9, 3.05), move: [0, -0.3, 0] },
    k4: { at: [2, 1.6, 13], eye: [1.8, 1.1, 13.2], dir: [0.7, 0.5, 1], r: 1.7, tag: 'Daun menabrak kolom', tagFix: 'Arah bukaan dibalik', local: local(1, 2, 13, { terbuka: true, tanpaKolom: true }), a: (k) => { wall(k, PLESTER, 'x', 0.2, 4, 12.6, 0.15, 0, 2.6, [[1.25, 2.15, 0, 2.15]]); k.box(C.str, 1.05, 0, 13, 1.45, 3.45, 13.4); }, b: (k) => door(k, '#B23A2E|.5|.3', 1.3, 0.8, 12.6, 0, 2.1, Math.PI / 2.05), fix: (k) => door(k, '#B23A2E|.5|.3', 1.3, 0.8, 12.6, 0, 2.1, -Math.PI / 2.4) },
    k5: { at: [8, 3.15, 11], dir: [0.7, -0.12, 1], r: 1.2, tag: 'Sleeve tersedia', local: local(1, 8, 11), a: (k) => { balok(k, 4.4, 11.4, 11, 2.95, 3.45, 0.25, [[8, 3.18, 0.09]]); pipe(k, C.fp, [8, 3.18, 9.2], [8, 3.18, 13.4], 0.035); } },
    k6: { at: [4, 3.4, 9], dir: [-0.6, -0.1, -1], r: 1.2, tag: 'Tumpang 5 mm', local: local(1, 4, 9), a: (k) => { wall(k, BATA, 'x', 1.5, 6.6, 9, 0.12, 0, 3.455); k.box('#FF4B4B|.6', 1.5, 3.435, 8.93, 6.6, 3.452, 9.07); } },
    k7: { at: [12, 7.3, 9], eye: [11.8, 7.2, 9], dir: [1, 0.12, 0.7], r: 1.9, tag: 'Bergeser 150 mm', tagFix: 'Kolom segaris', local: (k) => { bay(k, B, 3, 11.8, 9, 4, { terbuka: true, tanpaKolom: true }); }, a: (k) => k.box(C.str, 11.55, 3.6, 8.8, 11.95, 7.05, 9.2), b: (k) => k.box('#7387A3|.85', 11.55, 7.2, 8.95, 11.95, 10.65, 9.35), move: [0, 0, -0.15] },
    k8: { at: [6.3, 3.1, 5.3], dir: [-0.8, -0.12, 1], r: 1.8, tag: 'Tes lain, elemen sama', local: local(1, 6.3, 5.3), dup: 'k1' },
  };
  return { base, items, r: 24, month: 'jun', views: clashViews([6, 4.8, 9], [-0.75, 0.42, -1], 12) };
}

/** Kulit gedung kantor: kaca tiap lantai dengan pita pelat. */
function kaca(k, W, D, H, n, mod, podium = 0) {
  k.box('#7FA3C2|.12|.55', 0.1, 0.1, 0.1, W - 0.1, n * H, D - 0.1);
  for (let i = podium ? 1 : 0; i <= n; i++) k.box('#E6E9ED|.7', -0.25, i * H - 0.35, -0.25, W + 0.25, i * H + 0.1, D + 0.25);
  for (let x = 0; x <= W + 0.01; x += mod) { k.box('#D3D8DE|.5|.3', x - 0.08, 0, -0.16, x + 0.08, n * H, 0.1); k.box('#D3D8DE|.5|.3', x - 0.08, 0, D - 0.1, x + 0.08, n * H, D + 0.16); }
  for (let z = 0; z <= D + 0.01; z += mod) { k.box('#D3D8DE|.5|.3', -0.16, 0, z - 0.08, 0.1, n * H, z + 0.08); k.box('#D3D8DE|.5|.3', W - 0.1, 0, z - 0.08, W + 0.16, n * H, z + 0.08); }
  flatRoof(k, q4(0, 0, W, D), n * H + 0.1, 'concrete', '#E6E9ED|.7', 1.1); k.box('grey', W * 0.38, n * H, D * 0.3, W * 0.62, n * H + 3, D * 0.7);
}

function kantorClash() {
  const B = { ...KANTOR, n: 8 }, y = (lt) => (lt - 1) * 4;
  const base = {
    tapak: kit((k) => site(k, 32, 18, 1, 41)), rangka: kit((k) => frame(k, B)),
    selubung: kit((k) => { kaca(k, 32, 18, 4, 8, 2); k.box('#2C4C86|.5|.3', 12, 3, 18, 20, 3.25, 20.4); k.box('#1C2530|.1|.6', 14, 0, 18.1, 18, 2.8, 18.2); }),
  };
  const local = (lt, x, z, o) => (k) => bay(k, B, lt, x, z, 5, o);
  const items = {
    k1: { at: [4, y(2) + 3.2, 4], dir: [1, -0.12, 0.8], r: 2.4, tag: 'Duct × balok transfer', tagFix: 'Duct di bawah balok', local: local(2, 4, 4), a: (k) => balok(k, 0.2, 9, 4, y(2) + 2.85, y(2) + 3.85, 0.8), b: (k) => duct(k, 'z', 0.4, 8.6, 4, y(2) + 3.2, 1.2, 0.5), move: [0, -0.65, 0] },
    k2: { at: [6, y(6) + 3.2, 14], dir: [0.8, -0.12, 1], r: 1.4, tag: 'Sprinkler × tray', tagFix: 'Tray mengalah', local: local(6, 6, 14), a: (k) => { pipe(k, C.fp, [2, y(6) + 3.2, 14], [10.6, y(6) + 3.2, 14], 0.05); for (const x of [4.5, 7.5]) sprinkler(k, x, y(6) + 2.95, 14); }, b: (k) => tray(k, 'z', 10, 17.6, 6, y(6) + 3.2, 0.4), move: [0, 0.22, 0] },
    k3: { at: [16, y(3) + 3, 3], dir: [0.8, -0.1, 1], r: 1.9, tag: 'Air kotor × duct', tagFix: 'Duct mengalah', local: local(3, 16, 3, { tanpaKolom: true }), a: (k) => pipe(k, C.plb, [12, y(3) + 3.1, 3], [20, y(3) + 3, 3], 0.08), b: (k) => duct(k, 'z', 0.4, 6.6, 16, y(3) + 3, 0.7, 0.4), move: [0, -0.36, 0] },
    k4: { at: [26, 2.95, 12], dir: [0.6, -0.3, 1], r: 1.3, tag: 'Titik plafon sama', tagFix: 'Lampu digeser satu grid', local: local(1, 26, 12), a: (k) => { k.box('#F7F8F8|.9', 23.6, 3, 9.6, 28.4, 3.02, 14.4); for (let i = 0; i <= 8; i++) { k.box('#B9C0C8|.6', 23.6 + i * 0.6, 2.985, 9.6, 23.62 + i * 0.6, 3, 14.4); k.box('#B9C0C8|.6', 23.6, 2.985, 9.6 + i * 0.6, 28.4, 3, 9.62 + i * 0.6); } diffuser(k, 26.3, 2.96, 12.3, 0.58); }, b: (k) => { k.box('#FFF1B8|.2', 26.12, 2.91, 11.72, 26.48, 2.93, 12.88); k.box('white', 26.08, 2.925, 11.68, 26.52, 2.98, 12.92); }, move: [-1.2, 0, 0] },
    k5: { at: [16, y(4) + 2.7, 10], eye: [16, y(4) + 1.9, 9.9], dir: [1, 0, 0.5], r: 2.3, tag: 'Ruang bebas 1,9 m', tagFix: 'Ruang bebas ≥ 2,0 m', local: local(4, 16, 10, { lubang: [14.8, 6.5, 17.2, 10], tanpaKolom: true }), a: (k) => { stair(k, 'concrete', 15.2, 16.8, 11.6, 7.4, y(4), y(5)); person(k, 16, 10, () => 0.55, y(4) + 1.52); k.box('#FFC24A|.5', 16.82, y(4) + 1.55, 10.02, 16.84, y(4) + 3.4, 10.04); }, b: (k) => duct(k, 'x', 11.6, 20.4, 10.05, y(4) + 3.6, 0.7, 0.4), move: [0, 0, 1.75] },
    k6: { at: [12, y(5) + 2.8, 8], dir: [-0.8, 0.1, 1], r: 1.3, tag: 'Sleeve tersedia', local: local(5, 12, 8), a: (k) => { wall(k, C.str, 'z', 5.4, 10.6, 12, 0.3, y(5), y(5) + 3.85, [[7.87, 8.13, y(5) + 2.67, y(5) + 2.93]]); for (const [a, b, c, d] of [[7.85, 2.65, 8.15, 2.68], [7.85, 2.92, 8.15, 2.95], [7.85, 2.68, 7.88, 2.92], [8.12, 2.68, 8.15, 2.92]]) k.box(SLEEVE, 11.82, y(5) + b, a, 12.18, y(5) + d, c); pipe(k, C.fp, [9, y(5) + 2.8, 8], [15, y(5) + 2.8, 8], 0.08); } },
    k7: { at: [24, y(3) + 3.1, 4], dir: [0.9, -0.1, 1], r: 1, tag: 'Tumpang 15 mm', local: local(3, 24, 4, { tanpaKolom: true }), a: (k) => { tray(k, 'z', 0.6, 8, 24, y(3) + 3.2, 0.4); pipe(k, C.cw, [20.4, y(3) + 3.06, 4], [28, y(3) + 3.06, 4], 0.105); } },
    k8: { at: [4.4, y(2) + 3.2, 4.4], dir: [-0.8, -0.12, 1], r: 2.4, tag: 'Tes: Semua vs Semua', local: local(2, 4.4, 4.4), dup: 'k1' },
    k9: { at: [10, y(2) + 1.05, 16], dir: [0.7, 0.35, 1], r: 1.6, tag: 'Tembus kolom 80 mm', tagFix: 'Dipotong di muka kolom', local: local(2, 10, 16, { terbuka: true, tanpaKolom: true }), a: (k) => { k.box(C.str, 9.7, y(2), 15.4, 10.3, y(2) + 3.85, 16); }, b: (k) => pagar(k, y(2), 6.4, 13.6), fix: (k) => { pagar(k, y(2), 6.4, 9.68); pagar(k, y(2), 10.32, 13.6); } },
  };
  return { base, items, r: 44, views: clashViews([16, 15.5, 9], [0.8, 0.3, 1], 27) };
}
function pagar(k, y, x0, x1) { for (const h of [0.15, 0.6, 1.05]) k.bar('steel', [x0, y + h, 15.96], [x1, y + h, 15.96], h > 1 ? 0.06 : 0.035); for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(2, Math.round((x1 - x0) / 1.1))) k.bar('steel', [x, y, 15.96], [x, y + 1.05, 15.96], 0.04); }

function towerClash() {
  const H = 3.6, B = { W: 48, D: 30, H, n: 30, c: 0.9, cols: grid([0.6, 9, 18, 30, 39, 47.4], [0.6, 12, 20, 29.4]) }, y = (lt) => (lt - 1) * H;
  const base = {
    tapak: kit((k) => { site(k, 48, 30, 1, 52); const r = rng(77); for (let i = 0; i < 9; i++) { const x = -45 + i * 17, h = 12 + r() * 26; if (i < 9) k.box('context', x, 0, -46 - r() * 8, x + 11 + r() * 4, h, -30); } }),
    rangka: kit((k) => { for (let i = 0; i <= 30; i++) k.box('#D5D9DE|.9', 0, i * H - 0.2, 0, 48, i * H, 30); for (const [x, z] of B.cols) k.box(C.str, x - 0.45, 0, z - 0.45, x + 0.45, 30 * H, z + 0.45); k.box('#A9B2BE|.9', 18.2, 0, 0.4, 29.8, 30 * H, 20); }),
    selubung: kit((k) => { kaca(k, 48, 30, H, 30, 3); k.box('#D9DCE0|.8', -6, 0, 30, 54, 8, 36); windows(k, q4(-6, 30, 54, 36), 'S', { wwr: 0.7, mod: 5, y: 0, fh: 4, floors: 2 }); k.box('#2C4C86|.5|.3', 18, 4.2, 36, 30, 4.5, 39); }),
  };
  const local = (lt, x, z, o) => (k) => bay(k, B, lt, x, z, 5.5, o);
  const items = {
    k1: { at: [9, y(15) + 2.8, 6], dir: [1, -0.12, 0.8], r: 2.4, tag: 'Duct × outrigger', tagFix: 'Duct di bawah outrigger', local: local(15, 9, 6), a: (k) => balok(k, 3.5, 14.5, 6, y(15) + 2.35, y(15) + 3.45, 0.9), b: (k) => duct(k, 'z', 1, 11.4, 9, y(15) + 2.7, 1, 0.45), move: [0, -0.62, 0] },
    k2: { at: [24, y(15) + 1.7, 26], eye: [24, y(15) + 1.2, 25.8], dir: [0.8, 0.12, 1], r: 2.3, tag: 'Ruang servis 800 mm', tagFix: 'Ruang servis bebas', local: local(15, 24, 25), a: (k) => { ahu(k, 24, 24.6, y(15)); k.box('#F2B31B|.8|0|.3', 22.5, y(15) + 0.02, 25.42, 25.5, y(15) + 2, 26.22); }, b: (k) => pipe(k, C.cw, [20, y(15) + 1.5, 25.9], [28.6, y(15) + 1.5, 25.9], 0.06), move: [0, 1.3, 0] },
    k3: { at: [6, y(10) + 2.85, 20], dir: [0.7, -0.2, 1], r: 0.9, tag: 'Tumpang 10 mm', local: local(10, 6, 20), a: (k) => { pipe(k, C.fp, [2, y(10) + 2.95, 20], [10, y(10) + 2.95, 20], 0.05); k.box('white', 5.4, y(10) + 2.82, 19.7, 6.6, y(10) + 2.91, 20.3); k.box('#FFF1B8|.2', 5.45, y(10) + 2.81, 19.75, 6.55, y(10) + 2.82, 20.25); } },
    k4: { at: [22, y(20) + 3.1, 4], eye: [22, y(20) + 2, 4.2], dir: [0.5, -0.05, 1], r: 2.2, tag: 'Masuk ruang luncur 120 mm', tagFix: 'Balok di luar ruang luncur', local: (k) => { const a = y(20); k.box(C.str, 20.6, a, 2.3, 23.4, a + 3.6, 2.5); k.box(C.str, 20.4, a, 2.3, 20.6, a + 3.6, 6.2); k.box(C.str, 23.4, a, 2.3, 23.6, a + 3.6, 6.2); k.box('steel', 21, a + 0.1, 2.7, 23, a + 2.3, 4.6); k.box('#8E9BAA|.3|.7', 21.95, a + 0.1, 4.6, 22.05, a + 2.3, 4.62); for (const x of [21.4, 22.6]) tube(k, 'dark', [x, a + 2.3, 3.6], [x, a + 3.6, 3.6], 0.015); }, a: (k) => { for (const x of [20.68, 23.24]) k.box('#C9CED4|.2|.9', x, y(20), 3.95, x + 0.08, y(20) + 3.6, 4.07); }, b: (k) => k.box('#7387A3|.85', 20.6, y(20) + 2.75, 4, 23.4, y(20) + 3.3, 4.3), move: [0, 0, 0.75] },
    k5: { at: [40, y(5) + 3.05, 8], dir: [0.8, -0.12, 1], r: 2.2, tag: '48 clash, semua ada sleeve', local: local(5, 40, 8), a: (k) => { const L = [36.5, 38.3, 40.1, 41.9, 43.7]; balok(k, 34.6, 45.4, 8, y(5) + 2.7, y(5) + 3.4, 0.4, L.map((x) => [x, y(5) + 3.05, 0.1])); for (const x of L) pipe(k, C.fp, [x, y(5) + 3.05, 4.6], [x, y(5) + 3.05, 12], 0.04); } },
    k6: { at: [36, y(9) + 2.9, 18], dir: [0.8, -0.12, 1], r: 1.5, tag: 'Air kotor × tray', tagFix: 'Tray mengalah', local: local(9, 36, 18, { tanpaKolom: true }), a: (k) => pipe(k, C.plb, [31, y(9) + 3, 18], [41, y(9) + 2.85, 18], 0.08), b: (k) => tray(k, 'z', 13, 23, 36, y(9) + 2.93, 0.4), move: [0, -0.24, 0] },
    k7: { at: [47.6, y(12) + 2.2, 15], eye: [47.6, y(12) + 1.6, 15], dir: [1, 0.2, 0.7], r: 3, tag: 'Placeholder fasad', local: (k) => { for (const l of [12, 13]) bay(k, B, l, 45, 15, 6, { terbuka: true, tanpaKolom: true }); }, a: (k) => k.box('#F2B31B|.8|0|.45', 47.6, y(12) - 0.3, 11, 48.3, y(13) + 0.3, 19) },
    k8: { at: [9.5, y(15) + 2.8, 6.5], dir: [-0.8, -0.12, 1], r: 2.4, tag: 'Tes: Lt15 semua', local: local(15, 9.5, 6.5), dup: 'k1' },
    k9: { at: [6, -4.1, 28], eye: [6, -5, 27.5], dir: [0.75, 0.05, 1], r: 2.6, noGround: true, tag: 'Tinggi bebas 2,05 m', tagFix: 'Tinggi bebas ≥ 2,10 m', local: (k) => { k.hex('asphalt', [[0.5, -7.6, 24.8], [12, -5.2, 24.8], [12, -5.2, 29.8], [0.5, -7.6, 29.8], [0.5, -7.2, 24.8], [12, -4.8, 24.8], [12, -4.8, 29.8], [0.5, -7.2, 29.8]]); k.hex('#E3E6EA|.9', [[0.5, -4.3, 24.8], [12, -1.9, 24.8], [12, -1.9, 29.8], [0.5, -4.3, 29.8], [0.5, -4.1, 24.8], [12, -1.7, 24.8], [12, -1.7, 29.8], [0.5, -4.1, 29.8]]); k.box(C.str, 0.5, -7.6, 24.6, 12, -1.7, 24.8); for (let x = 1; x < 11.5; x += 2.2) k.hex('yellow', [0, 0.02].flatMap((d) => [[x, -7.2 + (x - 0.5) * 0.2087 + d, 27.2], [x + 1.2, -7.2 + (x + 0.7) * 0.2087 + d, 27.2], [x + 1.2, -7.2 + (x + 0.7) * 0.2087 + d, 27.32], [x, -7.2 + (x - 0.5) * 0.2087 + d, 27.32]])); }, a: (k) => { k.box('#FFC24A|.5', 6, -6.04, 28.6, 6.04, -4.02, 28.64); }, b: (k) => pipe(k, C.fp, [6.02, -3.94, 24.9], [6.02, -3.94, 29.6], 0.06), move: [0, 0.32, 0] },
    k10: { at: [30, y(12) + 1.9, 14], eye: [30.4, y(12) + 1.2, 14.2], dir: [0.3, 0.55, 1], r: 2.4, tag: 'Sisa lebar 1,00 m', tagFix: 'Lebar ≥ 1,20 m', local: local(12, 31, 14, { terbuka: true, tanpaKolom: true }), a: (k) => { const a = y(12); wall(k, PLESTER, 'z', 9.5, 19.2, 29.8, 0.15, a, a + 2.6, [[15.2, 16.1, a, a + 2.1]]); wall(k, '#E9E4DA|.9', 'z', 9.5, 19.2, 31.4, 0.15, a, a + 1); k.box('#2FA36B|.8', 29.9, a + 0.005, 9.5, 31.3, a + 0.015, 19.2); person(k, 30.9, 16.6, () => 0.3, a); person(k, 30.8, 11.4, () => 0.8, a); }, b: (k) => { k.box('#D7DCE2|.4|.4', 29.88, y(12) + 0.2, 13.4, 30.3, y(12) + 2.1, 14.6); k.box(C.ele, 30.3, y(12) + 1.4, 13.9, 30.31, y(12) + 1.6, 14.1); k.box('dark', 30.3, y(12) + 0.9, 14.45, 30.34, y(12) + 1.15, 14.5); }, move: [-1.1, 0, 0] },
    k11: { at: [20, y(7) + 2.8, 2.6], dir: [0.8, -0.12, 1], r: 1.8, tag: 'Exhaust × pasok', tagFix: 'Beda elevasi', local: local(7, 20, 2.6, { tanpaKolom: true }), a: (k) => duct(k, 'x', 15, 25, 2.6, y(7) + 2.65, 0.8, 0.4), b: (k) => duct(k, 'z', 0.4, 7.6, 20, y(7) + 2.75, 0.4, 0.3), move: [0, 0.4, 0] },
    k12: { at: [14, y(8) + 2.75, 24], dir: [0.8, -0.1, 1], r: 1.5, tag: 'Tumpang 20 mm', local: local(8, 14, 24, { tanpaKolom: true }), a: (k) => { const a = y(8); balok(k, 9, 19, 24, a + 2.72, a + 3.4, 0.4); k.box('#F7F8F8|.9', 11, a + 2.7, 21, 17, a + 2.74, 24.6); for (let x = 11.6; x < 17; x += 1.2) for (const z of [21.6, 22.8]) k.bar('steel', [x, a + 2.74, z], [x, a + 3.4, z], 0.015); } },
  };
  return { base, items, r: 105, views: clashViews([24, 54, 16], [0.75, 0.2, 1], 80) };
}

/* ===================================================================== */
export const SCENES3D = {
  'bim-mod1': rumah36, 'bim-mod2': ruko2, 'bim-mod3': klinikArsitek, 'bim-mod5': kantorMep, 'bim-mod6': ruangOperasi,
  'bim-kor1': rumahClash, 'bim-kor2': rukoClash, 'bim-kor4': klinikFederasi, 'bim-kor5': kantorClash, 'bim-kor7': towerClash,
};
/** Level yang memakai model 3D ada di LEVEL_3D (level3d.js) supaya beranda tidak perlu memuat berkas ini. */
export function build3d(scn, design, result, focusId) { const sc = SCENARIOS[scn]; return assemble(sc, SCENES3D[scn](), clean(sc, design), result, focusId); }
