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
   Jalur Jalan & Jembatan Level 2 sampai 7: jembatan parametrik
   (girder, segmental, rangka baja, tol layang, kantilever seimbang, cable-stayed)
   ===================================================================== */

function kitBridge(scene, t, key) {
  const R = t.role;
  const spans = t.view.spans;
  const n = spans.length;
  const Ltot = spans.reduce((s, x) => s + x, 0);
  const x0 = -Ltot / 2;
  const SX = [x0]; spans.forEach((s) => SX.push(SX[SX.length - 1] + s));
  const xE = SX[n];
  const DK = t.view.deck;
  const RW = t.type === 'elevated' ? 12 : 10;
  const water = !!t.water;
  const pyl = t.type === 'cable' ? t.view.pylon : 0;
  const APW = 46, APE = 34; // panjang jalan pendekat barat dan timur
  const GW = Ltot + APW + APE + 80, GD = 150;
  const cx = (x0 - APW + xE + APE) / 2;

  // tanah, sungai atau laut, dan jalan eksisting di bawah
  const ground = new T.Mesh(new T.PlaneGeometry(GW, GD), mat('#C9CFB8')); ground.rotation.x = -Math.PI / 2; ground.position.set(cx, -0.04, 0); scene.add(ground);
  const grid = new T.GridHelper(Math.max(GW, GD), 60, '#AEB59D', '#BCC2AA'); grid.position.set(cx, 0, 0); scene.add(grid);
  const wMat = mat('#5B9BD5', { transparent: true, opacity: 0.85, roughness: 0.3 });
  if (water) {
    const wx0 = t.type === 'cable' ? SX[0] - 6 : SX[1] - spans[0] * 0.6, wx1 = t.type === 'cable' ? SX[n] + 6 : SX[n - 1] + spans[n - 1] * 0.6;
    const river = tag(box(wx1 - wx0, 0.14, GD, wMat), 'river'); river.position.set((wx0 + wx1) / 2, -0.02, 0); scene.add(river);
  }
  const cars = [];
  if (t.city) {
    const road = tag(box(Ltot + 40, 0.08, 16, mat('#5E636B')), 'cross'); road.position.set(0, 0, 16); scene.add(road);
    for (let i = 0; i < 10; i++) { const c = tag(box(3.8, 1.4, 1.8, mat(['#C23B4A', '#F2F2EE', '#1F5FD1', '#E8B51E', '#3D4A5C', '#1F8A4C'][i % 6])), 'cross'); c.position.set(-Ltot / 2 + i * (Ltot / 10), 0.08, i % 2 ? 13 : 19); c.userData.dir = i % 2 ? -1 : 1; scene.add(c); cars.push(c); }
  }

  // fasilitas proyek
  const office = box(7, 3, 3.5, mat('#F2F2EE')); office.position.set(x0 - APW + 6, 0, 24); scene.add(tag(office, 'kantor'));
  const yard = new T.Group(); yard.position.set(x0 - 20, 0, 30); scene.add(yard);
  for (let i = 0; i < 6; i++) { const b = tag(box(t.type === 'truss' ? 8 : 10, 1, 1.4, mat(t.type === 'truss' ? '#8E99A8' : '#B9BEC6')), 'gudang'); b.position.set((i % 2) * 11, Math.floor(i / 2) * 1.05, 0); yard.add(b); }
  const agg = tag(new T.Mesh(new T.ConeGeometry(3, 2.4, 16).translate(0, 1.2, 0), mat('#A39A8A')), 'gudang'); agg.position.set(26, 0, 0); yard.add(agg);

  // J1: pembersihan lahan dan patok
  const clear = tag(box(1, 0.05, 18, mat('#B59E7D')), R.prep); clear.position.set(x0 - APW, 0, 0); scene.add(clear);
  const jetty = water ? tag(box(6, 1, 24, mat('#7D8794')), R.prep) : null;
  if (jetty) { jetty.position.set(SX[1] - 8, 0, 22); scene.add(jetty); }

  // J7, J8, J9: jalan pendekat dan oprit
  const layer = (act, color, y, h, w, xa, xb) => { const m = tag(box(xb - xa, h, w, mat(color)), act); m.geometry.translate((xb - xa) / 2, 0, 0); m.position.set(xa, y, 0); scene.add(m); return m; };
  const subW = layer(R.road, '#9C8466', 0.02, 0.3, RW + 2, x0 - APW, x0 - 12);
  const subE = layer(R.road, '#9C8466', 0.02, 0.3, RW + 2, xE + 12, xE + APE);
  const baseW = layer(R.base, '#A9ADB3', 0.32, 0.25, RW + 1, x0 - APW, x0 - 12);
  const baseE = layer(R.base, '#A9ADB3', 0.32, 0.25, RW + 1, xE + 12, xE + APE);
  const pavW = layer(R.pave, '#2E3238', 0.57, 0.12, RW, x0 - APW, x0 - 12);
  const pavE = layer(R.pave, '#2E3238', 0.57, 0.12, RW, xE + 12, xE + APE);
  const ramp = (xa, xb, act) => {
    const v = [];
    const w = RW / 2 + 0.5, h1 = DK + 1.4;
    const P = (x, y, z) => [x, y, z];
    const up = xb > xa;
    const A = (y) => P(xa, y, 0), B = (y) => P(xb, y, 0);
    void A; void B; void up;
    const q = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
    q(P(xa, 0.6, -w), P(xb, h1, -w), P(xb, h1, w), P(xa, 0.6, w));
    q(P(xa, 0, -w), P(xb, 0, -w), P(xb, h1, -w), P(xa, 0.6, -w));
    q(P(xa, 0.6, w), P(xb, h1, w), P(xb, 0, w), P(xa, 0, w));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    const m = tag(new T.Mesh(g, mat('#B59E7D', { side: T.DoubleSide })), act); scene.add(m); return m;
  };
  const rampW = ramp(x0 - 12, x0, R.road), rampE = ramp(xE + 12, xE, R.road);

  // J2: pondasi (cofferdam, tiang, pile cap); J3: pier, abutment, atau pilon
  const pMat = mat('#9AA0A8'), cMat = mat('#B9BEC6');
  const isPylon = (i) => t.type === 'cable' && (i === 1 || i === n - 1);
  const tall = (i) => t.type === 'cantilever' && (i === 1 || i === n - 1);
  const found = SX.map((x, i) => {
    const g = new T.Group(); g.position.x = x; scene.add(g);
    const big = isPylon(i) ? 2.2 : tall(i) ? 1.5 : 1;
    if (water && i > 0 && i < n) { const cof = tag(edges(9 * big, 3, 13 * big, '#8E99A8', false), R.found); cof.position.y = 1.5; g.add(cof); }
    for (const [dx, dz] of [[-1.4, -3], [1.4, -3], [-1.4, 3], [1.4, 3]]) { const c = tag(new T.Mesh(new T.CylinderGeometry(0.55 * big, 0.55 * big, 1.4, 12).translate(0, 0.7, 0), pMat), R.found); c.position.set(dx * big, 0, dz * big); g.add(c); }
    const cap = tag(box(5 * big, 1.4, 9 * big, pMat), R.found); g.add(cap);
    return g;
  });
  const piers = SX.map((x, i) => {
    const g = new T.Group(); g.position.set(x, 1.4, 0); scene.add(g);
    const abut = i === 0 || i === n;
    const parts = [];
    if (isPylon(i)) {
      const H = DK + pyl;
      for (const z of [-RW / 2 - 1, RW / 2 + 1]) { const leg = tag(box(2.4, H, 2.4, cMat), R.sub); leg.position.z = z; leg.rotation.x = z < 0 ? -0.05 : 0.05; g.add(leg); parts.push(leg); }
      const beam = tag(box(2.4, 1.6, RW + 5, cMat), R.sub); beam.position.y = DK - 2.6; g.add(beam); parts.push(beam);
      const top = tag(box(2.6, 3, RW + 1, cMat), R.sub); top.position.y = H - 3; g.add(top); parts.push(top);
    } else {
      const ph = DK - 2.4;
      const col = tag(abut ? box(2.4, DK - 1.4, RW + 1, cMat) : box(tall(i) ? 4 : 2.2, ph, tall(i) ? 6 : 2.8, cMat), R.sub); g.add(col); parts.push(col);
      if (!abut) { const head = tag(box(2.6, 1, RW + 1, cMat), R.sub); head.position.y = ph; g.add(head); parts.push(head); }
    }
    return { g, parts, H: isPylon(i) ? DK + pyl : DK };
  });

  // J11: pekerjaan khusus (casting yard, fabrikasi baja, pier table, kabel stay)
  const extra = new T.Group(); scene.add(extra);
  const extraParts = [];
  if (R.extra && t.type !== 'cable') {
    if (t.type === 'cantilever') {
      for (const i of [1, n - 1]) { const ft = tag(box(8, 1.6, RW + 2, mat('#E8B51E')), R.extra); ft.position.set(SX[i], DK + 1.6, 0); extra.add(ft); extraParts.push(ft); }
    } else {
      const yx = x0 - APW - 26;
      for (let j = 0; j < 8; j++) { const sg = tag(box(t.type === 'truss' ? 9 : 4, t.type === 'truss' ? 0.8 : 2.2, t.type === 'truss' ? 1 : RW, mat(t.type === 'truss' ? '#8E99A8' : '#C7CCD3')), R.extra); sg.position.set(yx + (j % 4) * (t.type === 'truss' ? 10 : 5), t.type === 'truss' ? Math.floor(j / 4) * 0.9 : 0, -14 + Math.floor(j / 4) * 14); extra.add(sg); extraParts.push(sg); }
      const shed = tag(box(22, 6, 10, mat('#8E99A8')), R.extra); shed.position.set(yx + 8, 0, -32); extra.add(shed); extraParts.push(shed);
    }
  }

  // superstruktur: potongan lantai per bentang, urutan pemasangan mengikuti metode
  const sup = R.super;
  const pieces = [];
  const PL = t.type === 'girder' || t.type === 'elevated' ? null : 6; // girder dan full span: satu potongan per bentang
  for (let s = 0; s < n; s++) {
    const a = SX[s], b = SX[s + 1];
    const cnt = PL ? Math.max(1, Math.round((b - a) / PL)) : 1;
    for (let j = 0; j < cnt; j++) {
      const xa = a + ((b - a) * j) / cnt, xb = a + ((b - a) * (j + 1)) / cnt;
      pieces.push({ s, xa, xb, xm: (xa + xb) / 2 });
    }
  }
  // pembagian ke paket superstruktur dan urutan di dalam paket
  const mainA = t.type === 'cantilever' || t.type === 'cable' ? SX[1] : null, mainB = mainA !== null ? SX[n - 1] : null;
  for (const p of pieces) {
    if (t.type === 'cantilever') {
      const near1 = Math.abs(p.xm - mainA) <= Math.abs(p.xm - mainB);
      p.act = near1 ? sup[0] : sup[sup.length - 1];
      p.ord = Math.abs(p.xm - (near1 ? mainA : mainB));
    } else if (t.type === 'cable') {
      const side = p.xm < mainA || p.xm > mainB;
      p.act = side ? sup[0] : sup[sup.length - 1];
      p.ord = Math.min(Math.abs(p.xm - mainA), Math.abs(p.xm - mainB));
    } else {
      p.act = sup[Math.min(sup.length - 1, Math.floor((p.s * sup.length) / n))];
      p.ord = p.xm;
    }
  }
  for (const a of sup) { const g = pieces.filter((p) => p.act === a).sort((u, v) => u.ord - v.ord); g.forEach((p, i) => { p.i = i; p.cnt = g.length; }); }
  const deckDepth = t.type === 'truss' ? 0.9 : t.type === 'cantilever' ? 3.2 : t.type === 'segmental' || t.type === 'elevated' ? 2.2 : 1.4;
  const gMat = mat(t.type === 'truss' || t.type === 'cable' ? '#8E99A8' : '#C7CCD3');
  for (const p of pieces) {
    const g = new T.Group(); g.position.set(p.xm, DK - deckDepth + 0.2, 0); scene.add(g);
    const len = p.xb - p.xa - (PL ? 0.15 : 0.5);
    if (t.type === 'girder') {
      for (let k = 0; k < 5; k++) { const gd = tag(box(len, deckDepth, 0.7, gMat), p.act); gd.position.z = -4 + k * 2; g.add(gd); }
    } else if (t.type === 'truss') {
      const bot = tag(box(len, deckDepth, RW + 1, gMat), p.act); g.add(bot);
      const hgt = 9;
      for (const z of [-RW / 2 - 0.4, RW / 2 + 0.4]) {
        const top = tag(box(len, 0.6, 0.6, gMat), p.act); top.position.set(0, hgt, z); g.add(top);
        const d = tag(box(0.4, Math.hypot(len, hgt), 0.4, gMat, false), p.act); d.position.set(0, hgt / 2, z); d.rotation.z = Math.atan2(len, hgt) * (p.i % 2 ? 1 : -1); g.add(d);
        const v = tag(box(0.4, hgt, 0.4, gMat), p.act); v.position.set(-len / 2, 0, z); g.add(v);
      }
      const brace = tag(box(len, 0.3, RW + 1, gMat), p.act); brace.position.y = hgt; g.add(brace);
    } else {
      const b = tag(box(len, deckDepth, t.type === 'cable' ? RW + 2 : RW - 2, gMat), p.act); g.add(b);
    }
    p.g = g;
  }
  // J6: pelat lantai dan parapet, J9: aspal, J10: marka, PJU, bendera
  const slab = tag(box(Ltot, 0.35, RW + 1, mat('#A7ADB6')), R.deck); slab.geometry.translate(Ltot / 2, 0, 0); slab.position.set(x0, DK + 0.2, 0); scene.add(slab);
  const parapets = [-(RW / 2 + 0.3), RW / 2 + 0.3].map((z) => { const pp = tag(box(Ltot, 0.9, 0.3, mat('#D5D8DD')), R.deck); pp.position.set(0, DK + 0.55, z); scene.add(pp); return pp; });
  const asph = tag(box(Ltot, 0.1, RW, mat('#2E3238')), R.pave); asph.geometry.translate(Ltot / 2, 0, 0); asph.position.set(x0, DK + 0.55, 0); scene.add(asph);
  const marks = new T.Group(); scene.add(marks);
  for (let x = x0 + 2; x < xE; x += 6) { const m = tag(box(2.4, 0.03, 0.25, new T.MeshBasicMaterial({ color: '#FFFFFF' })), R.test); m.position.set(x, DK + 0.67, 0); marks.add(m); }
  for (let x = x0 - APW + 2; x < x0 - 12; x += 6) { const m = tag(box(2.4, 0.03, 0.25, new T.MeshBasicMaterial({ color: '#FFFFFF' })), R.test); m.position.set(x, 0.7, 0); marks.add(m); }
  const pju = new T.Group(); scene.add(pju);
  for (let x = x0 + 8; x < xE; x += 16) { const pl = tag(box(0.2, 5, 0.2, mat('#6B7384')), R.test); pl.position.set(x, DK + 0.55, RW / 2 + 0.3); pju.add(pl); }
  const flag = new T.Group(); flag.position.set(xE + APE - 4, 0, -8); scene.add(flag);
  flag.add(box(0.12, 6, 0.12, mat('#6B7384')));
  const cloth = box(2.8, 1.6, 0.05, mat('#1F8A4C')); cloth.position.set(1.4, 4.4, 0); flag.add(cloth);

  // kabel stay (cable-stayed): dari puncak pilon ke titik di lantai
  const cables = [];
  if (t.type === 'cable') {
    const cm = new T.LineBasicMaterial({ color: '#F2F2EE' });
    for (const i of [1, n - 1]) {
      const px = SX[i], top = 1.4 + DK + pyl - 4;
      for (let j = 1; j <= 7; j++) for (const dir of [-1, 1]) for (const z of [-RW / 2 - 1, RW / 2 + 1]) {
        const reach = dir < 0 ? (i === 1 ? spans[0] : spans[1] / 2) : (i === 1 ? spans[1] / 2 : spans[n - 1]);
        const dx = dir * reach * (j / 7.5);
        const geo = new T.BufferGeometry().setFromPoints([new T.Vector3(px, top - j * 1.6, z), new T.Vector3(px + dx, DK + 0.4, z)]);
        const ln = new T.Line(geo, cm); ln.userData.act = R.extra; scene.add(ln);
        const side = (px + dx < mainA || px + dx > mainB);
        cables.push({ ln, j, side });
      }
    }
  }

  // alat: crawler crane atau derrick, dan launching gantry
  const crane = new T.Group(); scene.add(crane);
  const yMat = mat('#E8B51E');
  crane.add(tag(box(5, 1.2, 4, mat('#3D4A5C')), 'crane'));
  const cab = tag(box(3, 2, 3, yMat), 'crane'); cab.position.y = 1.2; crane.add(cab);
  const jib = new T.Group(); jib.position.set(0, 3, 0); crane.add(jib);
  const boom = tag(box(0.8, 0.8, Math.max(22, DK * 1.6), yMat, false), 'crane'); boom.position.z = -Math.max(11, DK * 0.8); jib.add(boom);
  jib.rotation.x = 0.75;
  if (water && t.type !== 'cable') { const pont = tag(box(10, 1.2, 8, mat('#6B7384')), 'crane'); pont.position.y = -1.1; crane.add(pont); crane.children.slice(0, 2).forEach((m) => { m.position.y += 0.1; }); }
  const gantry = t.type === 'segmental' || t.type === 'elevated' ? new T.Group() : null;
  if (gantry) {
    const span = spans[0];
    const beam = tag(box(span * 2, 2.2, 1.2, yMat), 'gantry');
    for (const z of [-RW / 2 + 1, RW / 2 - 1]) { const b = beam.clone(); b.position.z = z; gantry.add(b); }
    for (const dx of [-span, 0, span]) { const leg = tag(box(1, 4, RW, yMat), 'gantry'); leg.position.set(dx * 0.95, -2.4, 0); gantry.add(leg); }
    scene.add(gantry);
  }

  // model BIM rencana
  const model = new T.Group(); scene.add(model);
  const md = edges(Ltot, deckDepth + 1, RW + 1); md.position.set(0, DK - deckDepth / 2 + 0.6, 0); model.add(md);
  for (let i = 1; i < n; i++) { const H = piers[i].H; const e = edges(2.6, H, 2.8); e.position.set(SX[i], H / 2 + 1.4, 0); model.add(e); }

  const sv = (m, v) => { m.visible = v > 0.01; m.scale.x = Math.max(0.01, v); };
  const pr = (p, id) => (id ? p[id] || 0 : 0);
  const maxH = Math.max(DK + pyl, DK + 10);
  let topY = DK + 6;
  return {
    home: new T.Vector3(Ltot * 0.18, maxH * 0.9 + Ltot * 0.22 + 18, Ltot * 0.62 + 50), target: new T.Vector3(0, DK * 0.45, 0),
    minD: 25, maxD: Math.min(520, Math.max(200, Ltot * 2.2)), fog: [Ltot * 1.4 + 90, Ltot * 3 + 260],
    lamps: [[x0 - APW + 10, 9], [x0 - 20, -9], [0, 12], [xE + 20, -9]], rainBox: [GW, Math.max(45, maxH + 10), GD], rainX: cx,
    crane, jib, model,
    names: { gudang: t.type === 'truss' ? 'Stockyard rangka baja (stok pengaman)' : 'Stockyard girder dan agregat (stok pengaman)', kantor: 'Direksi keet (kantor lapangan)', crane: t.type === 'cable' ? 'Derrick crane' : water ? 'Crane di atas ponton' : 'Crawler crane', gantry: 'Launching gantry', cross: 'Jalan eksisting, tetap dilalui kendaraan', river: water ? (t.type === 'cable' ? 'Laut' : 'Sungai') : 'Sungai' },
    apply(p, g) {
      const r1 = pr(p, R.prep);
      clear.visible = r1 > 0.01; clear.scale.x = Math.max(0.02, r1 * (xE + APE - (x0 - APW))); clear.position.x = x0 - APW + clear.scale.x / 2;
      if (jetty) jetty.visible = r1 > 0.3;
      sv(subW, seq(pr(p, R.road), 2, 0)); sv(subE, seq(pr(p, R.road), 2, 1));
      [rampW, rampE].forEach((r) => { r.visible = pr(p, R.road) > 0.4; r.scale.y = Math.max(0.02, clamp01((pr(p, R.road) - 0.4) / 0.6)); });
      sv(baseW, seq(pr(p, R.base), 2, 0)); sv(baseE, seq(pr(p, R.base), 2, 1));
      const pv = pr(p, R.pave);
      sv(pavW, seq(pv, 3, 0)); sv(pavE, seq(pv, 3, 1)); sv(asph, seq(pv, 3, 2));
      found.forEach((f, i) => { const v = seq(pr(p, R.found), SX.length, i); f.visible = v > 0.01; f.scale.y = Math.max(0.05, v); });
      piers.forEach((pp, i) => { const v = seq(pr(p, R.sub), SX.length, i); pp.g.visible = v > 0.01; pp.g.scale.y = Math.max(0.03, v); });
      const ex = pr(p, R.extra);
      extraParts.forEach((m, i) => { m.visible = seq(ex, extraParts.length, i) > 0.3 && (t.type !== 'cantilever' || pr(p, sup[sup.length - 1]) < 0.999); });
      for (const pc of pieces) { const v = seq(pr(p, pc.act), pc.cnt, pc.i); pc.g.visible = v > 0.5; }
      sv(slab, pr(p, R.deck));
      parapets.forEach((pp) => { pp.visible = pr(p, R.deck) > 0.9; });
      for (const c of cables) {
        const need = c.side ? pr(p, sup[0]) : pr(p, sup[sup.length - 1]);
        c.ln.visible = ex > 0.05 && need * 7.5 >= c.j - 0.5 && (c.side ? ex > 0.05 : ex > 0.5);
      }
      marks.visible = pr(p, R.test) > 0.2; pju.visible = pr(p, R.test) > 0.5; flag.visible = pr(p, R.test) >= 0.999;
      // alat mengikuti bagian yang sedang dipasang
      const curAct = sup.find((a) => pr(p, a) > 0 && pr(p, a) < 1) || (pr(p, sup[0]) === 0 ? null : sup[sup.length - 1]);
      let cur = pieces[0];
      if (curAct) { const list = pieces.filter((q) => q.act === curAct); const k = Math.min(list.length - 1, Math.floor(pr(p, curAct) * list.length)); cur = list.find((q) => q.i === k) || list[0]; }
      crane.visible = (pr(p, R.sub) > 0.3 || pr(p, sup[0]) > 0.01) && pr(p, sup[sup.length - 1]) < 0.999 && !gantry;
      crane.position.set(cur ? cur.xm : 0, t.type === 'cable' && cur && pr(p, sup[0]) > 0.01 ? DK + 0.6 : 0, t.type === 'cable' ? 0 : (water ? 16 : 24));
      if (gantry) {
        gantry.visible = pr(p, sup[0]) > 0.001 && pr(p, sup[sup.length - 1]) < 0.999;
        gantry.position.set(cur ? cur.xm : x0, DK + 3.2, 0);
      }
      topY = Math.max(DK + 6, ...piers.filter((q) => q.g.visible).map((q) => q.H * q.g.scale.y + 4));
      void g;
    },
    workerPos(id, s, g) {
      const r = (k) => ((s * k) % 100) / 100;
      const a = g.acts.find((q) => q.id === id) || { progress: 0 };
      if (id === R.found || id === R.sub) { const i = Math.min(SX.length - 1, Math.floor(a.progress * SX.length)); const top = id === R.sub ? Math.min(piers[i].H, piers[i].H * seq(a.progress, SX.length, i)) : 0; return [SX[i] - 3 + r(37) * 6, id === R.sub ? 1.4 + top : 1.4, -5 + r(53) * 10]; }
      if (sup.includes(id) || id === R.deck || id === R.test) return [x0 + r(37) * Ltot, DK + 0.6, -RW / 2 + 1 + r(53) * (RW - 2)];
      if (id === R.extra) return t.type === 'cable' ? [SX[1] + (r(37) - 0.5) * 6, DK + 0.6, 0] : [x0 - APW - 20 + r(37) * 20, 0, -14 + r(53) * 20];
      if (id === R.pave) return r(11) > 0.5 && a.progress > 0.6 ? [x0 + r(37) * Ltot, DK + 0.7, -3 + r(53) * 6] : [x0 - APW + r(37) * (APW - 12), 0.7, -3 + r(53) * 6];
      return [x0 - APW + r(37) * (APW - 12), 0.6, -4 + r(53) * 8];
    },
    marker(id, M) {
      const k = String(id || '').replace(key + '_', '');
      const mx = SX[1], top = topY;
      switch (k) {
        case 'tanah': M.ring(mx, 0.8, 0); M.sign(water ? 'Batu miring di dasar sungai' : 'Lensa pasir di titik bor', mx, 7, 0); break;
        case 'pda': M.ring(mx, 1.6, 0, 1.6); M.sign('PDA 70% beban rencana', mx, 8, 0); break;
        case 'banjir': M.pulse(M.add(box(spans[1] * 0.9, 2, 40, mat('#4F8FD0', { transparent: true, opacity: 0.6 })), mx + spans[1] / 2, 0, 0)); M.sign(t.type === 'cable' ? 'Gelombang 2,5 m' : 'Banjir kiriman', mx, 9, 0); break;
        case 'navigasi': M.add(box(16, 2.4, 6, mat('#6B4F3A')), mx + 10, 0, 14); M.ring(mx, 3, 6); M.sign('Tongkang menyerempet', mx, 10, 6); break;
        case 'utilitas': M.ring(mx, 0.4, 3); M.sign('Kabel dan pipa gas', mx, 6, 3); break;
        case 'lalin': M.ring(0, 1, 16, 1.6); M.sign('Antrean 3 km', 0, 8, 16); break;
        case 'komponen': M.ring(yard.position.x, 2, yard.position.z, 1.6); M.sign('Komponen telat 2 minggu', yard.position.x, 7, yard.position.z); break;
        case 'angin': M.sign(t.view.deck > 20 ? 'Angin 18 m/s' : 'Angin 12 m/s', crane.position.x, top + 6, 0); break;
        case 'gantry': if (gantry) { M.ring(gantry.position.x, gantry.position.y + 1, 0, 1.8); M.sign('Gantry macet', gantry.position.x, gantry.position.y + 7, 0); } break;
        case 'geometri': M.ring(0, DK, 0, 1.6); M.sign(t.type === 'cable' ? 'Ujung gelagar -18 cm' : 'Camber -6 cm', 0, DK + 7, 0); break;
        case 'pilon': M.ring(mx, Math.min(top, piers[1].H * 0.6), 0, 1.6); M.sign(t.type === 'cable' ? 'Climbing form tersendat' : 'Slip form berhenti', mx, top + 4, 0); break;
        case 'kabel': M.ring(mx, DK + pyl * 0.7, RW / 2 + 1, 1.6); M.sign('Gaya kabel menyimpang 5%', mx, DK + pyl + 4, 0); break;
        case 'clash': M.ring(mx + 6, DK, 0); M.sign('Clash tendon vs tulangan', mx + 6, DK + 6, 0); break;
        case 'aspal': M.ring(x0 - 30, 1, 0); M.sign('Hotmix 115°C', x0 - 30, 6, 0); break;
        case 'ujibeban': for (let i = 0; i < 4; i++) M.add(box(2.4, 2.6, 6, mat('#E8B51E')), mx + spans[1] / 2 - 4 + i * 2.6, DK + 0.6, -1); M.sign('Uji beban: lendutan', mx + spans[1] / 2, DK + 8, 0); break;
        case 'hujan': M.sign('Hujan deras', 0, top + 3, 0); break;
        case 'mutu': { const s = M.add(box(8, 0.6, RW + 1, M.red), mx + 4, DK, 0); M.pulse(s); M.sign('Uji beton gagal', mx + 4, DK + 6, 0); break; }
        case 'mandor': M.ring(yard.position.x - 6, 1.2, yard.position.z - 6, 0.9); M.sign('Mandor protes', yard.position.x - 6, 5, yard.position.z - 6); break;
        case 'tukang': M.sign('Pekerja kurang 30%', 0, DK + 6, 0); break;
        case 'change': M.add(edges(16, 1.2, 3, '#B23A2E'), 0, DK + 1, RW / 2 + 2); M.sign('Change order', 0, DK + 6, RW / 2 + 2); break;
        case 'kecelakaan': M.ring(mx, DK + 1, RW / 2); M.sign('Pekerja terjatuh', mx, DK + 6, RW / 2); break;
        case 'termin': M.ring(office.position.x, 3.4, office.position.z, 0.9); M.sign('Termin telat', office.position.x, 6.5, office.position.z); break;
        default: break;
      }
    },
    rainEvent: (id) => /_(hujan|banjir|angin)$/.test(String(id || '')),
    topY: () => topY,
    tick(dt) { for (const c of cars) { c.position.x += c.userData.dir * dt * 8; const lim = Ltot / 2 + 18; if (c.position.x > lim) c.position.x = -lim; if (c.position.x < -lim) c.position.x = lim; } },
  };
}

/* =====================================================================
   Jalur Bendungan & Tanggul Air Level 3 sampai 7: bendungan parametrik
   (bendung gerak, urugan tanah, urugan batu inti, CFRD, RCC dengan PLTA)
   ===================================================================== */

/** Prisma dari poligon di bidang (x, y), memanjang sepanjang sumbu z dari z0 ke z1. */
function prismZ(poly, z0, z1, m) {
  const v = [];
  const P = (z, [x, y]) => [x, y, z];
  const n = poly.length;
  for (let i = 1; i < n - 1; i++) { v.push(...P(z0, poly[0]), ...P(z0, poly[i]), ...P(z0, poly[i + 1])); v.push(...P(z1, poly[0]), ...P(z1, poly[i + 1]), ...P(z1, poly[i])); }
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; v.push(...P(z0, a), ...P(z0, b), ...P(z1, b), ...P(z0, a), ...P(z1, b), ...P(z1, a)); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  m.side = T.DoubleSide;
  return new T.Mesh(g, m);
}

function kitDam(scene, t, key) {
  const R = t.role;
  const H = t.view.h, C = t.view.crest;
  const ty = t.type;
  const weir = ty === 'weir';
  const bed = weir ? C * 0.75 : C * 0.28; // lebar dasar lembah
  const wAt = (y) => bed + (C - bed) * clamp01(y / H); // lebar lembah pada elevasi y
  const hillY = (x) => Math.min(H + (weir ? 2 : 6), Math.max(0, ((Math.abs(x) - bed / 2) / ((C - bed) / 2)) * H)); // elevasi tebing pada x
  // potongan tubuh pada bidang (z, y): z negatif = hulu
  const up = ty === 'rcc' ? 0.05 : ty === 'cfrd' ? 1.4 : ty === 'weir' ? 0.3 : 2.6; // kemiringan hulu (z per y)
  const dn = ty === 'rcc' ? 0.8 : ty === 'cfrd' ? 1.4 : ty === 'weir' ? 1.6 : 2.2;
  const cw = weir ? 4 : 7; // lebar puncak
  const zU = (y) => -cw / 2 - up * (H - y), zD = (y) => cw / 2 + dn * (H - y);
  const baseU = zU(0), baseD = zD(0);
  const GZ = Math.max(220, (baseD - baseU) * 2 + 160);

  const gMat = mat('#C9CFB8');
  const ground = new T.Mesh(new T.PlaneGeometry(C * 2 + 180, GZ), gMat); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; scene.add(ground);
  const grid = new T.GridHelper(Math.max(C * 2 + 180, GZ), 60, '#AEB59D', '#BCC2AA'); scene.add(grid);
  // tebing kiri dan kanan
  const hillMat = mat('#A3B184');
  const hh = H + (weir ? 2 : 6);
  const hillL = prismZ([[-C / 2 - 70, 0], [-bed / 2, 0], [-C / 2 - (C - bed) * 0.5 * (hh - H) / H, hh], [-C / 2 - 70, hh]], -GZ / 2, GZ / 2, hillMat); scene.add(hillL);
  const hillR = prismZ([[bed / 2, 0], [C / 2 + 70, 0], [C / 2 + 70, hh], [C / 2 + (C - bed) * 0.5 * (hh - H) / H, hh]], -GZ / 2, GZ / 2, mat('#A3B184')); scene.add(hillR);
  const wMat = (o = 0.85) => mat('#5B9BD5', { transparent: true, opacity: o, roughness: 0.3 });
  const riverW = weir ? bed * 0.8 : Math.max(8, bed * 0.35);
  const riverUp = tag(box(riverW, 0.14, GZ / 2 + baseU, wMat()), 'river'); riverUp.position.set(0, 0, (-GZ / 2 + baseU) / 2); scene.add(riverUp);
  const riverDn = tag(box(riverW, 0.14, GZ / 2 - baseD, wMat()), 'river'); riverDn.position.set(0, 0, (GZ / 2 + baseD) / 2); scene.add(riverDn);
  // waduk (naik saat pengisian awal)
  const resv = tag(prismZ([[-bed / 2 - 0.5, 0], [bed / 2 + 0.5, 0], [C / 2, H], [-C / 2, H]], -GZ / 2, baseU + up * 0.5, wMat(0.8)), 'river'); scene.add(resv);

  // fasilitas proyek
  const office = box(7, 3, 3.5, mat('#F2F2EE')); office.position.set(C / 2 + 30, hh, baseD + 30); scene.add(tag(office, 'kantor'));
  const yard = new T.Group(); yard.position.set(C / 2 + 14, hh, baseD + 14); scene.add(yard);
  for (let i = 0; i < 3; i++) { const c = tag(new T.Mesh(new T.ConeGeometry(4, 3.2, 16).translate(0, 1.6, 0), mat(['#9C7A55', '#B9A78A', '#8E9096'][i])), 'gudang'); c.position.set(i * 9, 0, 0); yard.add(c); }

  // W1: jalan kerja; W2: pengelak (cofferdam dan terowongan atau saluran)
  const haul = tag(box(5, 0.08, 60, mat('#B59E7D')), R.prep); haul.position.set(C / 2 + 8, hh, baseD + 20); scene.add(haul);
  const cofZ = baseU - 18;
  const cofH = Math.max(3, H * 0.22);
  const cof = tag(prismZ([[-bed / 2 - 4, 0], [bed / 2 + 4, 0], [bed / 2 + 4, cofH], [-bed / 2 - 4, cofH]], cofZ - 4, cofZ + 4, mat('#9C8466')), R.divert); scene.add(cof);
  let tunnel = null, chan = null;
  if (weir) { chan = tag(box(10, 0.4, baseD - baseU + 50, mat('#7D8794')), R.divert); chan.position.set(bed / 2 - 8, 0.05, (baseU + baseD) / 2); scene.add(chan); }
  else { tunnel = tag(new T.Mesh(new T.CylinderGeometry(2.4, 2.4, 10, 16, 1, true).rotateX(Math.PI / 2), mat('#3A3F47', { side: T.DoubleSide })), R.divert); tunnel.position.set(-bed / 2 - 6, 2.4, cofZ - 10); scene.add(tunnel); }

  // W3: galian pondasi dan tirai grout
  const exc = tag(box(bed, 0.12, baseD - baseU, mat('#6E5E49')), R.found); exc.position.set(0, 0.02, (baseU + baseD) / 2); scene.add(exc);
  const curtain = tag(box(C * 0.8, 14, 0.4, mat('#8DB3F5', { transparent: true, opacity: 0.55 })), R.found); curtain.position.set(0, -14, weir ? 0 : -cw / 2); scene.add(curtain);

  // tubuh: lapis horizontal dibagi ke zona paket
  const bodyMat = mat({ weir: '#B9BEC6', earth: '#A08868', rockfill: '#8E8A84', cfrd: '#8E8A84', rcc: '#C3C8CF' }[ty]);
  const fill = weir ? ['W4'] : R.body.filter((a) => !(ty === 'cfrd' && a === 'W6'));
  const NL = weir ? 4 : 12;
  const layers = [];
  for (let j = 0; j < NL; j++) {
    const ya = (H * j) / NL, yb = (H * (j + 1)) / NL;
    const xa = wAt(ya) / 2 + (weir ? 0 : 0.5), xb = wAt(yb) / 2 + (weir ? 0 : 0.5);
    const act = fill[Math.min(fill.length - 1, Math.floor((j * fill.length) / NL))];
    // potongan trapesium (z,y) diekstrusi sepanjang x dengan lebar rata-rata lapis
    const m = tag(prism([[zU(ya), ya], [zD(ya), ya], [zD(yb), yb], [zU(yb), yb]], -(xa + xb) / 2, (xa + xb) / 2, bodyMat.clone()), act);
    scene.add(m); layers.push({ m, act, j });
  }
  const zoneIdx = {}; for (const L2 of layers) { zoneIdx[L2.act] = zoneIdx[L2.act] || []; zoneIdx[L2.act].push(L2); }
  // inti lempung (rockfill) dan pelat muka (CFRD)
  let core = null, face = null;
  if (ty === 'rockfill') { core = tag(prism([[-cw / 2 - 0.6 * H * 0.35, 0.05], [cw / 2 + 0.6 * H * 0.35, 0.05], [cw / 2, H + 0.05], [-cw / 2, H + 0.05]], -wAt(H * 0.5) / 2, wAt(H * 0.5) / 2, mat('#7A5C3E')), fill[0]); scene.add(core); }
  const facePanels = [];
  if (ty === 'cfrd') {
    const NP = 8;
    for (let j = 0; j < NP; j++) {
      const ya = (H * j) / NP, yb = (H * (j + 1)) / NP;
      const xa = wAt(ya) / 2, xb = wAt(yb) / 2;
      const m = tag(prism([[zU(ya) - 0.8, ya], [zU(ya), ya], [zU(yb), yb], [zU(yb) - 0.8, yb]], -(xa + xb) / 2, (xa + xb) / 2, mat('#D5D8DD')), 'W6');
      scene.add(m); facePanels.push(m);
    }
    face = facePanels;
  }
  // pintu bendung gerak (W5) dan pilar
  const gates = [];
  if (weir) {
    const ng = 6, gw = bed / ng;
    for (let i = 0; i < ng; i++) {
      const px = -bed / 2 + i * gw;
      const pier = tag(box(1.6, H + 4, cw + 10, mat('#B9BEC6')), 'W4'); pier.position.set(px, 0, 1); scene.add(pier); layers.push({ m: pier, act: 'W4', j: NL });
      const gate = tag(box(gw - 1.8, H * 0.8, 0.5, mat('#3E6FA8')), 'W5'); gate.position.set(px + gw / 2, H * 0.2, -cw / 2 - 0.6); scene.add(gate); gates.push(gate);
    }
    const lastPier = tag(box(1.6, H + 4, cw + 10, mat('#B9BEC6')), 'W4'); lastPier.position.set(bed / 2, 0, 1); scene.add(lastPier); layers.push({ m: lastPier, act: 'W4', j: NL });
    const bridgeOp = tag(box(bed + 2, 0.8, 4, mat('#A7ADB6')), 'W5'); bridgeOp.position.set(0, H + 4, 1); scene.add(bridgeOp); gates.push(bridgeOp);
  }
  // puncak dan parapet
  const crest = tag(box(C + 4, 0.5, cw, mat('#5E636B')), R.body[R.body.length - 1]); crest.position.set(0, H, 0); scene.add(crest);
  const flag = new T.Group(); flag.position.set(C / 2 - 6, H + 0.5, 0); scene.add(flag);
  flag.add(box(0.15, 6, 0.15, mat('#6B7384')));
  const cloth = box(2.8, 1.6, 0.05, mat('#1F8A4C')); cloth.position.set(1.4, 4.3, 0); flag.add(cloth);

  // W7: pelimpah (saluran luncur di tebing kanan, kolam olak bendung, atau mercu RCC)
  const spill = new T.Group(); scene.add(spill);
  const spillParts = [];
  if (weir) {
    const basin = tag(box(bed, 1.2, 24, mat('#A7ADB6')), 'W7'); basin.position.set(0, 0, baseD + 12); spill.add(basin); spillParts.push(basin);
    for (const s of [-1, 1]) { const lev = tag(prismZ([[-3, 0], [3, 0], [1, 4], [-1, 4]], baseD + 24, baseD + 80, mat('#9C8466')), 'W7'); lev.position.x = s * bed * 0.44; spill.add(lev); spillParts.push(lev); }
  } else if (ty === 'rcc') {
    const sw = C * 0.22;
    for (let i = 0; i < 4; i++) { const pier = tag(box(1.6, 6, cw + 2, mat('#B9BEC6')), 'W7'); pier.position.set(-sw / 2 + (i * sw) / 3, H, 0); spill.add(pier); spillParts.push(pier); }
    const gate = tag(box(sw, 4, 0.5, mat('#3E6FA8')), 'W7'); gate.position.set(0, H - 3, -cw / 2 - 0.4); spill.add(gate); spillParts.push(gate);
    const basin = tag(box(sw + 6, 1.4, 26, mat('#A7ADB6')), 'W7'); basin.position.set(0, 0, baseD + 13); spill.add(basin); spillParts.push(basin);
  } else {
    const sx = C / 2 - 4;
    const len = baseD + 40;
    const chute = tag(prismZ([[-6, 0], [6, 0], [6, 1.2], [-6, 1.2]], 0, len, mat('#B9BEC6')), 'W7');
    chute.position.set(sx + 10, H - 1, 0); chute.rotation.x = Math.atan2(H - 1, len); spill.add(chute); spillParts.push(chute);
    const ogee = tag(box(16, 3, 8, mat('#A7ADB6')), 'W7'); ogee.position.set(sx + 10, H - 3, -2); spill.add(ogee); spillParts.push(ogee);
    const basin = tag(box(18, 1.4, 20, mat('#A7ADB6')), 'W7'); basin.position.set(sx + 10, 0, len + 6); spill.add(basin); spillParts.push(basin);
  }
  // W8: bangunan pengambilan (menara intake) atau pipa pesat dan rumah pembangkit
  const intake = new T.Group(); scene.add(intake);
  const intakeParts = [];
  if (ty === 'rcc') {
    for (const z of [-3, 3]) { const pipe = tag(new T.Mesh(new T.CylinderGeometry(1.2, 1.2, baseD + 14, 14).rotateX(Math.PI / 2).translate(0, 0, (baseD + 14) / 2), mat('#6B7384')), 'W8'); pipe.position.set(-bed / 2 + 8 + z, 1.6, 0); intake.add(pipe); intakeParts.push(pipe); }
    const ph = tag(box(24, 10, 14, mat('#D8CCB8')), 'W8'); ph.position.set(-bed / 2 + 8, 0, baseD + 20); intake.add(ph); intakeParts.push(ph);
  } else {
    const tower = tag(box(4, H * (weir ? 1.2 : 0.9), 4, mat('#D5D8DD')), 'W8'); tower.position.set(weir ? bed / 2 + 8 : -bed / 2 - 4, 0, weir ? -10 : baseU - 6); intake.add(tower); intakeParts.push(tower);
    const out = tag(box(2, 2, baseD - baseU + 20, mat('#6B7384')), 'W8'); out.position.set(weir ? bed / 2 + 8 : -bed / 2 - 4, 0, (baseU + baseD) / 2 + 4); intake.add(out); intakeParts.push(out);
  }
  // W11: quarry dan crushing plant, batching plant, atau saluran induk
  const extra = new T.Group(); scene.add(extra);
  const extraParts = [];
  if (R.extra) {
    if (weir) {
      const segs = 10;
      for (let i = 0; i < segs; i++) { const sx2 = C / 2 + 18 + i * 1.2; const s = tag(box(7, 1, 12, mat('#B9BEC6')), 'W11'); s.position.set(sx2, hillY(sx2) + 0.02, baseD + 8 + i * 12); s.rotation.y = -0.1; extra.add(s); extraParts.push(s); }
      for (let i = 0; i < segs; i++) { const sx2 = C / 2 + 18 + i * 1.2; const w2 = tag(box(4, 0.15, 12, mat('#5B9BD5')), 'W11'); w2.position.set(sx2, hillY(sx2) + 1.05, baseD + 8 + i * 12); w2.rotation.y = -0.1; extra.add(w2); extraParts.push(w2); }
    } else {
      const ex = -C / 2 - 40;
      for (let i = 0; i < 3; i++) { const c = tag(new T.Mesh(new T.ConeGeometry(5, 4, 16).translate(0, 2, 0), mat(['#8E8A84', '#9C9590', '#7D7A75'][i])), 'W11'); c.position.set(ex + i * 11, hh, baseD + 20); extra.add(c); extraParts.push(c); }
      const plant = tag(box(10, 7, 8, mat(ty === 'rcc' ? '#D5D8DD' : '#E8B51E')), 'W11'); plant.position.set(ex + 6, hh, baseD + 36); extra.add(plant); extraParts.push(plant);
    }
  }

  // alat: excavator dan pemadat di atas timbunan, atau crane untuk bendung
  const crane = new T.Group(); scene.add(crane);
  const yMat = mat('#E8B51E');
  crane.add(tag(box(4, 1.2, 3, mat('#3D4A5C')), 'crane'));
  const cab = tag(box(2.4, 1.8, 2.4, yMat), 'crane'); cab.position.y = 1.2; crane.add(cab);
  const jib = new T.Group(); jib.position.set(0, 2.6, 0); crane.add(jib);
  const boom = tag(box(0.6, 0.6, weir ? 18 : 8, yMat, false), 'crane'); boom.position.z = weir ? -9 : -4; jib.add(boom);
  jib.rotation.x = weir ? 0.8 : 0.35;
  const roller = tag(new T.Mesh(new T.CylinderGeometry(1, 1, 2.4, 14).rotateZ(Math.PI / 2), mat('#E8B51E')), 'crane'); scene.add(roller);

  // model BIM rencana
  const model = new T.Group(); scene.add(model);
  const md = edges(C, H, baseD - baseU); md.position.set(0, H / 2, (baseU + baseD) / 2); model.add(md);

  let topY = 6;
  const pr = (p, id) => (id ? p[id] || 0 : 0);
  return {
    home: new T.Vector3(C * 0.55 + 30, H * 1.4 + C * 0.35 + 20, (baseD - baseU) * 0.9 + C * 0.45 + 40), target: new T.Vector3(0, H * 0.35, (baseU + baseD) / 4),
    minD: 25, maxD: Math.min(520, Math.max(220, C * 2.6)), fog: [C * 1.6 + 120, C * 3.4 + 280],
    lamps: [[C / 2 + 10, baseD + 10], [-C / 2 - 10, baseD + 10], [C / 2 + 10, baseU - 10]], rainBox: [C * 2, Math.max(45, H + 30), GZ * 0.8],
    crane, jib, model,
    names: { gudang: 'Stockpile material (stok pengaman)', kantor: 'Direksi keet (kantor lapangan)', crane: weir ? 'Crawler crane' : 'Excavator dan alat timbun', river: 'Sungai dan waduk' },
    apply(p, g) {
      haul.visible = pr(p, R.prep) > 0.2;
      cof.visible = pr(p, R.divert) > 0.05 && pr(p, R.close) < 0.6; cof.scale.y = Math.max(0.05, clamp01(pr(p, R.divert) * 1.3));
      if (tunnel) tunnel.visible = pr(p, R.divert) > 0.3;
      if (chan) { chan.visible = pr(p, R.divert) > 0.05 && pr(p, R.close) < 0.9; chan.scale.z = Math.max(0.05, pr(p, R.divert)); }
      exc.visible = pr(p, R.found) > 0.01; exc.scale.x = Math.max(0.05, pr(p, R.found));
      curtain.visible = pr(p, R.found) > 0.4; curtain.scale.x = Math.max(0.05, clamp01((pr(p, R.found) - 0.4) / 0.6));
      let top = 0;
      for (const [a, list] of Object.entries(zoneIdx)) {
        const lv = list.filter((q) => q.j < NL).sort((u, v) => u.j - v.j);
        lv.forEach((q, i) => { const v = seq(pr(p, a), lv.length, i); q.m.visible = v > 0.01; q.m.scale.y = 1; if (q.m.visible) top = Math.max(top, (H * (q.j + 1)) / NL); });
        list.filter((q) => q.j >= NL).forEach((q) => { const v = pr(p, a); q.m.visible = v > 0.05; q.m.scale.y = Math.max(0.05, clamp01(v)); });
      }
      if (core) { core.visible = top > 0.5; core.scale.y = Math.max(0.02, top / H); }
      if (face) face.forEach((m, i) => { m.visible = seq(pr(p, 'W6'), face.length, i) > 0.5; });
      gates.forEach((m, i) => { m.visible = seq(pr(p, 'W5'), gates.length, i) > 0.4; });
      crest.visible = pr(p, R.body[R.body.length - 1]) >= 0.98;
      spillParts.forEach((m, i) => { m.visible = seq(pr(p, R.spill), spillParts.length, i) > 0.2; });
      intakeParts.forEach((m, i) => { m.visible = seq(pr(p, R.intake), intakeParts.length, i) > 0.2; });
      extraParts.forEach((m, i) => { m.visible = seq(pr(p, R.extra), extraParts.length, i) > 0.2; });
      // pengisian awal waduk
      const fillLv = pr(p, R.close);
      resv.visible = fillLv > 0.02; resv.scale.y = Math.max(0.02, fillLv * 0.85);
      riverUp.visible = !resv.visible || fillLv < 0.2;
      flag.visible = fillLv >= 0.999;
      // alat di lapis teratas
      const busy = R.body.some((a) => pr(p, a) > 0 && pr(p, a) < 1) || (weir && pr(p, 'W5') > 0 && pr(p, 'W5') < 1);
      crane.visible = busy || (pr(p, R.found) > 0 && pr(p, R.found) < 1);
      roller.visible = busy && !weir && ty !== 'cfrd' || (ty === 'cfrd' && pr(p, 'W5') > 0 && pr(p, 'W5') < 1);
      const zc = weir ? -cw / 2 - 6 : (zU(top) + zD(top)) / 2;
      crane.position.set(-wAt(top) / 6, top, zc);
      roller.position.set(wAt(top) / 6, top + 1, zc);
      topY = Math.max(6, top + 6);
      void g;
    },
    workerPos(id, s, g) {
      const r = (k) => ((s * k) % 100) / 100;
      const a = g.acts.find((q) => q.id === id) || { progress: 0 };
      const bi = R.body.indexOf(id);
      if (bi >= 0 && !(weir && id === 'W5')) { const y = clamp01((bi + a.progress) / R.body.length) * H; return [(r(37) - 0.5) * wAt(y) * 0.8, y, zU(y) + r(53) * (zD(y) - zU(y))]; }
      if (id === 'W6' && ty === 'cfrd') { const y = a.progress * H; return [(r(37) - 0.5) * wAt(y) * 0.8, y, zU(y) - 0.4]; }
      if (id === R.found) return [(r(37) - 0.5) * bed, 0.2, baseU + r(53) * (baseD - baseU)];
      if (id === R.divert) return weir ? [bed / 2 - 8, 0.4, baseU + r(53) * 40] : [-bed / 2 - 6, 0.2, cofZ - 4 + r(53) * 8];
      if (id === R.spill) return weir ? [(r(37) - 0.5) * bed, 1.2, baseD + 6 + r(53) * 16] : ty === 'rcc' ? [(r(37) - 0.5) * C * 0.2, H, 0] : [C / 2 + 6 + r(37) * 8, H - 1, r(53) * 10];
      if (id === R.intake) return ty === 'rcc' ? [-bed / 2 + r(37) * 16, 0, baseD + 14 + r(53) * 12] : [weir ? bed / 2 + 8 : -bed / 2 - 4, 0.2, baseU - 4];
      if (id === 'W5' && weir) return [(r(37) - 0.5) * bed, H + 4.8, 1];
      if (id === R.extra) return weir ? [C / 2 + 18 + r(37) * 10, hillY(C / 2 + 22) + 1, baseD + 10 + r(53) * 100] : [-C / 2 - 40 + r(37) * 24, hh, baseD + 18 + r(53) * 20];
      return [(r(37) - 0.5) * C * 0.6, H + 0.6, 0];
    },
    marker(id, M) {
      const k = String(id || '').replace(key + '_', '');
      const midY = Math.min(topY - 4, H * 0.5);
      switch (k) {
        case 'banjir': M.pulse(M.add(box(bed + 8, cofH + 1, 14, mat('#4F8FD0', { transparent: true, opacity: 0.6 })), 0, 0, cofZ)); M.sign('Banjir melimpasi cofferdam', 0, cofH + 7, cofZ); break;
        case 'geologi': M.ring(bed / 6, 0.6, 0, 1.6); M.sign('Zona sesar 6 m', bed / 6, 7, 0); break;
        case 'grouting': M.ring(-bed / 6, -4, 0, 1.4); M.sign('Serapan grout 3x', -bed / 6, 7, 0); break;
        case 'terowongan': M.ring(-bed / 2 - 6, 2.4, cofZ - 10, 1.6); M.sign('Terowongan: batuan lunak', -bed / 2 - 6, 8, cofZ - 10); break;
        case 'kepadatan': M.ring(0, midY, 0, 1.6); M.sign('Kepadatan 92%', 0, midY + 6, 0); break;
        case 'quarry': M.ring(-C / 2 - 30, hh + 2, baseD + 20, 1.6); M.sign('Batu quarry lapuk', -C / 2 - 30, hh + 8, baseD + 20); break;
        case 'pelatmuka': M.ring(0, H * 0.4, zU(H * 0.4) - 1, 1.6); M.sign('Retak pelat muka', 0, H * 0.4 + 6, zU(H * 0.4)); break;
        case 'suhu': M.pulse(M.add(box(wAt(midY) * 0.6, 1, (zD(midY) - zU(midY)) * 0.8, M.red), 0, midY, (zU(midY) + zD(midY)) / 2)); M.sign('Suhu beton 32°C', 0, midY + 6, 0); break;
        case 'turbin': M.ring(-bed / 2 + 8, 6, baseD + 20, 1.6); M.sign('Getaran turbin unit 1', -bed / 2 + 8, 14, baseD + 20); break;
        case 'saluran': M.ring(C / 2 + 24, hillY(C / 2 + 24) + 1, baseD + 70, 1.6); M.sign('Sawah belum bebas', C / 2 + 24, hillY(C / 2 + 24) + 7, baseD + 70); break;
        case 'sosial': M.ring(0, 2, -GZ / 2 + 30, 1.6); M.sign('Warga menolak relokasi', 0, 8, -GZ / 2 + 30); break;
        case 'pintu': M.ring(yard.position.x, yard.position.y + 2, yard.position.z, 1.4); M.sign('Hidromekanikal telat 3 minggu', yard.position.x, yard.position.y + 8, yard.position.z); break;
        case 'clash': M.ring(-C / 6, H * 0.35, 0); M.sign('Clash pipa vs galeri', -C / 6, H * 0.35 + 6, 0); break;
        case 'rembesan': M.pulse(M.add(box(10, 0.6, 8, mat('#8A6A3E')), 0, 0.2, baseD + 4)); M.sign('Rembesan keruh di kaki hilir', 0, 8, baseD + 4); break;
        case 'hujan': M.sign('Hujan deras', 0, topY + 4, 0); break;
        case 'mutu': { const s = M.add(box(wAt(midY) * 0.5, 0.8, (zD(midY) - zU(midY)) * 0.6, M.red), 0, midY, (zU(midY) + zD(midY)) / 2); M.pulse(s); M.sign(ty === 'rcc' || weir ? 'Uji core gagal' : 'Lapis gagal padat', 0, midY + 6, 0); break; }
        case 'mandor': M.ring(yard.position.x - 6, yard.position.y + 1.2, yard.position.z - 6, 0.9); M.sign('Mandor protes', yard.position.x - 6, yard.position.y + 5, yard.position.z - 6); break;
        case 'tukang': M.sign('Pekerja kurang 30%', 0, topY + 4, 0); break;
        case 'change': M.add(edges(16, 4, 8, '#B23A2E'), C / 4, H + 2, 6); M.sign('Change order', C / 4, H + 8, 6); break;
        case 'kecelakaan': M.ring(C / 2 + 8, hh + 1, baseD + 20); M.sign('Dump truck terguling', C / 2 + 8, hh + 7, baseD + 20); break;
        case 'termin': M.ring(office.position.x, office.position.y + 3.4, office.position.z, 0.9); M.sign('Termin telat', office.position.x, office.position.y + 6.5, office.position.z); break;
        default: break;
      }
    },
    rainEvent: (id) => /_(hujan|banjir)$/.test(String(id || '')),
    topY: () => topY,
  };
}

/* =====================================================================
   Jalur Erection Girder: pier, girder dipasang satu per satu, crane (tunggal atau tandem), launcher atau gantry,
   lalu lintas di bawah, anemometer, dan animasi girder jatuh bila angkatan dipaksa.
   ===================================================================== */

function kitErection(scene, e, key) {
  const v = e.view;
  const n = v.spans, SP = v.span, Ltot = n * SP, x0 = -Ltot / 2;
  const SX = Array.from({ length: n + 1 }, (_, i) => x0 + i * SP);
  const DK = v.deck, RW = v.box ? 12 : 11;
  const boxed = !!v.box;
  const GW = Ltot + 120, GD = 120;
  const ground = new T.Mesh(new T.PlaneGeometry(GW, GD), mat('#C9CFB8')); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.04; scene.add(ground);
  const grid = new T.GridHelper(GW, 60, '#AEB59D', '#BCC2AA'); scene.add(grid);

  // di bawah jembatan: sungai, jalan atau tol yang ditutup malam hari, atau rel ganda dengan kabel LAA
  const cars = [];
  if (v.river) { const river = tag(box(Ltot * 0.55, 0.14, GD, mat('#5B9BD5', { transparent: true, opacity: 0.85, roughness: 0.3 })), 'river'); river.position.set(0, -0.02, 0); scene.add(river); }
  const cones = new T.Group(); scene.add(cones);
  if (v.road) {
    const road = tag(box(18, 0.08, GD, mat('#5E636B')), 'cross'); road.position.set(SX[1] - (n > 2 ? 0 : SP / 2), 0, 0); scene.add(road);
    for (let i = 0; i < 8; i++) { const c = tag(box(1.8, 1.4, 3.8, mat(['#C23B4A', '#F2F2EE', '#1F5FD1', '#E8B51E'][i % 4])), 'cross'); c.position.set(road.position.x + (i % 2 ? 4 : -4), 0.08, -50 + i * 13); c.userData.dir = i % 2 ? -1 : 1; scene.add(c); cars.push(c); }
    for (let i = 0; i < 14; i++) { const k = tag(new T.Mesh(new T.ConeGeometry(0.35, 0.9, 10).translate(0, 0.45, 0), mat('#FF7A1A')), 'cross'); k.position.set(road.position.x - 8 + (i % 7) * 2.6, 0, i < 7 ? -RW / 2 - 4 : RW / 2 + 4); cones.add(k); }
  }
  if (v.rail) {
    const rx = SX[1];
    for (const z of [-3, 3]) for (const dz of [-0.75, 0.75]) { const r = tag(box(0.2, 0.2, GD, mat('#7C838F')), 'rail'); r.position.set(rx + z + dz, 0, 0); scene.add(r); }
    for (const z of [-3, 3]) { const w = tag(box(0.06, 0.06, GD, mat('#3D4A5C')), 'laa'); w.position.set(rx + z, 6, 0); scene.add(w); }
    for (let i = -5; i <= 5; i++) { const pole = tag(box(0.3, 7, 0.3, mat('#6B7384')), 'laa'); pole.position.set(rx - 6, 0, i * 11); scene.add(pole); const arm = tag(box(7, 0.2, 0.2, mat('#6B7384')), 'laa'); arm.position.set(rx - 2.5, 6.6, i * 11); scene.add(arm); }
  }

  // fasilitas: kantor lapangan dan stockyard girder
  const office = box(7, 3, 3.5, mat('#F2F2EE')); office.position.set(x0 - 18, 0, 22); scene.add(tag(office, 'kantor'));
  const yard = new T.Group(); yard.position.set(x0 - 20, 0, -18); scene.add(yard);
  const gMat = mat('#C7CCD3'), gH = boxed ? 2.4 : Math.max(0.9, e.girder.height * 0.9);
  const stock = [];
  for (let i = 0; i < 6; i++) { const b = tag(box(boxed ? 14 : Math.min(SP * 0.5, 16), boxed ? 2 : 0.9, boxed ? 5 : 0.7, gMat), 'gudang'); b.position.set(0, (i % 3) * (boxed ? 2.1 : 1), Math.floor(i / 3) * (boxed ? 6 : 1.6)); yard.add(b); stock.push(b); }

  // E2: pier dan pierhead
  const cMat = mat('#B9BEC6');
  const piers = SX.map((x, i) => {
    const g = new T.Group(); g.position.set(x, 0, 0); scene.add(g);
    const abut = i === 0 || i === n;
    const col = tag(abut ? box(2.4, DK, RW + 1, cMat) : box(2.2, DK - 1.2, boxed ? 4 : 2.6, cMat), 'E2'); g.add(col);
    const head = abut ? null : tag(box(2.6, 1.2, RW + 1, cMat), 'E2');
    if (head) { head.position.y = DK - 1.2; g.add(head); }
    return { g, col, head };
  });
  // E5: girder per bentang
  const per = v.perSpan;
  const lanes = (k) => (per === 1 ? 0 : -RW / 2 + 1 + (k * (RW - 2)) / (per - 1));
  const girders = [];
  for (let sp = 0; sp < n; sp++) for (let k = 0; k < per; k++) {
    const gd = tag(box(SP - 0.6, gH, boxed ? RW - 0.5 : 0.7, gMat), 'E5');
    gd.position.set(SX[sp] + SP / 2, DK, lanes(k)); gd.userData.home = gd.position.clone(); scene.add(gd); girders.push(gd);
  }
  // E6: pelat lantai, E8: aspal, E7: oprit
  const slabs = Array.from({ length: n }, (_, sp) => { const s = tag(box(SP, 0.4, RW + 1, mat('#A7ADB6')), 'E6'); s.position.set(SX[sp] + SP / 2, DK + gH, 0); scene.add(s); return s; });
  const asph = tag(box(Ltot, 0.12, RW, mat('#2E3238')), 'E8'); asph.position.set(0, DK + gH + 0.4, 0); scene.add(asph);
  const ramps = [-1, 1].map((d) => { const r = tag(box(30, 1, RW, mat('#B59E7D')), 'E7'); r.position.set(d * (Ltot / 2 + 15), 0, 0); scene.add(r); return r; });

  // E4: dudukan crane (alas) dan jalan kerja
  const pads = [0, 1].map(() => { const p = tag(box(7, 0.15, 7, mat('#8A6A3E')), 'E4'); scene.add(p); return p; });

  // alat angkat: crawler atau mobile crane (dua untuk tandem), launcher atau gantry
  const yMat = mat('#E8B51E'), dMat = mat('#3D4A5C');
  const mkCrane = () => {
    const g = new T.Group(); scene.add(g);
    g.add(tag(box(5, 1.2, 4, dMat), 'crane'));
    const cab = tag(box(3, 2, 3, yMat), 'crane'); cab.position.y = 1.2; g.add(cab);
    // cincin utilisasi di kaki crane: hijau aman, kuning critical lift, merah melebihi kapasitas
    const ring = new T.Mesh(new T.CylinderGeometry(4.2, 4.2, 0.35, 40, 1, true), new T.MeshBasicMaterial({ color: '#3DD68C', side: T.DoubleSide })); ring.position.y = 0.2; g.add(ring);
    const boom = tag(box(0.8, 0.8, 1, yMat, false), 'crane'); scene.add(boom);
    const rope = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 1, 6), mat('#222')); scene.add(rope);
    return { g, ring, boom, rope };
  };
  const cranes = [mkCrane(), mkCrane()];
  const truss = new T.Group(); scene.add(truss);
  const tLen = SP * 1.7;
  for (const z of [-RW / 2 - 0.5, RW / 2 + 0.5]) { const b = tag(box(tLen, 1.6, 0.8, yMat), 'crane'); b.position.set(tLen / 2, 0, z); truss.add(b); }
  for (let i = 0; i <= 6; i++) { const x = (tLen * i) / 6; const c = tag(box(0.4, 0.4, RW + 1.8, yMat), 'crane'); c.position.set(x, 1.2, 0); truss.add(c); }
  const legs = [0.05, 0.62, 1.0].map((f) => { const l = tag(box(0.8, 4, 0.8, yMat), 'crane'); l.position.set(tLen * f, -4, 0); truss.add(l); return l; });
  // girder yang sedang diangkat
  const hang = tag(box(SP - 0.6, gH, boxed ? RW - 0.5 : 0.7, mat('#D6DBE2')), 'E5'); scene.add(hang);
  // anemometer
  const anemo = new T.Group(); anemo.position.set(x0 + 4, 0, -RW / 2 - 6); scene.add(anemo);
  anemo.add(tag(box(0.2, DK + 8, 0.2, mat('#6B7384')), 'anemo'));
  const cups = new T.Group(); cups.position.y = DK + 8; anemo.add(cups);
  for (let i = 0; i < 3; i++) { const c = tag(new T.Mesh(new T.SphereGeometry(0.35, 8, 6), mat('#E8B51E')), 'anemo'); c.position.set(Math.cos(i * 2.09) * 0.9, 0, Math.sin(i * 2.09) * 0.9); cups.add(c); }
  // debu untuk animasi girder jatuh
  const DN = 360, dPos = new Float32Array(DN * 3), dVel = new Float32Array(DN * 3);
  const dGeo = new T.BufferGeometry(); dGeo.setAttribute('position', new T.Float32BufferAttribute(dPos, 3));
  const dust = new T.Points(dGeo, new T.PointsMaterial({ color: '#A39A8A', size: 0.9, transparent: true, opacity: 0.8, depthWrite: false })); dust.visible = false; scene.add(dust);

  // model BIM rencana
  const model = new T.Group(); scene.add(model);
  const md = edges(Ltot, gH + 0.5, RW + 1); md.position.set(0, DK + gH / 2, 0); model.add(md);
  for (const x of SX) { const ed = edges(2.4, DK, 2.6); ed.position.set(x, DK / 2, 0); model.add(ed); }

  const dummy = new T.Group(); dummy.visible = false;
  const anim = { on: false, t: 0, key: null, x: 0, z: 0, y: 0, vy: 0, done: false, crane: 0 };
  const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let topY = DK + 6, game = null, hangAt = null, swing = 0, windy = false;

  function orient(m, a, b) { m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(1, 1, a.distanceTo(b)); m.lookAt(b); }
  function ropeTo(r, top, bottom) { r.position.copy(top).add(bottom).multiplyScalar(0.5); r.scale.y = Math.max(0.1, top.y - bottom.y); r.visible = true; }

  function startCollapse() {
    anim.on = true; anim.t = 0; anim.done = false; anim.vy = 0;
    anim.x = hang.position.x; anim.y = hang.position.y; anim.z = hang.position.z;
    if (reduced) { anim.t = 9; }
    const a = dGeo.attributes.position.array;
    for (let i = 0; i < DN; i++) { a[i * 3] = anim.x + (Math.random() - 0.5) * SP * 0.6; a[i * 3 + 1] = 0.4; a[i * 3 + 2] = anim.z + 6 + (Math.random() - 0.5) * 4; dVel[i * 3] = (Math.random() - 0.5) * 8; dVel[i * 3 + 1] = Math.random() * 5 + 1; dVel[i * 3 + 2] = (Math.random() - 0.5) * 8; }
    dGeo.attributes.position.needsUpdate = true;
    if (V && V.wrap && !reduced) { const al = document.createElement('div'); al.className = 'v3d-alarm'; V.wrap.appendChild(al); setTimeout(() => al.remove(), 4200); }
  }

  return {
    home: new T.Vector3(Ltot * 0.18 + 6, DK + 16, Ltot * 0.3 + 30), target: new T.Vector3(0, DK / 2, 4), minD: 20, maxD: 260, fog: [180, 380],
    lamps: [[x0 + 6, RW / 2 + 6], [0, -RW / 2 - 6], [-x0 - 6, RW / 2 + 6]], rainBox: [GW, 45, GD], rainX: 0,
    crane: dummy, jib: dummy, model,
    names: { gudang: `Stockyard ${e.girder.name} (stok pengaman)`, kantor: 'Direksi keet (kantor lapangan)', crane: 'Alat angkat', cross: v.rail ? 'Rel ganda aktif' : 'Lalu lintas di bawah, ditutup saat erection malam', river: 'Sungai', rail: 'Rel ganda aktif', laa: 'Kabel listrik aliran atas (LAA)', anemo: 'Anemometer: batas angin lifting plan' },
    apply(p, g) {
      game = g;
      const L = g && g.lift;
      piers.forEach((pr, i) => { const val = seq(p.E2, n + 1, i); pr.g.visible = val > 0.01; pr.col.scale.y = Math.max(0.03, clamp01(val / 0.8)); if (pr.head) pr.head.visible = val > 0.8; });
      const e5 = p.E5 || 0;
      const total = girders.length;
      const placed = Math.min(total, Math.floor(e5 * total + 1e-6));
      girders.forEach((gd, i) => { gd.visible = i < placed; });
      slabs.forEach((s, i) => { const val = seq(p.E6, n, i); s.visible = val > 0.01; s.scale.x = Math.max(0.02, val); });
      asph.visible = (p.E8 || 0) > 0.05; asph.scale.x = Math.max(0.02, p.E8 || 0);
      ramps.forEach((r) => { r.visible = (p.E7 || 0) > 0.01; r.scale.y = Math.max(0.05, p.E7 || 0); });
      stock.forEach((b, i) => { b.visible = (p.E3 || 0) > (i + 1) / 7 && e5 < 0.98 - i * 0.12; });
      cones.visible = e5 > 0.001 && e5 < 1;
      // alat angkat
      const kind = L ? (L.method === 'gantry' || L.method === 'launcher' ? 'truss' : 'crane') : 'crane';
      const active = e5 > 0.001 && e5 < 0.999 || ((p.E4 || 0) > 0.5 && e5 < 0.999 && (p.E2 || 0) > 0.95);
      const idx = Math.min(total - 1, placed);
      const sp = Math.min(n - 1, Math.floor(idx / per));
      const lane = lanes(idx % per);
      const midX = SX[sp] + SP / 2;
      const util = L ? L.util : 0.5;
      const col = !L ? '#3DD68C' : L.reject ? '#FF4D4D' : L.critical ? '#FFB547' : '#3DD68C';
      const side = RW / 2 + Math.max(5, Math.min(14, (L && L.radius) || 10) * 0.6);
      hangAt = active && !anim.done ? new T.Vector3(midX, DK + gH + (boxed ? 3 : 4.5), boxed ? 0 : lane) : null;
      truss.visible = active && kind === 'truss';
      const tandem = L && L.method === 'tandem';
      cranes.forEach((c, i) => {
        const on = active && kind === 'crane' && (i === 0 || tandem);
        c.g.visible = on; c.boom.visible = on; c.rope.visible = on;
        pads[i].visible = on && (p.E4 || 0) > 0.5;
        if (!on) return;
        const cx = tandem ? (i === 0 ? SX[sp] + 3 : SX[sp + 1] - 3) : midX;
        c.g.position.set(cx, 0, side); pads[i].position.set(cx, 0, side);
        c.ring.material.color.set(col);
        const pivot = new T.Vector3(cx, 3.2, side - 1);
        const hookX = tandem ? (i === 0 ? midX - SP / 4 : midX + SP / 4) : midX;
        const tip = new T.Vector3(hookX, (hangAt ? hangAt.y : DK) + 9, hangAt ? hangAt.z : 0);
        orient(c.boom, pivot, tip);
        if (hangAt) ropeTo(c.rope, tip, new T.Vector3(hookX, hangAt.y + gH, hangAt.z));
      });
      if (truss.visible) {
        truss.position.set(SX[sp] - (kind === 'truss' && L && L.method === 'launcher' ? 2 : SP * 0.1), DK + gH + 5.5, 0);
        legs.forEach((l) => { l.scale.y = 1; });
      }
      hang.visible = !!hangAt && !anim.on;
      if (hangAt && !anim.on) hang.position.copy(hangAt);
      topY = DK + 12;
      windy = !!(g && V && V.eventId && /_angin$/.test(V.eventId));
    },
    workerPos(id, s, g) {
      const r = (k) => ((s * k) % 100) / 100;
      const pr = (k) => (g.acts.find((x) => x.id === k) || { progress: 0 }).progress;
      switch (id) {
        case 'E2': { const i = Math.min(n, Math.floor(pr('E2') * (n + 1))); return [SX[i] - 3 + r(37) * 6, 0, -5 + r(53) * 10]; }
        case 'E3': return [x0 - 22 + r(37) * 8, 0, -20 + r(53) * 8];
        case 'E4': return [x0 + r(37) * Ltot, 0, RW / 2 + 6 + r(53) * 4];
        case 'E5': case 'E6': return [x0 + r(37) * Ltot, DK + gH + 0.4, -RW / 2 + 1 + r(53) * (RW - 2)];
        case 'E7': return [(r(11) > 0.5 ? 1 : -1) * (Ltot / 2 + 6 + r(37) * 22), 1, -4 + r(53) * 8];
        default: return [x0 + r(37) * Ltot, DK + gH + 0.6, -4 + r(53) * 8];
      }
    },
    marker(id, M) {
      const k = String(id || '').replace(key + '_', '');
      const cx = hangAt ? hangAt.x : 0, cy = DK + 10;
      if (k === 'runtuh') {
        const stamp = `${id}:${game ? game.week : 0}`;
        if (anim.key !== stamp) { anim.key = stamp; startCollapse(); }
        M.sign('Girder jatuh, pekerjaan dihentikan', anim.x || 0, DK + 14, anim.z || 0);
        return;
      }
      if (anim.key && !/runtuh/.test(String(id || ''))) { anim.on = false; anim.done = false; anim.key = null; dust.visible = false; cranes.forEach((c) => { c.g.rotation.set(0, 0, 0); }); }
      switch (k) {
        case 'lmi': M.ring(cx, cy - 4, RW / 2 + 8, 1.6); M.sign('LMI: beban melebihi kapasitas', cx, cy + 4, RW / 2 + 8); break;
        case 'critical': M.sign('Critical lift', cx, cy + 3, RW / 2 + 8); break;
        case 'amblas': M.pulse(M.add(box(7, 0.6, 7, M.red), cranes[0].g.position.x, 0, cranes[0].g.position.z)); M.sign('Dudukan crane amblas', cranes[0].g.position.x, 9, cranes[0].g.position.z); break;
        case 'miring': M.sign('Crane miring', cranes[0].g.position.x, 10, cranes[0].g.position.z); break;
        case 'angin': M.sign(`Angin ${e.wind} km/jam`, x0 + 4, DK + 11, -RW / 2 - 6); break;
        case 'ayun': M.pulse(M.add(box(SP - 0.6, gH + 0.2, 1, M.red), cx, DK, 0)); M.sign('Girder membentur pierhead', cx, cy + 3, 0); break;
        case 'sling': M.sign('Sling terlalu landai', cx, cy + 4, 0); break;
        case 'retak': M.sign('Retak rambut di sayap girder', cx, cy, 0); break;
        case 'kirim': M.ring(x0 - 20, 2, -18, 1.6); M.sign('Girder retak saat dikirim', x0 - 20, 7, -18); break;
        case 'bearing': M.ring(SX[1], DK, 0); M.sign('Bearing tidak rata 6 mm', SX[1], DK + 5, 0); break;
        case 'izin': M.sign(v.rail ? 'Window time dibatalkan' : 'Izin penutupan dibatalkan', SX[1], 8, RW / 2 + 10); break;
        case 'lateral': M.sign('Girder belum dibracing', cx, cy, 0); break;
        case 'guling': M.pulse(M.add(box(SP - 0.6, 0.8, gH, M.red), cx, DK, 0)); M.sign('Girder terguling', cx, cy + 2, 0); break;
        case 'laa': M.ring(SX[1] + 3, 6, 0, 1.4); M.sign('Kabel LAA 1.500 V', SX[1] + 3, 10, 0); break;
        case 'alat': M.sign(boxed ? 'Hidrolik gantry bocor' : 'Selang hidrolik pecah', cx, cy + 4, RW / 2 + 6); break;
        case 'hujan': M.sign('Hujan deras saat jadwal cor', 0, DK + 10, 0); break;
        case 'mutu': M.pulse(M.add(box(SP * 0.6, 0.5, RW, M.red), SX[0] + SP / 2, DK + gH, 0)); M.sign('Uji beton gagal', SX[0] + SP / 2, DK + 6, 0); break;
        case 'kecelakaan': M.ring(cx, DK + gH + 1, RW / 2); M.sign('Pekerja terjatuh', cx, DK + 7, RW / 2); break;
        case 'termin': M.sign('Termin telat', x0 - 18, 6, 22); break;
        case 'change': M.sign('Change order: trotoar', 0, DK + 6, RW / 2 + 2); break;
        default: break;
      }
    },
    rainEvent: (id) => /_(hujan|angin)$/.test(String(id || '')),
    topY: () => topY,
    tick(dt) {
      for (const c of cars) { const stop = cones.visible && Math.abs(c.position.z) < 18; if (!stop) { c.position.z += c.userData.dir * dt * 7; if (c.position.z > 55) c.position.z = -55; if (c.position.z < -55) c.position.z = 55; } }
      cups.rotation.y += dt * (windy ? 14 : 3);
      swing += dt;
      if (hang.visible && !anim.on) { hang.rotation.y = Math.sin(swing * (windy ? 2.4 : 0.9)) * (windy ? 0.12 : 0.02); }
      if (!anim.on) return;
      // girder jatuh: crane miring, girder lepas dan jatuh, menghantam tanah, debu
      anim.t += dt;
      const t = anim.t;
      const lean = Math.min(1, t / 1.4) * 0.16;
      cranes.forEach((c) => { if (c.g.visible) c.g.rotation.x = -lean; });
      if (truss.visible) truss.rotation.z = Math.min(1, t / 1.4) * 0.06;
      hang.visible = true;
      if (t < 0.9) { hang.position.set(anim.x, anim.y + Math.sin(t * 20) * 0.15, anim.z); hang.rotation.z = 0; }
      else if (!anim.done) {
        anim.vy += 9.81 * 2.2 * dt; anim.y -= anim.vy * dt; anim.z += dt * 2.5;
        hang.position.set(anim.x, anim.y, anim.z); hang.rotation.z = Math.min(0.5, (t - 0.9) * 0.6); hang.rotation.x = Math.min(0.35, (t - 0.9) * 0.4);
        if (anim.y <= gH * 0.3) { anim.done = true; hang.position.y = 0.2; dust.visible = true; anim.dt0 = t; }
      }
      cranes.forEach((c) => { c.rope.visible = t < 0.9; });
      if (dust.visible) {
        const a = dGeo.attributes.position.array, age = t - (anim.dt0 || t);
        for (let i = 0; i < DN; i++) { a[i * 3] += dVel[i * 3] * dt; a[i * 3 + 1] = Math.max(0.1, a[i * 3 + 1] + dVel[i * 3 + 1] * dt); a[i * 3 + 2] += dVel[i * 3 + 2] * dt; dVel[i * 3 + 1] -= dt * 1.5; }
        dGeo.attributes.position.needsUpdate = true;
        dust.material.opacity = Math.max(0, 0.85 - age * 0.22);
        if (age > 4) dust.visible = false;
      }
    },
  };
}

/* Balance cantilever (jalur Erection Girder Level 6): dua pier, segmen tumbuh ke kiri dan kanan, closure di tengah. */
function kitCantilever(scene, e, key) {
  const c = e.cant, N = c.perArm, SL = c.segLen, DK = e.view.deck, RW = c.width;
  const PX = [-50, 50], armL = c.table + N * SL, END = PX[1] + armL + 1.4; // ujung bentang samping
  const Ltot = END * 2, GW = Ltot + 130, GD = 130;
  // tinggi box: tebal di pier, tipis di ujung (parabola)
  const depth = (d) => 2.4 + 3 * (1 - Math.min(1, d / armL)) ** 2;
  const ground = new T.Mesh(new T.PlaneGeometry(GW, GD), mat('#C9CFB8')); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.04; scene.add(ground);
  scene.add(new T.GridHelper(GW, 60, '#AEB59D', '#BCC2AA'));

  // tol di bawah bentang utama
  const road = tag(box(30, 0.08, GD, mat('#5E636B')), 'cross'); scene.add(road);
  const med = tag(box(1, 0.6, GD, mat('#B9BEC6')), 'cross'); scene.add(med);
  const cars = [];
  for (let i = 0; i < 10; i++) { const v = tag(box(1.8, 1.4, 3.8, mat(['#C23B4A', '#F2F2EE', '#1F5FD1', '#E8B51E'][i % 4])), 'cross'); v.userData.dir = i % 2 ? -1 : 1; v.position.set(v.userData.dir * (4 + (i % 3) * 3.4), 0.08, -55 + i * 12); scene.add(v); cars.push(v); }
  const cones = new T.Group(); scene.add(cones);
  for (let i = 0; i < 16; i++) { const k = tag(new T.Mesh(new T.ConeGeometry(0.4, 1, 10).translate(0, 0.5, 0), mat('#FF7A1A')), 'cross'); k.position.set(-13 + (i % 8) * 3.7, 0, i < 8 ? -RW / 2 - 6 : RW / 2 + 6); cones.add(k); }

  const office = tag(box(8, 3, 4, mat('#F2F2EE')), 'kantor'); office.position.set(-END - 14, 0, 26); scene.add(office);
  const segMat = mat('#D3D8DF'), segAlt = mat('#BFC6D0'), cMat = mat('#B9BEC6'), yMat = mat('#E8B51E'), dMat = mat('#3D4A5C');
  // casting yard: segmen siap pasang
  const stock = [];
  for (let i = 0; i < 12; i++) { const b = tag(box(SL, 2.6, RW * 0.8, i % 2 ? segMat : segAlt), 'gudang'); b.position.set(-END - 26 + (i % 6) * 5, 0, -24 - Math.floor(i / 6) * 13); scene.add(b); stock.push(b); }

  // E2: pier utama dan pier ujung
  const topP = DK - depth(0);
  const piers = [...PX, -END, END].map((x, i) => { const main = i < 2; const p = tag(box(main ? 4.4 : 2.2, main ? topP : DK - 2.4, main ? 7 : 8, cMat), 'E2'); p.position.x = x; scene.add(p); return p; });
  // tiap kantilever satu grup dengan poros di kepala pier, supaya bisa miring saat tidak seimbang
  const arms = PX.map((x) => { const g = new T.Group(); g.position.set(x, topP, 0); scene.add(g); return g; });
  const mkSeg = (d0, d1, side, m) => {
    // penampang memanjang trapesium: atas rata, bawah mengikuti parabola
    const a = side * d0, b = side * d1, y = DK - topP;
    const poly = [[a, y], [b, y], [b, y - depth(d1)], [a, y - depth(d0)]];
    if (side < 0) poly.reverse();
    const web = prismZ(poly, -RW * 0.27, RW * 0.27, m);
    const g = new T.Group(); g.add(tag(web, 'E5'));
    const top = tag(box(Math.abs(b - a), 0.45, RW, m), 'E5'); top.position.set((a + b) / 2, y - 0.45, 0); g.add(top);
    return g;
  };
  const tables = arms.map((g) => { const t = new T.Group(); for (const s of [-1, 1]) t.add(mkSeg(0, c.table - 0.05, s, cMat)); t.traverse((o) => { if (o.isMesh) o.userData.act = 'E4'; }); g.add(t); return t; });
  const segs = []; // [pier][sisi 0 kiri, 1 kanan][nomor]
  arms.forEach((g) => segs.push([-1, 1].map((s) => Array.from({ length: N }, (_, i) => { const m = mkSeg(c.table + i * SL, c.table + (i + 1) * SL - 0.07, s, i % 2 ? segMat : segAlt); g.add(m); return m; }))));
  // stabilisasi: tendon vertikal di pier dan perancah sementara
  const tend = arms.map((g) => { const t = new T.Group(); for (const dx of [-2.6, 2.6]) for (const dz of [-2, 2]) { const r = tag(box(0.3, 5, 0.3, mat('#C2452D')), 'stab'); r.position.set(dx, -5, dz); t.add(r); } g.add(t); return t; });
  const props = PX.map((x) => { const t = new T.Group(); for (const s of [-1, 1]) for (const dz of [-2.6, 2.6]) { const h = DK - depth(9); const r = tag(box(0.7, h, 0.7, mat('#C2452D')), 'stab'); r.position.set(x + s * 9, 0, dz); t.add(r); for (let y = 4; y < h; y += 4) { const b = tag(box(0.25, 0.25, 5.2, mat('#C2452D')), 'stab'); b.position.set(x + s * 9, y, 0); t.add(b); } } scene.add(t); return t; });

  // E9: closure tengah dan ujung, E6: parapet, E8: aspal, E7: bentang pendekat
  const gap = 2 * (PX[1] - armL);
  const clos = [0, -(END - 0.7), END - 0.7].map((x, i) => { const m = tag(box(i ? 1.4 : gap, 2.4, RW, mat('#E3B95B')), 'E9'); m.position.set(x, DK - 2.4, 0); scene.add(m); return m; });
  const para = [-1, 1].map((s) => { const m = tag(box(Ltot, 1, 0.4, mat('#A7ADB6')), 'E6'); m.position.set(0, DK, s * (RW / 2 - 0.2)); scene.add(m); return m; });
  const asph = tag(box(Ltot, 0.12, RW - 1, mat('#2E3238')), 'E8'); asph.position.set(0, DK, 0); scene.add(asph);
  const ramps = [-1, 1].map((d) => { const g = new T.Group(); const r = tag(box(40, 1.6, RW, mat('#B9BEC6')), 'E7'); r.position.set(d * (END + 20), DK - 1.6, 0); g.add(r); for (const f of [18, 38]) { const p = tag(box(2, DK - 1.6, 6, cMat), 'E7'); p.position.set(d * (END + f), 0, 0); g.add(p); } scene.add(g); return g; });

  // alat angkat: sepasang lifting frame di ujung kantilever, atau satu crawler crane
  const mkFrame = () => {
    const g = new T.Group(); scene.add(g);
    for (const z of [-3.4, 3.4]) { const b = tag(box(9, 0.9, 0.7, yMat), 'crane'); b.position.set(-1.5, 2, z); g.add(b); const l = tag(box(0.7, 2, 0.7, yMat), 'crane'); l.position.set(-1.5, 0, z); g.add(l); const r = tag(box(0.7, 2, 0.7, yMat), 'crane'); r.position.set(-5.2, 0, z); g.add(r); }
    const cr = tag(box(1.2, 0.8, 8.4, dMat), 'crane'); cr.position.set(1.8, 2.9, 0); g.add(cr);
    return g;
  };
  const frames = [mkFrame(), mkFrame()];
  const ropes = [0, 1].map(() => [-2.6, 2.6].map(() => { const r = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 1, 6), mat('#222')); scene.add(r); return r; }));
  const hang = [0, 1].map(() => { const g = new T.Group(); const w = tag(box(SL, 2.4, RW * 0.54, mat('#E9EDF3')), 'E5'); const t = tag(box(SL, 0.45, RW, mat('#E9EDF3')), 'E5'); t.position.y = 2.4; g.add(w, t); scene.add(g); return g; });
  const crane = new T.Group(); scene.add(crane);
  crane.add(tag(box(7, 1.4, 6, dMat), 'crane')); const cab = tag(box(4, 2.6, 4, yMat), 'crane'); cab.position.y = 1.4; crane.add(cab);
  const boom = tag(box(1, 1, 1, yMat, false), 'crane'); scene.add(boom);
  const trucks = [0, 1].map(() => { const g = new T.Group(); g.add(tag(box(9, 1.2, 3, dMat), 'crane')); const k = tag(box(2.4, 2.8, 3, yMat), 'crane'); k.position.x = 5.8; g.add(k); scene.add(g); return g; });

  const anemo = new T.Group(); anemo.position.set(PX[0], DK, -RW / 2 + 0.6); scene.add(anemo);
  anemo.add(tag(box(0.2, 8, 0.2, mat('#6B7384')), 'anemo'));
  const cups = new T.Group(); cups.position.y = 8; anemo.add(cups);
  for (let i = 0; i < 3; i++) { const s = tag(new T.Mesh(new T.SphereGeometry(0.45, 8, 6), yMat), 'anemo'); s.position.set(Math.cos(i * 2.09) * 1.1, 0, Math.sin(i * 2.09) * 1.1); cups.add(s); }

  const DN = 360, dVel = new Float32Array(DN * 3);
  const dGeo = new T.BufferGeometry(); dGeo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(DN * 3), 3));
  const dust = new T.Points(dGeo, new T.PointsMaterial({ color: '#A39A8A', size: 1.1, transparent: true, opacity: 0.8, depthWrite: false })); dust.visible = false; scene.add(dust);

  const model = new T.Group(); scene.add(model);
  const md = edges(Ltot, 2.4, RW); md.position.set(0, DK - 1.2, 0); model.add(md);
  for (const x of PX) { const ed = edges(4.4, topP, 7); ed.position.set(x, topP / 2, 0); model.add(ed); }

  const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dummy = new T.Group(); dummy.visible = false;
  const anim = { on: false, t: 0, key: null, x: 0, y: 0, z: 0, vy: 0, done: false, side: 1, hit: 0 };
  let game = null, windy = false, clock = 0, lean = 0, cur = 0, tips = [], tiltTo = 0;

  /** Jumlah segmen terpasang di tiap lengan dari progres E5, mengikuti urutan angkat rencana. */
  function layout(e5, seq) {
    const placed = Math.min(4 * N, Math.floor(e5 * 4 * N + 1e-6));
    return [0, 1].map((p) => {
      const k = Math.max(0, Math.min(2 * N, placed - p * 2 * N));
      if (seq === 'simultan') return [Math.floor(k / 2), Math.floor(k / 2)];
      if (seq === 'dua') { const f = Math.floor(k / 4), r = k % 4; return [f * 2 + Math.min(2, r), f * 2 + Math.max(0, r - 2)]; }
      return [Math.ceil(k / 2), Math.floor(k / 2)];
    });
  }
  function rope(r, x, z, top, bottom) { r.position.set(x, (top + bottom) / 2, z); r.scale.y = Math.max(0.1, top - bottom); }

  function startCollapse() {
    const i = hang[0].visible ? 0 : 1;
    anim.on = true; anim.t = reduced ? 9 : 0; anim.done = false; anim.vy = 0; anim.i = i; anim.side = i ? 1 : -1;
    anim.x = tips[i] !== undefined ? tips[i] : 0; anim.y = DK - 6; anim.z = 0;
    const a = dGeo.attributes.position.array;
    for (let j = 0; j < DN; j++) { a[j * 3] = anim.x + (Math.random() - 0.5) * 8; a[j * 3 + 1] = 0.4; a[j * 3 + 2] = (Math.random() - 0.5) * 10; dVel[j * 3] = (Math.random() - 0.5) * 9; dVel[j * 3 + 1] = Math.random() * 6 + 1; dVel[j * 3 + 2] = (Math.random() - 0.5) * 9; }
    dGeo.attributes.position.needsUpdate = true;
    if (V && V.wrap && !reduced) { const al = document.createElement('div'); al.className = 'v3d-alarm'; V.wrap.appendChild(al); setTimeout(() => al.remove(), 4200); }
  }

  return {
    home: new T.Vector3(24, DK + 14, 108), target: new T.Vector3(0, DK * 0.62, 0), minD: 24, maxD: 320, fog: [230, 480],
    lamps: [[-22, RW / 2 + 8], [22, -RW / 2 - 8], [PX[1] + 10, RW / 2 + 8]], rainBox: [GW, 55, GD], rainX: 0,
    crane: dummy, jib: dummy, model,
    names: { gudang: 'Stockyard segmen (stok pengaman)', kantor: 'Direksi keet (kantor lapangan)', crane: 'Alat angkat segmen', cross: 'Tol aktif, ditutup saat erection malam', stab: 'Stabilisasi sementara: menahan momen tak seimbang', anemo: 'Anemometer: batas angin lifting plan' },
    apply(p, g) {
      game = g;
      const L = (g && g.lift) || {};
      const e5 = p.E5 || 0;
      piers.forEach((m, i) => { const v = seq(p.E2, 4, i); m.visible = v > 0.01; m.scale.y = Math.max(0.03, v); });
      tables.forEach((t, i) => { t.visible = (p.E4 || 0) > (i + 1) / 3; });
      const free = (p.E6 || 0) > 0.5; // stabilisasi dilepas setelah closure
      tend.forEach((t, i) => { t.visible = tables[i].visible && !free && L.stab !== 'tanpa'; });
      props.forEach((t, i) => { t.visible = tables[i].visible && !free && L.stab === 'perancah'; });
      const lay = layout(e5, L.seq);
      segs.forEach((pr, a) => pr.forEach((side, s) => side.forEach((m, i) => { m.visible = i < lay[a][s]; })));
      clos.forEach((m) => { m.visible = (p.E9 || 0) > 0.05; m.scale.y = Math.max(0.05, Math.min(1, (p.E9 || 0) * 1.5)); });
      para.forEach((m) => { m.visible = (p.E6 || 0) > 0.02; m.scale.x = Math.max(0.02, p.E6 || 0); });
      asph.visible = (p.E8 || 0) > 0.05; asph.scale.x = Math.max(0.02, p.E8 || 0);
      ramps.forEach((r, i) => { r.visible = seq(p.E7, 2, i) > 0.3; });
      stock.forEach((b, i) => { b.visible = (p.E3 || 0) > (i + 1) / 13 && e5 < 0.98 - i * 0.07; });
      cones.visible = e5 > 0.001 && e5 < 1;
      anemo.visible = tables[0].visible;

      const active = tables[1].visible && (p.E4 || 0) > 0.99 && e5 < 0.999;
      cur = e5 >= 0.5 ? 1 : 0;
      const [nl, nr] = lay[cur];
      const pair = L.equip ? L.method === 'sepasang' : true;
      const both = L.seq === 'simultan' || !L.seq;
      // sisi yang sedang diangkat: keduanya bila simultan, kalau tidak sisi yang giliran
      const turn = L.seq === 'dua' ? ((nl + nr) % 4 < 2 ? 0 : 1) : nl > nr ? 1 : 0;
      tips = [nl, nr].map((k, s) => PX[cur] + (s ? 1 : -1) * (c.table + (Math.min(N - 1, k) + 0.5) * SL));
      const cyc = reduced ? 0.6 : Math.min(1, (clock % 9) / 6); // segmen naik dari trailer, lalu menempel
      [0, 1].forEach((s) => {
        const on = active && [nl, nr][s] < N && (both || s === turn);
        const d = c.table + (Math.min(N - 1, [nl, nr][s])) * SL;
        const y = 1.4 + (DK - 2.85 - 1.4) * cyc;
        frames[s].visible = active && pair && !anim.on;
        frames[s].position.set(PX[cur] + (s ? 1 : -1) * d, DK, 0); frames[s].rotation.y = s ? 0 : Math.PI;
        trucks[s].visible = on; trucks[s].position.set(tips[s], 0, 0); trucks[s].rotation.y = Math.PI / 2;
        if (!(anim.on && s === anim.i)) { hang[s].visible = on && !anim.on; hang[s].position.set(tips[s], y, 0); hang[s].rotation.set(0, 0, 0); }
        ropes[s].forEach((r, j) => { r.visible = on && !anim.on; rope(r, tips[s], pair ? (j ? 2.6 : -2.6) : (j ? 0.6 : -0.6), pair ? DK + 3 : DK + 12, y + 2.85); });
      });
      const crOn = active && !pair;
      crane.visible = boom.visible = crOn;
      if (crOn) {
        const x = tips[turn], z = RW / 2 + Math.max(8, (L.radius || 16) * 0.8);
        crane.position.set(x, 0, z);
        const a = new T.Vector3(x, 3.4, z - 1), b = new T.Vector3(x, DK + 13, 0);
        boom.position.copy(a).add(b).multiplyScalar(0.5); boom.scale.z = a.distanceTo(b); boom.lookAt(b);
      }
      arms.forEach((g2, i) => { g2.rotation.z = i === cur ? lean : 0; });
      windy = !!(g && V && V.eventId && /_angin$/.test(V.eventId));
    },
    workerPos(id, s, g) {
      const r = (k) => ((s * k) % 100) / 100;
      const pr = (k) => (g.acts.find((x) => x.id === k) || { progress: 0 }).progress;
      const side = r(11) > 0.5 ? 1 : -1;
      switch (id) {
        case 'E2': return [PX[s % 2] - 6 + r(37) * 12, 0, 6 + r(53) * 5];
        case 'E3': return [-END - 26 + r(37) * 26, 0, -30 + r(53) * 5];
        case 'E4': return [PX[pr('E4') > 0.34 ? 1 : 0] + side * r(37) * 3, pr('E4') > 0.34 ? DK : 0, pr('E4') > 0.34 ? -4 + r(53) * 8 : 6 + r(53) * 4];
        case 'E5': { const [a, b] = layout(pr('E5'), g.lift && g.lift.seq)[pr('E5') >= 0.5 ? 1 : 0]; return [PX[pr('E5') >= 0.5 ? 1 : 0] + side * r(37) * (c.table + (side < 0 ? a : b) * SL - 0.5), DK, -4 + r(53) * 8]; }
        case 'E9': return [side * (gap / 2 + 1 + r(37) * 8), DK, -4 + r(53) * 8];
        case 'E7': return [side * (END + 6 + r(37) * 30), 0, RW / 2 + 2 + r(53) * 4];
        default: return [-END + r(37) * Ltot, DK, -4 + r(53) * 8];
      }
    },
    marker(id, M0) {
      // adegan ini lebih lebar dari level lain, jadi papan kejadian diperbesar
      const M = { ...M0, sign: (...a) => { const s = M0.sign(...a); s.scale.multiplyScalar(2.2); return s; } };
      const k = String(id || '').replace(key + '_', '');
      const px = PX[cur], y = DK + 9;
      tiltTo = k === 'imbang' ? 0.035 : k === 'retakpier' ? 0.02 : 0;
      if (k === 'runtuh') {
        const why = game && game.flags && game.flags.runtuh;
        tiltTo = why === 'imbang' || why === 'sepihak' ? 0.11 : 0;
        const stamp = `${id}:${game ? game.week : 0}`;
        if (anim.key !== stamp) { anim.key = stamp; startCollapse(); }
        M.sign('Segmen jatuh, pekerjaan dihentikan', px, DK + 16, 0);
        return;
      }
      if (anim.key) { anim.on = false; anim.done = false; anim.key = null; dust.visible = false; }
      const tx = tips[1] !== undefined ? tips[1] : px;
      switch (k) {
        case 'lmi': M.ring(tx, DK + 3, 0, 1.6); M.sign('LMI: beban melebihi kapasitas', tx, y, 0); break;
        case 'critical': M.sign('Critical lift', tx, y, 0); break;
        case 'amblas': M.pulse(M.add(box(9, 0.6, 8, M.red), crane.position.x, 0, crane.position.z)); M.sign('Dudukan crane amblas', crane.position.x, 9, crane.position.z); break;
        case 'miring': M.sign('Crane miring', crane.position.x, 10, crane.position.z); break;
        case 'angin': M.sign(`Angin ${e.wind} km/jam`, PX[0], DK + 12, 0); break;
        case 'ayun': M.ring(tx, DK - 1, 0, 1.6); M.sign('Segmen membentur kantilever', tx, y, 0); break;
        case 'imbang': M.pulse(M.add(box(6, 0.8, 8, M.red), px, topP - 0.4, 0)); M.sign('Pier table berputar', px, y, 0); break;
        case 'retakpier': M.pulse(M.add(box(5, 1.6, 7.6, M.red), px, topP - 1.8, 0)); M.sign('Kepala pier retak', px, y, 0); break;
        case 'sepihak': M.ring(tx, 3, 0, 1.8); M.sign('Trailer sisi kanan belum datang', tx, 9, 0); break;
        case 'stressing': M.ring(tx - SL, DK + 0.5, 0, 1.4); M.sign('Tendon belum ditarik', tx - SL, y, 0); break;
        case 'camber': M.ring(tx, DK, 0, 1.4); M.sign('Elevasi menyimpang', tx, y, 0); break;
        case 'closure': M.pulse(M.add(box(gap, 2.6, RW + 0.2, M.red), 0, DK - 2.5, 0)); M.sign('Closure tengah bentang', 0, y, 0); break;
        case 'kirim': M.ring(-END - 14, 4, -24, 1.8); M.sign('Shear key segmen pecah', -END - 14, 9, -24); break;
        case 'izin': M.sign('Izin penutupan dibatalkan', 0, 9, RW / 2 + 10); break;
        case 'alat': M.sign('Hidrolik alat angkat bocor', tx, y, 0); break;
        case 'hujan': M.sign('Hujan deras saat jadwal cor', 0, DK + 12, 0); break;
        case 'mutu': M.pulse(M.add(box(6, 4, 8, M.red), PX[0], 4, 0)); M.sign('Uji beton gagal', PX[0], DK + 6, 0); break;
        case 'kecelakaan': M.ring(tx, DK + 1, RW / 2); M.sign('Pekerja terjatuh', tx, DK + 7, RW / 2); break;
        case 'termin': M.sign('Termin telat', -END - 14, 7, 26); break;
        case 'change': M.sign('Change order: trotoar', 0, DK + 7, RW / 2 + 2); break;
        default: break;
      }
    },
    rainEvent: (id) => /_(hujan|angin)$/.test(String(id || '')),
    topY: () => DK + 12,
    tick(dt) {
      clock += dt;
      // poros miring ke sisi kiri (berlawanan jarum jam) bila sisi kiri lebih berat
      const to = tiltTo * (anim.on ? -anim.side : 1);
      lean = reduced ? to : lean + (to - lean) * Math.min(1, dt * 2);
      for (const v of cars) { if (cones.visible && Math.abs(v.position.z) < 20) continue; v.position.z += v.userData.dir * dt * 9; if (Math.abs(v.position.z) > 60) v.position.z = -60 * v.userData.dir; }
      cups.rotation.y += dt * (windy ? 14 : 3);
      if (!anim.on) return;
      anim.t += dt;
      const h = hang[anim.i]; h.visible = true;
      if (anim.t < 0.9) h.position.set(anim.x, anim.y, 0);
      else if (!anim.done) {
        anim.vy += 9.81 * 2.2 * dt; anim.y -= anim.vy * dt;
        h.position.set(anim.x, anim.y, 0); h.rotation.z = -anim.side * Math.min(0.4, (anim.t - 0.9) * 0.4);
        if (anim.y <= 0.3 || reduced) { anim.done = true; h.position.y = 0.3; dust.visible = !reduced; anim.hit = anim.t; }
      }
      if (dust.visible) {
        const a = dGeo.attributes.position.array, age = anim.t - anim.hit;
        for (let i = 0; i < DN; i++) { a[i * 3] += dVel[i * 3] * dt; a[i * 3 + 1] = Math.max(0.1, a[i * 3 + 1] + dVel[i * 3 + 1] * dt); a[i * 3 + 2] += dVel[i * 3 + 2] * dt; dVel[i * 3 + 1] -= dt * 1.5; }
        dGeo.attributes.position.needsUpdate = true;
        dust.material.opacity = Math.max(0, 0.85 - age * 0.22);
        if (age > 4) dust.visible = false;
      }
    },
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
  const br = SCENARIOS[key] && SCENARIOS[key].bridge;
  const dm = SCENARIOS[key] && SCENARIOS[key].dam;
  const er = SCENARIOS[key] && SCENARIOS[key].erection;
  const kit = er ? (er.cant ? kitCantilever : kitErection)(scene, er, key) : tw ? kitTower(scene, tw, key) : br ? kitBridge(scene, br, key) : dm ? kitDam(scene, dm, key) : key === 'jalan' ? kitJalan(scene) : key === 'bendungan' ? kitBendungan(scene) : key === 'seawall' ? kitSeawall(scene) : kitGedung(scene);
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
