// Model 3D skematik proyek. Menggambarkan progres tiap paket pekerjaan, kejadian minggu berjalan, dan lapisan BIM (clash).
// Kanvas dibuat sekali per skenario dan dipindahkan ke slot setiap kali antarmuka digambar ulang, supaya konteks WebGL tetap hidup.
import * as T from '../vendor/three-lite.min.js';
import { SCENARIOS } from './data.js';
import { TOWER_GEOM } from './scn-tower.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const seq = (p, n, i) => clamp01((p || 0) * n - i); // progres bagian ke-i dari n bagian berurutan

let V = null; // keadaan tampilan tunggal

function mat(color, extra = {}) { return new T.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...extra }); }
function box(w, h, d, m, base = true) {
  const g = new T.BoxGeometry(w, h, d);
  if (base) g.translate(0, h / 2, 0);
  return new T.Mesh(g, m);
}
function tag(mesh, act) { mesh.userData.act = act; return mesh; }
function edges(w, h, d, color = '#1F5FD1', dashed = true) {
  const m = dashed ? new T.LineDashedMaterial({ color, dashSize: 0.7, gapSize: 0.45 }) : new T.LineBasicMaterial({ color });
  const l = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w, h, d)), m);
  if (dashed) l.computeLineDistances();
  return l;
}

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

/* =====================================================================
   Skenario 1: gedung kantor 4 lantai
   ===================================================================== */

function kitGedung(scene) {
  const W = 24, D = 14, H = 4;
  const XS = [-12, -4, 4, 12], ZS = [-7, 0, 7];
  const ground = new T.Mesh(new T.PlaneGeometry(90, 70), mat('#C9CFB8')); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; scene.add(ground);
  const grid = new T.GridHelper(90, 45, '#AEB59D', '#BCC2AA'); scene.add(grid);
  const fence = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(56, 2, 40)), new T.LineBasicMaterial({ color: '#7A8090' })); fence.position.set(0, 1, 2); scene.add(fence);
  const shed = box(8, 3.2, 5, mat('#8E99A8')); shed.position.set(-21, 0, 15); scene.add(tag(shed, 'gudang'));
  const office = box(6, 2.8, 3, mat('#F2F2EE')); office.position.set(18, 0, 16); scene.add(tag(office, 'kantor'));
  const stock = new T.Group(); stock.position.set(-14, 0, 15); scene.add(stock);
  for (let i = 0; i < 6; i++) { const b = box(1.6, 1, 1.6, mat(i % 2 ? '#B0753F' : '#7D8794')); b.position.set((i % 3) * 2, 0, Math.floor(i / 3) * 2); b.userData.act = 'gudang'; stock.add(b); }

  const pit = new T.Mesh(new T.PlaneGeometry(W + 4, D + 4), mat('#8C7A62')); pit.rotation.x = -Math.PI / 2; pit.position.y = 0.01; scene.add(pit);
  const fdn = new T.Group(); scene.add(fdn);
  const fMat = mat('#9AA0A8');
  for (const x of XS) for (const z of ZS) { const p = tag(box(1.8, 0.8, 1.8, fMat), 'A1'); p.position.set(x, 0, z); fdn.add(p); }
  const fslab = tag(box(W + 1, 0.4, D + 1, fMat), 'A1'); fdn.add(fslab);

  const cMat = mat('#B9BEC6'), sMat = mat('#A7ADB6');
  const floors = [];
  for (let i = 0; i < 4; i++) {
    const act = i < 2 ? 'A2' : 'A3';
    const g = new T.Group(); g.position.y = i * H + 0.4; scene.add(g);
    const cols = [];
    for (const x of XS) for (const z of ZS) { const c = tag(box(0.6, H, 0.6, cMat), act); c.position.set(x, 0, z); g.add(c); cols.push(c); }
    const slab = tag(box(W + 0.6, 0.35, D + 0.6, sMat), act); slab.position.y = H - 0.35; g.add(slab);
    const wMat = mat('#E6D9C3', { transparent: true, opacity: 0.92 });
    const walls = [[W, 0.25, 0, -D / 2], [W, 0.25, 0, D / 2], [0.25, D, -W / 2, 0], [0.25, D, W / 2, 0]]
      .map(([w, d, x, z]) => { const m = tag(box(w, H - 0.35, d, wMat), 'A5'); m.position.set(x, 0, z); g.add(m); return m; });
    const gMat = mat('#6FA8DC', { transparent: true, opacity: 0.55, metalness: 0.3, roughness: 0.2 });
    const glass = [-D / 2 - 0.2, D / 2 + 0.2].map((z) => { const m = tag(box(W - 2, H - 1.4, 0.12, gMat), 'A7'); m.position.set(0, 0.7, z); g.add(m); return m; });
    const scaf = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(W + 2, H, 1.2, 6, 1, 1)), new T.LineBasicMaterial({ color: '#D9771F' }));
    scaf.position.set(0, H / 2, D / 2 + 1.4); g.add(scaf);
    floors.push({ g, cols, slab, walls, glass, scaf });
  }
  const roof = new T.Group(); roof.position.y = 4 * H + 0.4; scene.add(roof);
  const roofSlab = tag(box(W + 0.6, 0.4, D + 0.6, sMat), 'A4'); roof.add(roofSlab);
  const parapet = tag(new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(W + 0.6, 1.1, D + 0.6)), new T.LineBasicMaterial({ color: '#6B7384' })), 'A4'); parapet.position.y = 0.95; roof.add(parapet);
  const core = tag(box(5, 3, 4, mat('#C3C8CF')), 'A4'); core.position.set(-7, 0.4, 0); roof.add(core);
  const extraRoom = tag(box(10, 3.2, 7, mat('#D8CCB8')), 'CO'); extraRoom.position.set(5, 0.4, 0); roof.add(extraRoom);
  const ghost = edges(10, 3.2, 7, '#B23A2E'); ghost.position.set(5, 2, 0); roof.add(ghost);
  const flag = new T.Group(); flag.position.set(10, 0.4, -5); roof.add(flag);
  flag.add(box(0.12, 5, 0.12, mat('#6B7384')));
  const cloth = box(2.4, 1.4, 0.05, mat('#1F8A4C')); cloth.position.set(1.2, 3.6, 0); flag.add(cloth);
  const risers = ['#D9771F', '#1F5FD1', '#C23B4A'].map((c, i) => { const r = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 1, 10).translate(0, 0.5, 0), mat(c)); r.position.set(-9 + i * 0.7, 0.4, -3.5); r.userData.act = 'A6'; scene.add(r); return r; });

  // tower crane
  const crane = new T.Group(); crane.position.set(17, 0, -10); scene.add(crane);
  const yMat = mat('#E8B51E');
  crane.add(tag(box(1.1, 26, 1.1, yMat), 'crane'));
  const jib = new T.Group(); jib.position.y = 26; crane.add(jib);
  const arm = tag(box(30, 0.8, 0.8, yMat, false), 'crane'); arm.position.x = -9; jib.add(arm);
  const cw = box(2.4, 1.4, 1.4, mat('#555B66'), false); cw.position.x = 4.5; jib.add(cw);
  const hook = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 10, 4), new T.LineBasicMaterial({ color: '#333' })); hook.position.set(-14, -5, 0); jib.add(hook);

  // model BIM rencana (garis putus-putus bentuk akhir gedung)
  const model = new T.Group(); scene.add(model);
  const mb = edges(W + 0.6, 4 * H + 0.4, D + 0.6); mb.position.y = (4 * H + 0.4) / 2 + 0.4; model.add(mb);
  for (let i = 1; i < 4; i++) { const f = edges(W + 0.6, 0.01, D + 0.6); f.position.y = i * H + 0.4; model.add(f); }

  let topY = 6;
  return {
    home: new T.Vector3(38, 30, 42), target: new T.Vector3(0, 7, 0), minD: 18, maxD: 110, fog: [70, 140],
    lamps: [[-14, 9], [14, 9], [-14, -9], [14, -9]], rainBox: [80, 40, 60],
    crane, jib, model,
    names: { gudang: 'Gudang material (stok pengaman)', kantor: 'Direksi keet (kantor lapangan)', crane: 'Tower crane', CO: 'Ruang rapat tambahan (change order)' },
    apply(p, g) {
      const f = p.A1 || 0;
      fdn.visible = f > 0.01; fdn.scale.y = Math.max(0.05, f);
      pit.visible = (p.A2 || 0) < 0.05;
      const floorP = [seq(p.A2, 2, 0), seq(p.A2, 2, 1), seq(p.A3, 2, 0), seq(p.A3, 2, 1)];
      floors.forEach((fl, i) => {
        const fp = floorP[i];
        fl.g.visible = fp > 0.01;
        const colP = clamp01(fp / 0.6);
        fl.cols.forEach((c) => { c.scale.y = Math.max(0.02, colP); });
        const sp = clamp01((fp - 0.6) / 0.4);
        fl.slab.visible = sp > 0.01; fl.slab.scale.set(Math.max(0.02, sp), 1, 1);
        const wp = seq(p.A5, 4, i);
        fl.walls.forEach((w) => { w.visible = wp > 0.01; w.scale.y = Math.max(0.02, wp); });
        const gp = seq(p.A7, 4, i);
        fl.glass.forEach((gl) => { gl.visible = gp > 0.01; gl.scale.x = Math.max(0.02, gp); });
        fl.scaf.visible = (fp > 0.01 && fp < 1) || (wp > 0.01 && wp < 1);
      });
      topY = Math.max(6, ...floors.map((fl, i) => (fl.g.visible ? (i + 1) * H : 0))) + 4;
      const rp = p.A4 || 0;
      roof.visible = rp > 0.01;
      roofSlab.scale.set(Math.max(0.02, clamp01(rp / 0.6)), 1, 1);
      parapet.visible = rp > 0.6; core.visible = rp > 0.3; core.scale.y = Math.max(0.05, clamp01((rp - 0.3) / 0.7));
      const co = g && g.log.some((l) => l.eventId === 'change_order' && !/^Tolak/.test(l.choice));
      extraRoom.visible = !!co && (p.A5 || 0) > 0.01; extraRoom.scale.y = Math.max(0.05, clamp01(p.A5 || 0));
      flag.visible = (p.A8 || 0) >= 0.999;
      risers.forEach((r) => { r.visible = (p.A6 || 0) > 0.01; r.scale.y = Math.max(0.05, 4 * H * (p.A6 || 0)); });
      crane.visible = (p.A1 || 0) > 0.01 && (p.A4 || 0) < 0.999;
    },
    workerPos(id, s, g) {
      const y = ({ A1: 0, A2: 0.4 + Math.min(1, g.acts[1].progress * 2) * H, A3: 0.4 + (2 + Math.min(1, g.acts[2].progress * 2)) * H, A4: 4 * H + 0.4, A5: 0.4, A6: 0.4 + H, A7: 0.4 + 2 * H, A8: 0.4 })[id] || 0;
      return [-10 + ((s * 37) % 20), y, -5 + ((s * 53) % 10)];
    },
    marker(id, M) {
      switch (id) {
        case 'tanah_lunak': M.ring(-12, 0.5, 7); M.sign('Tanah lunak B-7', -12, 5, 7); break;
        case 'besi_telat': { const t = new T.Group(); t.add(box(3, 1.6, 2, mat('#3D4A5C'))); const c = box(2, 2, 2, mat('#C23B4A')); c.position.x = 2.5; t.add(c); M.add(t, 4, 0, 19); M.sign('Besi D16 telat', 4, 5, 19); break; }
        case 'mandor_protes': M.ring(-6, 1.2, 10, 0.9); M.sign('Mandor protes', -6, 5, 10); break;
        case 'tukang_kurang': M.sign('Tukang kurang 30%', 0, topY, 0); break;
        case 'hujan': M.sign('Hujan deras', 0, topY + 2, 0); break;
        case 'semen_rusak': M.ring(-21, 3.6, 15); M.sign('Semen rusak', -21, 7, 15); break;
        case 'beton_gagal': { const s = M.add(box(W + 1, 0.5, D + 1, M.red), 0, 3 * H + 0.1, 0); M.pulse(s); M.sign('Uji beton gagal', 0, 3 * H + 4, 0); break; }
        case 'change_order': ghost.visible = true; M.sign('Change order: ruang rapat', 5, 4 * H + 7, 0); break;
        case 'kecelakaan': M.ring(-6, 2 * H + 2, D / 2 + 1.4); M.sign('Kecelakaan perancah', -6, 2 * H + 6, D / 2 + 1.4); break;
        case 'termin_telat': M.ring(18, 3.4, 16, 0.9); M.sign('Termin 3 telat', 18, 6.5, 16); break;
        case 'clash_mep': M.ring(-8.3, H + 3.4, -3.5); M.sign('Clash pipa vs balok', -8.3, H + 7, -3.5); break;
        case 'retak_dinding': { M.add(new T.Line(new T.BufferGeometry().setFromPoints([[0, 0], [0.8, 0.9], [0.3, 1.6], [1.1, 2.6], [0.6, 3.3]].map(([x, y]) => new T.Vector3(x, y, 0))), new T.LineBasicMaterial({ color: '#D0342C' })), -11, 0.6, D / 2 + 0.2); M.ring(-10.4, 2.4, D / 2 + 0.4, 0.6); M.sign('Retak di B-7', -10, 6, D / 2 + 1); break; }
        case 'keramik_kosong': M.ring(-14, 1.5, 15, 0.8); M.sign('Keramik kosong', -14, 5, 15); break;
        case 'punch_list': for (const [x, y] of [[-8, 2], [3, 6], [9, 10], [-2, 14]]) M.pulse(M.add(box(0.6, 0.6, 0.1, M.red), x, y, D / 2 + 0.35)); M.sign('46 item punch list', 0, topY, D / 2); break;
        default: break;
      }
      if (id !== 'change_order') ghost.visible = false;
    },
    rainEvent: (id) => id === 'hujan',
    topY: () => topY,
  };
}

/* =====================================================================
   Skenario 2: jalan akses dan jalan layang
   ===================================================================== */

function kitJalan(scene) {
  const DECK = 8; // tinggi muka girder
  const XW = -34, XA = -10, XB = 40, XE = 56; // ujung oprit barat, abutment barat, abutment timur, ujung oprit timur
  const ROAD0 = -72; // awal jalan akses
  const SUP = [XA, 0, 10, 20, 30, XB]; // abutment dan pier
  const RW = 10; // lebar jalan
  const ground = new T.Mesh(new T.PlaneGeometry(170, 90), mat('#C9CFB8')); ground.rotation.x = -Math.PI / 2; ground.position.set(-8, -0.02, 0); scene.add(ground);
  const grid = new T.GridHelper(170, 68, '#AEB59D', '#BCC2AA'); grid.position.x = -8; scene.add(grid);

  // jalan eksisting yang memotong di bawah bentang 3 (tetap dilalui kendaraan)
  const cross = tag(box(9, 0.08, 90, mat('#5E636B')), 'cross'); cross.position.set(15, 0, 0); scene.add(cross);
  const cars = [];
  for (let i = 0; i < 6; i++) { const c = tag(box(1.8, 1.4, 3.8, mat(['#C23B4A', '#F2F2EE', '#1F5FD1', '#E8B51E', '#3D4A5C', '#1F8A4C'][i])), 'cross'); c.position.set(i % 2 ? 17 : 13, 0.08, -40 + i * 14); c.userData.dir = i % 2 ? -1 : 1; scene.add(c); cars.push(c); }

  // fasilitas proyek
  const office = box(6, 2.8, 3, mat('#F2F2EE')); office.position.set(-48, 0, 16); scene.add(tag(office, 'kantor'));
  const yard = new T.Group(); yard.position.set(-30, 0, 18); scene.add(yard);
  for (let i = 0; i < 4; i++) { const b = tag(box(10, 0.9, 0.9, mat('#B9BEC6')), 'gudang'); b.position.set(0, i * 0.95, (i % 2) * 1.2); yard.add(b); }
  const agg = tag(new T.Mesh(new T.ConeGeometry(3, 2.4, 16).translate(0, 1.2, 0), mat('#A39A8A')), 'gudang'); agg.position.set(10, 0, 0.5); yard.add(agg);

  // R1: pembersihan lahan dan patok survei
  const clear = tag(box(1, 0.04, 16, mat('#B59E7D')), 'R1'); clear.position.set(ROAD0, 0, 0); scene.add(clear);
  const stakes = new T.Group(); scene.add(stakes);
  for (let x = ROAD0 + 4; x < XE; x += 8) for (const z of [-7, 7]) { const s = tag(box(0.2, 1.2, 0.2, mat('#D9771F')), 'R1'); s.position.set(x, 0, z); stakes.add(s); }

  // R6, R7, R8 di jalan akses
  const roadLen = XW - ROAD0;
  const layer = (act, color, y, h, w) => { const m = tag(box(roadLen, h, w, mat(color)), act); m.geometry.translate(roadLen / 2, 0, 0); m.position.set(ROAD0, y, 0); scene.add(m); return m; };
  const sub = layer('R6', '#9C8466', 0.02, 0.3, RW + 2);
  const drains = [-(RW / 2 + 1.6), RW / 2 + 1.6].map((z) => { const d = tag(box(roadLen, 0.5, 0.8, mat('#6C7A8C')), 'R6'); d.geometry.translate(roadLen / 2, 0, 0); d.position.set(ROAD0, 0, z); scene.add(d); return d; });
  const base = layer('R7', '#A9ADB3', 0.32, 0.25, RW + 1);
  const asphRoad = layer('R8', '#2E3238', 0.57, 0.12, RW);

  // R2: bored pile dan pile cap, R3: pier/abutment
  const pMat = mat('#9AA0A8'), cMat = mat('#B9BEC6');
  const piles = SUP.map((x) => {
    const g = new T.Group(); g.position.x = x; scene.add(g);
    for (const [dx, dz] of [[-1.2, -2.5], [1.2, -2.5], [-1.2, 2.5], [1.2, 2.5]]) { const c = tag(new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 1.2, 12).translate(0, 0.6, 0), pMat), 'R2'); c.position.set(dx, 0, dz); g.add(c); }
    const cap = tag(box(4.4, 1.2, 8, pMat), 'R2'); cap.position.y = 0; g.add(cap);
    return { g, cap };
  });
  const piers = SUP.map((x, i) => {
    const g = new T.Group(); g.position.set(x, 1.2, 0); scene.add(g);
    const abut = i === 0 || i === SUP.length - 1;
    const col = tag(abut ? box(2.2, DECK - 1.2, RW + 1, cMat) : box(2, DECK - 2.2, 2.6, cMat), 'R3'); g.add(col);
    const head = abut ? null : tag(box(2.4, 1, RW + 1, cMat), 'R3');
    if (head) { head.position.y = DECK - 2.2; g.add(head); }
    return { g, col, head };
  });

  // R4: girder per bentang (5 bentang x 5 girder)
  const girders = [];
  const gMat = mat('#C7CCD3');
  for (let sp = 0; sp < SUP.length - 1; sp++) {
    const x0 = SUP[sp], x1 = SUP[sp + 1];
    for (let k = 0; k < 5; k++) { const gd = tag(box(x1 - x0 - 0.4, 1.1, 0.6, gMat), 'R4'); gd.position.set((x0 + x1) / 2, DECK - 0.1, -4 + k * 2); scene.add(gd); girders.push(gd); }
  }
  // R5: pelat lantai per bentang, oprit, dan parapet
  const slabs = [];
  for (let sp = 0; sp < SUP.length - 1; sp++) { const x0 = SUP[sp], x1 = SUP[sp + 1]; const s = tag(box(x1 - x0, 0.4, RW + 1, mat('#A7ADB6')), 'R5'); s.position.set((x0 + x1) / 2, DECK + 1, 0); scene.add(s); slabs.push(s); }
  const ramp = (x0, x1, act, color, y0 = 0, thick = 0) => {
    // irisan prisma: tinggi naik dari x0 ke x1
    const len = Math.abs(x1 - x0), up = x1 > x0;
    const shape = new T.BufferGeometry();
    const h0 = y0, h1 = DECK + 1.4 + thick;
    const w = RW / 2 + 0.5;
    const v = [];
    const X = (t) => x0 + (x1 - x0) * t;
    const quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
    const p = (t, y, z) => [X(t), y, z];
    quad(p(0, h0, -w), p(1, h1, -w), p(1, h1, w), p(0, h0, w)); // atas
    quad(p(0, 0, -w), p(1, 0, -w), p(1, h1, -w), p(0, h0, -w));
    quad(p(0, h0, w), p(1, h1, w), p(1, 0, w), p(0, 0, w));
    quad(p(1, 0, -w), p(1, 0, w), p(1, h1, w), p(1, h1, -w));
    shape.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    shape.computeVertexNormals();
    const m = tag(new T.Mesh(shape, mat(color, { side: T.DoubleSide })), act);
    m.userData.len = len; m.userData.up = up;
    scene.add(m); return m;
  };
  const rampW = ramp(XW, XA, 'R5', '#B59E7D', 0.02);
  const rampE = ramp(XE, XB, 'R5', '#B59E7D', 0.02);
  const parapets = [-(RW / 2 + 0.3), RW / 2 + 0.3].map((z) => { const p = tag(box(XB - XA, 0.9, 0.3, mat('#D5D8DD')), 'R5'); p.position.set((XA + XB) / 2, DECK + 1.2, z); scene.add(p); return p; });
  // R8 di atas jembatan dan oprit
  const asphDeck = tag(box(XB - XA, 0.1, RW, mat('#2E3238')), 'R8'); asphDeck.geometry.translate((XB - XA) / 2, 0, 0); asphDeck.position.set(XA, DECK + 1.2, 0); scene.add(asphDeck);
  // R9: marka, PJU, bendera
  const marks = new T.Group(); scene.add(marks);
  const markAt = (x, y) => { const m = tag(box(2.2, 0.03, 0.25, new T.MeshBasicMaterial({ color: '#FFFFFF' })), 'R9'); m.position.set(x, y, 0); marks.add(m); };
  for (let x = ROAD0 + 2; x < XW; x += 5) markAt(x, 0.7);
  for (let x = XA + 2; x < XB; x += 5) markAt(x, DECK + 1.32);
  const pju = new T.Group(); scene.add(pju);
  for (let x = XA + 5; x < XB; x += 10) { const pl = tag(box(0.2, 5, 0.2, mat('#6B7384')), 'R9'); pl.position.set(x, DECK + 1.2, RW / 2 + 0.3); pju.add(pl); const arm = tag(box(0.15, 0.15, 2, mat('#6B7384')), 'R9'); arm.position.set(x, DECK + 6.1, RW / 2 - 0.6); pju.add(arm); }
  for (let x = ROAD0 + 6; x < XW; x += 12) { const pl = tag(box(0.2, 5, 0.2, mat('#6B7384')), 'R9'); pl.position.set(x, 0.6, RW / 2 + 0.8); pju.add(pl); }
  const flag = new T.Group(); flag.position.set(XE + 3, 0, -7); scene.add(flag);
  flag.add(box(0.12, 6, 0.12, mat('#6B7384')));
  const cloth = box(2.8, 1.6, 0.05, mat('#1F8A4C')); cloth.position.set(1.4, 4.4, 0); flag.add(cloth);

  // change order: lajur putar balik di bawah bentang 3
  const uturn = tag(box(9, 0.1, 6, mat('#3B4048')), 'CO'); uturn.position.set(15, 0.09, -9); scene.add(uturn);
  const ghost = edges(9, 1, 6, '#B23A2E'); ghost.position.set(15, 0.5, -9); scene.add(ghost);

  // crawler crane untuk erection girder
  const crane = new T.Group(); scene.add(crane);
  const yMat = mat('#E8B51E');
  crane.add(tag(box(5, 1.2, 4, mat('#3D4A5C')), 'crane'));
  const cab = tag(box(3, 2, 3, yMat), 'crane'); cab.position.y = 1.2; crane.add(cab);
  const jib = new T.Group(); jib.position.set(0, 3, 0); crane.add(jib);
  const boom = tag(box(0.8, 0.8, 22, yMat, false), 'crane'); boom.position.z = -11; jib.add(boom);
  jib.rotation.x = 0.75;

  // model BIM rencana
  const model = new T.Group(); scene.add(model);
  const md = edges(XB - XA, 1.6, RW + 1); md.position.set((XA + XB) / 2, DECK + 0.6, 0); model.add(md);
  for (const x of SUP.slice(1, -1)) { const e = edges(2, DECK, 2.6); e.position.set(x, DECK / 2, 0); model.add(e); }
  const mr = edges(roadLen, 0.7, RW); mr.position.set(ROAD0 + roadLen / 2, 0.35, 0); model.add(mr);

  const supY = (i) => 1.2 + (DECK - 1.2);
  let topY = 12;
  return {
    home: new T.Vector3(4, 34, 60), target: new T.Vector3(-8, 3, 0), minD: 25, maxD: 200, fog: [130, 280],
    lamps: [[-60, 9], [-36, -9], [-5, 9], [25, -9], [50, 9]], rainBox: [170, 45, 90], rainX: -8,
    crane, jib, model,
    names: { gudang: 'Stockyard girder dan agregat (stok pengaman)', kantor: 'Direksi keet (kantor lapangan)', crane: 'Crawler crane 250 ton', CO: 'Lajur putar balik (change order)', cross: 'Jalan eksisting, tetap dilalui kendaraan' },
    apply(p, g) {
      const r1 = p.R1 || 0;
      clear.visible = r1 > 0.01; clear.scale.x = Math.max(0.02, r1 * (XE + 4 - ROAD0)); clear.position.x = ROAD0 + clear.scale.x / 2;
      stakes.visible = r1 > 0.3 && (p.R9 || 0) < 0.5;
      const sv = (m, v) => { m.visible = v > 0.01; m.scale.x = Math.max(0.01, v); };
      sv(sub, p.R6 || 0); drains.forEach((d) => sv(d, p.R6 || 0)); sv(base, p.R7 || 0);
      // aspal: jalan akses dulu, lalu oprit dan jembatan
      const a = p.R8 || 0;
      sv(asphRoad, seq(a, 2, 0)); sv(asphDeck, seq(a, 2, 1));
      piles.forEach((pl, i) => { const v = seq(p.R2, SUP.length, i); pl.g.visible = v > 0.01; pl.g.scale.y = Math.max(0.05, v); });
      piers.forEach((pr, i) => {
        const v = seq(p.R3, SUP.length, i);
        pr.g.visible = v > 0.01; pr.col.scale.y = Math.max(0.03, clamp01(v / 0.75));
        if (pr.head) pr.head.visible = v > 0.75;
      });
      girders.forEach((gd, i) => { gd.visible = seq(p.R4, girders.length, i) > 0.5; });
      slabs.forEach((s, i) => { const v = seq(p.R5, slabs.length + 2, i + 1); s.visible = v > 0.01; s.scale.x = Math.max(0.02, v); });
      const ro = seq(p.R5, slabs.length + 2, 0) * 0.5 + seq(p.R5, slabs.length + 2, slabs.length + 1) * 0.5;
      [rampW, rampE].forEach((r) => { r.visible = (p.R5 || 0) > 0.01; r.scale.y = Math.max(0.02, clamp01(ro * 1.6 + 0.1)); });
      parapets.forEach((pp) => { pp.visible = (p.R5 || 0) > 0.9; });
      marks.visible = (p.R9 || 0) > 0.2; pju.visible = (p.R9 || 0) > 0.5;
      flag.visible = (p.R9 || 0) >= 0.999;
      const co = g && g.log.some((l) => l.eventId === 'j_change_order' && !/^Tolak/.test(l.choice));
      uturn.visible = !!co && (p.R8 || 0) > 0.01;
      // crane mengikuti bentang yang sedang dipasang
      const r4 = p.R4 || 0, r3 = p.R3 || 0;
      crane.visible = (r3 > 0.5 || r4 > 0.01) && (p.R5 || 0) < 0.6;
      const span = Math.min(SUP.length - 2, Math.floor(r4 * (SUP.length - 1)));
      crane.position.set((SUP[span] + SUP[span + 1]) / 2, 0, 13);
      topY = (p.R3 || 0) > 0.1 ? DECK + 5 : 6;
    },
    workerPos(id, s, g) {
      const r = (n) => ((s * n) % 100) / 100;
      const active = (k) => g.acts.find((x) => x.id === k).progress;
      switch (id) {
        case 'R1': return [ROAD0 + r(37) * (XE - ROAD0), 0, -6 + r(53) * 12];
        case 'R2': case 'R3': { const i = Math.min(SUP.length - 1, Math.floor(active(id) * SUP.length)); return [SUP[i] - 3 + r(37) * 6, 0, -6 + r(53) * 12]; }
        case 'R4': case 'R5': return [XA + r(37) * (XB - XA), DECK + 1.2, -4 + r(53) * 8];
        case 'R8': return [ROAD0 + r(37) * (XB - ROAD0), r(11) > 0.5 && active('R8') > 0.5 ? DECK + 1.3 : 0.7, -4 + r(53) * 8];
        case 'R9': return [XA + r(37) * (XB - XA), DECK + 1.3, -4 + r(53) * 8];
        default: return [ROAD0 + r(37) * roadLen, 0.6, -4 + r(53) * 8];
      }
    },
    marker(id, M) {
      switch (id) {
        case 'j_lahan': M.ring(48, 0.6, 8); M.sign('3 bidang lahan belum bebas', 48, 5, 8); break;
        case 'j_demo': for (let i = 0; i < 8; i++) M.add(new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 1.7, 8).translate(0, 0.85, 0), mat('#C23B4A')), -46 + (i % 4) * 1.2, 0, 12 + Math.floor(i / 4) * 1.2); M.sign('Warga menutup akses', -44, 5, 13); break;
        case 'j_utilitas': M.ring(-55, 0.4, -6.6); M.sign('Kabel fiber optik', -55, 4.5, -6.6); break;
        case 'j_kabel_putus': M.ring(-55, 0.4, -6.6, 1.5); M.sign('Kabel putus', -55, 4.5, -6.6); break;
        case 'j_pile_runtuh': M.ring(0, 0.6, 0, 1.6); M.sign('Lubang P2 runtuh', 0, 5, 0); break;
        case 'j_pda_gagal': M.ring(0, 1.5, 0, 1.6); M.sign('Uji PDA P2 70%', 0, 6, 0); break;
        case 'j_warga': M.sign('Macet dan debu', 15, 6, 24); M.ring(15, 0.8, 22); break;
        case 'j_hujan': M.sign('Hujan dan genangan', -50, 8, 0); break;
        case 'j_girder_telat': M.ring(-25, 1.5, 18, 1.4); M.sign('Girder telat 2 minggu', -25, 6, 18); break;
        case 'j_angin': M.sign('Angin 38 km/jam', V.kit.crane.position.x, DECK + 12, 8); break;
        case 'j_girder_retak': M.pulse(M.add(box(9.6, 1.2, 0.7, M.red), 25, DECK - 0.1, 0)); M.sign('Girder retak', 25, DECK + 5, 0); break;
        case 'j_change_order': ghost.visible = true; M.sign('Change order: putar balik', 15, 5, -9); break;
        case 'j_kecelakaan': M.ring(20, DECK + 2, 0); M.sign('Kecelakaan stressing', 20, DECK + 6, 0); break;
        case 'j_termin': M.ring(-48, 3.4, 16, 0.9); M.sign('Termin 4 telat', -48, 6.5, 16); break;
        case 'j_clash': M.ring(XA, DECK + 1.4, 0); M.sign('Elevasi beda 7 cm', XA, DECK + 5, 0); break;
        case 'j_aspal': M.ring(-40, 1, 0); M.sign('Hotmix 115°C', -40, 5, 0); break;
        case 'j_retak_oprit': M.pulse(M.add(box(10, 0.3, RW, M.red), XW + 6, 2.2, 0)); M.sign('Oprit turun 4 cm', XW + 6, 7, 0); break;
        case 'j_uji_beban': for (let i = 0; i < 4; i++) M.add(box(2.4, 2.6, 6, mat('#E8B51E')), 12 + i * 2.6, DECK + 1.3, -1); M.sign('Uji beban bentang 3', 15, DECK + 7, 0); break;
        default: break;
      }
      if (id !== 'j_change_order') ghost.visible = false;
    },
    rainEvent: (id) => id === 'j_hujan',
    topY: () => topY,
    tick(dt) { for (const c of cars) { c.position.z += c.userData.dir * dt * 7; if (c.position.z > 44) c.position.z = -44; if (c.position.z < -44) c.position.z = 44; } },
  };
}

/* =====================================================================
   Skenario 3: bendungan irigasi (urugan inti tanah)
   ===================================================================== */

/** Prisma dari poligon cembung di bidang (z, y), memanjang sepanjang sumbu x dari x0 ke x1. */
function prism(poly, x0, x1, m) {
  const v = [];
  const P = (x, [z, y]) => [x, y, z];
  const n = poly.length;
  for (let i = 1; i < n - 1; i++) { v.push(...P(x0, poly[0]), ...P(x0, poly[i + 1]), ...P(x0, poly[i])); v.push(...P(x1, poly[0]), ...P(x1, poly[i]), ...P(x1, poly[i + 1])); }
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    v.push(...P(x0, a), ...P(x1, a), ...P(x1, b), ...P(x0, a), ...P(x1, b), ...P(x0, b));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  m.side = T.DoubleSide;
  return new T.Mesh(g, m);
}

function kitBendungan(scene) {
  const H = 12; // tinggi tubuh bendungan
  const X0 = -35, X1 = 35; // tumpuan kiri dan kanan
  const UP = (y) => -2 - 2.5 * (H - y); // z muka hulu pada elevasi y
  const ground = new T.Mesh(new T.PlaneGeometry(200, 170), mat('#C9CFB8')); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, 0); scene.add(ground);
  const grid = new T.GridHelper(200, 80, '#AEB59D', '#BCC2AA'); scene.add(grid);
  const hillMat = mat('#A3B184');
  const hillL = box(40, H + 1, 120, hillMat); hillL.position.set(X0 - 20, 0, -10); scene.add(hillL);
  const hillR = box(40, H + 1, 66, hillMat); hillR.position.set(X1 + 20, 0, -27); scene.add(hillR);
  const water = (c = '#5B9BD5') => mat(c, { transparent: true, opacity: 0.88, roughness: 0.3 });
  const riverUp = tag(box(10, 0.12, 50, water()), 'river'); riverUp.position.set(0, 0, -60); scene.add(riverUp);
  const riverMid = tag(box(10, 0.12, 58, water()), 'river'); riverMid.position.set(0, 0, -6); scene.add(riverMid);
  const riverDn = tag(box(10, 0.12, 50, water()), 'river'); riverDn.position.set(0, 0, 50); scene.add(riverDn);

  // fasilitas proyek
  const office = box(6, 2.8, 3, mat('#F2F2EE')); office.position.set(52, 0, 30); scene.add(tag(office, 'kantor'));
  const yard = new T.Group(); yard.position.set(30, 0, 50); scene.add(yard);
  for (let i = 0; i < 3; i++) { const c = tag(new T.Mesh(new T.ConeGeometry(4, 3.2, 16).translate(0, 1.6, 0), mat(['#9C7A55', '#B9A78A', '#8E9096'][i])), 'gudang'); c.position.set(i * 9, 0, 0); yard.add(c); }
  const gateParts = tag(box(5, 1.4, 3, mat('#3E6FA8')), 'gudang'); gateParts.position.set(28, 0, 0); yard.add(gateParts);

  // D1: jalan kerja dan cofferdam hulu dan hilir
  const haul = tag(box(4, 0.06, 40, mat('#B59E7D')), 'D1'); haul.position.set(28, 0, 28); scene.add(haul);
  const cofUp = tag(prism([[-43, 0], [-35, 0], [-38, 4], [-40, 4]], X0, X1, mat('#9C8466')), 'D1'); scene.add(cofUp);
  const cofDn = tag(prism([[30, 0], [35, 0], [33, 2.5], [32, 2.5]], X0, X1, mat('#9C8466')), 'D1'); scene.add(cofDn);

  // D2: terowongan pengelak di tebing kiri
  const tunnel = tag(new T.Mesh(new T.CylinderGeometry(1.8, 1.8, 84, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, 42), mat('#4A4F57', { side: T.DoubleSide })), 'D2');
  tunnel.position.set(X0 + 0.4, 2, -46); scene.add(tunnel);
  const portals = [-46, 38].map((z) => { const p = tag(box(5.4, 5.4, 1, mat('#B9BEC6')), 'D2'); p.position.set(X0 + 0.4, 0, z); scene.add(p); return p; });
  const plug = tag(box(4, 4, 1.4, mat('#7A8088')), 'D8'); plug.position.set(X0 + 0.4, 0, -45); scene.add(plug);

  // D3: galian pondasi dan tirai grouting
  const trench = tag(box(X1 - X0, 0.2, 58, mat('#8B7458')), 'D3'); trench.position.set(0, 0, -3); scene.add(trench);
  const grouts = [];
  for (let x = X0 + 2.5; x < X1; x += 5) { const c = tag(new T.Mesh(new T.CylinderGeometry(0.35, 0.35, 1.4, 8).translate(0, 0.7, 0), mat('#C7CCD3')), 'D3'); c.position.set(x, 0, 0); scene.add(c); grouts.push(c); }

  // D4: tubuh bendungan, inti lempung lalu zona filter dan batu
  const core = tag(prism([[-10, 0], [10, 0], [1.6, H - 0.3], [-1.6, H - 0.3]], X0, X1, mat('#8A6B4A')), 'D4'); scene.add(core);
  const shell = tag(prism([[UP(0), 0], [26, 0], [2, H], [-2, H]], X0, X1, mat('#A9A59B')), 'D4'); scene.add(shell);

  // D5: pelimpah di tebing kanan
  const sp = new T.Group(); scene.add(sp);
  const spX = X1 + 10;
  const crest = tag(box(12, 1.6, 4, mat('#D5D8DD')), 'D5'); crest.position.set(spX, H + 1, 2); sp.add(crest);
  const L = Math.hypot(26, H + 1), ang = Math.atan2(H + 1, 26);
  const chute = tag(box(12, 0.8, L, mat('#C7CCD3'), false), 'D5'); chute.geometry.translate(0, 0, L / 2); chute.rotation.x = ang; chute.position.set(spX, H + 1.4, 6); sp.add(chute);
  const walls = [-6.2, 6.2].map((dx) => { const w = tag(box(0.6, 2, L, mat('#B9BEC6'), false), 'D5'); w.geometry.translate(0, 0.8, L / 2); w.rotation.x = ang; w.position.set(spX + dx, H + 1.4, 6); sp.add(w); return w; });
  const basin = tag(box(14, 1.2, 10, mat('#C7CCD3')), 'D5'); basin.position.set(spX, 0, 37); sp.add(basin);

  // D6: menara pengambilan, jembatan ke puncak, dan pintu
  const tower = tag(box(4, H + 3, 4, mat('#D5D8DD')), 'D6'); tower.position.set(-24, 0, -24); scene.add(tower);
  const bridge = tag(box(1.6, 0.5, 21, mat('#B9BEC6')), 'D6'); bridge.position.set(-24, H + 2.5, -12.5); scene.add(bridge);
  const gate = tag(box(4.6, 1.6, 4.6, mat('#3E6FA8')), 'D6'); gate.position.set(-24, H + 3, -24); scene.add(gate);
  const outlet = tag(box(6, 3, 4, mat('#C7CCD3')), 'D6'); outlet.position.set(-24, 0, 28); scene.add(outlet);

  // D7: jalan puncak, rip-rap, instrumentasi
  const road = tag(box(X1 - X0, 0.3, 4, mat('#3B4048')), 'D7'); road.position.set(0, H, 0); scene.add(road);
  const riprap = tag(prism([[UP(0) - 0.9, 0], [UP(0), 0], [-2, H], [-2.6, H + 0.2]], X0, X1, mat('#6E6A63')), 'D7'); scene.add(riprap);
  const inst = new T.Group(); scene.add(inst);
  for (let x = X0 + 6; x < X1; x += 12) for (const z of [0, 12]) { const p = tag(box(0.4, 1.2, 0.4, mat('#E8862A')), 'D7'); p.position.set(x, z ? H - z / 2 : H + 0.3, z); inst.add(p); }

  // D8: genangan waduk naik
  const res = tag(box(1, 1, 1, water('#4F8FD0')), 'D8'); scene.add(res);
  // D9: lampu puncak dan bendera
  const lights = new T.Group(); scene.add(lights);
  for (let x = X0 + 5; x < X1; x += 10) { const pl = tag(box(0.2, 4, 0.2, mat('#6B7384')), 'D9'); pl.position.set(x, H + 0.3, 2.2); lights.add(pl); }
  const flag = new T.Group(); flag.position.set(X1 - 3, H + 0.3, -1); scene.add(flag);
  flag.add(box(0.12, 6, 0.12, mat('#6B7384')));
  const cloth = box(2.8, 1.6, 0.05, mat('#1F8A4C')); cloth.position.set(1.4, 4.4, 0); flag.add(cloth);

  // change order: rumah pembangkit mikrohidro
  const ph = tag(box(7, 4, 6, mat('#E7E2D6')), 'CO'); ph.position.set(-14, 0, 36); scene.add(ph);
  const ghost = edges(7, 4, 6, '#B23A2E'); ghost.position.set(-14, 2, 36); scene.add(ghost);

  // crawler crane untuk pelimpah dan menara pengambilan
  const crane = new T.Group(); scene.add(crane);
  const yMat = mat('#E8B51E');
  crane.add(tag(box(5, 1.2, 4, mat('#3D4A5C')), 'crane'));
  const cab = tag(box(3, 2, 3, yMat), 'crane'); cab.position.y = 1.2; crane.add(cab);
  const jib = new T.Group(); jib.position.set(0, 3, 0); crane.add(jib);
  const boom = tag(box(0.8, 0.8, 22, yMat, false), 'crane'); boom.position.z = -11; jib.add(boom);
  jib.rotation.x = 0.75;

  // model BIM rencana
  const model = new T.Group(); scene.add(model);
  const md = edges(X1 - X0, H, 4); md.position.set(0, H / 2, 0); model.add(md);
  const mt = edges(4, H + 3, 4); mt.position.set(-24, (H + 3) / 2, -24); model.add(mt);
  const ms = edges(12, 2, 30); ms.position.set(spX, H / 2 + 1, 20); model.add(ms);

  let topY = 8;
  const sv = (m, v) => { m.visible = v > 0.01; m.scale.y = Math.max(0.01, v); };
  return {
    home: new T.Vector3(62, 48, 82), target: new T.Vector3(0, 4, -4), minD: 25, maxD: 230, fog: [150, 320],
    lamps: [[48, 26], [20, 40], [-20, 40], [X1 + 4, -10]], rainBox: [180, 45, 150], rainX: 0,
    crane, jib, model,
    names: { gudang: 'Stockpile timbunan dan pintu air (stok pengaman)', kantor: 'Direksi keet (kantor lapangan)', crane: 'Crawler crane', CO: 'Rumah pembangkit mikrohidro (change order)', river: 'Sungai' },
    apply(p, g) {
      const d1 = p.D1 || 0, d2 = p.D2 || 0, d8 = p.D8 || 0;
      haul.visible = d1 > 0.05;
      sv(cofUp, clamp01(d1 * 1.4)); sv(cofDn, clamp01(d1 * 1.4 - 0.4));
      tunnel.visible = d2 > 0.01; tunnel.scale.z = Math.max(0.01, d2);
      portals[0].visible = d2 > 0.05; portals[1].visible = d2 > 0.95;
      riverMid.visible = d2 < 0.95;
      trench.visible = (p.D3 || 0) > 0.01 && (p.D4 || 0) < 0.3;
      grouts.forEach((c, i) => { c.visible = seq(p.D3, grouts.length, i) > 0.5 && (p.D4 || 0) < 0.2; });
      const d4 = p.D4 || 0;
      sv(core, clamp01(d4 * 1.2)); sv(shell, clamp01(d4 * 1.2 - 0.2));
      const d5 = p.D5 || 0;
      crest.visible = seq(d5, 3, 0) > 0.3; chute.visible = seq(d5, 3, 1) > 0.01; chute.scale.z = Math.max(0.01, seq(d5, 3, 1));
      walls.forEach((w) => { w.visible = chute.visible; w.scale.z = chute.scale.z; });
      basin.visible = seq(d5, 3, 2) > 0.3;
      const d6 = p.D6 || 0;
      sv(tower, clamp01(d6 * 1.5)); bridge.visible = d6 > 0.7 && d4 > 0.95; gate.visible = d6 > 0.85; outlet.visible = d6 > 0.3;
      const d7 = p.D7 || 0;
      road.visible = d7 > 0.3; riprap.visible = d7 > 0.01; riprap.scale.y = Math.max(0.01, clamp01(d7 * 1.5)); inst.visible = d7 > 0.6;
      plug.visible = d8 > 0.05;
      const h = 0.2 + d8 * (H - 2.5);
      res.visible = d8 > 0.02;
      const zEdge = UP(h); res.scale.set(X1 - X0, h, zEdge + 85); res.position.set(0, 0, (zEdge - 85) / 2);
      cofUp.visible = cofUp.visible && h < 4.2;
      riverUp.visible = d8 < 0.05;
      lights.visible = (p.D9 || 0) > 0.5; flag.visible = (p.D9 || 0) >= 0.999;
      const co = g && g.log.some((l) => l.eventId === 'b_change_order' && !/^Tolak/.test(l.choice));
      ph.visible = !!co && (p.D6 || 0) > 0.5;
      crane.visible = (d5 > 0.01 && d5 < 1) || (d6 > 0.01 && d6 < 1);
      if (d6 > 0.01 && d6 < 1) crane.position.set(-12, 0, -34); else crane.position.set(spX - 14, 0, 20);
      topY = Math.max(8, d4 * H + 4);
    },
    workerPos(id, s, g) {
      const r = (n) => ((s * n) % 100) / 100;
      const pr = (k) => g.acts.find((x) => x.id === k).progress;
      switch (id) {
        case 'D1': return [X0 + r(37) * (X1 - X0), 0, -40 + r(53) * 6];
        case 'D2': return [X0 + 3 + r(37) * 3, 0, -46 + r(53) * 84 * Math.max(0.1, pr('D2'))];
        case 'D3': return [X0 + r(37) * (X1 - X0), 0, -6 + r(53) * 12];
        case 'D4': return [X0 + r(37) * (X1 - X0), Math.max(0, pr('D4') * H - 0.5), -2 + r(53) * 4];
        case 'D5': return [spX - 5 + r(37) * 10, r(11) > 0.5 ? H + 1 : 0, r(11) > 0.5 ? 2 : 34 + r(53) * 6];
        case 'D6': return [-26 + r(37) * 4, 0, -28 + r(53) * 8];
        case 'D7': case 'D9': return [X0 + r(37) * (X1 - X0), H + 0.3, -1.5 + r(53) * 3];
        case 'D8': return [X0 + 3, 0, -48 + r(53) * 4];
        default: return [X0 + r(37) * (X1 - X0), H, 0];
      }
    },
    marker(id, M) {
      switch (id) {
        case 'b_banjir': M.ring(0, 4, -38, 1.6); M.sign('Air hampir melimpas', 0, 9, -38); break;
        case 'b_jebol': M.pulse(M.add(box(14, 4.2, 6, M.red), 0, 0, -39)); M.sign('Cofferdam jebol', 0, 9, -39); break;
        case 'b_petani': M.ring(0, 0.6, 56, 1.4); M.sign('Air irigasi berkurang', 0, 6, 56); break;
        case 'b_blokade': for (let i = 0; i < 8; i++) M.add(new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 1.7, 8).translate(0, 0.85, 0), mat('#C23B4A')), 26 + (i % 4) * 1.2, 0, 44 + Math.floor(i / 4) * 1.2); M.sign('Blokade jalan angkut', 28, 5, 44); break;
        case 'b_geologi': M.ring(X0 + 6, 0.5, 0, 1.6); M.sign('Zona retakan dan rongga', X0 + 6, 5, 0); break;
        case 'b_rembesan': M.pulse(M.add(box(6, 0.3, 4, M.red), X0 + 8, 0.1, 27)); M.sign('Rembesan keruh', X0 + 8, 5, 27); break;
        case 'b_lereng': M.ring(spX, H + 1, 14); M.sign('Tebing longsor', spX, H + 6, 14); break;
        case 'b_longsor': M.pulse(M.add(box(10, 2, 6, M.red), spX, 3, 22)); M.sign('Longsor susulan', spX, H + 4, 22); break;
        case 'b_hujan': M.sign('Musim hujan', 0, topY + 3, 0); break;
        case 'b_borrow': M.ring(30, 3.4, 50, 1.4); M.sign('Lempung tidak lolos uji', 30, 7, 50); break;
        case 'b_retak': M.pulse(M.add(box(20, 0.2, 0.6, M.red), 0, H + 0.35, 0.8)); M.sign('Retak di puncak', 0, H + 5, 0); break;
        case 'b_pintu_telat': M.ring(58, 1.6, 50, 1.2); M.sign('Pintu air telat 2 minggu', 58, 5.5, 50); break;
        case 'b_clash': M.ring(spX, H + 2, 2); M.sign('Ambang beda 15 cm', spX, H + 6, 2); break;
        case 'b_change_order': ghost.visible = true; M.sign('Change order: mikrohidro', -14, 7, 36); break;
        case 'b_kecelakaan': M.ring(28, 0.8, 34); M.sign('Dump truck terguling', 28, 5, 34); break;
        case 'b_termin': M.ring(52, 3.4, 30, 0.9); M.sign('Termin 3 telat', 52, 6.5, 30); break;
        case 'b_piezometer': M.ring(0, H + 0.5, 4); M.sign('Piezometer putus', 0, H + 5, 4); break;
        case 'b_sertifikasi': M.sign('Inspeksi Komisi Keamanan Bendungan', 0, H + 7, 0); break;
        default: break;
      }
      if (id !== 'b_change_order') ghost.visible = false;
    },
    rainEvent: (id) => id === 'b_hujan' || id === 'b_banjir',
    topY: () => topY,
  };
}

/* =====================================================================
   Skenario 4: tanggul laut Teluk Jakarta (giant sea wall)
   ===================================================================== */

function kitSeawall(scene) {
  const XA = -60, XB = 60, LEN = XB - XA; // ujung segmen tanggul
  const WALL = 7; // tinggi puncak dinding
  const SEA = 0.8; // muka air laut rata-rata
  const sea = (c = '#4F8FD0') => mat(c, { transparent: true, opacity: 0.85, roughness: 0.25 });
  // daratan (sisi selatan, z > 0) dan laut (sisi utara, z < 0)
  const land = new T.Mesh(new T.PlaneGeometry(200, 90), mat('#C9CFB8')); land.rotation.x = -Math.PI / 2; land.position.set(0, -0.02, 45); scene.add(land);
  const seabed = new T.Mesh(new T.PlaneGeometry(200, 110), mat('#9C9278')); seabed.rotation.x = -Math.PI / 2; seabed.position.set(0, -1.5, -55); scene.add(seabed);
  const water = tag(box(200, SEA + 1.5, 110, sea()), 'sea'); water.position.set(0, -1.5, -55); scene.add(water);
  const grid = new T.GridHelper(200, 80, '#AEB59D', '#BCC2AA'); grid.position.z = 45; grid.scale.z = 0.45; scene.add(grid);
  // kota di belakang tanggul dan kali menuju muara
  const city = new T.Group(); scene.add(city);
  for (let i = 0; i < 16; i++) { const h = 4 + ((i * 37) % 11); const b = box(7, h, 7, mat(['#C9CED8', '#B7C0CF', '#D8D2C4'][i % 3])); b.position.set(-75 + i * 10 + (i % 2) * 2, 0, 62 + (i % 3) * 9); city.add(b); }
  const kali = tag(box(8, 0.1, 90, sea('#6E8FA8')), 'kali'); kali.position.set(-40, 0, 45); scene.add(kali);

  // fasilitas proyek
  const office = box(6, 2.8, 3, mat('#F2F2EE')); office.position.set(45, 0, 30); scene.add(tag(office, 'kantor'));
  const yard = new T.Group(); yard.position.set(20, 0, 28); scene.add(yard);
  for (let i = 0; i < 5; i++) { const t = tag(new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 10, 10).rotateZ(Math.PI / 2).translate(0, 0.5 + (i % 3), 0), mat('#B9BEC6')), 'gudang'); t.position.set(0, 0, i * 1.2); yard.add(t); }
  const rocks = tag(new T.Mesh(new T.ConeGeometry(3.5, 2.8, 12).translate(0, 1.4, 0), mat('#6E6A63')), 'gudang'); rocks.position.set(12, 0, 2); yard.add(rocks);

  // S1: dermaga kerja dan pelampung survei
  const jetty = tag(box(5, 1.2, 30, mat('#8E7457')), 'S1'); jetty.position.set(52, SEA - 0.4, -12); scene.add(jetty);
  const buoys = new T.Group(); scene.add(buoys);
  for (let x = XA; x <= XB; x += 20) { const b = tag(new T.Mesh(new T.SphereGeometry(0.7, 10, 8), mat('#E8862A')), 'S1'); b.position.set(x, SEA + 0.3, -16); buoys.add(b); }

  // S2: timbunan preloading pasir di atas lempung laut
  const pre = tag(prism([[-12, -1.5], [12, -1.5], [7, 2.2], [-7, 2.2]], XA, XB, mat('#D8C49A')), 'S2'); scene.add(pre);
  // S3: tiang pancang dan sheet pile
  const piles = [];
  for (let x = XA + 2; x < XB; x += 4) for (const z of [-2.2, 2.2]) { const c = tag(new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 6, 10).translate(0, 3, 0), mat('#B9BEC6')), 'S3'); c.position.set(x, -1.5, z); scene.add(c); piles.push(c); }
  const sheet = tag(box(LEN, 7.5, 0.4, mat('#59626E')), 'S3'); sheet.geometry.translate(LEN / 2, 0, 0); sheet.position.set(XA, -1.5, -3.6); scene.add(sheet);
  // S4: pile cap dan dinding beton, dibangun per segmen
  const SEG = 10;
  const caps = [], walls = [];
  for (let i = 0; i < SEG; i++) {
    const x = XA + (i + 0.5) * (LEN / SEG);
    const cp = tag(box(LEN / SEG - 0.2, 1.4, 7, mat('#C7CCD3')), 'S4'); cp.position.set(x, 3.6, 0); scene.add(cp); caps.push(cp);
    const w = tag(box(LEN / SEG - 0.2, WALL - 5, 1.4, mat('#D5D8DD')), 'S4'); w.position.set(x, 5, -2.6); scene.add(w); walls.push(w);
  }
  // S5: revetment batu di sisi laut
  const rev = tag(prism([[-16, -1.5], [-4, -1.5], [-4, 4.6], [-6, 4.6]], XA, XB, mat('#6E6A63')), 'S5'); scene.add(rev);
  const armor = new T.Group(); scene.add(armor);
  for (let x = XA + 1; x < XB; x += 3) for (let k = 0; k < 3; k++) { const a = tag(box(1.4, 1.1, 1.4, mat('#8E8A82')), 'S5'); a.position.set(x + (k % 2) * 1.5, -0.6 + k * 1.6, -14 + k * 3.2); a.rotation.y = (x + k) * 0.7; armor.add(a); }
  // S6: stasiun pompa dan pintu air di muara kali
  const pump = tag(box(14, 6, 9, mat('#E7E2D6')), 'S6'); pump.position.set(-40, 0, 12); scene.add(pump);
  const roof = tag(box(15, 0.6, 10, mat('#3E6FA8')), 'S6'); roof.position.set(-40, 6, 12); scene.add(roof);
  const gateFrame = tag(box(10, WALL + 2, 1.6, mat('#C7CCD3')), 'S6'); gateFrame.position.set(-40, 0, -1.5); scene.add(gateFrame);
  // S7: timbunan belakang dan jalan inspeksi
  const back = tag(prism([[1.5, 0], [16, 0], [12, 4.6], [1.5, 4.6]], XA, XB, mat('#B8A57F')), 'S7'); scene.add(back);
  const road = tag(box(LEN, 0.25, 5, mat('#3B4048')), 'S7'); road.position.set(0, 4.6, 6); scene.add(road);
  // S8: pintu, pompa, dan panel
  const gates = [-43, -40, -37].map((x) => { const gt = tag(box(2.6, 4.5, 0.5, mat('#3E6FA8')), 'S8'); gt.position.set(x, 1.5, -2.4); scene.add(gt); return gt; });
  const pipes = [-44, -40, -36].map((x) => { const p = tag(new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 12, 10).rotateX(Math.PI / 2), mat('#5E7D99')), 'S8'); p.position.set(x, 5, 3); scene.add(p); return p; });
  // S9: lampu dan bendera
  const lights = new T.Group(); scene.add(lights);
  for (let x = XA + 5; x < XB; x += 10) { const pl = tag(box(0.2, 4, 0.2, mat('#6B7384')), 'S9'); pl.position.set(x, 4.85, 8.2); lights.add(pl); }
  const flag = new T.Group(); flag.position.set(XB - 4, 4.85, 5); scene.add(flag);
  flag.add(box(0.12, 6, 0.12, mat('#6B7384')));
  const cloth = box(2.8, 1.6, 0.05, mat('#1F8A4C')); cloth.position.set(1.4, 4.4, 0); flag.add(cloth);
  // change order: jalur pejalan kaki dan taman di atas tanggul
  const walk = new T.Group(); scene.add(walk);
  const deck = tag(box(LEN, 0.2, 2.4, mat('#C98B5A')), 'CO'); deck.position.set(0, 4.9, 2.3); walk.add(deck);
  for (let x = XA + 6; x < XB; x += 12) { const tr = tag(new T.Mesh(new T.SphereGeometry(1.3, 10, 8), mat('#4E9A5B')), 'CO'); tr.position.set(x, 6.6, 10.5); walk.add(tr); }
  const ghost = edges(LEN, 1.2, 2.4, '#B23A2E'); ghost.position.set(0, 5.6, 2.3); scene.add(ghost);

  // perahu nelayan yang lalu lalang
  const boats = [];
  for (let i = 0; i < 5; i++) { const bt = tag(box(1.6, 0.9, 4.5, mat(['#C23B4A', '#1F8A4C', '#E8B51E', '#1F5FD1', '#F2F2EE'][i])), 'perahu'); bt.rotation.y = Math.PI / 2; bt.position.set(-90 + i * 40, SEA - 0.3, -40 - (i % 2) * 14); bt.userData.v = 4 + i; scene.add(bt); boats.push(bt); }

  // ponton dengan crane pancang
  const crane = new T.Group(); scene.add(crane);
  crane.add(tag(box(10, 1.2, 7, mat('#5A6270')), 'crane'));
  const yMat = mat('#E8B51E');
  const cab = tag(box(3, 2, 3, yMat), 'crane'); cab.position.y = 1.2; crane.add(cab);
  const jib = new T.Group(); jib.position.set(0, 3, 0); crane.add(jib);
  const boom = tag(box(0.8, 0.8, 18, yMat, false), 'crane'); boom.position.z = 9; jib.add(boom);
  jib.rotation.x = -0.8;

  // model BIM rencana
  const model = new T.Group(); scene.add(model);
  const mw = edges(LEN, WALL - 3, 1.4); mw.position.set(0, 5, -2.6); model.add(mw);
  const mc = edges(LEN, 1.4, 7); mc.position.set(0, 4.3, 0); model.add(mc);
  const mp = edges(14, 6, 9); mp.position.set(-40, 3, 12); model.add(mp);

  let topY = 6;
  const sv = (m, v) => { m.visible = v > 0.01; m.scale.y = Math.max(0.01, v); };
  return {
    home: new T.Vector3(48, 46, 72), target: new T.Vector3(0, 2, -4), minD: 25, maxD: 230, fog: [150, 320],
    lamps: [[45, 24], [20, 22], [-20, 22], [-55, 24]], rainBox: [200, 45, 150], rainX: 0,
    crane, jib, model,
    names: { gudang: 'Stockyard tiang dan batu armor (stok pengaman)', kantor: 'Direksi keet (kantor lapangan)', crane: 'Ponton dengan crane pancang', CO: 'Jalur pejalan kaki dan taman (change order)', sea: 'Teluk Jakarta', kali: 'Kali menuju muara', perahu: 'Perahu nelayan' },
    apply(p, g) {
      const s1 = p.S1 || 0, s3 = p.S3 || 0, s4 = p.S4 || 0;
      sv(jetty, clamp01(s1 * 1.5)); buoys.visible = s1 > 0.3 && (p.S3 || 0) < 1;
      pre.visible = (p.S2 || 0) > 0.01; pre.scale.x = 1; pre.scale.y = Math.max(0.01, clamp01((p.S2 || 0) * 1.3));
      pre.position.y = (1 - pre.scale.y) * -1.5;
      piles.forEach((c, i) => { c.visible = seq(s3, piles.length, i) > 0.5; });
      sheet.visible = s3 > 0.01; sheet.scale.x = Math.max(0.01, s3);
      caps.forEach((c, i) => { const v = seq(s4, SEG * 2, i * 2); c.visible = v > 0.3; });
      walls.forEach((w, i) => { const v = seq(s4, SEG * 2, i * 2 + 1); w.visible = v > 0.01; w.scale.y = Math.max(0.05, v); });
      const s5 = p.S5 || 0;
      sv(rev, clamp01(s5 * 1.3)); rev.position.y = 0; armor.visible = s5 > 0.6;
      const s6 = p.S6 || 0;
      sv(pump, clamp01(s6 * 1.4)); roof.visible = s6 > 0.75; sv(gateFrame, clamp01(s6 * 1.2 - 0.2));
      const s7 = p.S7 || 0;
      sv(back, s7); road.visible = s7 > 0.8;
      const s8 = p.S8 || 0;
      gates.forEach((gt, i) => { gt.visible = seq(s8, 4, i) > 0.5; }); pipes.forEach((pp, i) => { pp.visible = seq(s8, 4, i + 1) > 0.5; });
      lights.visible = (p.S9 || 0) > 0.5; flag.visible = (p.S9 || 0) >= 0.999;
      const co = g && g.log.some((l) => l.eventId === 'sw_change_order' && !/^Tolak/.test(l.choice));
      walk.visible = !!co && s7 > 0.5;
      crane.visible = (s3 > 0.01 && s3 < 1) || (s4 > 0.01 && s4 < 0.6) || (s5 > 0.01 && s5 < 1);
      const cx = s3 > 0.01 && s3 < 1 ? XA + s3 * LEN : s5 > 0.01 && s5 < 1 ? XA + s5 * LEN : XA + s4 * LEN;
      crane.position.set(Math.max(XA + 5, Math.min(XB - 5, cx)), SEA - 0.4, -22);
      topY = 9;
    },
    workerPos(id, s, g) {
      const r = (n) => ((s * n) % 100) / 100;
      const pr = (k) => g.acts.find((x) => x.id === k).progress;
      switch (id) {
        case 'S1': return [50 + r(37) * 4, SEA + 0.8, -24 + r(53) * 22];
        case 'S2': return [XA + r(37) * LEN, Math.max(0, pr('S2') * 2), -5 + r(53) * 10];
        case 'S3': return [XA + Math.min(1, pr('S3')) * LEN - 6 + r(37) * 6, 2, -3 + r(53) * 6];
        case 'S4': return [XA + r(37) * LEN * Math.max(0.1, pr('S4')), 4.3, -3 + r(53) * 6];
        case 'S5': return [XA + r(37) * LEN, 3, -9 + r(53) * 4];
        case 'S6': case 'S8': return [-46 + r(37) * 12, 0, 6 + r(53) * 12];
        default: return [XA + r(37) * LEN, 4.8, 4 + r(53) * 4];
      }
    },
    marker(id, M) {
      switch (id) {
        case 'sw_nelayan': M.ring(52, SEA + 0.5, -28, 1.4); M.sign('Alur kapal nelayan tertutup', 52, 6, -28); break;
        case 'sw_blokade': for (let i = 0; i < 8; i++) M.add(box(1.4, 0.8, 4, mat('#C23B4A')), -10 + (i % 4) * 6, SEA - 0.3, -30 - Math.floor(i / 4) * 6); M.sign('Blokade perahu nelayan', 0, 7, -32); break;
        case 'sw_gelombang': M.sign('Gelombang 2,5 m', 0, 9, -30); break;
        case 'sw_kandas': M.pulse(M.add(box(10, 1.4, 7, M.red), 70, SEA - 0.5, -45)); M.sign('Ponton kandas', 70, 7, -45); break;
        case 'sw_settlement': M.ring(0, 2.5, 0, 1.6); M.sign('Penurunan 40% lebih besar', 0, 8, 0); break;
        case 'sw_retak': M.pulse(M.add(box(1, WALL - 4, 1.6, M.red), 6, 4.4, -2.6)); M.sign('Dinding retak', 6, 11, -2.6); break;
        case 'sw_kekeruhan': M.pulse(M.add(box(40, 0.2, 20, mat('#B59E7D', { transparent: true, opacity: 0.7 })), 10, SEA + 0.05, -26)); M.sign('Kekeruhan 3x baku mutu', 10, 6, -26); break;
        case 'sw_tiang_telat': M.ring(20, 2.5, 30, 1.2); M.sign('Tiang telat 2 minggu', 20, 6, 30); break;
        case 'sw_tiang_patah': M.ring(-10, 4, -2.2); M.sign('Tiang tertahan lapisan keras', -10, 9, -2.2); break;
        case 'sw_clash': M.ring(-40, 4, -1); M.sign('Pipa outlet vs dinding', -40, 10, -1); break;
        case 'sw_rob': M.pulse(M.add(box(26, 1, 20, mat('#4F8FD0', { transparent: true, opacity: 0.7 })), -40, 0, 12)); M.sign('Banjir rob', -40, 9, 12); break;
        case 'sw_korosi': M.ring(-20, 3, -3.4); M.sign('Selimut beton 30 mm', -20, 8, -3.4); break;
        case 'sw_armor': M.ring(32, 1.6, 30, 1.2); M.sign('Batu armor tertahan cuaca', 32, 6, 30); break;
        case 'sw_change_order': ghost.visible = true; M.sign('Change order: jalur pejalan kaki', 0, 9, 2.3); break;
        case 'sw_kecelakaan': M.ring(crane.position.x, SEA + 0.5, -26); M.sign('Pekerja tercebur', crane.position.x, 7, -26); break;
        case 'sw_termin': M.ring(45, 3.4, 30, 0.9); M.sign('Termin 3 telat', 45, 6.5, 30); break;
        case 'sw_uji': M.ring(-40, 6.5, 12, 1.4); M.sign('Pompa trip saat uji', -40, 11, 12); break;
        default: break;
      }
      if (id !== 'sw_change_order') ghost.visible = false;
    },
    rainEvent: (id) => id === 'sw_gelombang' || id === 'sw_rob',
    topY: () => topY,
    tick(dt) { for (const b of boats) { b.position.x += dt * b.userData.v; if (b.position.x > 100) b.position.x = -100; } },
  };
}

/* =====================================================================
   Jalur Gedung Tinggi Level 2 sampai 7: gedung N lantai + B basement (open cut, bottom-up, atau top-down)
   ===================================================================== */

function kitTower(scene, t, key) {
  const { W, D, H } = TOWER_GEOM;
  const F = t.floors, B = t.basements, R = t.role;
  const td = !!R.ground;
  const height = F * H, depth = B * H;
  const hw = W / 2 + 2.5, hd = D / 2 + 2.5; // setengah ukuran lubang galian
  const GW = 150, GD = 120;
  const gMat = mat('#C9CFB8'), soilMat = mat('#8C7A62'), wallSoil = mat('#6E5E49');
  // tanah dengan lubang galian di tengah
  const plane = (w, d, x, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), gMat); m.rotation.x = -Math.PI / 2; m.position.set(x, -0.02, z); scene.add(m); };
  plane((GW / 2 - hw), GD, -(hw + (GW / 2 - hw) / 2), 0);
  plane((GW / 2 - hw), GD, hw + (GW / 2 - hw) / 2, 0);
  plane(2 * hw, GD / 2 - hd, 0, -(hd + (GD / 2 - hd) / 2));
  plane(2 * hw, GD / 2 - hd, 0, hd + (GD / 2 - hd) / 2);
  const grid = new T.GridHelper(GW, 50, '#AEB59D', '#BCC2AA'); grid.position.y = 0.01; scene.add(grid);
  // dinding tanah di sekeliling lubang (selalu ada, menutup sisi galian)
  for (const [w, d, x, z] of [[2 * hw, 0.3, 0, -hd], [2 * hw, 0.3, 0, hd], [0.3, 2 * hd, -hw, 0], [0.3, 2 * hd, hw, 0]]) { const m = box(w, depth + 3, d, wallSoil); m.position.set(x, -depth - 3, z); scene.add(m); }
  const pitFloor = new T.Mesh(new T.PlaneGeometry(2 * hw, 2 * hd), mat('#5E5040')); pitFloor.rotation.x = -Math.PI / 2; pitFloor.position.y = -depth - 0.4; scene.add(pitFloor);
  const soil = tag(box(2 * hw - 0.4, depth + 0.4, 2 * hd - 0.4, soilMat), R.base); soil.position.y = -depth - 0.4; scene.add(soil);

  const shed = box(9, 3.4, 6, mat('#8E99A8')); shed.position.set(-hw - 16, 0, hd + 10); scene.add(tag(shed, 'gudang'));
  const office = box(7, 3, 3.5, mat('#F2F2EE')); office.position.set(hw + 14, 0, hd + 12); scene.add(tag(office, 'kantor'));
  const stock = new T.Group(); stock.position.set(-hw - 6, 0, hd + 10); scene.add(stock);
  for (let i = 0; i < 6; i++) { const b = box(1.8, 1.1, 1.8, mat(i % 2 ? '#B0753F' : '#7D8794')); b.position.set((i % 3) * 2.2, 0, Math.floor(i / 3) * 2.2); b.userData.act = 'gudang'; stock.add(b); }

  // dinding penahan tanah (soldier pile, D-wall, atau lereng open cut)
  const rwMat = mat(t.method === 'open-cut' ? '#9C8466' : '#8E99A8');
  const rw = [[2 * hw, 0.6, 0, -hd + 0.4], [2 * hw, 0.6, 0, hd - 0.4], [0.6, 2 * hd, -hw + 0.4, 0], [0.6, 2 * hd, hw - 0.4, 0]].map(([w, d, x, z]) => { const m = tag(box(w, depth + 4, d, rwMat), R.wall); m.position.set(x, -depth - 4, z); scene.add(m); return m; });
  // tiang bored pile di bawah dasar galian dan king post (top-down)
  const XS = [-W / 2 + 2, -W / 6, W / 6, W / 2 - 2], ZS = [-D / 2 + 2, 0, D / 2 - 2];
  const piles = [];
  for (const x of XS) for (const z of ZS) { const p = tag(box(1.1, 10, 1.1, mat('#9AA0A8')), R.pile); p.position.set(x, -depth - 10.4, z); scene.add(p); piles.push(p); }
  const kps = [];
  if (td) for (const x of XS) for (const z of ZS) { const k = tag(box(0.55, depth + 0.4, 0.55, mat('#C9772E')), R.pile); k.position.set(x, -depth - 0.4, z); scene.add(k); kps.push(k); }

  // pelat basement: index 0 = raft (paling bawah), B = pelat lantai dasar
  const slabMat = mat('#A7ADB6');
  const bslabs = [];
  for (let j = 0; j <= B; j++) {
    const act = j === 0 ? (td ? R.raft : R.base) : j === B && td ? R.ground : R.base;
    const s = tag(box(2 * hw - 1.4, j === 0 ? 0.9 : 0.4, 2 * hd - 1.4, slabMat), act); s.position.y = -depth + j * H - (j === 0 ? 0.4 : 0.4); scene.add(s); bslabs.push(s);
  }
  const bcols = [];
  for (let j = 0; j < B; j++) for (const x of XS) for (const z of ZS) { const c = tag(box(0.7, H - 0.4, 0.7, mat('#B9BEC6')), td ? R.raft : R.base); c.position.set(x, -depth + j * H, z); scene.add(c); bcols.push({ c, j }); }

  // lantai atas
  const cMat = mat('#B9BEC6'), sMat = mat('#A7ADB6'), coreMat = mat('#C3C8CF');
  const gMat2 = mat('#6FA8DC', { transparent: true, opacity: 0.6, metalness: 0.4, roughness: 0.15 });
  const zoneOf = []; t.zf.forEach((n, z) => { for (let j = 0; j < n; j++) zoneOf.push([z, j]); });
  const floors = [];
  for (let f = 0; f < F; f++) {
    const [z] = zoneOf[f];
    const act = R.up[z];
    const g = new T.Group(); g.position.y = f * H + 0.4; scene.add(g);
    const cols = [];
    for (const x of [-W / 2 + 1, W / 2 - 1]) for (const zz of [-D / 2 + 1, D / 2 - 1]) { const c = tag(box(0.7, H, 0.7, cMat), act); c.position.set(x, 0, zz); g.add(c); cols.push(c); }
    for (const x of [-W / 6, W / 6]) for (const zz of [-D / 2 + 1, D / 2 - 1]) { const c = tag(box(0.6, H, 0.6, cMat), act); c.position.set(x, 0, zz); g.add(c); cols.push(c); }
    const core = tag(box(6, H, 5, coreMat), act); g.add(core);
    const slab = tag(box(W, 0.32, D, sMat), act); slab.position.y = H - 0.32; g.add(slab);
    const glass = [[W - 0.4, 0.12, 0, -D / 2], [W - 0.4, 0.12, 0, D / 2], [0.12, D - 0.4, -W / 2, 0], [0.12, D - 0.4, W / 2, 0]]
      .map(([w, d, x, zz]) => { const m = tag(box(w, H - 0.4, d, gMat2), R.fas); m.position.set(x, 0, zz); g.add(m); return m; });
    floors.push({ g, cols, core, slab, glass, z, j: zoneOf[f][1] });
  }
  const crown = new T.Group(); crown.position.y = height + 0.4; scene.add(crown);
  crown.add(tag(box(10, 3.2, 8, mat('#D8CCB8')), R.up[2]));
  const ghost = edges(10, 3.4, 8, '#B23A2E'); ghost.position.set(0, 1.7, 0); crown.add(ghost);
  const flag = new T.Group(); flag.position.set(W / 2 - 3, 0, -D / 2 + 2); crown.add(flag);
  flag.add(box(0.15, 6, 0.15, mat('#6B7384')));
  const cloth = box(2.8, 1.6, 0.05, mat('#1F8A4C')); cloth.position.set(1.4, 4.3, 0); flag.add(cloth);
  const risers = ['#D9771F', '#1F5FD1', '#C23B4A'].map((c, i) => { const r = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 1, 10).translate(0, 0.5, 0), mat(c)); r.position.set(-2 + i * 0.9, 0.4, 3); r.userData.act = R.mep; scene.add(r); return r; });

  // tower crane panjat dan passenger hoist
  const crane = new T.Group(); crane.position.set(W / 2 + 6, 0, -D / 2 - 4); scene.add(crane);
  const yMat = mat('#E8B51E');
  const mast = tag(box(1.3, 1, 1.3, yMat), 'crane'); crane.add(mast);
  const jib = new T.Group(); crane.add(jib);
  const arm = tag(box(40, 0.9, 0.9, yMat, false), 'crane'); arm.position.x = -13; jib.add(arm);
  const cw = box(3, 1.6, 1.6, mat('#555B66'), false); cw.position.x = 6; jib.add(cw);
  const hook = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 12, 4), new T.LineBasicMaterial({ color: '#333' })); hook.position.set(-20, -6, 0); jib.add(hook);
  const hoist = tag(box(1.6, 1, 1.6, mat('#3E6FA8')), 'hoist'); hoist.position.set(-W / 2 - 1.6, 0, 0); scene.add(hoist);

  // model BIM rencana
  const model = new T.Group(); scene.add(model);
  const mb = edges(W, height, D); mb.position.y = height / 2 + 0.4; model.add(mb);
  const mbb = edges(2 * hw - 1.4, depth, 2 * hd - 1.4); mbb.position.y = -depth / 2; model.add(mbb);

  let topY = 6;
  const sv = (m, v) => { m.visible = v > 0.01; m.scale.y = Math.max(0.02, v); };
  const pr = (p, id) => (id ? p[id] || 0 : 0);
  return {
    tower: true,
    home: new T.Vector3(height * 0.95 + 45, height * 0.55 + 28, height * 1.1 + 55), target: new T.Vector3(0, Math.max(4, height * 0.42), 0),
    minD: 20, maxD: Math.min(420, Math.max(160, height * 3)), fog: [height * 1.4 + 90, height * 3 + 220],
    lamps: [[-hw - 4, hd + 4], [hw + 4, hd + 4], [-hw - 4, -hd - 4], [hw + 4, -hd - 4]], rainBox: [130, Math.max(50, height + 20), 110],
    crane, jib, model,
    names: { gudang: 'Gudang material (stok pengaman)', kantor: 'Direksi keet (kantor lapangan)', crane: 'Tower crane panjat', hoist: 'Passenger hoist' },
    apply(p, g) {
      const pile = pr(p, R.pile), wall = pr(p, R.wall), base = pr(p, R.base);
      piles.forEach((m, i) => { m.visible = seq(pile, piles.length, i) > 0.5; });
      kps.forEach((m, i) => { m.visible = seq(pile, kps.length, i) > 0.5 && pr(p, R.raft) < 0.999; });
      rw.forEach((m) => sv(m, wall));
      let exc, slabP;
      if (td) {
        exc = base;
        bslabs.forEach((s, j) => {
          const v = j === B ? pr(p, R.ground) : j === 0 ? pr(p, R.raft) : (base * B >= B - j ? 1 : 0);
          s.visible = v > 0.01; s.scale.set(Math.max(0.02, Math.min(1, v * 1.2)), 1, 1);
        });
        bcols.forEach(({ c, j }) => { const v = seq(pr(p, R.raft), B, j); sv(c, v); });
      } else {
        exc = clamp01(base / 0.45);
        slabP = clamp01((base - 0.45) / 0.55);
        bslabs.forEach((s, j) => { const v = seq(slabP, B + 1, j); s.visible = v > 0.01; s.scale.set(Math.max(0.02, v), 1, 1); });
        bcols.forEach(({ c, j }) => sv(c, seq(slabP, B + 1, j + 0.5)));
      }
      soil.scale.y = Math.max(0.001, 1 - exc); soil.visible = exc < 0.999;
      let top = 0;
      floors.forEach((fl) => {
        const fp = seq(pr(p, R.up[fl.z]), t.zf[fl.z], fl.j);
        fl.g.visible = fp > 0.01;
        if (fl.g.visible) top = Math.max(top, fl.g.position.y + H);
        const cp = clamp01(fp / 0.6);
        fl.cols.forEach((c) => { c.scale.y = Math.max(0.02, cp); });
        fl.core.scale.y = Math.max(0.02, clamp01(fp / 0.4));
        const sp = clamp01((fp - 0.6) / 0.4);
        fl.slab.visible = sp > 0.01; fl.slab.scale.set(Math.max(0.02, sp), 1, 1);
        const gp = seq(pr(p, R.fas), F, Math.floor(fl.g.position.y / H));
        fl.glass.forEach((m) => { m.visible = gp > 0.01; m.scale.x = Math.max(0.02, gp); });
      });
      topY = Math.max(6, top) + 4;
      crown.visible = pr(p, R.up[2]) >= 0.999;
      const co = g && g.log.some((l) => l.eventId === key + '_change' && !/^Tolak/.test(l.choice));
      ghost.visible = false;
      crown.children[0].visible = true;
      crown.children[0].scale.y = co ? 1.4 : 1;
      flag.visible = pr(p, R.test) >= 0.999;
      risers.forEach((r) => { r.visible = pr(p, R.mep) > 0.01; r.scale.y = Math.max(0.05, height * pr(p, R.mep)); });
      const mastH = Math.max(28, top + 14);
      mast.scale.y = mastH; jib.position.y = mastH;
      crane.visible = pile > 0.01 && pr(p, R.up[2]) < 0.999;
      hoist.visible = top > H * 4 && pr(p, R.fin) < 0.999; hoist.scale.y = Math.max(1, top);
    },
    workerPos(id, s, g) {
      const r = (n) => ((s * n) % 100) / 100;
      const x = -W / 2 + 2 + r(37) * (W - 4), z = -D / 2 + 2 + r(53) * (D - 4);
      const a = g.acts.find((q) => q.id === id) || { progress: 0 };
      if (id === R.pile || id === R.wall) return [x, td && id === R.pile ? 0.2 : 0.2, id === R.wall ? (r(11) > 0.5 ? hd - 1 : -hd + 1) : z];
      if (id === R.base) return [x, -depth * (td ? a.progress : clamp01(a.progress / 0.45)) - 0.2, z];
      if (id === R.raft) return [x, -depth + 0.6, z];
      if (id === R.ground) return [x, 0.6, z];
      const zi = R.up.indexOf(id);
      if (zi >= 0) { const below = t.zf.slice(0, zi).reduce((q, n) => q + n, 0); return [x, (below + Math.min(t.zf[zi], a.progress * t.zf[zi])) * H + 0.4, z]; }
      return [x, Math.floor(r(71) * Math.max(1, (topY - 4) / H)) * H + 0.4, z];
    },
    marker(id, M) {
      const k = String(id || '').replace(key + '_', '');
      const midY = Math.min(topY, height * 0.5);
      switch (k) {
        case 'tanah': M.ring(-W / 6, -depth - 2, 0); M.sign('Lensa pasir di titik bor', -W / 6, 6, 0); break;
        case 'dewatering': M.pulse(M.add(box(2 * hw - 2, 0.3, 2 * hd - 2, mat('#4F8FD0', { transparent: true, opacity: 0.7 })), 0, -depth * 0.6, 0)); M.sign('Air tanah naik', 0, 6, 0); break;
        case 'longsor': M.ring(hw - 1, -depth / 2, 0, 1.6); M.sign(t.method === 'open-cut' ? 'Lereng longsor' : 'Defleksi dinding', hw, 6, 0); break;
        case 'anchor': M.ring(-hw + 1, -depth / 2, 0); M.sign('Anchor gagal uji', -hw, 6, 0); break;
        case 'bocor': M.ring(hw - 1, -depth * 0.7, hd / 2, 1.4); M.sign('Sambungan D-wall bocor', hw, 6, hd / 2); break;
        case 'ambles': M.ring(hw + 6, 0.5, 0, 1.6); M.sign('Trotoar amblas', hw + 6, 6, 0); break;
        case 'kingpost': M.ring(XS[1], -depth / 2, ZS[1]); M.sign('King post miring', XS[1], 6, ZS[1]); break;
        case 'ventilasi': M.pulse(M.add(box(8, 2, 6, mat('#9AA0A8', { transparent: true, opacity: 0.5 })), 0, -depth * 0.6, 0)); M.sign('Gas CO di galian', 0, 6, 0); break;
        case 'bukaan': M.ring(W / 4, 0.6, 0); M.sign('Bukaan alat sempit', W / 4, 6, 0); break;
        case 'sinkron': M.ring(0, 0.6, 0); M.ring(0, topY - 3, 0); M.sign('Pump diperebutkan atas-bawah', 0, topY + 2, 0); break;
        case 'crane': M.ring(crane.position.x, jib.position.y, crane.position.z, 1.6); M.sign('Crane rusak', crane.position.x, jib.position.y + 5, crane.position.z); break;
        case 'besi': M.ring(-hw - 6, 1.5, hd + 10); M.sign('Besi D25 telat', -hw - 6, 6, hd + 10); break;
        case 'mandor': M.ring(-hw - 10, 1.2, hd + 6, 0.9); M.sign('Mandor protes', -hw - 10, 5, hd + 6); break;
        case 'jumpform': M.ring(0, topY - 3, 0); M.sign('Jump form melambat', 0, topY + 2, 0); break;
        case 'angin': M.sign('Angin 20 m/s', 0, topY + 4, 0); break;
        case 'tukang': M.sign('Tukang kurang 30%', 0, midY + 4, 0); break;
        case 'hujan': M.sign('Hujan deras', 0, topY + 3, 0); break;
        case 'beton': { const s = M.add(box(W + 0.5, 0.5, D + 0.5, M.red), 0, Math.max(H, topY - 2 * H), 0); M.pulse(s); M.sign('Uji beton gagal', 0, topY + 2, 0); break; }
        case 'penurunan': M.ring(-W / 6, 1, 0); M.sign('Penurunan 25 mm', -W / 6, 6, 0); break;
        case 'fasad': M.ring(0, midY, D / 2 + 0.5, 1.4); M.sign('Panel fasad telat', 0, midY + 4, D / 2); break;
        case 'clash': M.ring(W / 4, midY, 0); M.sign('Clash ducting vs balok', W / 4, midY + 4, 0); break;
        case 'change': ghost.visible = true; M.sign('Change order lantai atas', 0, topY + 5, 0); break;
        case 'kecelakaan': M.ring(W / 2, midY, D / 2); M.sign('Pekerja terjatuh', W / 2, midY + 4, D / 2); break;
        case 'termin': M.ring(hw + 14, 3.4, hd + 12, 0.9); M.sign('Termin telat', hw + 14, 6.5, hd + 12); break;
        case 'slf': M.ring(0, 2, 0); M.sign('Uji fire system gagal', 0, 7, 0); break;
        default: break;
      }
      if (k !== 'change') ghost.visible = false;
    },
    rainEvent: (id) => /_(hujan|angin|dewatering)$/.test(String(id || '')),
    topY: () => topY,
  };
}

/* =====================================================================
   Kerangka bersama: kamera, cahaya, pekerja, lampu, hujan, penanda, lapisan BIM
   ===================================================================== */

function build(container, key) {
  const wrap = document.createElement('div');
  wrap.className = 'v3d';
  const canvas = document.createElement('canvas');
  const tip = document.createElement('div'); tip.className = 'v3d-tip'; tip.hidden = true;
  const bar = document.createElement('div'); bar.className = 'v3d-bar';
  bar.innerHTML = '<button type="button" data-v3d="spin">Putar otomatis</button><button type="button" data-v3d="bim">Lapisan BIM</button><button type="button" data-v3d="reset">Reset kamera</button><span class="v3d-hint">Seret untuk memutar, gulir atau cubit untuk zoom, arahkan ke bagian proyek untuk detail</span>';
  const cap = document.createElement('div'); cap.className = 'v3d-cap';
  wrap.append(canvas, tip, bar, cap);
  container.appendChild(wrap);

  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new T.Scene();
  const sky = new T.Color('#DCE8F5');
  scene.background = sky.clone();
  scene.add(new T.HemisphereLight('#ffffff', '#8a8f80', 1.2));
  const sun = new T.DirectionalLight('#ffffff', 1.6); sun.position.set(30, 50, 20); scene.add(sun);

  const tw = SCENARIOS[key] && SCENARIOS[key].tower;
  const kit = tw ? kitTower(scene, tw, key) : key === 'jalan' ? kitJalan(scene) : key === 'bendungan' ? kitBendungan(scene) : key === 'seawall' ? kitSeawall(scene) : kitGedung(scene);
  scene.fog = new T.Fog(scene.background, kit.fog[0], kit.fog[1]);
  const camera = new T.PerspectiveCamera(42, 2, 0.5, 900);
  camera.position.copy(kit.home);
  const controls = new T.OrbitControls(camera, canvas);
  controls.target.copy(kit.target);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = kit.minD; controls.maxDistance = kit.maxD;
  controls.autoRotateSpeed = 0.8;

  const workers = new T.Group(); scene.add(workers);
  const wkMat = mat('#F2A900');
  for (let i = 0; i < 14; i++) { const w = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 1.7, 8).translate(0, 0.85, 0), wkMat); w.userData.seed = i + 1; workers.add(w); }
  const lamps = new T.Group(); scene.add(lamps);
  for (const [x, z] of kit.lamps) {
    const pole = box(0.2, 7, 0.2, mat('#555B66')); pole.position.set(x, 0, z); lamps.add(pole);
    const bulb = new T.Mesh(new T.SphereGeometry(0.6, 12, 8), new T.MeshBasicMaterial({ color: '#FFE27A' })); bulb.position.set(x, 7.2, z); lamps.add(bulb);
  }
  const [rx, ry, rz] = kit.rainBox;
  const rainN = 1200; const rainPos = new Float32Array(rainN * 3);
  for (let i = 0; i < rainN; i++) { rainPos[i * 3] = (kit.rainX || 0) + (Math.random() - 0.5) * rx; rainPos[i * 3 + 1] = Math.random() * ry; rainPos[i * 3 + 2] = (Math.random() - 0.5) * rz; }
  const rainGeo = new T.BufferGeometry(); rainGeo.setAttribute('position', new T.Float32BufferAttribute(rainPos, 3));
  const rain = new T.Points(rainGeo, new T.PointsMaterial({ color: '#5C7A99', size: 0.25 })); scene.add(rain);
  const markers = new T.Group(); scene.add(markers);
  const bimLayer = new T.Group(); scene.add(bimLayer);
  kit.model.visible = false;

  V = {
    key, kit, wrap, canvas, tip, cap, renderer, scene, camera, controls, sky, workers, lamps, rain, markers, bimLayer,
    shown: {}, target: {}, eventId: null, pulse: [], spin: false, bim: false, game: null, raycaster: new T.Raycaster(), pointer: new T.Vector2(),
  };

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v3d]'); if (!b) return;
    const k = b.dataset.v3d;
    if (k === 'spin') { V.spin = !V.spin; controls.autoRotate = V.spin; b.classList.toggle('on', V.spin); }
    else if (k === 'bim') { V.bim = !V.bim; b.classList.toggle('on', V.bim); if (V.game) setBim(V.game); }
    else { camera.position.copy(kit.home); controls.target.copy(kit.target); }
  });
  canvas.addEventListener('pointermove', onHover);
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  V.ro = new ResizeObserver(resize); V.ro.observe(wrap);
  resize();
}

function destroy() {
  if (!V) return;
  V.ro.disconnect();
  V.renderer.dispose();
  V.wrap.remove();
  V = null;
}

function resize() {
  if (!V) return;
  const w = V.wrap.clientWidth || 600;
  const h = Math.round(Math.max(230, Math.min(420, w * 0.5)));
  V.renderer.setSize(w, h, false);
  V.canvas.style.width = '100%'; V.canvas.style.height = h + 'px';
  V.camera.aspect = w / h; V.camera.updateProjectionMatrix();
}

function onHover(e) {
  if (!V || !V.game) return;
  const r = V.canvas.getBoundingClientRect();
  V.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  V.raycaster.setFromCamera(V.pointer, V.camera);
  const hit = V.raycaster.intersectObjects(V.scene.children, true).find((h) => (h.object.userData.act || h.object.userData.clash) && isShown(h.object));
  if (!hit) { V.tip.hidden = true; return; }
  let txt;
  if (hit.object.userData.clash) {
    const c = hit.object.userData.clash;
    txt = `Clash: ${c.name} · ${c.how === 'rework' ? 'ketahuan di lapangan (rework)' : c.cleared ? 'beres di model BIM' : 'terdeteksi di model, belum dibereskan'}`;
  } else {
    const id = hit.object.userData.act;
    const a = V.game.acts.find((x) => x.id === id);
    txt = a ? a.name : V.kit.names[id] || id;
    if (a) txt += ` · ${Math.round(a.progress * 100)}%` + (a.progress >= 1 ? ` · selesai minggu ${a.doneWeek}` : a.started ? ' · berjalan' : ` · rencana mulai minggu ${a.start + 1}`);
    if (id === 'gudang') txt += ` · stok: ${Object.entries(V.game.plan.buffers).map(([k, v]) => `${k} ${v}`).join(', ')}`;
  }
  V.tip.textContent = txt;
  V.tip.hidden = false;
  V.tip.style.left = Math.min(r.width - 220, e.clientX - r.left + 12) + 'px';
  V.tip.style.top = (e.clientY - r.top + 12) + 'px';
}
function isShown(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

function placeWorkers(g) {
  const active = g.acts.filter((a) => a.started && a.progress < 1);
  const n = g.finished ? 0 : Math.round(Math.max(4, Math.min(14, 6 + (g.morale - 70) / 5 + (g.overtime ? 4 : 0) - (V.eventId === 'tukang_kurang' ? 4 : 0))));
  V.workers.children.forEach((w, i) => {
    const a = active[i % Math.max(1, active.length)];
    w.visible = i < n && !!a;
    if (!a) return;
    w.position.set(...V.kit.workerPos(a.id, w.userData.seed, g));
  });
  V.lamps.visible = !!g.overtime && !g.finished;
}

function setMarkers(g) {
  const last = g.log[g.log.length - 1];
  const id = g.currentEvent || (last && last.week === g.week + 1 ? last.eventId : null);
  const pending = !!g.currentEvent;
  V.eventId = id;
  V.markers.clear(); V.pulse = [];
  const red = new T.MeshStandardMaterial({ color: '#D0342C', emissive: '#7A0E0A', transparent: true, opacity: 0.85 });
  const color = pending ? '#B23A2E' : (last && last.harm < 8 ? '#1F8A4C' : '#B7791F');
  const M = {
    red,
    add: (o, x, y, z) => { o.position.set(x, y, z); V.markers.add(o); return o; },
    pulse: (o) => { V.pulse.push(o); return o; },
    ring: (x, y, z, r = 1.2) => M.pulse(M.add(new T.Mesh(new T.SphereGeometry(r, 16, 12), red), x, y, z)),
    sign: (text, x, y, z) => M.add(label(text, color), x, y, z),
  };
  V.rain.visible = !!id && V.kit.rainEvent(id);
  V.kit.marker(id, M);
}

/** Lapisan BIM: model rencana (garis biru) dan clash yang terdeteksi. */
function setBim(g) {
  V.bimLayer.clear();
  V.kit.model.visible = V.bim;
  if (!V.bim) return;
  for (const c of (g.constraints || []).filter((x) => x.type === 'clash' && x.pos && (!x.hidden || x.found))) {
    const col = c.how === 'rework' ? '#D0342C' : c.cleared ? '#1F8A4C' : '#E8891E';
    const s = new T.Mesh(new T.SphereGeometry(1, 16, 12), new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, transparent: true, opacity: 0.9 }));
    s.position.set(...c.pos); s.userData.clash = c; V.bimLayer.add(s);
    const l = label(`Clash ${c.id}`, col); l.position.set(c.pos[0], c.pos[1] + 2.4, c.pos[2]); V.bimLayer.add(l);
  }
  if (!(g.constraints || []).some((x) => x.type === 'clash' && (!x.hidden || x.found))) {
    const l = label(g.plan.bim === 'tanpa' ? 'Tanpa BIM: clash belum diketahui' : 'Tidak ada clash', '#6B7384');
    l.position.copy(V.kit.target).add(new T.Vector3(0, V.kit.topY() + 6, 0)); V.bimLayer.add(l);
  }
}

let lastT = 0;
function loop(t) {
  requestAnimationFrame(loop);
  if (!V || !V.wrap.isConnected || document.hidden) return;
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0); lastT = t;
  let moving = false;
  for (const k of Object.keys(V.target)) {
    const cur = V.shown[k] ?? 0, tg = V.target[k];
    if (Math.abs(tg - cur) > 0.002) { V.shown[k] = cur + (tg - cur) * Math.min(1, dt * 3); moving = true; } else V.shown[k] = tg;
  }
  V.kit.apply(V.shown, V.game);
  if (V.kit.tick) V.kit.tick(dt);
  if (V.kit.crane.visible && (V.key === 'gedung' || V.kit.tower)) V.kit.jib.rotation.y += dt * (moving ? 0.9 : 0.15);
  if (V.kit.crane.visible && V.key !== 'gedung' && !V.kit.tower) V.kit.jib.rotation.y = Math.sin(t / 1600) * 0.35;
  const s = 1 + Math.sin(t / 220) * 0.18;
  V.pulse.forEach((m) => m.scale.setScalar(s));
  if (V.bim) V.bimLayer.children.forEach((m) => { if (m.isMesh) m.scale.setScalar(1 + Math.sin(t / 300) * 0.12); });
  if (V.rain.visible) {
    const a = V.rain.geometry.attributes.position;
    for (let i = 1; i < a.array.length; i += 3) { a.array[i] -= dt * 30; if (a.array[i] < 0) a.array[i] += V.kit.rainBox[1]; }
    a.needsUpdate = true;
  }
  const dark = V.rain.visible ? 0.55 : (V.game && V.game.overtime ? 0.75 : 1);
  V.scene.background.copy(V.sky).multiplyScalar(dark); V.scene.fog.color.copy(V.scene.background);
  V.controls.update();
  V.renderer.render(V.scene, V.camera);
}
requestAnimationFrame(loop);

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
  const key = game.scn || 'gedung';
  if (V && V.key !== key) destroy();
  if (!V) build(slot, key); else if (V.wrap.parentNode !== slot) slot.appendChild(V.wrap);
  const fresh = V.game && V.game !== game && game.week === 0;
  V.game = game;
  for (const a of game.acts) V.target[a.id] = a.progress;
  if (fresh || game.week === 0) for (const a of game.acts) V.shown[a.id] = a.progress;
  setMarkers(game);
  placeWorkers(game);
  setBim(game);
  V.cap.textContent = caption(game);
  resize();
}
