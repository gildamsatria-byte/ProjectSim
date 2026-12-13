// Model 3D skematik gedung kantor 4 lantai. Menggambarkan progres tiap paket pekerjaan dan kejadian minggu berjalan.
// Kanvas dibuat sekali dan dipindahkan ke slot setiap kali antarmuka digambar ulang, supaya konteks WebGL tetap hidup.
import * as T from '../vendor/three-lite.min.js';
import { ACTIVITIES, SCENARIO } from './data.js';

const W = 24, D = 14, H = 4; // ukuran gedung (m) dan tinggi lantai
const XS = [-12, -4, 4, 12], ZS = [-7, 0, 7];
const clamp01 = (v) => Math.max(0, Math.min(1, v));

let V = null; // keadaan tampilan tunggal

function mat(color, extra = {}) { return new T.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...extra }); }
function box(w, h, d, m, base = true) {
  const g = new T.BoxGeometry(w, h, d);
  if (base) g.translate(0, h / 2, 0);
  return new T.Mesh(g, m);
}
function tag(mesh, act) { mesh.userData.act = act; return mesh; }

function label(text, color = '#B23A2E') {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = '600 40px system-ui, sans-serif';
  const w = Math.ceil(ctx.measureText(text).width) + 48;
  c.width = w; c.height = 72;
  ctx.font = '600 40px system-ui, sans-serif';
  ctx.fillStyle = color; ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(0, 0, w, 72, 16); else ctx.rect(0, 0, w, 72);
  ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(text, 24, 38);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.set((w / 72) * 1.6, 1.6, 1);
  s.renderOrder = 10;
  return s;
}

function build(container) {
  const wrap = document.createElement('div');
  wrap.className = 'v3d';
  const canvas = document.createElement('canvas');
  const tip = document.createElement('div'); tip.className = 'v3d-tip'; tip.hidden = true;
  const bar = document.createElement('div'); bar.className = 'v3d-bar';
  bar.innerHTML = '<button type="button" data-v3d="spin">Putar otomatis</button><button type="button" data-v3d="reset">Reset kamera</button><span class="v3d-hint">Seret untuk memutar, gulir atau cubit untuk zoom, arahkan ke bagian gedung untuk detail</span>';
  const cap = document.createElement('div'); cap.className = 'v3d-cap';
  wrap.append(canvas, tip, bar, cap);
  container.appendChild(wrap);

  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new T.Scene();
  const sky = new T.Color('#DCE8F5');
  scene.background = sky.clone();
  scene.fog = new T.Fog(scene.background, 70, 140);
  const camera = new T.PerspectiveCamera(42, 2, 0.5, 400);
  const home = new T.Vector3(38, 30, 42);
  camera.position.copy(home);
  const controls = new T.OrbitControls(camera, canvas);
  controls.target.set(0, 7, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 18; controls.maxDistance = 110;
  controls.autoRotateSpeed = 0.8;

  scene.add(new T.HemisphereLight('#ffffff', '#8a8f80', 1.2));
  const sun = new T.DirectionalLight('#ffffff', 1.6); sun.position.set(30, 50, 20); scene.add(sun);

  // lokasi proyek
  const ground = new T.Mesh(new T.PlaneGeometry(90, 70), mat('#C9CFB8')); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; scene.add(ground);
  const grid = new T.GridHelper(90, 45, '#AEB59D', '#BCC2AA'); grid.position.y = 0.0; scene.add(grid);
  const fence = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(56, 2, 40)), new T.LineBasicMaterial({ color: '#7A8090' })); fence.position.set(0, 1, 2); scene.add(fence);
  const shed = box(8, 3.2, 5, mat('#8E99A8')); shed.position.set(-21, 0, 15); scene.add(tag(shed, 'gudang'));
  const office = box(6, 2.8, 3, mat('#F2F2EE')); office.position.set(18, 0, 16); scene.add(tag(office, 'kantor'));
  const stock = new T.Group(); stock.position.set(-14, 0, 15); scene.add(stock);
  for (let i = 0; i < 6; i++) { const b = box(1.6, 1, 1.6, mat(i % 2 ? '#B0753F' : '#7D8794')); b.position.set((i % 3) * 2, 0, Math.floor(i / 3) * 2); b.userData.act = 'gudang'; stock.add(b); }

  // pondasi (A1)
  const pit = new T.Mesh(new T.PlaneGeometry(W + 4, D + 4), mat('#8C7A62')); pit.rotation.x = -Math.PI / 2; pit.position.y = 0.01; scene.add(pit);
  const fdn = new T.Group(); scene.add(fdn);
  const fMat = mat('#9AA0A8');
  for (const x of XS) for (const z of ZS) { const p = tag(box(1.8, 0.8, 1.8, fMat), 'A1'); p.position.set(x, 0, z); fdn.add(p); }
  const fslab = tag(box(W + 1, 0.4, D + 1, fMat), 'A1'); fslab.position.y = 0; fdn.add(fslab);

  // struktur per lantai (A2: lantai 1-2, A3: lantai 3-4)
  const cMat = mat('#B9BEC6'), sMat = mat('#A7ADB6');
  const floors = [];
  for (let i = 0; i < 4; i++) {
    const act = i < 2 ? 'A2' : 'A3';
    const g = new T.Group(); g.position.y = i * H + 0.4; scene.add(g);
    const cols = [];
    for (const x of XS) for (const z of ZS) { const c = tag(box(0.6, H, 0.6, cMat), act); c.position.set(x, 0, z); g.add(c); cols.push(c); }
    const slab = tag(box(W + 0.6, 0.35, D + 0.6, sMat), act); slab.position.y = H - 0.35; g.add(slab);
    // dinding (A5) dan kaca fasad (A7)
    const wMat = mat('#E6D9C3', { transparent: true, opacity: 0.92 });
    const walls = [
      [W, 0.25, 0, -D / 2], [W, 0.25, 0, D / 2], [0.25, D, -W / 2, 0], [0.25, D, W / 2, 0],
    ].map(([w, d, x, z]) => { const m = tag(box(w, H - 0.35, d, wMat), 'A5'); m.position.set(x, 0, z); g.add(m); return m; });
    const gMat = mat('#6FA8DC', { transparent: true, opacity: 0.55, metalness: 0.3, roughness: 0.2 });
    const glass = [-D / 2 - 0.2, D / 2 + 0.2].map((z) => { const m = tag(box(W - 2, H - 1.4, 0.12, gMat), 'A7'); m.position.set(0, 0.7, z); g.add(m); return m; });
    // perancah di sisi depan
    const scaf = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(W + 2, H, 1.2, 6, 1, 1)), new T.LineBasicMaterial({ color: '#D9771F' }));
    scaf.position.set(0, H / 2, D / 2 + 1.4); g.add(scaf);
    floors.push({ g, cols, slab, walls, glass, scaf });
  }
  // atap (A4)
  const roof = new T.Group(); roof.position.y = 4 * H + 0.4; scene.add(roof);
  const roofSlab = tag(box(W + 0.6, 0.4, D + 0.6, sMat), 'A4'); roof.add(roofSlab);
  const parapet = tag(new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(W + 0.6, 1.1, D + 0.6)), new T.LineBasicMaterial({ color: '#6B7384' })), 'A4'); parapet.position.y = 0.95; roof.add(parapet);
  const core = tag(box(5, 3, 4, mat('#C3C8CF')), 'A4'); core.position.set(-7, 0.4, 0); roof.add(core);
  const extraRoom = tag(box(10, 3.2, 7, mat('#D8CCB8')), 'CO'); extraRoom.position.set(5, 0.4, 0); roof.add(extraRoom);
  const ghost = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(10, 3.2, 7)), new T.LineDashedMaterial({ color: '#B23A2E', dashSize: 0.6, gapSize: 0.4 }));
  ghost.computeLineDistances(); ghost.position.set(5, 2, 0); roof.add(ghost);
  const flag = new T.Group(); flag.position.set(10, 0.4, -5); roof.add(flag);
  flag.add(box(0.12, 5, 0.12, mat('#6B7384')));
  const cloth = box(2.4, 1.4, 0.05, mat('#1F8A4C')); cloth.position.set(1.2, 3.6, 0); flag.add(cloth);

  // MEP (A6): riser vertikal
  const risers = ['#D9771F', '#1F5FD1', '#C23B4A'].map((c, i) => { const r = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 1, 10).translate(0, 0.5, 0), mat(c)); r.position.set(-9 + i * 0.7, 0.4, -3.5); r.userData.act = 'A6'; scene.add(r); return r; });

  // tower crane
  const crane = new T.Group(); crane.position.set(17, 0, -10); scene.add(crane);
  const yMat = mat('#E8B51E');
  crane.add(tag(box(1.1, 26, 1.1, yMat), 'crane'));
  const jib = new T.Group(); jib.position.y = 26; crane.add(jib);
  const arm = tag(box(30, 0.8, 0.8, yMat, false), 'crane'); arm.position.x = -9; jib.add(arm);
  const cw = box(2.4, 1.4, 1.4, mat('#555B66'), false); cw.position.x = 4.5; jib.add(cw);
  const hook = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 10, 4), new T.LineBasicMaterial({ color: '#333' })); hook.position.set(-14, -5, 0); jib.add(hook);

  // pekerja dan lampu lembur
  const workers = new T.Group(); scene.add(workers);
  const wkMat = mat('#F2A900');
  for (let i = 0; i < 14; i++) { const w = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 1.7, 8).translate(0, 0.85, 0), wkMat); w.userData.seed = i; workers.add(w); }
  const lamps = new T.Group(); scene.add(lamps);
  for (const [x, z] of [[-14, 9], [14, 9], [-14, -9], [14, -9]]) {
    const pole = box(0.2, 7, 0.2, mat('#555B66')); pole.position.set(x, 0, z); lamps.add(pole);
    const bulb = new T.Mesh(new T.SphereGeometry(0.6, 12, 8), new T.MeshBasicMaterial({ color: '#FFE27A' })); bulb.position.set(x, 7.2, z); lamps.add(bulb);
  }

  // hujan
  const rainN = 900; const rainPos = new Float32Array(rainN * 3);
  for (let i = 0; i < rainN; i++) { rainPos[i * 3] = (Math.random() - 0.5) * 80; rainPos[i * 3 + 1] = Math.random() * 40; rainPos[i * 3 + 2] = (Math.random() - 0.5) * 60; }
  const rainGeo = new T.BufferGeometry(); rainGeo.setAttribute('position', new T.Float32BufferAttribute(rainPos, 3));
  const rain = new T.Points(rainGeo, new T.PointsMaterial({ color: '#5C7A99', size: 0.25 })); scene.add(rain);

  // penanda kejadian
  const markers = new T.Group(); scene.add(markers);

  V = {
    wrap, canvas, tip, cap, renderer, scene, camera, controls, home, sky,
    fdn, pit, floors, roof, roofSlab, parapet, core, extraRoom, ghost, flag, risers, crane, jib, workers, lamps, rain, markers, stock,
    shown: {}, target: {}, eventId: null, pulse: [], spin: false, game: null, raycaster: new T.Raycaster(), pointer: new T.Vector2(), hover: false,
  };

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v3d]'); if (!b) return;
    if (b.dataset.v3d === 'spin') { V.spin = !V.spin; controls.autoRotate = V.spin; b.classList.toggle('on', V.spin); }
    else { camera.position.copy(home); controls.target.set(0, 7, 0); }
  });
  canvas.addEventListener('pointermove', onHover);
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  new ResizeObserver(resize).observe(wrap);
  resize();
  requestAnimationFrame(loop);
}

function resize() {
  if (!V) return;
  const w = V.wrap.clientWidth || 600;
  const h = Math.round(Math.max(240, Math.min(420, w * 0.58)));
  V.renderer.setSize(w, h, false);
  V.canvas.style.width = '100%'; V.canvas.style.height = h + 'px';
  V.camera.aspect = w / h; V.camera.updateProjectionMatrix();
}

const ACT_NAME = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a.name]));
ACT_NAME.gudang = 'Gudang material (stok pengaman)';
ACT_NAME.kantor = 'Direksi keet (kantor lapangan)';
ACT_NAME.crane = 'Tower crane';
ACT_NAME.CO = 'Ruang rapat tambahan (change order)';

function onHover(e) {
  if (!V || !V.game) return;
  const r = V.canvas.getBoundingClientRect();
  V.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  V.raycaster.setFromCamera(V.pointer, V.camera);
  const hit = V.raycaster.intersectObjects(V.scene.children, true).find((h) => h.object.visible && h.object.userData.act && isShown(h.object));
  if (!hit) { V.tip.hidden = true; return; }
  const id = hit.object.userData.act;
  const a = V.game.acts.find((x) => x.id === id);
  let txt = ACT_NAME[id] || id;
  if (a) txt += ` · ${Math.round(a.progress * 100)}%` + (a.progress >= 1 ? ` · selesai minggu ${a.doneWeek}` : a.started ? ' · berjalan' : ` · rencana mulai minggu ${a.start + 1}`);
  if (id === 'gudang') txt += ` · stok: besi ${V.game.plan.buffers.besi}, semen ${V.game.plan.buffers.semen}, finishing ${V.game.plan.buffers.finishing}`;
  V.tip.textContent = txt;
  V.tip.hidden = false;
  V.tip.style.left = Math.min(r.width - 220, e.clientX - r.left + 12) + 'px';
  V.tip.style.top = (e.clientY - r.top + 12) + 'px';
}
function isShown(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

/* ---------------- pemetaan progres ke model ---------------- */

function apply(p) {
  const f = p.A1 || 0;
  V.fdn.visible = f > 0.01; V.fdn.scale.y = Math.max(0.05, f);
  V.pit.visible = (p.A2 || 0) < 0.05;
  const floorP = [clamp01((p.A2 || 0) * 2), clamp01((p.A2 || 0) * 2 - 1), clamp01((p.A3 || 0) * 2), clamp01((p.A3 || 0) * 2 - 1)];
  V.floors.forEach((fl, i) => {
    const fp = floorP[i];
    fl.g.visible = fp > 0.01;
    const colP = clamp01(fp / 0.6);
    fl.cols.forEach((c) => { c.scale.y = Math.max(0.02, colP); });
    const sp = clamp01((fp - 0.6) / 0.4);
    fl.slab.visible = sp > 0.01; fl.slab.scale.set(Math.max(0.02, sp), 1, 1);
    const wp = clamp01((p.A5 || 0) * 4 - i);
    fl.walls.forEach((w) => { w.visible = wp > 0.01; w.scale.y = Math.max(0.02, wp); });
    const gp = clamp01((p.A7 || 0) * 4 - i);
    fl.glass.forEach((g) => { g.visible = gp > 0.01; g.scale.x = Math.max(0.02, gp); });
    fl.scaf.visible = (fp > 0.01 && fp < 1) || (wp > 0.01 && wp < 1);
  });
  const rp = p.A4 || 0;
  V.roof.visible = rp > 0.01;
  V.roofSlab.scale.set(Math.max(0.02, clamp01(rp / 0.6)), 1, 1);
  V.parapet.visible = rp > 0.6; V.core.visible = rp > 0.3; V.core.scale.y = Math.max(0.05, clamp01((rp - 0.3) / 0.7));
  const co = V.game && V.game.log.some((l) => l.eventId === 'change_order' && !/^Tolak/.test(l.choice));
  V.extraRoom.visible = !!co && (p.A5 || 0) > 0.01; V.extraRoom.scale.y = Math.max(0.05, clamp01(p.A5 || 0));
  V.flag.visible = (p.A8 || 0) >= 0.999;
  V.risers.forEach((r) => { r.visible = (p.A6 || 0) > 0.01; r.scale.y = Math.max(0.05, 4 * H * (p.A6 || 0)); });
  V.crane.visible = (p.A1 || 0) > 0.01 && (p.A4 || 0) < 0.999;
}

function placeWorkers(g) {
  const active = g.acts.filter((a) => a.started && a.progress < 1);
  const lvl = (id) => ({ A1: 0, A2: 0.4 + Math.min(1, g.acts[1].progress * 2) * H, A3: 0.4 + (2 + Math.min(1, g.acts[2].progress * 2)) * H, A4: 4 * H + 0.4, A5: 0.4, A6: 0.4 + H, A7: 0.4 + 2 * H, A8: 0.4 })[id] || 0;
  const n = g.finished ? 0 : Math.round(Math.max(4, Math.min(14, 6 + (g.morale - 70) / 5 + (g.overtime ? 4 : 0) - (V.eventId === 'tukang_kurang' ? 4 : 0))));
  V.workers.children.forEach((w, i) => {
    const a = active[i % Math.max(1, active.length)];
    w.visible = i < n && !!a;
    if (!a) return;
    const s = w.userData.seed;
    w.position.set(-10 + ((s * 37) % 20), lvl(a.id), -5 + ((s * 53) % 10));
  });
  V.lamps.visible = !!g.overtime && !g.finished;
}

/* ---------------- penanda kejadian ---------------- */

function setMarkers(g) {
  const last = g.log[g.log.length - 1];
  const id = g.currentEvent || (last && last.week === g.week + 1 ? last.eventId : null);
  const pending = !!g.currentEvent;
  V.eventId = id;
  V.markers.clear(); V.pulse = [];
  const add = (o, x, y, z) => { o.position.set(x, y, z); V.markers.add(o); return o; };
  const red = new T.MeshStandardMaterial({ color: '#D0342C', emissive: '#7A0E0A', transparent: true, opacity: 0.85 });
  const ring = (x, y, z, r = 1.2) => { const m = add(new T.Mesh(new T.SphereGeometry(r, 16, 12), red), x, y, z); V.pulse.push(m); return m; };
  const color = pending ? '#B23A2E' : (last && last.harm < 8 ? '#1F8A4C' : '#B7791F');
  const sign = (text, x, y, z) => add(label(text, color), x, y, z);
  const topY = Math.max(6, ...V.floors.map((f, i) => (f.g.visible ? (i + 1) * H : 0))) + 4;
  if (!id) { V.rain.visible = false; return; }
  V.rain.visible = id === 'hujan';
  switch (id) {
    case 'tanah_lunak': ring(-12, 0.5, 7); sign('Tanah lunak B-7', -12, 5, 7); break;
    case 'besi_telat': { const t = new T.Group(); t.add(box(3, 1.6, 2, mat('#3D4A5C'))); const c = box(2, 2, 2, mat('#C23B4A')); c.position.x = 2.5; t.add(c); add(t, 4, 0, 19); sign('Besi D16 telat', 4, 5, 19); break; }
    case 'mandor_protes': ring(-6, 1.2, 10, 0.9); sign('Mandor protes', -6, 5, 10); break;
    case 'tukang_kurang': sign('Tukang kurang 30%', 0, topY, 0); break;
    case 'hujan': sign('Hujan deras', 0, topY + 2, 0); break;
    case 'semen_rusak': ring(-21, 3.6, 15); sign('Semen rusak', -21, 7, 15); break;
    case 'beton_gagal': { const s = add(box(W + 1, 0.5, D + 1, red), 0, 3 * H + 0.1, 0); V.pulse.push(s); sign('Uji beton gagal', 0, 3 * H + 4, 0); break; }
    case 'change_order': V.ghost.visible = true; sign('Change order: ruang rapat', 5, 4 * H + 7, 0); break;
    case 'kecelakaan': ring(-6, 2 * H + 2, D / 2 + 1.4); sign('Kecelakaan perancah', -6, 2 * H + 6, D / 2 + 1.4); break;
    case 'termin_telat': ring(18, 3.4, 16, 0.9); sign('Termin 3 telat', 18, 6.5, 16); break;
    case 'clash_mep': ring(-8.3, H + 3.4, -3.5); sign('Clash pipa vs balok', -8.3, H + 7, -3.5); break;
    case 'retak_dinding': { const c = add(new T.Line(new T.BufferGeometry().setFromPoints([[0, 0], [0.8, 0.9], [0.3, 1.6], [1.1, 2.6], [0.6, 3.3]].map(([x, y]) => new T.Vector3(x, y, 0))), new T.LineBasicMaterial({ color: '#D0342C' })), -11, 0.6, D / 2 + 0.2); c.scale.set(1.4, 1, 1); ring(-10.4, 2.4, D / 2 + 0.4, 0.6); sign('Retak di B-7', -10, 6, D / 2 + 1); break; }
    case 'keramik_kosong': ring(-14, 1.5, 15, 0.8); sign('Keramik kosong', -14, 5, 15); break;
    case 'punch_list': for (const [x, y] of [[-8, 2], [3, 6], [9, 10], [-2, 14]]) { const t = add(box(0.6, 0.6, 0.1, red), x, y, D / 2 + 0.35); V.pulse.push(t); } sign('46 item punch list', 0, topY, D / 2); break;
    default: break;
  }
  if (id !== 'change_order') V.ghost.visible = false;
}

/* ---------------- loop ---------------- */

let lastT = 0;
function loop(t) {
  requestAnimationFrame(loop);
  if (!V || !V.wrap.isConnected || document.hidden) return;
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0); lastT = t;
  // progres bergerak halus menuju nilai baru
  let moving = false;
  for (const k of Object.keys(V.target)) {
    const cur = V.shown[k] ?? 0, tg = V.target[k];
    if (Math.abs(tg - cur) > 0.002) { V.shown[k] = cur + (tg - cur) * Math.min(1, dt * 3); moving = true; } else V.shown[k] = tg;
  }
  apply(V.shown);
  if (V.crane.visible) V.jib.rotation.y += dt * (moving ? 0.9 : 0.15);
  const s = 1 + Math.sin(t / 220) * 0.18;
  V.pulse.forEach((m) => m.scale.setScalar(s));
  if (V.rain.visible) {
    const a = V.rain.geometry.attributes.position;
    for (let i = 1; i < a.array.length; i += 3) { a.array[i] -= dt * 30; if (a.array[i] < 0) a.array[i] += 40; }
    a.needsUpdate = true;
  }
  const dark = V.rain.visible ? 0.55 : (V.game && V.game.overtime ? 0.75 : 1);
  V.scene.background.copy(V.sky).multiplyScalar(dark); V.scene.fog.color.copy(V.scene.background);
  V.controls.update();
  V.renderer.render(V.scene, V.camera);
}

function caption(g) {
  const done = g.acts.filter((a) => a.progress >= 1).length;
  const act = g.acts.filter((a) => a.started && a.progress < 1).map((a) => `${a.name} ${Math.round(a.progress * 100)}%`);
  const ev = V.eventId ? ` · Kejadian: ${g.currentEvent ? 'menunggu keputusan' : 'sudah diputuskan'}` : '';
  return g.finished
    ? `Proyek selesai minggu ${g.finishWeek}. ${done} dari ${g.acts.length} paket pekerjaan tuntas.`
    : `Minggu ${g.week} · ${done}/${g.acts.length} paket selesai${act.length ? ' · Berjalan: ' + act.join(', ') : ''}${ev}`;
}

/** Pasang (atau pindahkan) tampilan 3D ke slot dan sinkronkan dengan keadaan permainan. */
export function attach(slot, game) {
  if (!slot || !game) return;
  if (!V) build(slot); else if (V.wrap.parentNode !== slot) slot.appendChild(V.wrap);
  const fresh = V.game && V.game !== game && game.week === 0;
  V.game = game;
  for (const a of game.acts) V.target[a.id] = a.progress;
  if (fresh || game.week === 0) for (const a of game.acts) V.shown[a.id] = a.progress;
  setMarkers(game);
  placeWorkers(game);
  V.cap.textContent = caption(game);
  resize();
}

export const SCENE_TITLE = SCENARIO.title;
