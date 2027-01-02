// Perkakas model 3D BIMSim: elemen bangunan (dinding berlubang, pipa, duct, tray, tangga), penanda bernomor, dan
// perakit yang mengubah daftar elemen satu level menjadi model untuk penampil bersama (arsitek/js/viewer3d.js).
import * as T from '../../vendor/three-lite.min.js';
import { Kit, mat, label } from '../../arsitek/js/kit3d.js';

/** Warna disiplin, sama di semua level (legendanya di level3d.js). */
export const C = { ars: '#D9BE94|.85', str: '#8D98A8|.85', mek: '#3D8BFF|.45|.2', plb: '#2FA36B|.45|.1', cw: '#35C4D6|.45|.1', ele: '#F2B31B|.5|.2', fp: '#D9382E|.45|.1' };
const OK = '#35C77B|.6', BAD = '#FF4B4B|.6', SEL = '#FFC24A|.5';
const clamp = (x) => Math.min(1, Math.max(0, x));
export const ease = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/* ---------------- elemen ---------------- */
/** Dinding sepanjang sumbu ax ('x' atau 'z') dari p0 ke p1, as di q, tebal t. holes: [a0, a1, y0, y1]. */
export function wall(k, m, ax, p0, p1, q, t, y0, y1, holes = []) {
  const put = (a0, a1, b0, b1) => (ax === 'x' ? k.box(m, a0, b0, q - t / 2, a1, b1, q + t / 2) : k.box(m, q - t / 2, b0, a0, q + t / 2, b1, a1));
  let a = p0;
  for (const h of [...holes].sort((u, v) => u[0] - v[0])) { put(a, h[0], y0, y1); put(h[0], h[1], y0, h[2]); put(h[0], h[1], h[3], y1); a = h[1]; }
  put(a, p1, y0, y1);
}
/** Pelat dengan lubang persegi panjang [x0, z0, x1, z1]. */
export function slab(k, m, x0, z0, x1, z1, y0, y1, hole) {
  if (!hole) { k.box(m, x0, y0, z0, x1, y1, z1); return; }
  const h = [Math.max(x0, hole[0]), Math.max(z0, hole[1]), Math.min(x1, hole[2]), Math.min(z1, hole[3])];
  k.box(m, x0, y0, z0, x1, y1, h[1]); k.box(m, x0, y0, h[3], x1, y1, z1); k.box(m, x0, y0, h[1], h[0], y1, h[3]); k.box(m, h[2], y0, h[1], x1, y1, h[3]);
}
/** Pipa bulat dari a ke b. */
export function tube(k, m, a, b, r, n = 14) {
  const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); if (l < 1e-6) return;
  const u = d.map((v) => v / l), s = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  let e = cr(u, s); const el = Math.hypot(...e); e = e.map((v) => v / el); const f = cr(u, e), p = k.part(m), o = p.pos.length / 3;
  for (let i = 0; i <= n; i++) {
    const t = i / n * Math.PI * 2, v = [0, 1, 2].map((j) => e[j] * Math.cos(t) + f[j] * Math.sin(t));
    for (const c of [a, b]) k.vert(p, c[0] + v[0] * r, c[1] + v[1] * r, c[2] + v[2] * r, ...v);
  }
  for (let i = 0; i < n; i++) { const q = o + i * 2; p.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  for (const [c, w] of [[a, -1], [b, 1]]) { // tutup ujung
    const q = p.pos.length / 3; k.vert(p, ...c, ...u.map((v) => v * w));
    for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2; k.vert(p, ...[0, 1, 2].map((j) => c[j] + (e[j] * Math.cos(t) + f[j] * Math.sin(t)) * r), ...u.map((v) => v * w)); }
    for (let i = 1; i <= n; i++) { if (w > 0) p.idx.push(q, q + i, q + i + 1); else p.idx.push(q, q + i + 1, q + i); }
  }
}
/** Pipa dengan sambungan tiap 2 m. */
export function pipe(k, m, a, b, r) {
  tube(k, m, a, b, r); const l = Math.hypot(...b.map((v, i) => v - a[i]));
  for (let s = 1; s < l; s += 2) { const at = (q) => a.map((v, i) => v + (b[i] - v) * q / l); tube(k, m, at(s), at(Math.min(l, s + 0.12)), r * 1.22); }
}
/** Duct persegi mendatar (y = as) sepanjang ax, dengan flens tiap 1,2 m. */
export function duct(k, ax, p0, p1, q, y, w, h, m = C.mek) {
  const put = (a0, a1, e) => (ax === 'x' ? k.box(m, a0, y - h / 2 - e, q - w / 2 - e, a1, y + h / 2 + e, q + w / 2 + e) : k.box(m, q - w / 2 - e, y - h / 2 - e, a0, q + w / 2 + e, y + h / 2 + e, a1));
  put(p0, p1, 0); for (let a = p0; a <= p1 - 0.04; a += 1.2) put(a, a + 0.04, 0.025);
}
/** Kabel tray terbuka berisi kabel. */
export function tray(k, ax, p0, p1, q, y, w = 0.3, m = C.ele) {
  const put = (mm, a0, a1, b0, b1, c0, c1) => (ax === 'x' ? k.box(mm, a0, b0, q + c0, a1, b1, q + c1) : k.box(mm, q + c0, b0, a0, q + c1, b1, a1));
  put(m, p0, p1, y - 0.05, y + 0.05, -w / 2, -w / 2 + 0.02); put(m, p0, p1, y - 0.05, y + 0.05, w / 2 - 0.02, w / 2);
  for (let a = p0; a < p1; a += 0.25) put(m, a, a + 0.05, y - 0.05, y - 0.03, -w / 2, w / 2);
  for (let i = 0; i < 4; i++) { const c = -w / 2 + 0.05 + i * (w - 0.1) / 3.4; put(['dark', '#7A3B1E', 'dark', '#2F4F8F'][i], p0, p1, y - 0.03, y - 0.005, c, c + 0.035); }
}
/** Tangga lurus sepanjang z dari (z0, y0) ke (z1, y1). */
export function stair(k, m, x0, x1, z0, z1, y0, y1) {
  const n = Math.max(3, Math.round((y1 - y0) / 0.18)), dz = (z1 - z0) / n, dy = (y1 - y0) / n;
  for (let i = 0; i < n; i++) { const a = z0 + i * dz, b = a + dz, y = y0 + (i + 1) * dy; k.box(m, x0, Math.max(y0, y - dy - 0.14), Math.min(a, b), x1, y, Math.max(a, b)); }
  k.bar('steel', [x0 + 0.05, y0 + 0.95, z0], [x0 + 0.05, y1 + 0.95, z1], 0.04);
  for (let i = 0; i <= n; i += 3) k.bar('steel', [x0 + 0.05, y0 + i * dy, z0 + i * dz], [x0 + 0.05, y0 + i * dy + 0.95, z0 + i * dz], 0.025);
}
/** Pintu satu daun di dinding sepanjang x, engsel di x0; open = sudut bukaan (radian). */
export function door(k, m, x0, w, z, y, h = 2.1, open = 0, frame = '#3A424C|.5|.4') {
  k.box(frame, x0 - 0.05, y, z - 0.09, x0, y + h + 0.05, z + 0.09); k.box(frame, x0 + w, y, z - 0.09, x0 + w + 0.05, y + h + 0.05, z + 0.09); k.box(frame, x0, y + h, z - 0.09, x0 + w, y + h + 0.05, z + 0.09);
  const c = Math.cos(open), s = Math.sin(open);
  k.rbox(m, x0 + c * w / 2, y, z + s * w / 2, w, h, 0.045, -open);
  k.rbox('steel', x0 + c * w * 0.88, y + 1, z + s * w * 0.88, 0.1, 0.03, 0.14, -open);
}
export function diffuser(k, x, y, z, s = 0.6) { k.box('white', x - s / 2, y - 0.02, z - s / 2, x + s / 2, y + 0.03, z + s / 2); for (let i = 1; i < 4; i++) { const q = s / 2 * (1 - i / 4); k.box('grey', x - q, y - 0.03, z - q, x + q, y - 0.018 - i * 0.002, z + q); k.box('white', x - q + 0.02, y - 0.036, z - q + 0.02, x + q - 0.02, y - 0.02, z + q - 0.02); } }
export function sprinkler(k, x, y, z, m = C.fp) { tube(k, m, [x, y, z], [x, y + 0.25, z], 0.018); k.cyl('steel', x, y - 0.05, z, 0.022, 0.05); k.cyl('steel', x, y - 0.06, z, 0.06, 0.008); }

/* ---------------- penanda ---------------- */
function pin(n, color, mark, ring) {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  g.beginPath(); g.arc(48, 48, 38, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = ring ? 9 : 5; g.strokeStyle = ring ? '#FFD978' : '#fff'; g.stroke();
  g.fillStyle = '#fff'; g.font = '800 42px "Plus Jakarta Sans", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 48, 51);
  if (mark) { g.beginPath(); g.arc(77, 19, 17, 0, 7); g.fillStyle = '#fff'; g.fill(); g.fillStyle = color; g.font = '900 28px system-ui, sans-serif'; g.fillText(mark, 77, 21); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, toneMapped: false, sizeAttenuation: false }));
  s.scale.set(0.056, 0.056, 1); s.renderOrder = ring ? 23 : 21; s.userData.own = true; return s;
}
function tag(text, color) { const s = label(text, color); s.material.sizeAttenuation = false; s.scale.multiplyScalar(0.036); s.center.set(0.5, -0.95); s.renderOrder = 22; return s; }

/* ---------------- perakit ---------------- */
const grp = (fn) => { const k = new Kit(); fn(k); return k.build(); };
const paint = (g, name) => g && g.traverse((o) => {
  if (!o.isMesh) return; const m0 = o.userData.m0 || (o.userData.m0 = o.material);
  o.material = !name ? m0 : m0.transparent ? mat(name === BAD ? 'zoneBad' : name === SEL ? 'zoneNeutral' : 'zone') : mat(name);
});

/**
 * Rakit model dari adegan. S: { r, views, base: { nama: Kit }, items, month, run, assemble }.
 * items[id]: { at (penanda), eye (titik yang dilihat), dir, r, show, near, a(k), b(k) bagian yang bergeser, move: [dx, dy, dz],
 *   fix(k) pengganti b setelah diperbaiki, gone: b hilang setelah diperbaiki, clear: elemen lain yang disembunyikan saat disorot, lift (tampilan terurai), tag, tagFix, local(k), dup }.
 * Warna benar/salah dan perbaikan hanya dipakai bila R terisi, supaya model tidak membocorkan jawaban sebelum diperiksa.
 */
export function assemble(sc, S, design, R, focusId) {
  const items = new T.Group(), groups = {}, list = [], pins = [], focus = {}, lifts = [];
  for (const [n, k] of Object.entries(S.base)) { groups[n] = k instanceof Kit ? k.build() : k; if (S.lift && S.lift[n]) lifts.push([groups[n], S.lift[n]]); }
  const milik = (id) => `i:${id}`, wrong = new Set(R ? R.kriteria.flatMap((c) => c.salahRows) : []), kind = sc.kind, exAll = S.focusEx || 0, pisah = kind === 'clash'; // clash: tiap pasangan elemen bisa tampil sendiri
  sc.rows.forEach((row, i) => {
    const o = S.items[row.id], g = new T.Group(), v = design[row.id] || {}, it = { row, o, g, ok: R ? !wrong.has(row.id) : null };
    it.issue = kind === 'review' ? row.ans.temuan !== 'ok' : kind === 'clash' && row.ans.status === 'asli';
    for (const p of ['a', 'b', 'fix']) if (o[p]) { it[p] = grp(o[p]); g.add(it[p]); }
    if (it.fix) it.fix.visible = false;
    const filled = sc.cols.filter((c) => row.ans[c.f] !== undefined || kind !== 'ifc').filter((c) => !c.need || v[c.need.f] === c.need.v).every((c) => v[c.f]);
    const flag = kind === 'clash' ? v.status === 'asli' : kind === 'review' && v.temuan && v.temuan !== 'ok';
    const sel = focusId === row.id, before = [flag ? '#D9534F' : filled ? '#3D8BFF' : '#5B6787', '', sel], after = it.ok ? ['#1F9D5B', '✓', sel] : ['#D9382E', '✗', sel];
    it.pin0 = pin(i + 1, ...(R ? ['#5B6787', '', false] : before)); it.pin1 = R ? pin(i + 1, ...after) : null;
    it.t0 = o.tag ? tag(o.tag, '#12306B') : null; it.t1 = o.tagFix ? tag(o.tagFix, '#14734A') : null;
    for (const s of [it.pin0, it.pin1, it.t0, it.t1]) if (s) { s.position.set(...o.at); g.add(s); }
    if (pisah) groups[milik(row.id)] = g; else items.add(g); if (o.lift) lifts.push([g, o.lift]);
    if (o.local) { const c = groups[`c:${row.id}`] = grp(o.local); c.traverse((m) => { m.castShadow = false; }); } // pelat di atas kepala tidak menggelapkan ruang
    const e = o.eye || o.at;
    focus[row.id] = { id: row.id, at: [e[0], e[1] + (o.lift || 0) * exAll, e[2]], dir: o.dir || [0.7, 0.6, 1], r: o.r || 2, show: pisah ? [...(o.show || [`c:${row.id}`]), milik(row.id), ...(o.dup ? [milik(o.dup)] : [])] : null, near: o.near || 0.15, ex: exAll, noGround: o.noGround };
    const w = new T.Vector3(); pins.push({ id: row.id, pos: () => it.pin0.getWorldPosition(w) });
    list.push(it);
  });
  if (!pisah) groups.items = items;
  const views = S.views.map((v) => (v.show ? { ...v, show: v.show.flatMap((n) => (n === 'items' ? sc.rows.map((x) => milik(x.id)) : [n])) } : v));
  const byId = Object.fromEntries(list.map((x) => [x.row.id, x]));
  /** u = 0 keadaan sekarang, 1 = sudah diperbaiki. */
  const mend = (it, u) => {
    if (it.b) { if (it.o.move) it.b.position.set(...it.o.move.map((d) => d * ease(u))); it.b.visible = it.fix ? u < 0.5 : !(it.o.gone && u >= 1); }
    if (it.fix) it.fix.visible = u >= 0.5;
  };
  const tags = (it, on, fixed) => { if (it.t0) it.t0.visible = on && !(fixed && it.t1); if (it.t1) it.t1.visible = on && fixed; };
  const tint = (it, name) => { for (const p of [it.a, it.b, it.fix]) paint(p, name); };
  const final = () => { for (const it of list) {
    const f = !!(R && it.ok && it.issue); mend(it, f ? 1 : 0); tags(it, it.row.id === focusId, f);
    if (it.pin1) { it.pin0.visible = false; it.pin1.visible = true; }
    it.g.visible = true; it.pin0.material.opacity = it.pin1 || !focusId || it.row.id === focusId ? 1 : 0.55;
    tint(it, kind === 'clash' ? null : R && !it.ok ? BAD : !R && it.row.id === focusId && kind === 'ifc' ? SEL : null);
  }
  const f = !R && byId[focusId]; if (f && f.o.clear) for (const id of f.o.clear) byId[id].g.visible = false; };
  final();
  const explode = (e) => { for (const [g, h] of lifts) g.position.y = h * e; };
  const run = S.run ? S.run(byId, R) : null; if (run) { groups.run = run.group; run.group.visible = false; }

  let anim = null;
  if (R) {
    const tour = !S.still, step = tour ? 1.25 : 0.55, n = list.length, tEnd = n * step, over = views.find((v) => v.id === (S.end || views[0].id));
    const tail = run ? run.dur : S.lift ? 2 : 1;
    anim = {
      view: tour ? views[0].id : S.still, after: over.id, dur: tEnd + tail + 0.6,
      step(s, API) {
        const i = Math.min(n - 1, Math.floor(s / step)), u = s / step - i, done = s >= tEnd;
        if (!done && tour && API) API.look(i ? focus[list[i - 1].row.id] : views[0], focus[list[i].row.id], ease(u / 0.42));
        list.forEach((it, j) => {
          const now = j === i && !done, past = j < i || done, k = past ? 1 : now ? u : 0, hit = k > (tour ? 0.45 : 0.1);
          it.pin0.visible = !hit && (!tour || now); it.pin1.visible = hit && (!tour || now || done);
          mend(it, it.ok && it.issue ? clamp((k - 0.5) / 0.32) : 0);
          tags(it, now && tour, it.ok && it.issue && k > 0.6);
          tint(it, now && hit && (!tour || k < 0.66) ? (it.ok ? OK : BAD) // kilat sebentar, lalu warna disiplin kembali
            : past && !it.ok && kind !== 'clash' ? BAD : null);
        });
        if (done && API) {
          const q = (s - tEnd) / tail;
          if (tour && run && q < 0.85) API.look(run.view, run.view, 1); else if (tour) API.look(focus[list[n - 1].row.id], over, ease(run ? (q - 0.85) / 0.15 : q));
          if (S.lift) API.explode(1 - ease(q));
          if (run) { run.group.visible = true; run.step(clamp(q)); }
        }
      },
      end(API) { if (run) run.group.visible = false; final(); if (API) API.explode(over.ex || 0); },
    };
  }
  return { groups, views, r: S.r, anim, focus, pins, explode: lifts.length ? explode : null, sun: S.sun, month: S.month, hint: 'Ketuk nomor untuk menyorot elemennya. Seret untuk memutar, cubit atau klik lalu gulir untuk memperbesar.', items: byId };
}
