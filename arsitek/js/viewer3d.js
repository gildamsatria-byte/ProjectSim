// Penampil model 3D bersama ArsitekSim dan BIMSim: satu kanvas WebGL yang dipindahkan ke soal yang sedang dibuka, sudut
// pandang, matahari Jakarta menurut jam dan bulan, animasi setelah diuji, dan simpan gambar. Digambar hanya saat ada
// perubahan. Tiap aplikasi memanggil setup() dengan pembuat modelnya (arsitek/js/view3d.js, bim/js/view3d.js).
//
// Model: { groups, views, r, anim } ditambah pilihan BIMSim: focus = { id: sudut pandang } untuk menyorot satu elemen,
// pins = [{ id, pos() }] yang bisa diketuk, explode(e) untuk tampilan terurai, sun = false menyembunyikan penggeser jam.
import * as T from '../../vendor/three-lite.min.js';

let CFG = null;
/** cfg: { build(input), title(scn), foot(scn), url, file }. */
export function setup(cfg) { CFG = cfg; }

const LAT = -6.2 * Math.PI / 180, DECL = { des: -23.4, mar: 0, jun: 23.4 };
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let V = null, failed = false;

function skyTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d'), s = g.createLinearGradient(0, 0, 0, 512);
  [[0, '#4E8FD0'], [0.3, '#86B8E6'], [0.46, '#D3E6F4'], [0.5, '#DCE8EE'], [0.53, '#DCE8EE'], [0.56, '#C3CDBF'], [1, '#8C9886']].forEach(([o, k]) => s.addColorStop(o, k));
  g.fillStyle = s; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 26; i++) { // awan tipis
    const x = (i * 397) % 1024, y = 130 + ((i * 71) % 85), w = 50 + ((i * 53) % 90), q = g.createRadialGradient(x, y, 0, x, y, w);
    q.addColorStop(0, 'rgba(255,255,255,.34)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.save(); g.translate(0, y * 0.72); g.scale(1, 0.28); g.fillRect(x - w, y - w, w * 2, w * 2); g.restore();
  }
  const t = new T.CanvasTexture(c); t.mapping = 303; /* EquirectangularReflectionMapping */ t.colorSpace = T.SRGBColorSpace; return t;
}

function create() {
  const canvas = document.createElement('canvas');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.toneMapping = 7; /* NeutralToneMapping */ renderer.toneMappingExposure = 1.02;
  const scene = new T.Scene(), sky = skyTexture();
  scene.background = sky; scene.environment = sky; scene.environmentIntensity = 0.55; scene.fog = new T.Fog('#DCE8EE', 120, 420);
  scene.add(new T.HemisphereLight('#EAF3FF', '#8C9474', 0.55));
  const sun = new T.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; scene.add(sun, sun.target);
  const ground = new T.Mesh(new T.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#7FA35B', roughness: 1, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 40 })); ground.position.y = -0.08; ground.receiveShadow = true; scene.add(ground);
  const camera = new T.PerspectiveCamera(38, 16 / 9, 0.15, 2500), controls = new T.OrbitControls(camera, canvas);
  controls.maxPolarAngle = Math.PI * 0.495; controls.minDistance = 1.2; controls.enableZoom = false;
  canvas.style.touchAction = 'pan-y'; // geser vertikal tetap menggulir halaman di HP; geser mendatar memutar model
  canvas.tabIndex = 0; canvas.setAttribute('role', 'img');

  const wrap = document.createElement('div'); wrap.className = 'v3d a3d';
  const bar = document.createElement('div'); bar.className = 'v3d-bar';
  const skip = document.createElement('button'); skip.type = 'button'; skip.className = 'a3d-skip'; skip.textContent = 'Lewati animasi'; skip.hidden = true; skip.dataset.a3d = 'skip';
  wrap.append(canvas, skip, bar);
  V = { canvas, renderer, scene, sun, ground, camera, controls, wrap, bar, skip, scn: null, model: null, root: null, view: 'p', hour: 9.5, month: 'des', animHour: null, raf: 0, anim: null, tween: null, input: null };
  controls.addEventListener('change', draw);
  canvas.addEventListener('pointerdown', () => { controls.enableZoom = true; V.tween = null; });
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') controls.enableZoom = false; });
  wrap.addEventListener('click', onClick);
  wrap.addEventListener('input', onInput);
  let down = null; // ketukan (bukan seretan) pada penanda memilih elemennya
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) pick(e); down = null; });
  canvas.addEventListener('webglcontextrestored', draw);
  V.ro = new ResizeObserver(resize); V.ro.observe(wrap);
}

function pick(e) {
  const M = V.model; if (!M || !M.pins || !V.onPick || V.anim) return;
  const b = V.canvas.getBoundingClientRect(), p = new T.Vector3(); let best = null, near = 26;
  for (const q of M.pins) {
    p.copy(q.pos()).project(V.camera); if (p.z > 1) continue;
    const d = Math.hypot(b.left + (p.x + 1) / 2 * b.width - e.clientX, b.top + (1 - p.y) / 2 * b.height - e.clientY);
    if (d < near) { near = d; best = q.id; }
  }
  if (best) V.onPick(best);
}
function onClick(e) {
  const b = e.target.closest('[data-a3d],[data-view]'); if (!b) return;
  if (b.dataset.view) { setView(b.dataset.view, true); return; }
  const k = b.dataset.a3d;
  if (k === 'skip') finish(true);
  else if (k === 'play') play();
  else if (k === 'zin' || k === 'zout') { const t = V.controls.target, c = V.camera.position; c.sub(t).multiplyScalar(k === 'zin' ? 0.8 : 1.25).add(t); V.controls.update(); draw(); }
  else if (k === 'save') save();
}
function onInput(e) {
  if (e.target.dataset.a3d === 'hour') V.hour = Number(e.target.value); else if (e.target.dataset.a3d === 'month') V.month = e.target.value; else return;
  placeSun(); draw();
}
const clock = (h) => { const m = Math.round((h % 1) * 60); return `${String(Math.floor(h)).padStart(2, '0')}.${String(m).padStart(2, '0')}`; };

function renderBar() {
  const M = V.model, btn = (k, t, title = '') => `<button type="button" data-a3d="${k}"${title ? ` title="${title}" aria-label="${title}"` : ''}>${t}</button>`;
  V.bar.innerHTML = M.views.map((v) => `<button type="button" data-view="${v.id}" class="${v.id === V.view ? 'on' : ''}" aria-pressed="${v.id === V.view}">${v.label}</button>`).join('')
    + `<span class="a3d-sep"></span>${btn('zin', '+', 'Perbesar')}${btn('zout', '−', 'Perkecil')}${M.anim ? btn('play', '▶ Animasi') : ''}${btn('save', 'Simpan gambar')}
    ${M.sun === false ? '' : `<label class="a3d-sun">☀ <input type="range" min="6.5" max="17.5" step="0.25" value="${V.hour}" data-a3d="hour" aria-label="Jam matahari"><b>${clock(V.hour)}</b></label>`}
    ${M.season ? `<select data-a3d="month" aria-label="Bulan">${[['des', '21 Desember'], ['mar', '21 Maret'], ['jun', '21 Juni']].map(([k, t]) => `<option value="${k}" ${k === V.month ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}
    <span class="v3d-hint">${M.hint || 'Seret untuk memutar, cubit atau klik lalu gulir untuk memperbesar.'}</span>`;
}

/** Posisi matahari Jakarta menurut jam surya dan deklinasi bulan. */
function placeSun() {
  if (!V.model) return;
  const t = V.animHour == null ? V.hour : V.animHour, dl = DECL[V.model.season ? V.month : V.model.month || 'des'] * Math.PI / 180, h = (t - 12) * 15 * Math.PI / 180, r = V.model.r;
  const x = -Math.cos(dl) * Math.sin(h), y = Math.sin(LAT) * Math.sin(dl) + Math.cos(LAT) * Math.cos(dl) * Math.cos(h), n = Math.cos(LAT) * Math.sin(dl) - Math.sin(LAT) * Math.cos(dl) * Math.cos(h);
  const c = V.model.views[0].at, s = V.sun, low = Math.min(1, Math.max(0, y / 0.45));
  s.target.position.set(c[0], 0, c[2]); s.position.set(c[0] + x * r * 3, Math.max(0.09, y) * r * 3, c[2] - n * r * 3);
  s.color.setRGB(1, 0.72 + 0.25 * low, 0.48 + 0.44 * low); s.intensity = 1.3 + 2 * low;
  const k = s.shadow.camera; k.left = k.bottom = -r; k.right = k.top = r; k.near = r; k.far = r * 5.5; k.updateProjectionMatrix();
  const b = V.bar.querySelector('.a3d-sun b'), i = V.bar.querySelector('[data-a3d="hour"]'); if (b) b.textContent = clock(t); if (i && V.animHour != null) i.value = t;
}

function camera(v) {
  if (v.pos) return { p: new T.Vector3(...v.pos), t: new T.Vector3(...v.at) };
  const t = new T.Vector3(...v.at), a = V.camera.aspect, d = new T.Vector3(...v.dir).normalize();
  const dist = v.r / Math.tan(V.camera.fov * Math.PI / 360) * Math.max(0.78, 1.36 / a);
  return { p: d.multiplyScalar(dist).add(t), t };
}
const findView = (id) => V.model.views.find((x) => x.id === id) || (V.model.focus && V.model.focus[id]);
function applyShow(v) {
  for (const [n, g] of Object.entries(V.model.groups)) g.parent.visible = !v.show || v.show.includes(n);
  V.ground.visible = !v.noGround && (v.id !== 'b' || !V.model.groups.base);
}
function setView(id, smooth) {
  const v = findView(id) || V.model.views[0], from = V.view; V.view = v.id;
  applyShow(v);
  V.controls.maxPolarAngle = v.dir && v.dir[1] < 0 ? Math.PI * 0.8 : V.ground.visible ? Math.PI * 0.495 : Math.PI * 0.7;
  V.controls.maxDistance = V.model.r * 5; V.bar.querySelectorAll('[data-view]').forEach((b) => { const on = b.dataset.view === v.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  // bidang dekat mengikuti skala soal, supaya jalan dan rumput yang hampir sebidang tidak berkedip dari jauh
  V.camera.near = v.near ? v.near : v.show && !v.show.includes('site') && V.model.groups.wc ? 0.1 : Math.min(1.5, V.model.r * 0.015); V.camera.updateProjectionMatrix();
  const c = camera(v), old = findView(from), ex = v.ex || 0, jump = !old || String(old.show) !== String(v.show);
  if (smooth && !calm() && !jump) V.tween = { t0: performance.now(), p0: V.camera.position.clone(), c0: V.controls.target.clone(), e0: V.ex || 0, e1: ex, ...c };
  else { V.tween = null; explode(ex); V.camera.position.copy(c.p); V.controls.target.copy(c.t); V.controls.update(); }
  draw();
}

function explode(e) { V.ex = e; if (V.model.explode) V.model.explode(e); }

function resize() {
  if (!V || !V.wrap.isConnected) return;
  const w = V.wrap.clientWidth; if (!w) return;
  const h = Math.round(Math.max(240, Math.min(540, w * 0.6))), first = !V.w; if (w === V.w && h === V.h) return;
  V.w = w; V.h = h; V.renderer.setSize(w, h, false); V.canvas.style.height = `${h}px`; V.camera.aspect = w / h; V.camera.updateProjectionMatrix();
  if (first && V.model) setView(V.view, false); draw();
}

function draw() { if (V && !V.raf) V.raf = requestAnimationFrame(frame); }
function frame(now) {
  V.raf = 0;
  if (!V.wrap.isConnected) { finish(false); return; }
  if (V.input) rebuild();
  if (!V.model) return;
  if (V.tween) {
    const w = V.tween, u = Math.min(1, (now - w.t0) / 650), e = u * u * (3 - 2 * u);
    if (u >= 1) V.tween = null;
    V.camera.position.copy(w.p0).lerp(w.p, e); V.controls.target.copy(w.c0).lerp(w.t, e); V.controls.update(); if (w.e0 !== w.e1) explode(w.e0 + (w.e1 - w.e0) * e);
  }
  if (V.anim) {
    const s = Math.max(0, (now - V.anim.t0) / 1000);
    if (s >= V.model.anim.dur) finish(true); else V.model.anim.step(s, API);
  }
  V.renderer.render(V.scene, V.camera);
  if (V.tween || V.anim) draw();
}
const API = {
  sun(h) { V.animHour = h; placeSun(); },
  explode,
  /** Kamera di antara dua sudut pandang (u 0..1). Bila isi yang tampil berbeda, langsung pindah lalu mendekat. */
  look(a, b, u) {
    const q = camera(b); let p;
    if (!a || String(a.show) !== String(b.show)) p = { t: q.t, p: q.p.clone().sub(q.t).multiplyScalar(1.35).add(q.t) }; else p = camera(a);
    applyShow(b); V.controls.maxPolarAngle = Math.PI * 0.8;
    const n = b.near || 0.3; if (V.camera.near !== n) { V.camera.near = n; V.camera.updateProjectionMatrix(); }
    V.camera.position.copy(p.p).lerp(q.p, u); V.controls.target.copy(p.t).lerp(q.t, u); V.controls.update();
  },
};

/* ---------------- animasi ---------------- */
/** Jalankan animasi hasil uji. onDone(selesai) dipanggil sekali; selesai = false bila dibatalkan. */
function play(onDone = null) {
  if (V.input) rebuild();
  if (!V.model || !V.model.anim) { if (onDone) onDone(true); return; }
  finish(false);
  setView(V.model.anim.view, false);
  V.anim = { t0: performance.now() + 350, onDone }; V.skip.hidden = false; V.model.anim.step(0, API); draw();
}
function finish(ok) {
  if (!V || !V.anim) return;
  const a = V.anim; V.anim = null; V.skip.hidden = true;
  if (V.model && V.model.anim) { V.model.anim.end(API); if (V.model.anim.after) setView(V.model.anim.after, false); }
  draw(); if (a.onDone) a.onDone(ok);
}

/* ---------------- model ---------------- */
function drop(root) {
  root.traverse((o) => {
    if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); return; }
    if (o.geometry) o.geometry.dispose();
    const own = o.userData.own || (o.parent && (o.parent.userData.own || (o.parent.parent && o.parent.parent.userData.own)));
    if (own && o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
  });
}
function rebuild() {
  const { scn } = V.input, fresh = V.scn !== scn, tween = V.tween, model = CFG.build(V.input); V.onPick = V.input.onPick || null; V.input = null;
  if (V.root) { V.scene.remove(V.root); drop(V.root); }
  V.root = new T.Group();
  for (const g of Object.values(model.groups)) { const holder = new T.Group(); holder.add(g); V.root.add(holder); } // penampung = tampil menurut sudut pandang, isi = tampil menurut animasi
  V.scene.add(V.root); V.model = model; V.scn = scn; V.animHour = null;
  V.scene.fog.near = model.r * 3; V.scene.fog.far = model.r * 3 + 380;
  V.canvas.setAttribute('aria-label', `Model 3D ${CFG.title(scn)}`);
  const keep = !fresh && !!findView(V.view); if (!keep) V.view = model.views[0].id;
  if (fresh) { V.hour = 9.5; V.month = 'des'; }
  renderBar(); placeSun();
  if (keep) { const p = V.camera.position.clone(), t = V.controls.target.clone(); setView(V.view, false); V.camera.position.copy(p); V.controls.target.copy(t); V.controls.update(); if (tween) { explode(tween.e0); V.tween = tween; } } else setView(V.view, false);
}

/** Pasang penampil di slot dan tampilkan rancangan. input: { scn, design, result, heat }. false bila WebGL tidak ada. */
export function show3d(slot, input) {
  if (!slot || failed) return false;
  if (!V) { try { create(); } catch (e) { failed = true; V = null; slot.innerHTML = '<p class="small muted">Model 3D tidak bisa ditampilkan karena browser ini tidak mendukung WebGL. Soal tetap bisa dikerjakan dengan gambar 2D.</p>'; return false; } }
  if (V.wrap.parentNode !== slot) slot.replaceChildren(V.wrap);
  finish(false);
  V.input = { ...input, design: JSON.parse(JSON.stringify(input.design)) };
  resize(); draw();
  return true;
}
/** Arahkan kamera ke satu elemen (model.focus). */
export function focus3d(id) {
  if (!V || failed || !V.wrap.isConnected) return;
  if (V.input) rebuild();
  if (V.model && !V.anim && findView(id)) setView(id, true);
}
export function play3d(onDone) { if (!V || failed || calm() || !V.wrap.isConnected) return false; play(onDone); return true; }

/** Gambar diam beresolusi tetap dari sudut pandang sekarang (kanvas 2D). */
function still(w, h) {
  const r = V.renderer, pr = r.getPixelRatio(), c = document.createElement('canvas'); c.width = w; c.height = h;
  r.setPixelRatio(1); r.setSize(w, h, false); V.camera.aspect = w / h; V.camera.updateProjectionMatrix(); r.render(V.scene, V.camera);
  c.getContext('2d').drawImage(V.canvas, 0, 0);
  r.setPixelRatio(pr); V.w = 0; const v = V.model; V.model = null; resize(); V.model = v; draw();
  return c;
}
function save() {
  const c = still(1920, 1080), g = c.getContext('2d'), foot = CFG.foot(V.scn);
  g.fillStyle = 'rgba(11,20,51,.82)'; g.fillRect(0, 1010, 1920, 70); g.fillStyle = '#fff'; g.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif'; g.textBaseline = 'middle';
  g.fillText(foot, 36, 1046); g.textAlign = 'right'; g.fillText(CFG.url, 1884, 1046);
  const a = document.createElement('a'); a.download = `${CFG.file}-${V.scn}.png`; a.href = c.toDataURL('image/png'); a.click();
}
/** Dipakai skrip pembuat gambar kartu level (tools/render-arsitek.mjs, tools/render-bim.mjs). */
export function still3d(w, h, view, pins = false) { if (V.input) rebuild(); if (!pins) V.root.traverse((o) => { if (o.isSprite) o.visible = false; }); V.camera.aspect = w / h; if (view) setView(view, false); return still(w, h); }
