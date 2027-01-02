// Perkakas model 3D ArsitekSim: bahan bertekstur (digambar di kanvas, tanpa berkas gambar), penggabung geometri, dan
// benda pengisi (pohon, mobil, orang, kursi roda, jendela). Satuan meter. Sumbu: x ke timur, y ke atas, z ke selatan,
// jadi koordinat denah (x, y) menjadi (x, z).
import * as T from '../../vendor/three-lite.min.js';

/** Angka acak tetap per benih, supaya pohon dan mobil tidak berpindah setiap kali model dibangun ulang. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------------- tekstur ---------------- */
const REPEAT = 1000; // THREE.RepeatWrapping (tidak diekspor oleh three-lite)
function canvasTex(size, draw, meters) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size, rng(size + Math.round(meters * 100)));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = REPEAT; t.anisotropy = 8;
  t.repeat.set(1 / meters, 1 / meters);
  return t;
}
const speckle = (base, spread, n) => (g, s, r) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) { const v = r(); g.fillStyle = v > 0.5 ? `rgba(255,255,255,${spread * r()})` : `rgba(0,0,0,${spread * r()})`; const q = 1 + r() * 3; g.fillRect(r() * s, r() * s, q, q); }
};
const joints = (base, line, nx, ny, stagger = false) => (g, s, r) => {
  speckle(base, 0.06, 900)(g, s, r);
  const w = s / nx, h = s / ny;
  for (let j = 0; j < ny; j++) for (let i = -1; i <= nx; i++) {
    const x = i * w + (stagger && j % 2 ? w / 2 : 0);
    g.fillStyle = `rgba(0,0,0,${0.05 * r()})`; g.fillRect(x, j * h, w, h);
    g.strokeStyle = line; g.lineWidth = 2; g.strokeRect(x, j * h, w, h);
  }
};
const TEX = {
  grass: () => canvasTex(256, speckle('#6E9A4B', 0.16, 5200), 6),
  asphalt: () => canvasTex(256, speckle('#4A4F57', 0.12, 4200), 5),
  paver: () => canvasTex(256, joints('#BDB7AB', 'rgba(90,84,74,.35)', 5, 10, true), 2),
  concrete: () => canvasTex(256, speckle('#C4C5C3', 0.07, 2600), 4),
  tile: () => canvasTex(256, joints('#E9EBEA', 'rgba(120,130,138,.45)', 4, 4), 1.2),
  wallTile: () => canvasTex(256, joints('#DDE8EA', 'rgba(110,135,145,.4)', 4, 8), 1.2),
  wood: () => canvasTex(256, (g, s, r) => { g.fillStyle = '#A9784A'; g.fillRect(0, 0, s, s); for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(60,30,10,${0.05 + r() * 0.14})`; g.fillRect(0, i * s / 8, s, s / 8 - 2); g.fillStyle = 'rgba(40,20,5,.45)'; g.fillRect(0, (i + 1) * s / 8 - 2, s, 2); } }, 1.6),
  carpet: () => canvasTex(256, joints('#8E9AA8', 'rgba(60,70,84,.18)', 4, 4), 4),
  roof: () => canvasTex(256, joints('#FFFFFF', 'rgba(0,0,0,.4)', 8, 6, true), 2.4),
};
const texCache = {};
const tex = (k) => texCache[k] || (texCache[k] = TEX[k]());

/* ---------------- bahan ---------------- */
// Nama bahan -> { c: warna, r: kekasaran, m: logam, o: transparansi, t: tekstur }
const MATS = {
  grass: { t: 'grass', r: 1 }, asphalt: { t: 'asphalt', r: 0.95 }, paver: { t: 'paver', r: 0.9 }, concrete: { t: 'concrete', r: 0.9 },
  tile: { t: 'tile', r: 0.35 }, wallTile: { t: 'wallTile', r: 0.4 }, wood: { t: 'wood', r: 0.7 }, carpet: { t: 'carpet', r: 1 },
  white: { c: '#F4F2EC', r: 0.85 }, plaster: { c: '#EAE4D8', r: 0.9 }, grey: { c: '#9BA1A8', r: 0.8 }, dark: { c: '#2E343C', r: 0.6 },
  context: { c: '#D9D8D2', r: 0.95 }, contextRoof: { c: '#B9A79A', r: 0.95 }, frame: { c: '#3A424C', r: 0.5, m: 0.4 }, steel: { c: '#C9CED4', r: 0.25, m: 0.9 },
  glass: { c: '#7FA9C6', r: 0.06, m: 0.65 }, line: { c: '#F7F7F2', r: 0.8 }, curb: { c: '#D8D6CE', r: 0.9 }, soil: { c: '#7B624A', r: 1 },
  trunk: { c: '#6A4F38', r: 1 }, leafA: { c: '#4F8A3C', r: 1 }, leafB: { c: '#6BA04A', r: 1 }, leafC: { c: '#3E7437', r: 1 },
  skin: { c: '#C68E63', r: 0.8 }, hair: { c: '#2B2320', r: 1 }, rubber: { c: '#22262B', r: 0.8 }, red: { c: '#D22B2B', r: 0.35 }, yellow: { c: '#F2B31B', r: 0.7 },
  blue: { c: '#1F62C9', r: 0.7 }, green: { c: '#1F9D5B', r: 0.6 }, porcelain: { c: '#FBFCFC', r: 0.12 }, water: { c: '#2F7FC4', r: 0.3 },
  zone: { c: '#3DD68C', r: 1, o: 0.24 }, zoneBad: { c: '#FF4D4D', r: 1, o: 0.32 }, zoneNeutral: { c: '#3D8BFF', r: 1, o: 0.35 },
};
const matCache = new Map();
/** Bahan menurut nama, atau warna bebas '#rrggbb' (boleh diikuti |kekasaran|logam|transparansi|pendar). 'roof:#hex' = genteng berwarna. */
export function mat(name) {
  let m = matCache.get(name);
  if (m) return m;
  let d = MATS[name];
  if (!d && name.startsWith('roof:')) d = { c: name.slice(5), t: 'roof', r: 0.8 };
  if (!d) { const [c, r, me, o, e] = name.split('|'); d = { c, r: r ? Number(r) : 0.8, m: me ? Number(me) : 0, o: Number(o) || 0, e: Number(e) || 0 }; }
  m = new T.MeshStandardMaterial({ color: d.c || '#ffffff', roughness: d.r == null ? 0.85 : d.r, metalness: d.m || 0, map: d.t ? tex(d.t) : null });
  if (d.o) { m.transparent = true; m.opacity = d.o; m.depthWrite = false; }
  if (d.e) { m.emissive.set(d.c); m.emissiveIntensity = d.e; }
  matCache.set(name, m);
  return m;
}

/* ---------------- penggabung geometri ---------------- */
// Semua benda dengan bahan yang sama menjadi satu mesh, jadi ribuan jendela dan perabot hanya butuh puluhan draw call.
const QUADS = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
export class Kit {
  constructor() { this.parts = new Map(); this.sprites = []; }
  part(m) { let p = this.parts.get(m); if (!p) this.parts.set(m, p = { pos: [], nor: [], uv: [], idx: [] }); return p; }
  vert(p, x, y, z, nx, ny, nz) {
    p.pos.push(x, y, z); p.nor.push(nx, ny, nz);
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    if (ay >= ax && ay >= az) p.uv.push(x, -z); else if (ax >= az) p.uv.push(z, y); else p.uv.push(x, y);
  }
  /** Prisma delapan titik: empat titik bawah berurutan, lalu empat titik atas yang bersesuaian. */
  hex(m, v) {
    const p = this.part(m);
    const c = [0, 1, 2].map((k) => v.reduce((s, q) => s + q[k], 0) / 8);
    for (const q of QUADS) {
      const [a, b, d, e] = q.map((i) => v[i]);
      const u = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], w = [e[0] - b[0], e[1] - b[1], e[2] - b[2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = Math.hypot(...n);
      if (l < 1e-9) continue;
      n = n.map((x) => x / l);
      const mid = [0, 1, 2].map((k) => (a[k] + b[k] + d[k] + e[k]) / 4 - c[k]);
      const flip = mid[0] * n[0] + mid[1] * n[1] + mid[2] * n[2] < 0;
      if (flip) n = n.map((x) => -x);
      const s = p.pos.length / 3;
      for (const t of [a, b, d, e]) this.vert(p, t[0], t[1], t[2], n[0], n[1], n[2]);
      if (flip) p.idx.push(s, s + 2, s + 1, s, s + 3, s + 2); else p.idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    }
  }
  /** Balok dari sudut (x0, y0, z0) ke (x1, y1, z1). */
  box(m, x0, y0, z0, x1, y1, z1) {
    if (x1 - x0 <= 1e-6 || y1 - y0 <= 1e-6 || z1 - z0 <= 1e-6) return;
    this.hex(m, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]);
  }
  /** Balok berpusat di (x, z), berdiri di y, diputar rot radian terhadap sumbu tegak. */
  rbox(m, x, y, z, w, h, d, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const q = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]);
    this.hex(m, [...q.map(([a, b]) => [a, y, b]), ...q.map(([a, b]) => [a, y + h, b])]);
  }
  /** Batang persegi setebal t dari titik a ke titik b (pegangan rambat, garis jalur). */
  bar(m, a, b, t) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
    if (l < 1e-6) return;
    const u = d.map((x) => x / l), h = t / 2;
    const s = Math.abs(u[1]) > 0.95 ? [1, 0, 0] : [u[2], 0, -u[0]];
    const sl = Math.hypot(...s), p = s.map((x) => x / sl);
    const q = [p[1] * u[2] - p[2] * u[1], p[2] * u[0] - p[0] * u[2], p[0] * u[1] - p[1] * u[0]];
    const ring = (o) => [[-h, -h], [h, -h], [h, h], [-h, h]].map(([i, j]) => [0, 1, 2].map((k) => o[k] + p[k] * i + q[k] * j));
    this.hex(m, [...ring(a), ...ring(b)]);
  }
  /** Tempelkan geometri three.js: digeser, diskalakan, dan diputar terhadap sumbu tegak. */
  geo(m, g, x, y, z, sx = 1, sy = sx, sz = sx, rot = 0) {
    const p = this.part(m), P = g.attributes.position, N = g.attributes.normal, s = p.pos.length / 3, c = Math.cos(rot), q = Math.sin(rot);
    for (let i = 0; i < P.count; i++) {
      const a = P.getX(i) * sx, b = P.getY(i) * sy, d = P.getZ(i) * sz;
      let n = [N.getX(i) / sx, N.getY(i) / sy, N.getZ(i) / sz]; const l = Math.hypot(...n) || 1; n = n.map((t) => t / l);
      this.vert(p, x + a * c + d * q, y + b, z - a * q + d * c, n[0] * c + n[2] * q, n[1], -n[0] * q + n[2] * c);
    }
    for (let i = 0; i < g.index.count; i++) p.idx.push(s + g.index.getX(i));
  }
  cyl(m, x, y, z, r, h) { this.geo(m, G.cyl(), x, y, z, r, h, r); }
  ball(m, x, y, z, r, ry = r) { this.geo(m, G.ball(), x, y, z, r, ry, r); }
  label(text, x, y, z, size = 1, color = '#12306B') { const s = label(text, color); s.scale.multiplyScalar(size); s.position.set(x, y, z); this.sprites.push(s); }
  /** Bangun mesh ke dalam grup. Zona transparan tidak melempar bayangan. */
  build(group = new T.Group()) {
    for (const [name, p] of this.parts) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p.pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(p.nor, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(p.uv, 2));
      g.setIndex(p.idx);
      const mt = mat(name), mesh = new T.Mesh(g, mt);
      mesh.castShadow = !mt.transparent; mesh.receiveShadow = !mt.transparent;
      group.add(mesh);
    }
    for (const s of this.sprites) group.add(s);
    return group;
  }
}
const geoCache = {};
const G = {
  cyl: () => geoCache.cyl || (geoCache.cyl = new T.CylinderGeometry(1, 1, 1, 18).translate(0, 0.5, 0)),
  wheel: () => geoCache.wheel || (geoCache.wheel = new T.CylinderGeometry(1, 1, 1, 22).rotateZ(Math.PI / 2)),
  ball: () => geoCache.ball || (geoCache.ball = new T.SphereGeometry(1, 12, 9)),
  cone: () => geoCache.cone || (geoCache.cone = new T.ConeGeometry(1, 1, 16).translate(0, 0.5, 0)),
};
export const GEO = G;

export function label(text, color) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = '700 40px "Plus Jakarta Sans", system-ui, sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 44; c.width = w; c.height = 68;
  g.font = font; g.fillStyle = color; g.beginPath(); if (g.roundRect) g.roundRect(0, 0, w, 68, 18); else g.rect(0, 0, w, 68); g.fill();
  g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 22, 36);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, toneMapped: false }));
  s.scale.set(w / 68, 1, 1); s.renderOrder = 20; s.userData.own = true;
  return s;
}

/* ---------------- benda pengisi ---------------- */
export function tree(k, x, z, h, r, y = 0) {
  const lm = ['leafA', 'leafB', 'leafC'][Math.floor(r() * 3)], w = h * 0.26;
  k.cyl('trunk', x, y, z, h * 0.025 + 0.04, h * 0.55);
  k.ball(lm, x, y + h * 0.66, z, w, h * 0.25);
  k.ball(lm, x + w * 0.55, y + h * 0.56, z + w * (r() - 0.5), w * 0.7, h * 0.17);
  k.ball(lm, x - w * 0.5, y + h * 0.58, z - w * (r() - 0.3), w * 0.72, h * 0.18);
}
export function shrub(k, x, z, r, y = 0) { k.ball(r() > 0.5 ? 'leafB' : 'leafC', x, y + 0.25, z, 0.45 + r() * 0.2, 0.4); }

const CAR = ['#E9EBEE|.3|.3', '#2F3742|.3|.4', '#A7ADB5|.25|.6', '#A32A2A|.3|.3', '#28508F|.3|.4', '#D9D2C0|.3|.3'];
/** Mobil 4,3 × 1,75 m; rot 0 = memanjang arah z. */
export function car(k, x, z, rot, r, y = 0) {
  const m = CAR[Math.floor(r() * CAR.length)], c = Math.cos(rot), s = Math.sin(rot);
  const P = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  const prism = (mt, y0, y1, w0, l0a, l0b, w1, l1a, l1b) => {
    const q0 = [P(-w0, l0a), P(w0, l0a), P(w0, l0b), P(-w0, l0b)], q1 = [P(-w1, l1a), P(w1, l1a), P(w1, l1b), P(-w1, l1b)];
    k.hex(mt, [...q0.map(([a, b]) => [a, y + y0, b]), ...q1.map(([a, b]) => [a, y + y1, b])]);
  };
  prism(m, 0.28, 0.85, 0.87, -2.15, 2.15, 0.84, -2.05, 2.1);
  prism('#1C2530|.1|.6', 0.85, 1.36, 0.8, -1.05, 1.75, 0.66, -0.5, 1.3);
  prism(m, 1.36, 1.43, 0.67, -0.52, 1.32, 0.64, -0.45, 1.25);
  for (const [a, b] of [[-0.8, -1.35], [0.8, -1.35], [-0.8, 1.3], [0.8, 1.3]]) { const [px, pz] = P(a, b); k.geo('rubber', G.wheel(), px, y + 0.32, pz, 0.2, 0.32, 0.32, rot); }
}

const SHIRT = ['#2F6FB5', '#C8553D', '#E0A83A', '#3E8E6E', '#7A5AA6', '#E8E4DA'];
export function person(k, x, z, r, y = 0) {
  const s = SHIRT[Math.floor(r() * SHIRT.length)], h = 0.94 + r() * 0.1, a = r() * 6;
  const c = Math.cos(a) * 0.09, d = Math.sin(a) * 0.09;
  k.cyl('dark', x + c, y, z + d, 0.075, 0.82 * h); k.cyl('dark', x - c, y, z - d, 0.075, 0.82 * h);
  k.geo(s, G.cyl(), x, y + 0.8 * h, z, 0.2, 0.62 * h, 0.14, a);
  k.ball('skin', x, y + 1.58 * h, z, 0.105, 0.13); k.ball('hair', x, y + 1.63 * h, z, 0.11, 0.1);
}
/** Pengguna kursi roda menghadap sumbu -z sebelum diputar rot. Lebar kursi 0,7 m. */
export function wheelchair(k, x, z, rot, r, y = 0) {
  const c = Math.cos(rot), s = Math.sin(rot), P = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  const b = (m, a, yy, d, w, h, l) => { const [px, pz] = P(a, d); k.rbox(m, px, y + yy, pz, w, h, l, rot); };
  for (const a of [-0.31, 0.31]) {
    let [px, pz] = P(a, 0.1); k.geo('rubber', G.wheel(), px, y + 0.31, pz, 0.04, 0.31, 0.31, rot); k.geo('steel', G.wheel(), px, y + 0.31, pz, 0.05, 0.25, 0.25, rot);
    [px, pz] = P(a * 0.8, -0.38); k.geo('rubber', G.wheel(), px, y + 0.09, pz, 0.04, 0.09, 0.09, rot);
  }
  b('blue', 0, 0.46, 0, 0.46, 0.06, 0.46); b('blue', 0, 0.5, 0.24, 0.46, 0.46, 0.05);
  b('steel', 0, 0.12, -0.55, 0.4, 0.03, 0.2);
  b('dark', -0.1, 0.52, -0.12, 0.14, 0.14, 0.5); b('dark', 0.1, 0.52, -0.12, 0.14, 0.14, 0.5);
  b('dark', -0.1, 0.14, -0.4, 0.12, 0.42, 0.12); b('dark', 0.1, 0.14, -0.4, 0.12, 0.42, 0.12);
  b(SHIRT[Math.floor(r() * SHIRT.length)], 0, 0.6, 0.12, 0.38, 0.5, 0.2);
  const [hx, hz] = P(0, 0.1); k.ball('skin', hx, y + 1.24, hz, 0.105, 0.13); k.ball('hair', hx, y + 1.29, hz, 0.112, 0.1);
}

/* ---------------- fasad ---------------- */
/** Bidang fasad satu sisi (U, S, T, B) dari massa { x0, z0, x1, z1 }: put(a0, a1, y0, y1, d0, d1, bahan),
 *  a = sepanjang fasad, d = keluar dari bidang fasad. */
export function face(k, q, side) {
  const len = side === 'U' || side === 'S' ? q.x1 - q.x0 : q.z1 - q.z0;
  const put = (a0, a1, y0, y1, d0, d1, m) => {
    if (side === 'U') k.box(m, q.x0 + a0, y0, q.z0 - d1, q.x0 + a1, y1, q.z0 - d0);
    else if (side === 'S') k.box(m, q.x0 + a0, y0, q.z1 + d0, q.x0 + a1, y1, q.z1 + d1);
    else if (side === 'B') k.box(m, q.x0 - d1, y0, q.z0 + a0, q.x0 - d0, y1, q.z0 + a1);
    else k.box(m, q.x1 + d0, y0, q.z0 + a0, q.x1 + d1, y1, q.z0 + a1);
  };
  return { len, put };
}

/** Jendela berulang di satu sisi. o: { wwr 0..1, mod, glass, frame, shade (P/H), y, fh, floors, skip(a0, a1, lantai) }. */
export function windows(k, q, side, o) {
  if (!(o.wwr > 0)) return;
  const f = face(k, q, side), n = Math.max(1, Math.round(f.len / (o.mod || 3))), m = f.len / n;
  const fw = Math.min(0.97, Math.sqrt(o.wwr * 1.4)), fh = Math.min(0.97, o.wwr / fw);
  const w = m * fw, h = o.fh * fh, t = 0.05;
  for (let i = 0; i < o.floors; i++) for (let j = 0; j < n; j++) {
    const a0 = j * m + (m - w) / 2, a1 = a0 + w;
    if (o.skip && o.skip(a0, a1, i)) continue;
    const y0 = o.y + i * o.fh + (o.fh - h) * 0.52, y1 = y0 + h;
    f.put(a0, a1, y0, y1, -0.02, 0.03, o.glass || 'glass');
    const fr = o.frame || 'frame';
    f.put(a0 - t, a1 + t, y1, y1 + t, 0, 0.09, fr); f.put(a0 - t, a1 + t, y0 - t, y0, 0, 0.12, fr);
    f.put(a0 - t, a0, y0, y1, 0, 0.09, fr); f.put(a1, a1 + t, y0, y1, 0, 0.09, fr);
    if (w > 1.3) f.put((a0 + a1) / 2 - 0.025, (a0 + a1) / 2 + 0.025, y0, y1, 0, 0.07, fr);
    if (o.shade) f.put(a0 - 0.15, a1 + 0.15, y1 + t, y1 + t + 0.1, 0, o.shade * h, o.shadeMat || 'white');
  }
}

/** Atap pelana di atas massa; bubungan searah sisi terpanjang. */
export function gable(k, q, y, rise, over, m, wall) {
  const x0 = q.x0 - over, x1 = q.x1 + over, z0 = q.z0 - over, z1 = q.z1 + over, t = 0.18;
  const alongX = q.x1 - q.x0 >= q.z1 - q.z0;
  const drop = over * rise / ((alongX ? q.z1 - q.z0 : q.x1 - q.x0) / 2);
  const slab = (e, c) => { // e = tepi bawah, c = bubungan
    const v = (yy) => (alongX ? [[x0, y - drop + yy, e], [x1, y - drop + yy, e], [x1, y + rise + yy, c], [x0, y + rise + yy, c]] : [[e, y - drop + yy, z0], [e, y - drop + yy, z1], [c, y + rise + yy, z1], [c, y + rise + yy, z0]]);
    k.hex(m, [...v(0), ...v(t)]);
  };
  const mid = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
  slab(alongX ? z0 : x0, mid); slab(alongX ? z1 : x1, mid);
  // dinding segitiga (sopi-sopi)
  if (alongX) k.hex(wall, [[q.x0, y, q.z0], [q.x1, y, q.z0], [q.x1, y, q.z1], [q.x0, y, q.z1], [q.x0, y + rise, mid], [q.x1, y + rise, mid], [q.x1, y + rise, mid + 0.001], [q.x0, y + rise, mid + 0.001]]);
  else k.hex(wall, [[q.x0, y, q.z0], [q.x1, y, q.z0], [q.x1, y, q.z1], [q.x0, y, q.z1], [mid, y + rise, q.z0], [mid + 0.001, y + rise, q.z0], [mid + 0.001, y + rise, q.z1], [mid, y + rise, q.z1]]);
}
/** Atap datar dengan parapet. */
export function flatRoof(k, q, y, m, wall, par = 0.7) {
  k.box(m, q.x0, y, q.z0, q.x1, y + 0.06, q.z1);
  const t = 0.2;
  k.box(wall, q.x0, y, q.z0, q.x1, y + par, q.z0 + t); k.box(wall, q.x0, y, q.z1 - t, q.x1, y + par, q.z1);
  k.box(wall, q.x0, y, q.z0 + t, q.x0 + t, y + par, q.z1 - t); k.box(wall, q.x1 - t, y, q.z0 + t, q.x1, y + par, q.z1 - t);
}
