// Selebrasi lulus level: kembang api di atas halaman, dipakai bersama oleh Project Sim, ArsitekSim, dan BIMSim.
//
// Digambar di canvas tanpa pustaka atau berkas gambar (lolos CSP). Posisi percikan dihitung langsung dari waktu,
// bukan ditumpuk per frame, jadi geraknya sama di layar 60 Hz maupun 120 Hz. Hilang sendiri setelah LAMA_MS, atau
// lebih cepat saat pemain mengetuk layar atau menekan Esc, Enter, atau Spasi. Pemain yang mematikan animasi di
// perangkatnya (prefers-reduced-motion) hanya melihat ucapan selamat, tanpa kembang api.

export const LAMA_MS = 5200;
const PUDAR_MS = 350;
const JEDA_TUTUP_MS = 400; // klik ganda pada tombol periksa tidak langsung menutup selebrasi
const COLORS = ['#F5C04A', '#FFE3A3', '#3DD68C', '#7DB4FF', '#FF8A1F', '#FF7FA8'];
const GRAV = 0.16, DRAG = 2.1; // satuan: sisi layar per detik kuadrat, dan per detik

/** Teks ucapan. info = { level, total, last (level terakhir jalur), path (nama jalur), trial (percobaan tantangan), proyek (proyek buatan pemain) } */
export function celebrateText({ level, total, last, path, trial, proyek }) {
  if (proyek) return { kicker: 'Selamat!', title: 'Proyek lulus', sub: `Skor ${total} dari 100` };
  if (trial) return { kicker: 'Skor cukup untuk lulus', title: `Level ${level}`, sub: `Skor ${total} dari 100` };
  if (last) return { kicker: 'Level terakhir tuntas!', title: `Lulus Level ${level}`, sub: `Skor ${total} dari 100 · ${path}` };
  return { kicker: 'Selamat!', title: `Lulus Level ${level}`, sub: `Skor ${total} dari 100` };
}

/** Jadwal roket: waktu luncur, titik ledak (0 sampai 1 dari lebar dan tinggi layar), dan percikannya. */
export function makeShow({ last = false, rnd = Math.random } = {}) {
  const n = last ? 14 : 9;
  const span = LAMA_MS / 1000 - 2.6; // roket terakhir masih sempat meledak dan padam
  return Array.from({ length: n }, (_, i) => {
    const color = COLORS[(i + Math.floor(rnd() * 2)) % COLORS.length];
    const size = 0.75 + rnd() * 0.5;
    const count = 56;
    return {
      t0: (span * i) / (n - 1), rise: 0.6 + rnd() * 0.15,
      // bergantian kiri dan kanan supaya ucapan di tengah tetap terbaca
      x: i % 2 ? 0.62 + rnd() * 0.3 : 0.08 + rnd() * 0.3, y: 0.12 + rnd() * 0.3,
      color, life: 1.3 + rnd() * 0.4,
      sparks: Array.from({ length: count }, (_, k) => {
        const a = (k / count) * Math.PI * 2 + rnd() * 0.1, v = size * (k % 3 ? 0.62 + rnd() * 0.12 : 0.3 + rnd() * 0.12);
        return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, white: k % 7 === 0 };
      }),
    };
  });
}

const sparkAt = (s, t) => { const k = (1 - Math.exp(-DRAG * t)) / DRAG; return [s.vx * k, s.vy * k + GRAV * t * t]; };

/** Gambar pertunjukan pada detik ke-t. */
function draw(x, W, H, show, t) {
  const unit = Math.min(Math.max(W, H) * 0.55, Math.min(W, H) * 0.95);
  x.clearRect(0, 0, W, H);
  x.globalCompositeOperation = 'lighter';
  x.lineCap = 'round';
  for (const r of show) {
    const u = t - r.t0;
    if (u < 0) continue;
    const bx = r.x * W, by = r.y * H;
    if (u < r.rise) { // roket naik, melambat menjelang ledakan
      const y = (p) => H + (by - H) * (1 - (1 - p) ** 2);
      const p = u / r.rise;
      x.globalAlpha = 0.9; x.strokeStyle = '#FFE3A3'; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(bx, y(Math.max(0, p - 0.09))); x.lineTo(bx, y(p)); x.stroke();
      continue;
    }
    const b = u - r.rise;
    if (b > r.life) continue;
    if (b < 0.16) { // kilat ledakan
      const R = unit * 0.16, g = x.createRadialGradient(bx, by, 0, bx, by, R);
      g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.globalAlpha = 1 - b / 0.16; x.fillStyle = g; x.fillRect(bx - R, by - R, R * 2, R * 2);
    }
    x.globalAlpha = (1 - b / r.life) ** 0.8;
    x.lineWidth = Math.max(2.2, unit * 0.0055);
    for (const white of [false, true]) {
      x.strokeStyle = white ? '#FFFFFF' : r.color;
      x.beginPath();
      for (const s of r.sparks) {
        if (s.white !== white) continue;
        const [ax, ay] = sparkAt(s, Math.max(0, b - 0.07)), [cx, cy] = sparkAt(s, b);
        x.moveTo(bx + ax * unit, by + ay * unit); x.lineTo(bx + cx * unit, by + cy * unit);
      }
      x.stroke();
    }
  }
  x.globalAlpha = 1;
}

let closeNow = null;

/** Tampilkan selebrasi. `onBurst` dipanggil pada setiap ledakan (dipakai Project Sim untuk suara). */
export function celebrate(info, { onBurst = null } = {}) {
  if (closeNow) closeNow();
  const text = celebrateText(info);
  const el = document.createElement('div');
  el.className = 'celebrate';
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const box = document.createElement('div');
  box.className = 'cel-box';
  box.setAttribute('role', 'status');
  for (const [cls, s] of [['cel-kicker', text.kicker], ['cel-title', text.title], ['cel-sub', text.sub], ['cel-hint', 'Ketuk untuk melihat hasil']]) {
    const d = document.createElement('div');
    d.className = cls; d.textContent = s; box.append(d);
  }
  el.append(canvas, box);
  document.body.append(el);

  const born = performance.now();
  let raf = 0, closing = false;
  const remove = () => {
    cancelAnimationFrame(raf); clearTimeout(timer);
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', fit);
    el.remove();
    if (closeNow === remove) closeNow = null;
  };
  const close = () => { if (closing) return; closing = true; clearTimeout(timer); el.classList.add('out'); timer = setTimeout(remove, PUDAR_MS); };
  const early = () => { if (performance.now() - born > JEDA_TUTUP_MS) close(); };
  const onKey = (e) => {
    if (closing || !['Escape', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation(); // tombol di balik selebrasi tidak ikut tertekan
    early();
  };
  let W = 0, H = 0;
  const x = canvas.getContext('2d');
  const fit = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = el.clientWidth; H = el.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  let timer = setTimeout(close, LAMA_MS - PUDAR_MS);
  closeNow = remove;
  el.addEventListener('click', early);
  window.addEventListener('keydown', onKey, true);

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  fit();
  window.addEventListener('resize', fit);
  const show = makeShow({ last: info.last && !info.trial });
  let burst = 0; // ledakan yang sudah dibunyikan
  const frame = (now) => {
    const t = Math.max(0, now - born) / 1000;
    draw(x, W, H, show, t);
    const n = show.filter((r) => t >= r.t0 + r.rise).length;
    if (n > burst) { burst = n; if (onBurst && !closing) onBurst(); }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}
