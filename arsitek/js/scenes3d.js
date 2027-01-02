// Model 3D tiap soal ArsitekSim. Setiap pembuat menerima rancangan yang sudah dibersihkan mesin penilaian, jadi model
// selalu memakai ukuran yang sama dengan yang dinilai. Warna hijau/merah (benar/salah) baru dipakai setelah rancangan
// diuji (R terisi), supaya model tidak membocorkan jawaban.
//
// Hasil: { groups, views, r, anim }. groups = { nama: Group }, views = sudut pandang, r = radius pemandangan (m),
// anim = { dur, step(t), end() } dijalankan setelah "Uji rancangan" (null sebelum diuji).
import * as T from '../../vendor/three-lite.min.js';
import {
  cleanTapak, tapakNumbers, cleanAkses, rampGeom, cleanHijau, hijauNumbers, AKSES_STD, SIDES, SIDE_NAME, OTTV_MAX, KEBAKARAN as K, fm,
} from './engine.js';
import { Kit, GEO, rng, tree, shrub, car, person, wheelchair, face, windows, gable, flatRoof } from './kit3d.js';

const ROOF = 'roof:#2C4C86', TRIM = '#2B3340|.5|.2', WOODDOOR = '#7A4524|.6';
const ease = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const rect = (x0, z0, x1, z1) => ({ x0, z0, x1, z1 });
const hits = (a, b, pad = 0) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.z0 < b.z1 + pad && a.z1 > b.z0 - pad;
const groups = (o) => Object.fromEntries(Object.entries(o).filter(([, k]) => k).map(([n, k]) => [n, k instanceof Kit ? k.build() : k]));

function road(k, x0, z0, x1, z1, alongX) {
  k.box('asphalt', x0, 0, z0, x1, 0.02, z1);
  const mid = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
  for (let a = (alongX ? x0 : z0) + 1; a < (alongX ? x1 : z1) - 2; a += 5) {
    if (alongX) k.box('line', a, 0.02, mid - 0.07, a + 2.4, 0.03, mid + 0.07); else k.box('line', mid - 0.07, 0.02, a, mid + 0.07, 0.03, a + 2.4);
  }
}
function north(k, x, z, s = 1) {
  k.hex(TRIM, [[x, 0.05, z - 1.6 * s], [x + 0.7 * s, 0.05, z + 0.8 * s], [x, 0.05, z + 0.3 * s], [x - 0.7 * s, 0.05, z + 0.8 * s], [x, 0.1, z - 1.6 * s], [x + 0.7 * s, 0.1, z + 0.8 * s], [x, 0.1, z + 0.3 * s], [x - 0.7 * s, 0.1, z + 0.8 * s]]);
  k.label('U', x, 0.9 * s, z - 2 * s, 0.9 * s);
}
/** Pintu masuk dengan kusen, daun kayu atau kaca, dan kanopi. */
function entrance(k, q, a, w, y, glass, canopy = 1.2) {
  const f = face(k, q, 'S'), h = 2.3;
  f.put(a - w / 2 - 0.1, a + w / 2 + 0.1, y, y + h + 0.1, 0, 0.1, TRIM);
  f.put(a - w / 2, a - 0.015, y, y + h, 0.1, 0.14, glass ? 'glass' : WOODDOOR); f.put(a + 0.015, a + w / 2, y, y + h, 0.1, 0.14, glass ? 'glass' : WOODDOOR);
  f.put(a - 0.1, a - 0.06, y + 0.9, y + 1.3, 0.14, 0.18, 'steel'); f.put(a + 0.06, a + 0.1, y + 0.9, y + 1.3, 0.14, 0.18, 'steel');
  if (canopy) f.put(a - w / 2 - 0.7, a + w / 2 + 0.7, y + h + 0.3, y + h + 0.45, 0, canopy, '#2C4C86|.5|.3');
}
function house(k, q, r, low) {
  const h = 3 * (!low && r() > 0.5 ? 2 : 1.2);
  k.box('context', q.x0, 0, q.z0, q.x1, h, q.z1);
  gable(k, q, h, 1.6, 0.35, 'contextRoof', 'context');
  windows(k, q, 'S', { wwr: 0.22, mod: 3, y: 0, fh: 3, floors: h > 4 ? 2 : 1, glass: '#8FA3B3|.3|.2', frame: 'context' });
}

/* ===================================================================== Tapak & Regulasi */
export function tapak(sc, raw, R) {
  const d = cleanTapak(sc, raw), n = tapakNumbers(sc, d), r = rng(7), rumah = !sc.parkRatio, H = n.height;
  const land = new Kit(), mass = new Kit(), cars = new Kit(), ctx = new Kit(), env = R ? new Kit() : null, base = d.basement ? new Kit() : null;
  const q = rect(d.x, d.y, d.x + d.w, d.y + d.d), rw = rumah ? 6 : 9, W = sc.W, D = sc.D;

  // kavling, trotoar, jalan
  land.box('grass', 0, 0.02, 0, W, 0.08, D);
  land.box('paver', -30, 0.01, D, W + (sc.corner ? 1.6 : 30), 0.12, D + 1.6);
  road(land, -40, D + 1.6, W + 40, D + 1.6 + rw, true);
  if (sc.corner) { land.box('paver', W, 0.01, -30, W + 1.6, 0.12, D); road(land, W + 1.6, -40, W + 1.6 + rw, D + 1.6, false); }
  const t = 0.12, wall = (x0, z0, x1, z1, h) => land.box('white', x0, 0.05, z0, x1, h, z1);
  wall(0, 0, W, t, 1.5); wall(0, 0, t, D, 1.1); if (!sc.corner) wall(W - t, 0, W, D, 1.1);
  north(land, -4, D - 4, Math.max(1, W / 22));

  // bangunan
  const cx = (q.x0 + q.x1) / 2, sides = { U: q.z0, B: q.x0, T: W - q.x1, S: D - q.z1 };
  mass.box('white', q.x0, 0.05, q.z0, q.x1, H, q.z1);
  mass.box('concrete', q.x0 - 0.03, 0.05, q.z0 - 0.03, q.x1 + 0.03, 0.35, q.z1 + 0.03);
  const dw = Math.min(rumah ? 1.4 : 3, d.w * 0.5);
  for (const s of SIDES) {
    if (sides[s] < 0.6 && s !== 'S') continue; // dinding di batas kavling tidak berjendela
    const len = face(mass, q, s).len;
    windows(mass, q, s, { wwr: rumah ? 0.24 : 0.6, mod: rumah ? 3 : 2.6, y: 0.15, fh: sc.floorH, floors: d.floors, skip: (a0, a1, i) => s === 'S' && i === 0 && a1 > len / 2 - dw / 2 - 0.4 && a0 < len / 2 + dw / 2 + 0.4 });
    if (!rumah) for (let i = 1; i <= d.floors; i++) face(mass, q, s).put(0, len, i * sc.floorH - 0.16, i * sc.floorH + 0.1, 0, 0.16, i === d.floors ? '#2C4C86|.5|.3' : 'plaster');
  }
  entrance(mass, q, d.w / 2, dw, 0.12, !rumah, Math.min(1.2, Math.max(0.3, sides.S)));
  if (rumah && d.floors <= 3) gable(mass, q, H, Math.min(d.w, d.d) * 0.22, 0.25, ROOF, 'white');
  else {
    flatRoof(mass, q, H, 'concrete', 'white');
    if (d.w > 6 && d.d > 6) { mass.box('grey', cx - 2, H, q.z0 + 1.5, cx + 2, H + 2.4, q.z0 + 4.5); for (let i = 0; i < 3 && 2.2 * i + 4 < d.w; i++) mass.box('steel', q.x0 + 1 + i * 2.2, H + 0.1, q.z1 - 2.6, q.x0 + 2.6 + i * 2.2, H + 1.2, q.z1 - 1.2); }
  }

  // jalan setapak, parkir, dan pohon di sisa halaman
  const used = [q];
  if (D - q.z1 > 0.2) { const p = rect(cx - dw / 2, q.z1, cx + dw / 2, D); land.box('paver', p.x0, 0.08, p.z0, p.x1, 0.1, p.z1); used.push(p); }
  const free = (o, pad) => o.x0 >= 0.1 && o.x1 <= W - 0.1 && o.z0 >= 0.1 && o.z1 <= D + 0.01 && !used.some((u) => hits(o, u, pad));
  let left = d.surface;
  const stall = (o, alongX) => {
    land.box('asphalt', o.x0, 0.08, o.z0, o.x1, 0.1, o.z1);
    if (alongX) { land.box('line', o.x0, 0.1, o.z0, o.x1, 0.11, o.z0 + 0.08); land.box('line', o.x0, 0.1, o.z1 - 0.08, o.x1, 0.11, o.z1); } else { land.box('line', o.x0, 0.1, o.z0, o.x0 + 0.08, 0.11, o.z1); land.box('line', o.x1 - 0.08, 0.1, o.z0, o.x1, 0.11, o.z1); }
    car(cars, (o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2, alongX ? Math.PI / 2 : 0, r, 0.1);
    if (rumah) { for (const x of [o.x0 + 0.1, o.x1 - 0.1]) for (const z of [o.z0 + 0.2, o.z1 - 0.2]) mass.box('wood', x - 0.08, 0.1, z - 0.08, x + 0.08, 2.4, z + 0.08); mass.box('#2C4C86|.5|.3', o.x0 - 0.1, 2.4, o.z0, o.x1 + 0.1, 2.52, o.z1); }
    used.push(o); left--;
  };
  const sw = rumah ? 3 : 2.5;
  for (const aisle of [5, 0]) { // putaran pertama menyisakan lajur sirkulasi, putaran kedua mengisi sisa halaman
    for (let z = D - 5.1; z >= 0.2 && left > 0; z -= 5 + aisle) for (let x = 0.3; x + sw <= W && left > 0; x += sw) { const o = rect(x, z, x + sw, z + 5); if (free(o, -0.01)) stall(o, false); }
    for (let x = W - 5.2; x >= 0.2 && left > 0; x -= 5 + aisle) for (let z = 0.3; z + sw <= D && left > 0; z += sw) { const o = rect(x, z, x + 5, z + sw); if (free(o, -0.01)) stall(o, true); }
  }
  const step = rumah ? 2.4 : 4;
  for (let z = 1; z < D - 0.6; z += step) for (let x = 1; x < W - 0.6; x += step) {
    const px = x + r() * step * 0.4, pz = z + r() * step * 0.4;
    if (!free(rect(px - 0.7, pz - 0.7, px + 0.7, pz + 0.7), 0.2)) continue;
    if (r() < 0.6) tree(land, px, pz, rumah ? 2.4 + r() * 1.2 : 3.6 + r() * 2.4, r, 0.06); else shrub(land, px, pz, r, 0.06);
  }
  const e = rng(9); // lingkungan memakai deret acak sendiri, supaya tidak berubah saat massa digeser
  for (let i = 0; i < 5; i++) person(land, -2 + e() * (W + 4), D + 0.4 + e() * 0.8, e, 0.12);
  car(land, W * 0.2, D + 1.6 + rw * 0.27, Math.PI / 2, e); car(land, W + 8, D + 1.6 + rw * 0.74, -Math.PI / 2, e);

  // tetangga
  const nb = (x0, z0, x1, z1, low) => { const o = rect(x0, z0, x1, z1); if (rumah) house(ctx, o, e, low); else { const h = low ? 7 : 7 + Math.floor(e() * 3) * 3.5; ctx.box('context', x0, 0, z0, x1, h, z1); windows(ctx, o, 'S', { wwr: 0.4, mod: 3.4, y: 0, fh: 3.5, floors: Math.round(h / 3.5), glass: '#8FA3B3|.3|.2', frame: 'context' }); } };
  const a = rumah ? 10 : 20;
  nb(-a - 2, 3, -2, D - 5); nb(-2 * a - 5, 2, -a - 5, D - 6); if (!sc.corner) { nb(W + 2, 0, W + a + 2, D * 0.55, true); nb(W + a + 5, 0, W + 2 * a + 5, D * 0.6, true); }
  nb(0, -a - 4, W * 0.45, -4); nb(W * 0.55, -a - 3, W, -4);
  for (let i = 0; i < 12; i++) tree(ctx, -34 + i * 7 + e() * 3, -a - 10 - e() * 8, 6 + e() * 3, e);

  // amplop sempadan, hanya setelah diuji
  if (env) {
    const e = n.env, h = sc.maxFloors * sc.floorH, bad = n.over > 1e-9 || d.floors > sc.maxFloors, m = bad ? 'zoneBad' : 'zone', c = bad ? '#FF4D4D' : '#1FBF75';
    if (e.x1 > e.x0 && e.y1 > e.y0) {
      const s = 0.06;
      env.box(m, e.x0 - s, 0.1, e.y0 - s, e.x1 + s, h, e.y0); env.box(m, e.x0 - s, 0.1, e.y1, e.x1 + s, h, e.y1 + s); env.box(m, e.x0 - s, 0.1, e.y0, e.x0, h, e.y1); env.box(m, e.x1, 0.1, e.y0, e.x1 + s, h, e.y1);
      const P = [[e.x0, e.y0], [e.x1, e.y0], [e.x1, e.y1], [e.x0, e.y1]], b = Math.max(0.08, W / 220);
      P.forEach((p, i) => { const o = P[(i + 1) % 4]; env.bar(c, [p[0], 0.1, p[1]], [p[0], h, p[1]], b); for (const y of [0.12, h]) env.bar(c, [p[0], y, p[1]], [o[0], y, o[1]], b); });
      env.label(bad ? 'Keluar dari amplop' : 'Di dalam amplop', (e.x0 + e.x1) / 2, Math.max(h, H) + (rumah ? 3.6 : 2.4), (e.y0 + e.y1) / 2, W / 14, bad ? '#C62828' : '#15804B');
    }
  }
  // basement: potongan di bawah tanah
  if (base) {
    const f = Math.sqrt(sc.ktb), m = rect(W * (1 - f) / 2, D * (1 - f) / 2, W * (1 + f) / 2, D * (1 + f) / 2), bh = 3.2;
    for (let i = 1; i <= d.basement; i++) {
      const y = -i * bh;
      base.box('concrete', m.x0, y, m.z0, m.x1, y + 0.25, m.z1);
      base.box('grey', m.x0, y, m.z0, m.x1, y + bh, m.z0 + 0.3); base.box('grey', m.x0, y, m.z0, m.x0 + 0.3, y + bh, m.z1);
      for (let x = m.x0 + 3.5; x < m.x1; x += 7.5) for (let z = m.z0 + 5.5; z < m.z1; z += 7.5) base.box('white', x - 0.3, y, z - 0.3, x + 0.3, y + bh, z + 0.3);
      for (let x = m.x0 + 2; x < m.x1 - 1.5; x += 2.6) for (const z of [m.z0 + 3, m.z0 + 14, m.z0 + 19, m.z1 - 3]) if (r() < 0.8 && z < m.z1 - 2) car(base, x, z, 0, r, y + 0.25);
      base.label(`Basement ${i}`, m.x1 + 3, y + 1.6, m.z1, 2);
    }
  }

  const g = groups({ land, mass, cars, ctx, env, base }), M = Math.max(W, D), at = [W / 2, H * 0.35, D / 2];
  const main = ['land', 'mass', 'cars', 'ctx', 'env'];
  return {
    groups: g, r: M * 1.25,
    views: [
      { id: 'p', label: 'Perspektif', at, dir: [0.75, 0.5, 1], r: Math.max(M * 0.66, H * 1.02), show: main },
      { id: 'a', label: 'Atas', at: [W / 2, H, D / 2], dir: [0, 1, 0.001], r: M * 0.6, show: main },
      { id: 'j', label: 'Dari jalan', at: [cx, Math.min(H * 0.5, 9), q.z1], pos: [cx - M * 0.45, 1.65, D + rw + Math.max(4, H * 0.45)], show: main },
      ...(base ? [{ id: 'b', label: 'Potongan basement', at: [W / 2, 0, D / 2], dir: [0.55, 0.3, 1], r: M * 0.62, show: ['mass', 'base'] }] : []),
    ],
    anim: R && {
      dur: 5.2, view: 'p',
      step(s) {
        g.mass.scale.y = Math.max(0.001, ease(s / 2.4));
        const c = ease((s - 2.2) / 1.6); g.cars.visible = c > 0; g.cars.position.z = (1 - c) * (D * 0.6 + rw);
        if (g.env) { const e = ease((s - 3.6) / 1.1); g.env.visible = e > 0; g.env.scale.y = Math.max(0.001, e); }
      },
      end() { g.mass.scale.y = 1; g.cars.visible = true; g.cars.position.z = 0; if (g.env) { g.env.visible = true; g.env.scale.y = 1; } },
    },
  };
}

/* ===================================================================== Aksesibilitas */
export function akses(sc, raw, R) {
  const d = cleanAkses(sc, raw), S = AKSES_STD, gm = rampGeom(sc, d), r = rng(11), cm = 0.01;
  const full = (id) => { const k = R && R.kriteria.find((x) => x.id === id); return !k || k.poin === k.maks; };
  const h = sc.rise * cm, space = sc.space * cm, w = d.width * cm, flat = S.flat * cm;
  const site = new Kit(), wc = new Kit(), hall = sc.corridor || sc.stairs ? new Kit() : null;

  // bangunan: muka selatan di z = 0, teras z 0..2,4, halaman di selatannya
  const floors = sc.stairs ? 2 : 1, B = rect(-13, -11, 13, 0), tz = 2.4, fh = 3.8, dw = d.door * cm;
  site.box('concrete', B.x0 - 0.1, 0, B.z0, B.x1 + 0.1, h, 0.02);
  site.box('white', B.x0, h, B.z0, B.x1, h + floors * fh, B.z1);
  const doorA = 13, near = dw / 2 + 1.6;
  windows(site, B, 'S', { wwr: 0.34, mod: 3.2, y: h, fh, floors, skip: (a0, a1, i) => i === 0 && a1 > doorA - near && a0 < doorA + near });
  windows(site, B, 'T', { wwr: 0.28, mod: 3.6, y: h, fh, floors });
  gable(site, B, h + floors * fh, 2.4, 0.5, ROOF, 'white');
  const f = face(site, B, 'S');
  f.put(doorA - dw / 2 - 0.12, doorA + dw / 2 + 0.12, h, h + 2.35, 0, 0.1, TRIM); f.put(doorA - dw / 2, doorA + dw / 2, h, h + 2.2, 0.1, 0.12, '#10161E|.4');
  f.put(doorA - 5, doorA + 5, h + 2.75, h + 2.95, 0, tz, '#2C4C86|.5|.3');
  for (const x of [-4.8, 4.8]) { site.box('white', x - 0.22, h, tz - 0.5, x + 0.22, h + 0.7, tz - 0.06); site.box('wood', x - 0.12, h + 0.7, tz - 0.4, x + 0.12, h + 2.75, tz - 0.16); }
  // halaman: ruang yang tersedia untuk ram, lalu batas dan jalan
  const lane = w + 0.25, balik = d.layout === 'balik' && d.bordes > 0, lanes = balik ? gm.runs : 1, rx = 6.2, limit = tz + space;
  const x1 = Math.max(16, rx + lanes * lane + 2);
  site.box('concrete', -6, 0, 0, Math.max(rx + lanes * lane, 6), h, tz);
  site.box('paver', -70, 0.01, tz, x1 + 6, 0.03, limit);
  site.box('curb', -70, 0, limit, x1 + 6, 0.16, limit + 0.2);
  road(site, -90, limit + 0.2, x1 + 40, limit + 7, true);
  // anak tangga teras
  const ns = Math.max(1, Math.round(h / 0.16));
  for (let i = 0; i < ns; i++) site.box('concrete', -2.2, 0, tz + i * 0.32, 2.2, h * (ns - i) / (ns + 1), tz + (i + 1) * 0.32);

  // ram: titik lintasan dikumpulkan untuk jalur kursi roda
  const path = [];
  const deck = (xa, xb, z0, y0, z1, y1) => { if (Math.abs(z1 - z0) < 1e-6) return; site.hex('concrete', [[xa, 0, z0], [xb, 0, z0], [xb, 0, z1], [xa, 0, z1], [xa, y0 + 0.02, z0], [xb, y0 + 0.02, z0], [xb, y1 + 0.02, z1], [xa, y1 + 0.02, z1]]); };
  const edge = (x, z0, y0, z1, y1) => {
    if (d.curb) site.hex('yellow', [[x - 0.05, y0, z0], [x + 0.05, y0, z0], [x + 0.05, y1, z1], [x - 0.05, y1, z1], [x - 0.05, y0 + 0.13, z0], [x + 0.05, y0 + 0.13, z0], [x + 0.05, y1 + 0.13, z1], [x - 0.05, y1 + 0.13, z1]]);
    if (d.rail) {
      for (const t of [0.65, 0.8]) site.bar('steel', [x, y0 + t, z0], [x, y1 + t, z1], 0.045);
      const n = Math.max(1, Math.round(Math.abs(z1 - z0) / 1.4));
      for (let i = 0; i <= n; i++) { const u = i / n, z = z0 + (z1 - z0) * u, y = y0 + (y1 - y0) * u; site.bar('steel', [x, y, z], [x, y + 0.8, z], 0.045); }
    }
  };
  const each = gm.each * cm, bl = gm.bl * cm, dh = h / gm.runs;
  if (!balik) {
    const xa = rx, xb = rx + w, xc = rx + w / 2;
    let z = tz, y = h; const seg = [];
    seg.push([z, y, z + flat, y]); z += flat;
    for (let i = gm.runs - 1; i >= 0; i--) { seg.push([z, y, z + each, y - dh]); z += each; y -= dh; if (i) { seg.push([z, y, z + bl, y]); z += bl; } }
    seg.forEach((s, i) => { deck(xa, xb, ...s); edge(xa, ...s); edge(xb, ...s); if (!i) path.unshift([xc, s[1], s[0]]); path.unshift([xc, s[3], s[2]]); });
    path.unshift([xc, 0, z + flat]);
  } else {
    const zn = tz + flat, zf = zn + each, lx = (i) => rx + (gm.runs - 1 - i) * lane; // lintasan terakhir (i = runs-1) menempel di teras
    for (let i = 0; i < gm.runs; i++) {
      const up = (gm.runs - 1 - i) % 2 === 0; // menuju teras
      const y0 = i * dh, y1 = y0 + dh, a = up ? [zf, y0, zn, y1] : [zn, y0, zf, y1], xa = lx(i), xb = xa + w, xc = xa + w / 2;
      deck(xa, xb, ...a); edge(xa, ...a); edge(xb, ...a);
      if (!i) path.push([xc, 0, up ? zf + flat : zn - 0.6]);
      path.push([xc, a[1], a[0]], [xc, a[3], a[2]]);
      if (i < gm.runs - 1) { // bordes balik
        const far = up ? [tz + 0.02, zn] : [zf, zf + bl], xn = lx(i + 1), m = up ? (tz + zn) / 2 : zf + bl / 2;
        deck(Math.min(xa, xn), Math.max(xb, xn + w), far[0], y1, far[1], y1);
        if (!up) { edge(xb, far[0], y1, far[1], y1); edge(xn, far[0], y1, far[1], y1); }
        path.push([xc, y1, m], [xn + w / 2, y1, m]);
      } else { deck(xa, xb, tz, y1, zn, y1); path.push([xc, y1, tz]); }
    }
  }
  const last = path[path.length - 1];
  path.push([last[0], h, tz - 1.1], [0, h, tz - 1.1], [0, h, 0.4]);
  const end = Math.max(...path.map((p) => p[2]));
  site.label(`Lantai +${sc.rise} cm`, -9.4, h + 1, 1.4, 0.8);
  site.label(`Ruang ${fm(space)} m`, 3.3, 0.5, limit - 0.4, 0.7, gm.used <= sc.space || !R ? '#12306B' : '#C62828');

  // jalur pemandu
  if (sc.guide) {
    const c = d.guideColor ? 'yellow' : 'grey', y = 0.035;
    const warn = (x, z, yy = y, wd = 1.2) => { site.box(c, x - wd / 2, yy, z - 0.3, x + wd / 2, yy + 0.012, z + 0.3); for (let a = -wd / 2 + 0.1; a < wd / 2; a += 0.15) for (const b of [-0.2, 0, 0.2]) site.box('#8A6410', x + a - 0.025, yy, z + b - 0.025, x + a + 0.025, yy + 0.025, z + b + 0.025); };
    if (d.guideLine) {
      const s = path[0], zz = Math.min(s[2] + 0.3, limit - 0.4);
      const line = (x0, z0, x1b, z1, yy = y) => { const ax = Math.abs(x1b - x0) > Math.abs(z1 - z0); site.box(c, Math.min(x0, x1b) - (ax ? 0 : 0.15), yy, Math.min(z0, z1) - (ax ? 0.15 : 0), Math.max(x0, x1b) + (ax ? 0 : 0.15), yy + 0.012, Math.max(z0, z1) + (ax ? 0.15 : 0)); };
      line(-3.4, zz, s[0], zz); line(-3.4, zz, -3.4, limit); line(0, h * 0 + tz - 1.1, last[0], tz - 1.1, h + 0.03); line(0, 0.5, 0, tz - 1.1, h + 0.03);
    }
    if (d.guideWarn) { warn(path[0][0], path[0][2] - 0.2, y, w); warn(last[0], tz - 0.4, h + 0.03, w); warn(0, tz - 0.4, h + 0.03, 3.6); warn(0, tz + ns * 0.32 + 0.4, y, 3.6); warn(0, 0.45, h + 0.03, Math.max(1, dw)); }
  }
  // parkir disabilitas pada jarak sebenarnya dari pintu
  const opt = sc.parkOptions.find((o) => o.id === d.parkAt), pw = d.parkW * cm;
  let px = null;
  if (opt && d.parkCount) {
    const m = Math.min(d.parkCount, 12); px = -Math.max(8, opt.dist);
    for (let i = 0; i < m; i++) {
      const x = px - i * pw, z0 = limit - 5.4, z1 = limit - 0.3;
      site.box('asphalt', x - pw, 0.03, z0, x, 0.045, z1);
      for (const a of [x - pw, x - 0.1]) site.box('line', a, 0.045, z0, a + 0.1, 0.055, z1);
      const bay = Math.min(2.5, pw - 0.2);
      site.box('blue', x - 0.2 - bay * 0.75, 0.045, z0 + 0.4, x - 0.2 - bay * 0.25, 0.055, z0 + 1.6);
      for (let z = z0 + 0.3; z < z1 && pw - bay > 0.5; z += 0.7) site.box('yellow', x - pw + 0.15, 0.045, z, x - bay - 0.2, 0.055, z + 0.18);
      if (i % 2 === 0) car(site, x - 0.15 - bay / 2, (z0 + z1) / 2 + 0.2, 0, r, 0.04);
    }
    site.label(`Parkir disabilitas · ${opt.dist} m ke pintu`, px - m * pw / 2, 2.6, limit - 4, 1);
  }
  const e = rng(13);
  for (let i = 0; i < 9; i++) tree(site, -16 - i * 9 + e() * 3, -4 - e() * 6, 4 + e() * 2, e);
  for (let i = 0; i < 4; i++) tree(site, x1 + 4 + i * 5, 0 - e() * 6, 4 + e() * 2.4, e);
  for (const x of [-11, -9, -7.6, 15]) shrub(site, x, 0.8, e);
  person(site, -1.2, tz - 0.9, e, h); person(site, -4.4, tz + 3.4, e, 0.03);

  // toilet disabilitas (dinding selatan dan barat dipotong rendah)
  {
    const W = d.wcW * cm, D = d.wcD * cm, t = 0.12, H = 2.5, low = 0.45, o = d.wcDoor * cm, a = Math.max(0.05, (W - o) / 2), lvl = d.sink * cm;
    wc.box('tile', -t, 0, -t, W + t, 0.05, D + t); wc.box('paver', -2.5, 0, D + t, W + 2.5, 0.05, D + 3);
    wc.box('wallTile', -t, 0.05, -t, W + t, H, 0); wc.box('wallTile', W, 0.05, 0, W + t, H, D + t); wc.box('wallTile', -t, 0.05, 0, 0, low, D + t);
    wc.box('wallTile', 0, 0.05, D, a, low, D + t); wc.box('wallTile', a + o, 0.05, D, W, low, D + t);
    for (const x of [a - 0.06, a + o]) wc.box(TRIM, x, 0.05, D - 0.01, x + 0.06, 2.15, D + t + 0.01); wc.box(TRIM, a - 0.06, 2.1, D - 0.01, a + o + 0.06, 2.16, D + t + 0.01);
    const leaf = 'wood';
    if (d.wcOpen === 'geser') wc.box(leaf, a + o * 0.92, 0.07, D + t + 0.02, a + o * 1.92, 2.08, D + t + 0.06);
    else { const s = d.wcOpen === 'luar' ? 1 : -1, z0 = s > 0 ? D + t : D; wc.box(leaf, a - 0.02, 0.07, Math.min(z0, z0 + s * o), a + 0.02, 2.08, Math.max(z0, z0 + s * o)); }
    // kloset di timur laut, wastafel di barat laut
    const cx = W - 0.45; wc.box('porcelain', cx - 0.2, 0.05, 0.02, cx + 0.2, 0.85, 0.2); wc.geo('porcelain', GEO.cyl(), cx, 0.05, 0.48, 0.17, 0.36, 0.24); wc.geo('porcelain', GEO.cyl(), cx, 0.41, 0.47, 0.21, 0.05, 0.29);
    if (d.grab) { wc.bar('steel', [W - 0.06, 0.75, 0.15], [W - 0.06, 0.75, 0.95], 0.04); wc.bar('steel', [W - 0.06, 0.75, 0.95], [W - 0.06, 1.35, 0.95], 0.04); wc.bar('steel', [cx - 0.36, 0.75, 0.03], [cx - 0.36, 0.75, 0.75], 0.04); }
    wc.box('porcelain', 0.12, lvl - 0.14, 0, 0.62, lvl, 0.42); wc.box('steel', 0.35, lvl, 0.05, 0.39, lvl + 0.18, 0.09); wc.box('glass', 0.1, 1.15, 0, 0.64, 1.95, 0.02);
    const tight = R && Math.min(d.wcW, d.wcD) < 152.5;
    wc.cyl(tight ? 'zoneBad' : R ? 'zone' : 'zoneNeutral', W / 2, 0.055, D * 0.58, 0.7625, 0.012);
    wheelchair(wc, W / 2, D * 0.6, 0.5, r, 0.06);
    wc.label(`${fm(d.wcW, 1)} × ${fm(d.wcD, 1)} cm`, W / 2, H + 0.25, 0, 0.28); wc.label(`Pintu ${fm(d.wcDoor, 0)} cm`, a + o / 2, 2.4, D + t, 0.22);
    wc.label(`${d.wcCount} unit`, -0.5, 1.2, D * 0.3, 0.24);
  }
  // koridor dan tangga di dalam bangunan
  if (hall) {
    const cw = d.corridor * cm, L = 9;
    hall.box('tile', -1, 0, -1.2, L + 7.5, 0.05, cw + 0.15);
    hall.box('white', -1, 0.05, -0.15, L, 2.8, 0); hall.box('white', -1, 0.05, cw, L, 0.4, cw + 0.15);
    const nq = rect(-1, 0, L, 0);
    for (const a of [1.4, 4.6, 7.8]) { const nf = face(hall, nq, 'S'); nf.put(a - 0.55, a + 0.55, 0.05, 2.2, 0, 0.03, TRIM); nf.put(a - 0.48, a + 0.48, 0.05, 2.13, 0.03, 0.05, 'wood'); nf.put(a + 0.3, a + 0.42, 1, 1.05, 0.05, 0.1, 'steel'); }
    wheelchair(hall, 3, cw * 0.28, -Math.PI / 2, r, 0.05); wheelchair(hall, 3.4, cw * 0.72, Math.PI / 2, r, 0.05);
    hall.label(`Koridor ${fm(d.corridor, 0)} cm`, 2.5, 3.1, 0, 0.42, R && !full('corridor') ? '#C62828' : '#12306B');
    if (sc.stairs) {
      const rs = d.riser * cm, td = d.tread * cm, n = 11, x0 = L + 0.6, sw = 1.6, z0 = -0.9;
      for (let i = 0; i < n; i++) { hall.box('concrete', x0 + i * td, 0.05, z0, x0 + (i + 1) * td, 0.05 + (i + 1) * rs, z0 + sw); hall.box('yellow', x0 + i * td, 0.05 + (i + 1) * rs, z0, x0 + i * td + 0.05, 0.055 + (i + 1) * rs, z0 + sw); }
      const xe = x0 + n * td, ye = 0.05 + n * rs; hall.box('concrete', xe, ye - 0.2, z0, xe + 1.5, ye, z0 + sw);
      if (d.stairRail) for (const z of [z0 + 0.05, z0 + sw - 0.05]) { for (const t of [0.65, 0.8]) hall.bar('steel', [x0, 0.05 + rs + t, z], [xe, ye + t, z], 0.045); for (let i = 0; i <= n; i += 2) hall.bar('steel', [x0 + i * td, 0.05 + i * rs, z], [x0 + i * td, 0.05 + (i + 1) * rs + 0.8, z], 0.04); }
      person(hall, x0 + 3.5 * td, z0 + 0.8, r, 0.05 + 4 * rs);
      hall.label(`Anak tangga ${fm(d.riser)} / ${fm(d.tread)} cm`, x0 + 1.6, ye + 1.5, z0, 0.42, R && !full('stairs') ? '#C62828' : '#12306B');
    }
  }

  // kursi roda yang mencoba ram setelah diuji
  const g = groups({ site, wc, hall });
  const chair = new Kit(); wheelchair(chair, 0, 0, 0, rng(3)); g.user = chair.build();
  const len = [0]; for (let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(...[0, 1, 2].map((j) => path[i][j] - path[i - 1][j])));
  const total = len[len.length - 1];
  const place = (s) => {
    let i = 1; while (i < path.length - 1 && len[i] < s) i++;
    const u = Math.min(1, Math.max(0, (s - len[i - 1]) / ((len[i] - len[i - 1]) || 1))), a = path[i - 1], b = path[i];
    g.user.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + 0.03, a[2] + (b[2] - a[2]) * u);
    g.user.rotation.y = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
  };
  place(0);
  // berhenti di mana? terlalu curam atau sempit: di sepertiga lintasan pertama; pintu sempit: di depan pintu
  const steep = !full('slope'), narrow = d.width < 80, door = d.door < 80;
  const stop = steep || narrow ? len[1] + each * 0.35 : door ? total : null;
  const why = steep ? 'Terlalu curam' : narrow ? 'Ram terlalu sempit' : door ? 'Pintu terlalu sempit' : 'Sampai di pintu';
  if (R) { const k = new Kit(); k.label(why, 0, 2.3, 0, 0.75, stop == null ? '#15804B' : '#C62828'); g.note = k.build(); }
  const settle = () => { const s = stop == null ? total : stop; place(s); if (g.note) { g.note.visible = true; g.note.position.copy(g.user.position); } };
  if (R) settle();
  const reach = Math.max(end, limit), main = ['site', 'user', 'note'];
  return {
    groups: g, r: 26,
    views: [
      { id: 'p', label: 'Ram dan pintu', at: [3.5, 0.6, (reach + 1) / 2], dir: [0.8, 0.5, 1], r: Math.max(7.5, reach * 0.7), show: main },
      { id: 'd', label: 'Tampak depan', at: [1, 2.6, 0], dir: [0, 0.18, 1], r: 9.5, show: main },
      ...(px != null ? [{ id: 'k', label: 'Parkir', at: [px - Math.min(d.parkCount, 12) * pw / 2, 0, limit - 3], dir: [0.5, 0.7, 1], r: Math.max(6, Math.min(d.parkCount, 12) * pw * 0.6), show: main }] : []),
      { id: 't', label: 'Toilet', at: [d.wcW * cm / 2, 0.7, d.wcD * cm / 2], dir: [-1, 1.25, 0.5], r: Math.max(1.9, Math.max(d.wcW, d.wcD) * cm * 0.85), show: ['wc'] },
      ...(hall ? [{ id: 'h', label: 'Koridor dan tangga', at: [6.4, 1.2, 0.4], dir: [-0.25, 0.75, 1], r: 6, show: ['hall'] }] : []),
    ],
    anim: R && {
      dur: 6.5, view: 'p',
      step(s) { const u = Math.min(1, s / 5.4), to = stop == null ? total : stop; place(to * u); if (g.note) { g.note.visible = u >= 1; g.note.position.copy(g.user.position); } if (stop != null && u >= 1) g.user.position.z += Math.sin(s * 14) * 0.03; },
      end: settle,
    },
  };
}

/* ===================================================================== Keselamatan Kebakaran */
const grids = {};
const OUT = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
function wallRun(k, m, horizontal, at, a0, a1, cuts, t, h) {
  let p = a0;
  for (const c of [...cuts].sort((a, b) => a[0] - b[0]).concat([[a1, a1]])) {
    if (c[0] > p) { const e = [p, Math.min(c[0], a1)]; for (const [y0, y1, mt, x] of [[0.05, h, m, 0], [h, h + 0.03, TRIM, 0.005]]) if (horizontal) k.box(mt, e[0] - x, y0, at - t / 2 - x, e[1] + x, y1, at + t / 2 + x); else k.box(mt, at - t / 2 - x, y0, e[0] - x, at + t / 2 + x, y1, e[1] + x); }
    p = Math.max(p, c[1]);
  }
}
function furnish(k, s, r) {
  const chair = (x, z, rot = 0, m = '#2F6FB5|.7') => { k.rbox(m, x, 0.42, z, 0.42, 0.06, 0.42, rot); const c = Math.cos(rot), q = Math.sin(rot); k.rbox(m, x + 0.19 * q, 0.48, z + 0.19 * c, 0.42, 0.42, 0.05, rot); k.rbox('dark', x, 0.05, z, 0.3, 0.37, 0.3, rot); };
  const desk = (x, z, w, d, pc) => { k.rbox('wood', x, 0.7, z, w, 0.05, d); for (const a of [-1, 1]) k.box('grey', x + a * (w / 2 - 0.06) - 0.03, 0.05, z - d / 2 + 0.05, x + a * (w / 2 - 0.06) + 0.03, 0.7, z + d / 2 - 0.05); if (pc) { k.rbox('dark', x, 0.82, z - 0.15, 0.5, 0.32, 0.04); k.rbox('dark', x, 0.75, z - 0.15, 0.1, 0.08, 0.1); } };
  if (s.id === 'kantor') {
    for (const x0 of [12, 20, 38, 46]) for (const z0 of [9.5, 14]) for (let i = 0; i < 3; i++) for (const a of [0, 1]) { const x = x0 + i * 1.7, z = z0 + a * 1.6; if (x > 51 && z < 8.5) continue; desk(x, z, 1.5, 0.75, true); chair(x, z + (a ? 0.65 : -0.65) * -1 * (a ? -1 : 1), a ? 0 : Math.PI); }
    for (const x of [4, 12]) { desk(x, 2.8, 3.6, 1.3); for (let i = 0; i < 4; i++) { chair(x - 1.35 + i * 0.9, 1.75, Math.PI); chair(x - 1.35 + i * 0.9, 3.85); } }
    desk(58, 3, 2.2, 1, true); chair(58, 2, Math.PI); chair(57.4, 4.1); chair(58.6, 4.1); k.box('#8A5A3C|.8', 61.8, 0.05, 5, 63.6, 0.75, 5.9);
    k.box('white', 0.4, 0.05, 22.9, 6, 0.95, 23.6); desk(5, 20.6, 1.4, 1.4); for (const a of [-1, 1]) chair(5 + a, 20.6, a * Math.PI / 2);
    for (let i = 0; i < 4; i++) k.box('grey', 58.4 + i * 1.4, 0.05, 20.4, 59 + i * 1.4, 1.15, 23.4);
  } else if (s.id === 'aula') {
    k.box('wood', 3.2, 0.05, 0.3, 26.8, 0.6, 3.7); k.box('dark', 14.6, 0.6, 2.6, 15.4, 1.7, 3.1); k.box('#8E2F3C|.9', 4, 0.6, 0.35, 26, 1.35, 0.5);
    for (let z = 7; z < 22; z += 0.95) for (let x = 3; x < 27.5; x += 0.62) if (Math.abs(x - 15) > 0.9 && Math.abs(z - 14.2) > 0.8) chair(x, z, 0, '#8E2F3C|.8');
  } else if (s.id === 'sekolah') {
    const room = (x, z0, z1, up) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const z = up ? z0 + 2.1 + j * 1.25 : z1 - 2.1 - j * 1.25; desk(x + 1.5 + i * 1.65, z, 1.1, 0.5); chair(x + 1.5 + i * 1.65, z + (up ? 0.5 : -0.5), up ? 0 : Math.PI, '#E0A83A|.7'); } k.box('#1E5B45|.8', x + 1.6, 0.6, up ? z0 + 0.16 : z1 - 0.2, x + 5.6, 1.4, up ? z0 + 0.2 : z1 - 0.16); };
    for (let i = 0; i < 9; i++) room(i * 8, 0, 7.5, true);
    for (const x of [0, 8, 16, 40, 48, 56, 64]) room(x, 10.5, 18, false);
    for (const x of [27, 37]) for (const z of [13, 15]) k.box('#2F6FB5|.8', x - 1, 0.05, z - 0.3, x + 1, 0.5, z + 0.3);
    for (const x of [25, 39]) { k.cyl('white', x, 0.05, 11.6, 0.3, 0.45); k.ball('leafB', x, 1, 11.6, 0.5, 0.6); }
  } else if (s.id === 'swalayan') {
    const pallet = (x, z, c) => { k.box('wood', x - 0.6, 0.05, z - 0.5, x + 0.6, 0.2, z + 0.5); k.box(c, x - 0.55, 0.2, z - 0.45, x + 0.55, 1.3, z + 0.45); };
    for (let x = 2; x < 44; x += 3.2) for (const z of [2, 5.2]) if (x < 9.5 || x > 12.5) pallet(x, z, ['#C9A46A|.9', '#8FB3C9|.9', '#D9D2C2|.9'][Math.floor(r() * 3)]);
    desk(51, 3, 2, 0.9, true); chair(51, 2.1, Math.PI); k.box('grey', 54.6, 0.05, 0.4, 55.6, 1.9, 2.4);
    for (const z of [12, 15, 18, 21]) { k.box('#2F8F5B|.6', 51, 0.05, z - 0.6, 54, 0.85, z + 0.6); for (let i = 0; i < 6; i++) k.ball(['red', 'yellow', 'leafB'][i % 3], 51.3 + i * 0.5, 0.95, z, 0.18); }
    for (let x = 4; x < 52; x += 6) k.box('#2F6FB5|.6', x, 0.05, 29.6, x + 0.6, 0.9, 30.2);
  } else if (s.id === 'rs') {
    const bed = (x, z) => { k.box('white', x - 0.5, 0.5, z - 1, x + 0.5, 0.65, z + 1); k.box('#8FB3C9|.9', x - 0.5, 0.65, z - 1, x + 0.5, 0.72, z + 0.6); k.box('steel', x - 0.5, 0.05, z - 1, x - 0.44, 1, z - 0.94); k.box('steel', x + 0.44, 0.05, z - 1, x + 0.5, 1, z - 0.94); k.box('steel', x - 0.45, 0.05, z - 0.9, x + 0.45, 0.5, z + 0.9); };
    for (let x = 0; x < 64; x += 8) { bed(x + 2, 4.5); bed(x + 5.8, 4.5); bed(x + 2, 19.5); bed(x + 5.8, 19.5); k.box('wood', x + 0.3, 0.05, 0.3, x + 1.1, 0.8, 1.1); k.box('wood', x + 0.3, 0.05, 22.9, x + 1.1, 0.8, 23.7); }
    k.box('white', 64.5, 0.05, 3, 71.5, 0.9, 4.2); bed(68, 7); for (let i = 0; i < 4; i++) k.box('grey', 64.6 + i * 1.7, 0.05, 22.6, 65.8 + i * 1.7, 1.9, 23.6);
    for (const x of [34, 36, 38]) chair(x, 11.2, Math.PI, '#E8E4DA|.8');
  } else if (s.id === 'pabrik') {
    for (let x = 1; x < 13; x += 2.4) for (const z of [1.5, 4.5]) { k.cyl('#5E7FA8|.9', x, 0.05, z, 0.5, 1.6); k.cyl('#C9A46A|.9', x + 1.1, 0.05, z + 0.6, 0.45, 1.2); }
    for (let x = 51; x < 63.5; x += 2) for (const z of [1.5, 4.5]) k.box('#C9A46A|.9', x, 0.05, z - 0.7, x + 1.6, 1.2 + (x % 4 ? 0.5 : 0), z + 0.7);
    k.box('#3E6E4A|.6', 26, 0.05, 26, 31, 1.8, 28.6); k.box('grey', 32, 0.05, 25.5, 35.4, 2.1, 26.2); k.box('#2E343C|.6', 26.5, 1.8, 26.5, 27.5, 2.6, 27.5);
    for (let x = 38; x < 62; x += 3) k.box('#C9A46A|.9', x, 0.05, 27, x + 2, 1, 29);
  } else if (s.id === 'mal') {
    const shop = (x0, x1, z0, z1) => { const d2 = z1 > 20 ? 1 : -1, zc = d2 > 0 ? z0 + 1.2 : z1 - 1.2; k.box('wood', x0 + 1, 0.05, zc - 0.3, x1 - 1, 1, zc + 0.3); for (let x = x0 + 0.8; x < x1 - 0.8; x += 1.6) k.box(['#E0A83A|.8', '#2F6FB5|.8', '#8E2F3C|.8'][Math.floor(r() * 3)], x, 0.05, d2 > 0 ? z1 - 1 : z0 + 0.4, x + 1.2, 1.9, d2 > 0 ? z1 - 0.4 : z0 + 1); };
    for (let x = 0; x < 40; x += 8) shop(x, x + 8, 0, 10);
    for (let x = 0; x < 36; x += 9) shop(x, x + 9, 22, 32);
    for (let x = 39; x < 59; x += 3) for (const z of [24.5, 27.5, 30.5]) { k.cyl('white', x, 0.05, z, 0.6, 0.75); for (let a = 0; a < 4; a++) chair(x + Math.cos(a * 1.57) * 0.9, z + Math.sin(a * 1.57) * 0.9, a * 1.57, '#E0A83A|.7'); }
    k.box('wood', 42, 0.05, 0.5, 58, 0.6, 3); for (let z = 5; z < 15; z += 0.95) for (let x = 41.5; x < 59; x += 0.62) if (Math.abs(x - 50) > 0.8) chair(x, z, 0, '#8E2F3C|.8');
  }
}
/** Benda yang menghalangi jalan di denah kebakaran: inti bangunan, rak, kasir, lini jahit, meja, atau void. */
function obstacle(room, k, o, H, W, r) {
  const x0 = o.x, z0 = o.y, x1 = o.x + o.w, z1 = o.y + o.h, along = o.w >= o.h;
  if (o.jenis === 'rak') {
    k.box('grey', x0 + 0.5, 0.05, z0, x1 - 0.5, 2, z1);
    for (const y of [0.2, 0.75, 1.3, 1.85]) { k.box('steel', x0, y, z0, x1, y + 0.04, z1); for (let z = z0 + 0.1; z < z1 - 0.3; z += 0.5) for (const sx of [x0 + 0.05, x1 - 0.35]) k.box(['#E0A83A|.8', '#2F6FB5|.8', '#C62828|.8', '#3E8E6E|.8', '#E8E4DA|.8'][Math.floor(r() * 5)], sx, y + 0.04, z, sx + 0.3, y + 0.38, z + 0.38); }
  } else if (o.jenis === 'kasir') {
    k.box('#2B3340|.5', x0, 0.05, z0, x1, 0.9, z1); k.box('steel', x0 + 0.2, 0.9, z0 + 0.2, x0 + 0.8, 0.95, z1 - 0.2); k.box('dark', x1 - 0.7, 0.9, z0 + 0.4, x1 - 0.3, 1.3, z0 + 0.5);
  } else if (o.jenis === 'jahit') {
    k.box('white', x0, 0.72, z0, x1, 0.78, z1); for (const x of [x0 + 0.1, x1 - 0.2]) k.box('grey', x, 0.05, z0 + 0.1, x + 0.1, 0.72, z1 - 0.1);
    for (let x = x0 + 0.6; x < x1 - 0.4; x += 1.2) { k.box('#2E343C|.5', x - 0.25, 0.78, z0 + 0.3, x + 0.25, 1.1, z0 + 0.6); k.box('#5E7FA8|.9', x - 0.3, 0.78, z0 + 0.7, x + 0.3, 0.82, z1 - 0.1); }
  } else if (o.jenis === 'potong' || o.jenis === 'meja') {
    k.box(o.jenis === 'meja' ? 'white' : 'wood', x0, o.jenis === 'meja' ? 0.05 : 0.85, z0, x1, o.jenis === 'meja' ? 1.05 : 0.92, z1);
    if (o.jenis === 'potong') for (const [x, z] of [[x0 + 0.1, z0 + 0.1], [x1 - 0.2, z0 + 0.1], [x0 + 0.1, z1 - 0.2], [x1 - 0.2, z1 - 0.2]]) k.box('grey', x, 0.05, z, x + 0.1, 0.85, z + 0.1);
    else k.label(o.label, (x0 + x1) / 2, 2.2, (z0 + z1) / 2, W / 60);
  } else if (o.jenis === 'void') {
    room.box('dark', x0, 0.04, z0, x1, 0.06, z1); k.box('glass', x0, 0.06, z0, x1, 1.1, z0 + 0.04); k.box('glass', x0, 0.06, z1 - 0.04, x1, 1.1, z1); k.box('glass', x0, 0.06, z0, x0 + 0.04, 1.1, z1); k.box('glass', x1 - 0.04, 0.06, z0, x1, 1.1, z1);
    k.hex('steel', [[x0 + 1, 0.06, z0 + 0.8], [x0 + 2.2, 0.06, z0 + 0.8], [x0 + 2.2, 0.06, z1 - 0.8], [x0 + 1, 0.06, z1 - 0.8], [x0 + 1, 0.06, z0 + 0.8], [x0 + 2.2, 0.06, z0 + 0.8], [x0 + 2.2, 1.6, z1 - 0.8], [x0 + 1, 1.6, z1 - 0.8]]);
    k.label(o.label, (x0 + x1) / 2, 2.6, (z0 + z1) / 2, W / 60);
  } else {
    room.box('grey', x0, 0.05, z0, x1, H + 0.5, z1); room.box(TRIM, x0 - 0.01, H + 0.5, z0 - 0.01, x1 + 0.01, H + 0.55, z1 + 0.01);
    if (o.label) room.label(o.label, (x0 + x1) / 2, H + 1.8, (z0 + z1) / 2, W / 50);
  }
  return along;
}
export function kebakaran(sc, d, R, heat) {
  const s = K.SKENARIO[sc.idx], W = s.W, D = s.H, r = rng(23), H = 1.5, gr = grids[sc.idx] || (grids[sc.idx] = K.buatGrid(s));
  const room = new Kit(), furn = new Kit(), mark = new Kit();
  const pintu = Array.isArray(d.pintu) ? d.pintu : [], apar = Array.isArray(d.apar) ? d.apar : [];
  room.box('paver', -3, 0, -3, W + 3, 0.03, D + 3);
  room.box({ kantor: 'carpet', aula: 'wood', pabrik: 'concrete' }[s.id] || 'tile', 0, 0, 0, W, 0.05, D);
  s.dinding.forEach((w) => { const hz = w[1] === w[3]; wallRun(room, 'plaster', hz, hz ? w[1] : w[0], hz ? w[0] : w[1], hz ? w[2] : w[3], w[4] || [], 0.16, H); });
  for (const o of s.halangan || []) obstacle(room, furn, o, H, W, r);
  for (const e of ['N', 'S', 'W', 'E']) {
    const hz = e === 'N' || e === 'S', at = e === 'N' ? -0.12 : e === 'S' ? D + 0.12 : e === 'W' ? -0.12 : W + 0.12, L = hz ? W : D;
    wallRun(room, 'white', hz, at, -0.24, L + 0.24, pintu.filter((p) => p.sisi === e).map((p) => [p.pos - p.lebar / 200, p.pos + p.lebar / 200]), 0.24, H);
  }
  furnish(furn, s, r);
  const LS = W / 44;
  pintu.forEach((p, i) => {
    const c = K.titikPintu(s, p), o = OUT[p.sisi], hz = o[0] === 0, L = p.lebar / 100, sg = p.buka === 'luar' ? 1 : -1, ax = hz ? [1, 0] : [0, 1];
    const lv = L > 1.2 ? [[-L / 2, L / 2], [L / 2, L / 2]] : [[-L / 2, L]];
    for (const [a, w] of lv) { const x = c[0] + ax[0] * a + o[0] * 0.12, z = c[1] + ax[1] * a + o[1] * 0.12; mark.bar('#1F9D5B|.5', [x, 0.75, z], [x + o[0] * sg * w, 0.75, z + o[1] * sg * w], 0.09); mark.box('#1F9D5B|.5', Math.min(x, x + o[0] * sg * w) - 0.035, 0.06, Math.min(z, z + o[1] * sg * w) - 0.035, Math.max(x, x + o[0] * sg * w) + 0.035, 1.45, Math.max(z, z + o[1] * sg * w) + 0.035); }
    mark.box('#1F9D5B|.8', c[0] - (hz ? L / 2 : 0.5) + o[0] * 1.6, 0.03, c[1] - (hz ? 0.5 : L / 2) + o[1] * 1.6, c[0] + (hz ? L / 2 : 0.5) + o[0] * 1.6, 0.045, c[1] + (hz ? 0.5 : L / 2) + o[1] * 1.6);
    mark.label(`EXIT E${i + 1}`, c[0] + o[0] * 1.2, 2.5 * Math.max(1, LS), c[1] + o[1] * 1.2, LS, '#15804B');
  });
  for (const a of apar) { mark.box('red', a[0] - 0.05, 0.05, a[1] - 0.05, a[0] + 0.05, 1.5, a[1] + 0.05); mark.cyl('red', a[0], 0.45, a[1] + 0.2, 0.16, 0.6); mark.cyl('dark', a[0], 1.05, a[1] + 0.2, 0.06, 0.14); mark.label('APAR', a[0], 2 * Math.max(1, LS * 0.8), a[1], LS * 0.6, '#C62828'); }
  if (Array.isArray(d.titik)) { const [x, z] = d.titik; mark.geo('#7B3FE4|.4', GEO.cone(), x, 1.6, z, 0.35, -1.2, 0.35); mark.ball('#7B3FE4|.4', x, 1.75, z, 0.38); mark.label('Titik Anda', x, 2.9, z, LS * 0.8, '#5B2BB8'); }
  for (let i = 0; i < 16; i++) { const top = i % 2; tree(room, -6 + (W + 12) * (i / 15), top ? -7 - r() * 5 : D + 8 + r() * 5, 4 + r() * 2, r); }
  const g = groups({ room, furn, mark });

  let anim = null;
  if (R) {
    const h = R.nilai, ev = h.evakuasi, path = h.jalurTerjauh;
    if (heat && ev.adaSumber) {
      const tx = new T.CanvasTexture(heat); tx.colorSpace = T.SRGBColorSpace;
      const p = new T.Mesh(new T.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }));
      p.position.set(W / 2, 0.075, D / 2); p.userData.own = true; g.heat = new T.Group(); g.heat.add(p);
    }
    if (path && path.length > 1 && ev.maks > 0) {
      const k = new Kit(); let a = path[0];
      for (let i = 2; i < path.length; i += 3) { const b = path[i]; if (Math.floor(i / 3) % 2) k.bar('#C62828|.6', [a[0], 0.14, a[1]], [b[0], 0.14, b[1]], 0.16 * Math.max(1, LS)); a = b; }
      const f = h.titikTerjauh; k.cyl('#C62828|.6', f[0], 0.08, f[1], 0.6, 0.06); k.label(`Terjauh ${fm(ev.maks)} m`, f[0], 3 + LS * 1.3, f[1], LS, '#C62828'); g.path = k.build();
    }
    // penghuni contoh: berangkat dari titik acak, mengikuti jalur jarak tempuh yang sama dengan penilaian
    const body = new T.CylinderGeometry(0.2, 0.24, 1.25, 10).translate(0, 0.68, 0), head = new T.SphereGeometry(0.17, 10, 8).translate(0, 1.5, 0);
    const mts = ['#2F6FB5', '#E0A83A', '#3E8E6E', '#E8E4DA', '#7A5AA6'].map((c) => new T.MeshStandardMaterial({ color: c, roughness: 0.8 }));
    const stuckM = new T.MeshStandardMaterial({ color: '#D22B2B', roughness: 0.8 }), skin = new T.MeshStandardMaterial({ color: '#C68E63' });
    const crowd = new T.Group(), P = [], want = Math.min(80, h.penghuni), q = rng(5);
    for (let i = 0, guard = 0; i < want && guard < 4000; guard++) {
      const c = !i && ev.selMaks >= 0 ? ev.selMaks : Math.floor(q() * gr.blok.length), x = ((c % gr.nx) + 0.5) * K.RES, z = (Math.floor(c / gr.nx) + 0.5) * K.RES;
      if (gr.blok[c] || (s.id === 'aula' && z < 4 && i)) continue;
      const ok = ev.adaSumber && Number.isFinite(ev.hasil.dist[c]), pts = ok ? K.jalurDari(gr, ev.hasil, c) : [[x, z]], o = new T.Group();
      if (ok) { // keluar lewat pintu terdekat, lalu berkumpul di luar
        const e = pts[pts.length - 1], dr = pintu.map((p) => ({ p, t: K.titikPintu(s, p) })).sort((a, b) => Math.hypot(a.t[0] - e[0], a.t[1] - e[1]) - Math.hypot(b.t[0] - e[0], b.t[1] - e[1]))[0], v = OUT[dr.p.sisi], sp = (q() - 0.5) * 9, far = 3 + q() * 3;
        pts.push([e[0] + v[0] * 1.6, e[1] + v[1] * 1.6], [e[0] + v[0] * far + (v[0] ? 0 : sp), e[1] + v[1] * far + (v[1] ? 0 : sp)]);
      }
      const m1 = new T.Mesh(body, ok ? mts[i % mts.length] : stuckM), m2 = new T.Mesh(head, skin); m1.castShadow = true; o.add(m1, m2); o.position.set(x, 0.05, z); crowd.add(o);
      const len = [0]; for (let j = 1; j < pts.length; j++) len.push(len[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]));
      P.push({ o, pts, len, j: 1, delay: q() * 0.5 }); i++;
    }
    crowd.userData.own = true; g.crowd = crowd;
    const v = (ev.maks > 0 ? ev.maks + 7 : 20) / 7;
    const go = (t) => { for (const p of P) { if (p.pts.length < 2) continue; const s1 = Math.max(0, t - p.delay) * v; while (p.j > 1 && p.len[p.j - 1] > s1) p.j--; while (p.j < p.pts.length - 1 && p.len[p.j] < s1) p.j++; const a = p.pts[p.j - 1], b = p.pts[p.j], u = Math.min(1, Math.max(0, (s1 - p.len[p.j - 1]) / ((p.len[p.j] - p.len[p.j - 1]) || 1))); p.o.position.set(a[0] + (b[0] - a[0]) * u, 0.05 + (u < 1 ? Math.abs(Math.sin(t * 9 + p.delay * 20)) * 0.06 : 0), a[1] + (b[1] - a[1]) * u); } };
    if (!ev.adaSumber || ev.terputus > 0) { const k = new Kit(); k.label(ev.adaSumber ? 'Ada area tanpa jalan ke eksit' : 'Tidak ada pintu eksit: penghuni terjebak', W / 2, 6, D / 2, LS * 1.3, '#C62828'); g.trap = k.build(); }
    const dur = ev.adaSumber ? 7.6 : 3;
    anim = { dur, view: 'p', step: go, end: () => go(99) };
    go(99);
  }
  return {
    groups: g, r: W * 0.72,
    views: [
      { id: 'p', label: 'Perspektif', at: [W / 2, 0, D / 2], dir: [0.28, 0.85, 1], r: W * 0.47 },
      { id: 'a', label: 'Atas', at: [W / 2, 0, D / 2], dir: [0, 1, 0.001], r: W * 0.4 },
      { id: 'b', label: 'Sisi barat', at: [W * 0.28, 0, D / 2], dir: [-0.9, 0.7, 0.7], r: Math.min(D * 0.7, W * 0.3) },
      { id: 't', label: 'Sisi timur', at: [W * 0.72, 0, D / 2], dir: [0.9, 0.7, 0.7], r: Math.min(D * 0.7, W * 0.3) },
    ],
    anim,
  };
}

/* ===================================================================== Sustainability */
const WALLC = { putih: '#F7F6F1|.45', 'putih-semi': '#EFEBE0|.7', 'hijau-muda': '#A9C79B|.8', hitam: '#33373C|.85' };
const GLASSC = { bening: '#A9CBDD|.05|.35', warna: '#4F7F8C|.08|.5', reflektif: '#8FA6BC|.02|.95', lowe: '#6FA58F|.05|.6' };
const ROOFC = { 'metal-putih': '#F4F6F8|.4|.2', 'genteng-terang': 'roof:#C9A48C', 'genteng-gelap': 'roof:#3B3F45' };
export function hijau(sc, raw, R) {
  const d = cleanHijau(sc, raw), n = hijauNumbers(sc, d), r = rng(31), us = d.orient === 'us';
  const bw = us ? sc.L : sc.Wd, bd = us ? sc.Wd : sc.L, site = sc.site, W = site ? site.W : bw + 14, D = site ? site.D : bd + 14, H = n.H;
  const land = new Kit(), mass = new Kit(), heat = R && sc.envelope ? new Kit() : null;
  // taman: jalur di selatan, atau di timur bila massa memanjang utara-selatan
  const strip = site && d.green ? (us ? rect(0, D - d.green / W, W, D) : rect(W - d.green / D, 0, W, D)) : null;
  const x0 = (W - bw) / 2, z0 = Math.min(Math.max(0.8, (D - bd) / 2 - (site && us ? D * 0.08 : 0)), D - bd - 0.8), q = rect(x0, z0, x0 + bw, z0 + bd);
  land.box(site ? 'paver' : 'grass', 0, 0.01, 0, W, 0.06, D);
  if (!site) { const p = rect(q.x0 + bw * 0.35, q.z1, q.x0 + bw * 0.35 + (sc.paved ? 4 : 6), D); land.box('paver', p.x0, 0.06, p.z0, p.x1, 0.08, p.z1); if (sc.paved) land.box('paver', q.x0 - 0.8, 0.06, q.z1, q.x1 + 0.8, 0.09, q.z1 + 1); }
  if (strip) land.box('grass', strip.x0, 0.06, strip.z0, strip.x1, 0.14, strip.z1);
  road(land, -60, D + 1.4, W + 60, D + 9, true); land.box('paver', -40, 0.01, D, W + 40, 0.1, D + 1.4);
  north(land, -5, D * 0.5, Math.max(1, W / 26));

  mass.box(WALLC[d.color], q.x0, 0.06, q.z0, q.x1, H, q.z1);
  mass.box('concrete', q.x0 - 0.04, 0.05, q.z0 - 0.04, q.x1 + 0.04, 0.3, q.z1 + 0.04);
  for (const s of SIDES) {
    const fc = face(mass, q, s), dw = sc.envelope ? 3 : 1.2, c = fc.len / 2;
    windows(mass, q, s, { wwr: d['wwr' + s] / 100, mod: sc.envelope ? 4 : 3, y: 0.06, fh: sc.floorH, floors: sc.floors, glass: GLASSC[d.glass], shade: d['sh' + s], skip: (a, b, i) => s === 'S' && !i && b > c - dw / 2 - 0.3 && a < c + dw / 2 + 0.3 });
    if (sc.envelope) for (let i = 1; i < sc.floors; i++) fc.put(0, fc.len, i * sc.floorH - 0.04, i * sc.floorH + 0.04, 0, 0.05, 'grey');
  }
  entrance(mass, q, bw / 2, sc.envelope ? 3 : 1.2, 0.08, sc.envelope, 1.2);
  if (!sc.envelope) gable(mass, q, H, 2, 0.35, ROOFC[d.roof], WALLC[d.color]);
  else {
    flatRoof(mass, q, H, site ? ROOFC[d.roof].replace('roof:', '') : 'concrete', WALLC[d.color], 0.9);
    const m = rect((q.x0 + q.x1) / 2 - 3, (q.z0 + q.z1) / 2 - 2.5, (q.x0 + q.x1) / 2 + 3, (q.z0 + q.z1) / 2 + 2.5); mass.box('white', m.x0, H, m.z0, m.x1, H + 2.6, m.z1);
    for (let i = 0; i < 4; i++) mass.box('steel', us ? q.x0 + 2 + i * 2.4 : q.x0 + 2, H + 0.1, us ? q.z0 + 2 : q.z0 + 2 + i * 2.4, us ? q.x0 + 3.8 + i * 2.4 : q.x0 + 3.8, H + 1.4, us ? q.z0 + 3.8 : q.z0 + 3.8 + i * 2.4);
  }
  // tangki dan sumur resapan
  const used = [rect(q.x0 - 1.5, q.z0 - 1.5, q.x1 + 1.5, q.z1 + 1.5)];
  if (d.tank && site) { const tr = Math.cbrt(d.tank / 5), x = Math.max(tr + 0.4, q.x0 - tr - 2), z = q.z0 + tr + 1; land.cyl('water', x, 0.06, z, tr, tr * 1.6); land.label(`Tangki ${fm(d.tank, 0)} m³`, x, tr * 1.6 + 1.5, z, 1.4); used.push(rect(x - tr, z - tr, x + tr, z + tr)); }
  if (sc.rainDepth) {
    let left = Math.min(d.wells, 120); const st = site ? 2 : 1.6;
    for (let z = D - 1; z > 0.8 && left; z -= st) for (let x = 1; x < W - 0.8 && left; x += st) {
      const o = rect(x - 0.5, z - 0.5, x + 0.5, z + 0.5); if (used.some((u) => hits(o, u))) continue;
      land.cyl('grey', x, 0.06, z, 0.5, 0.12); land.cyl('water', x, 0.17, z, 0.36, 0.02); used.push(o); left--;
    }
  }
  const ok = (x, z, p) => !used.some((u) => hits(rect(x - p, z - p, x + p, z + p), u));
  const zone = strip || (site ? null : rect(0.5, 0.5, W - 0.5, D - 0.5));
  if (zone) for (let z = zone.z0 + 1; z < zone.z1; z += site ? 4 : 3) for (let x = zone.x0 + 1; x < zone.x1; x += site ? 4.5 : 3) { const a = x + r() * 1.4, b = Math.min(zone.z1 - 0.4, z + r() * 1.4); if (ok(a, b, 0.4) && (site || z < q.z0 || z > q.z1 - 2)) { if (r() < 0.55) tree(land, a, b, 3 + r() * 2, r, 0.08); else shrub(land, a, b, r, 0.08); } }
  if (site) for (let i = 0; i < 14; i++) { const x = us ? 6 + i * 2.7 : 4, z = us ? q.z0 - 4 : 4 + i * 2.7; if (z > 2 && z < D - 3 && ok(x, z, 1)) car(land, x, z, us ? 0 : Math.PI / 2, r, 0.06); }
  const e = rng(17);
  for (let i = 0; i < 6; i++) person(land, W * 0.2 + e() * W * 0.6, D + 0.7, e, 0.1);
  car(land, W * 0.7, D + 3.2, Math.PI / 2, e); for (let i = 0; i < 10; i++) tree(land, -30 + i * (W + 60) / 9, -8 - e() * 8, 5 + e() * 3, e);
  // panah angin bila ventilasi silang dipilih
  if (d.cross && sc.weights.vent) { const y = sc.floorH * 0.5; for (const a of [0.3, 0.7]) { const p = us ? [q.x0 + bw * a, q.z1 + 3.6, q.x0 + bw * a, q.z0 - 3.6] : [q.x0 - 3.6, q.z0 + bd * a, q.x1 + 3.6, q.z0 + bd * a]; land.bar('#39A0E8|.5', [p[0], y, p[1]], [p[2], y, p[3]], 0.16); land.ball('#39A0E8|.5', p[2], y, p[3], 0.36); } land.label('Angin silang', us ? q.x0 + bw * 0.3 : q.x0 - 3.6, y + 1.2, us ? q.z1 + 3.6 : q.z0 + bd * 0.3, 0.9, '#1B6FB0'); }
  // panas tiap fasad, hanya setelah diuji
  if (heat) for (const s of SIDES) {
    const v = R.numbers.F[s].ottv, bad = v > OTTV_MAX, f = face(heat, q, s);
    f.put(0, f.len, 0.3, H, 1.3, 1.36, bad ? 'zoneBad' : 'zone');
    const mx = (q.x0 + q.x1) / 2, mz = (q.z0 + q.z1) / 2, o = 5 + W * 0.05, p = { U: [mx, q.z0 - o], S: [mx, q.z1 + o], B: [q.x0 - o, mz], T: [q.x1 + o, mz] }[s];
    heat.label(`${SIDE_NAME[s][0].toUpperCase()}${SIDE_NAME[s].slice(1)} · OTTV ${fm(v)}`, p[0], H * (s === 'U' ? 1.06 : 0.55), p[1], W / 26, bad ? '#C62828' : '#15804B');
  }
  const g = groups({ land, mass, heat });
  let drops = null;
  if (R && sc.rainDepth) { // hujan rencana
    const N = 1400, P = new Float32Array(N * 3), top = H + 14;
    for (let i = 0; i < N; i++) { P[i * 3] = -4 + r() * (W + 8); P[i * 3 + 1] = r() * top; P[i * 3 + 2] = -4 + r() * (D + 8); }
    const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    drops = new T.Group(); drops.add(new T.Points(bg, new T.PointsMaterial({ color: '#3F7FC0', size: Math.max(0.12, W / 260) }))); drops.visible = false; drops.userData.own = true; g.rain = drops; drops.userData.top = top;
    const k = new Kit(), okR = n.capacity >= n.rainNeed; k.label(okR ? 'Air hujan tertampung' : `Meluap ${fm(n.rainNeed - n.capacity, 0)} m³`, W / 2, 2 + W * 0.03, D + 1, W / 24, okR ? '#15804B' : '#C62828'); g.flood = k.build(); g.flood.visible = false;
    if (!okR) { const p = new Kit(); p.box('zoneNeutral', 0, 0.2, 0, W, 0.5, D); g.pool = p.build(); g.pool.visible = false; }
  }
  const M = Math.max(W, D), at = [(q.x0 + q.x1) / 2, H * 0.42, (q.z0 + q.z1) / 2], rb = Math.max(bw, bd, H) * 0.66, eye = (dx, dz) => ({ at, dir: [dx, 0.28, dz], r: rb });
  const sun = R ? 5 : 0, wet = drops ? 3 : 0;
  return {
    groups: g, r: M * 1.1, season: true,
    views: [
      { id: 'p', label: 'Perspektif', at, dir: [-0.8, 0.42, 1], r: Math.max(M * 0.5, H * 0.8) }, { id: 'a', label: 'Atas', at: [W / 2, H, D / 2], dir: [0, 1, 0.001], r: M * 0.6 },
      { id: 'u', label: 'Utara', ...eye(0.25, -1) }, { id: 's', label: 'Selatan', ...eye(-0.25, 1) }, { id: 't', label: 'Timur', ...eye(1, 0.25) }, { id: 'b', label: 'Barat', ...eye(-1, 0.25) },
    ],
    anim: R && {
      dur: sun + wet, view: 'p',
      step(s, api) {
        api.sun(6.6 + 10.8 * Math.min(1, s / sun)); if (g.heat) g.heat.visible = s > sun * 0.8;
        if (!drops) return;
        const w = s - sun; drops.visible = w > 0; drops.position.y = 0;
        if (w > 0) { const a = drops.children[0].geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) - 0.5; if (y < 0) y += drops.userData.top; a.setY(i, y); } a.needsUpdate = true; g.flood.visible = w > 1.2; if (g.pool) { g.pool.visible = w > 0.6; g.pool.scale.y = Math.max(0.01, Math.min(1, (w - 0.6) / 1.5)); } }
      },
      end(api) { api.sun(null); if (g.heat) g.heat.visible = true; if (drops) { drops.visible = false; g.flood.visible = true; if (g.pool) { g.pool.visible = true; g.pool.scale.y = 1; } } },
    },
  };
}

export const SCENES = { tapak, akses, kebakaran, hijau };
