// Kartu hasil untuk dibagikan, dipakai bersama oleh Project Sim, ArsitekSim, dan BIMSim.
//
// Dua ukuran: Story (1080 x 1920, Instagram/WhatsApp) dan persegi (1080 x 1080, LinkedIn/feed). Gambar dibuat di
// peramban (canvas), tidak ada yang dikirim ke server. Isinya hanya skor, level, skenario, peran, dan lencana; nama
// atau email pemain tidak dicantumkan.
//
// info = { app, url, track, level, title, role, total, grade, passed, ms (waktu bermain atau null), badges: [{ icon, name }],
//          stats: [[label, nilai]], art }   art = SVG ikon level (string) atau emoji.

import { fmtDur } from './speed.js';

const SITE_URL = 'https://projectsim.octonaut.id';
export const APPS = {
  ps: { app: 'Project Sim', url: `${SITE_URL}/` },
  ars: { app: 'ArsitekSim', url: `${SITE_URL}/arsitek/` },
  bim: { app: 'BIMSim', url: `${SITE_URL}/bim/` },
};
const TAGS = { 'Project Sim': ['ManajemenProyek', 'Konstruksi'], ArsitekSim: ['Arsitek', 'Arsitektur'], BIMSim: ['BIM', 'Konstruksi'] };
const tagsOf = (info) => [...(TAGS[info.app] || []), 'OctonautAcademy'];
const shortUrl = (info) => info.url.replace(/^https:\/\//, '').replace(/\/$/, '');

/** Lencana yang layak tampil di kartu: tanpa "Lulus Level N" (sudah tertulis di kartu), yang paling khusus lebih dulu. */
export const cardBadges = (ids, byId) => (ids || []).filter((id) => !id.includes('lulus:')).map(byId).filter(Boolean).reverse().map((a) => ({ icon: a.icon, name: a.name }));

export function caption(info, withUrl = true) {
  const what = info.passed ? `Saya lulus Level ${info.level}` : `Saya memainkan Level ${info.level}`;
  const badges = info.badges && info.badges.length ? ` Lencana: ${info.badges.map((b) => b.name).join(', ')}.` : '';
  return `${what} "${info.title}" (${info.track}) di ${info.app} Octonaut Academy dengan skor ${info.total}/100${info.ms ? ` dalam ${fmtDur(info.ms)}` : ''}${info.role ? ` sebagai ${info.role}` : ''}.${badges} ` +
    `Bisa lampaui skor saya? Coba Level 1 gratis${withUrl ? `: ${info.url}` : '.'}`;
}
export const captionFull = (info) => `${caption(info)}\n\n${tagsOf(info).map((t) => `#${t}`).join(' ')}`;

export function shareLinks(info) {
  const u = encodeURIComponent(info.url);
  return {
    x: `https://x.com/intent/post?text=${encodeURIComponent(caption(info, false))}&url=${u}&hashtags=${tagsOf(info).join(',')}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
  };
}

/* ---------------- gambar kartu ---------------- */

export const SIZES = { story: [1080, 1920], square: [1080, 1080] };
const F = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const INK = '#F2F5FF', MUTED = '#A9B5D6', GOLD = '#F3D59B', GREEN = '#7FD6AE', BLUE = '#9CC4FF', NAVY = '#161B33';
const GRADE_COLOR = { A: GREEN, B: BLUE, C: '#F2C98A', D: '#F09A9A' };

// Warna ikon level di kartu (di halaman, warnanya datang dari css/style.css).
const ART_CSS = '.i-b{fill:#F3D59B}.i-l{fill:none;stroke:rgba(22,27,51,.5);stroke-width:1.2}.i-bs{fill:rgba(156,196,255,.5)}.i-g{stroke:rgba(255,255,255,.55);stroke-width:1.2;stroke-linecap:round}.i-c{fill:none;stroke:#F3D59B;stroke-width:1.1;stroke-linecap:round;stroke-linejoin:round}';

function loadImage(src) {
  return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
}
/** Ikon level (SVG) jadi gambar yang bisa digambar di canvas. Emoji dikembalikan apa adanya. */
async function loadArt(art) {
  if (!art || !art.startsWith('<svg')) return art || null;
  const s = art.replace(/^<svg([^>]*)>/, (m, at) => `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" color="${GOLD}"${at.replace(/\s(width|height)="[^"]*"/g, '')}><style>${ART_CSS}</style>`);
  return loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s));
}

function lines(x, text, maxW, max) {
  const out = [];
  let line = '';
  for (const w of String(text).split(' ')) {
    const t = line ? `${line} ${w}` : w;
    if (x.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  if (out.length > max) { out.length = max; out[max - 1] = `${out[max - 1].replace(/\s+\S*$/, '')}…`; }
  return out;
}
/** Judul: ukuran huruf mengecil sampai muat dalam `max` baris. */
function fitTitle(x, text, maxW, max, size, min) {
  for (let s = size; ; s -= 4) {
    x.font = `800 ${s}px ${F}`;
    const l = lines(x, text, maxW, 99);
    if (l.length <= max || s <= min) return { size: s, rows: l.length <= max ? l : lines(x, text, maxW, max) };
  }
}
function box(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }

function background(x, W, H, gx, gy) {
  const bg = x.createLinearGradient(0, 0, W * 0.5, H);
  bg.addColorStop(0, '#202A5C'); bg.addColorStop(0.55, NAVY); bg.addColorStop(1, '#12302F');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(156,196,255,.07)'; x.lineWidth = 1; x.beginPath();
  for (let i = 54; i < W; i += 54) { x.moveTo(i, 0); x.lineTo(i, H); }
  for (let i = 54; i < H; i += 54) { x.moveTo(0, i); x.lineTo(W, i); }
  x.stroke();
  const gl = x.createRadialGradient(gx, gy, 0, gx, gy, 520);
  gl.addColorStop(0, 'rgba(127,168,240,.34)'); gl.addColorStop(1, 'rgba(127,168,240,0)');
  x.fillStyle = gl; x.fillRect(0, 0, W, H);
}
function brand(x, info, mark, l, t) {
  x.textAlign = 'left';
  x.fillStyle = '#EEF1FA'; box(x, l, t, 92, 92, 24); x.fill();
  if (mark) x.drawImage(mark, l + 14, t + 15, 64, 62);
  x.fillStyle = GOLD; x.font = `700 25px ${F}`; x.fillText('OCTONAUT ACADEMY', l + 114, t + 34);
  x.fillStyle = INK; x.font = `800 46px ${F}`; x.fillText(info.app, l + 114, t + 82);
}
function drawArt(x, art, l, t, s) {
  if (!art) return;
  if (typeof art === 'string') { x.textAlign = 'center'; x.fillStyle = INK; x.font = `${Math.round(s * 0.7)}px ${F}`; x.fillText(art, l + s / 2, t + s * 0.78); } else x.drawImage(art, l, t, s, s);
}
/** Pil status. align: 'center' atau 'left'. Mengembalikan lebarnya. */
function levelPill(x, info, px, t, align) {
  const text = `${info.passed ? '✓  LULUS ' : ''}LEVEL ${info.level}`;
  x.font = `800 34px ${F}`;
  const w = x.measureText(text).width + 64, l = align === 'center' ? px - w / 2 : px;
  x.fillStyle = info.passed ? GREEN : GOLD; box(x, l, t, w, 66, 33); x.fill();
  x.fillStyle = NAVY; x.textAlign = 'left'; x.fillText(text, l + 32, t + 45);
}
function scoreRing(x, info, cx, cy, r) {
  const c = GRADE_COLOR[info.grade] || BLUE, a0 = -Math.PI / 2;
  x.lineCap = 'round'; x.lineWidth = r * 0.13;
  x.strokeStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = c; x.beginPath(); x.arc(cx, cy, r, a0, a0 + Math.PI * 2 * Math.max(0.01, Math.min(1, info.total / 100))); x.stroke();
  x.textAlign = 'center';
  x.fillStyle = INK; x.font = `800 ${Math.round(r * 0.86)}px ${F}`; x.fillText(`${info.total}`, cx, cy + r * 0.22);
  x.fillStyle = MUTED; x.font = `600 ${Math.round(r * 0.2)}px ${F}`; x.fillText('dari 100', cx, cy + r * 0.54);
}
const CHIP_H = 72, CHIP_GAP = 16;
/** Susun lencana dalam paling banyak `maxRows` baris; yang tidak muat diringkas menjadi "+N lencana". */
function badgeRows(x, info, maxW, maxRows) {
  const all = info.badges || [];
  if (!all.length) return [];
  x.font = `700 31px ${F}`;
  const chip = (text) => ({ text, w: Math.min(maxW, x.measureText(text).width + 56) });
  const pack = (n) => {
    const chips = all.slice(0, n).map((b) => chip(`${b.icon}  ${b.name}`));
    if (n < all.length) chips.push(chip(`+${all.length - n} lencana`));
    const rows = [[]];
    let w = 0;
    for (const c of chips) { if (w && w + CHIP_GAP + c.w > maxW) { rows.push([]); w = 0; } rows[rows.length - 1].push(c); w += (w ? CHIP_GAP : 0) + c.w; }
    return rows;
  };
  let n = all.length, rows = pack(n);
  while (rows.length > maxRows && n > 1) rows = pack(--n);
  return rows;
}
const rowsH = (rows) => (rows.length ? rows.length * (CHIP_H + CHIP_GAP) - CHIP_GAP : 0);
function drawBadges(x, rows, cx, t) {
  x.font = `700 31px ${F}`; x.textAlign = 'center';
  for (const r of rows) {
    let l = cx - (r.reduce((s, c) => s + c.w, 0) + CHIP_GAP * (r.length - 1)) / 2;
    for (const c of r) {
      x.fillStyle = 'rgba(243,213,155,.14)'; box(x, l, t, c.w, CHIP_H, CHIP_H / 2); x.fill();
      x.strokeStyle = 'rgba(243,213,155,.55)'; x.lineWidth = 2; x.stroke();
      x.fillStyle = GOLD; x.fillText(c.text, l + c.w / 2, t + 47);
      l += c.w + CHIP_GAP;
    }
    t += CHIP_H + CHIP_GAP;
  }
}
function statRow(x, info, l, t, w) {
  const st = (info.stats || []).slice(0, 4);
  const cw = w / st.length;
  st.forEach(([k, v], i) => {
    const cx = l + cw * (i + 0.5);
    x.textAlign = 'center';
    x.fillStyle = MUTED; x.font = `500 27px ${F}`; x.fillText(k, cx, t + 28);
    x.fillStyle = INK; x.font = `700 36px ${F}`; x.fillText(v, cx, t + 76);
    if (i) { x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(l + cw * i - 1, t + 6, 2, 72); }
  });
}
const subOf = (info) => [info.track, info.role].filter(Boolean).join(' · ');

/** Gambar kartu hasil. size = 'story' | 'square'. assets = { mark, art } (gambar yang sudah dimuat). */
export function drawCard(info, size, assets = {}) {
  const [W, H] = SIZES[size];
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.textBaseline = 'alphabetic';
  const stats = (info.stats || []).length > 0;
  if (size === 'story') {
    // Bagian atas dan bawah Story tertutup tombol Instagram, jadi isi kartu berada di antara y 220 dan 1680.
    const top = 340, bottom = 1540, cx = W / 2;
    background(x, W, H, cx, 560);
    brand(x, info, assets.mark, 80, 220);
    const T = fitTitle(x, info.title, 900, 2, 60, 44);
    const rows = badgeRows(x, info, 960, 2);
    const titleH = T.rows.length * T.size * 1.2 + 48;
    // Sisa ruang dibagi: ikon dan lingkaran skor membesar dulu, lalu jarak antar bagian.
    const parts = 4 + (stats ? 1 : 0) + (rows.length ? 1 : 0);
    const room = bottom - top - (66 + titleH + (stats ? 84 : 0) + rowsH(rows)) - 24 * (parts - 1);
    const art = Math.min(400, room * 0.46), r = Math.min(200, (room * 0.54) / 2.13);
    const gap = 24 + Math.min(40, (room - art - r * 2.13) / (parts - 1));
    let y = top + Math.max(0, (room - art - r * 2.13 - (gap - 24) * (parts - 1)) / 2);
    drawArt(x, assets.art, cx - art / 2, y, art); y += art + gap;
    levelPill(x, info, cx, y, 'center'); y += 66 + gap;
    x.fillStyle = INK; x.textAlign = 'center'; x.font = `800 ${T.size}px ${F}`;
    T.rows.forEach((l, i) => x.fillText(l, cx, y + T.size * (0.85 + i * 1.2)));
    x.fillStyle = MUTED; x.font = `500 33px ${F}`; x.fillText(lines(x, subOf(info), 940, 1)[0], cx, y + titleH - 6);
    y += titleH + gap;
    scoreRing(x, info, cx, y + r * 1.065, r); y += r * 2.13 + gap;
    if (stats) { statRow(x, info, 110, y, 860); y += 84 + gap; }
    drawBadges(x, rows, cx, y);
    x.textAlign = 'center';
    x.fillStyle = INK; x.font = `700 38px ${F}`; x.fillText('Bisa lampaui skor ini?', cx, 1616);
    x.fillStyle = GOLD; x.font = `800 42px ${F}`; x.fillText(shortUrl(info), cx, 1674);
  } else {
    background(x, W, H, 300, 430);
    brand(x, info, assets.mark, 70, 64);
    drawArt(x, assets.art, 790, 40, 220);
    const rows = badgeRows(x, info, 940, stats ? 1 : 2);
    const T = fitTitle(x, info.title, 520, 3, 52, 38);
    // Tanpa statistik atau lencana, bagian tengah turun supaya kartu tetap seimbang.
    const dy = stats && rows.length ? 0 : stats || rows.length ? 40 : 100;
    scoreRing(x, info, 250, 440 + dy, 165);
    levelPill(x, info, 490, 292 + dy, 'left');
    let y = 422 + dy;
    x.fillStyle = INK; x.textAlign = 'left'; x.font = `800 ${T.size}px ${F}`;
    for (const l of T.rows) { x.fillText(l, 490, y); y += T.size * 1.2; }
    x.fillStyle = MUTED; x.font = `500 29px ${F}`;
    for (const l of [info.track, info.role].filter(Boolean)) { x.fillText(l, 490, y); y += 40; }
    if (stats) statRow(x, info, 70, 700 + dy, 940);
    drawBadges(x, rows, W / 2, stats ? 818 : 740 + (rows.length === 1 ? 30 : 0));
    x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(70, 936, 940, 2);
    x.fillStyle = INK; x.textAlign = 'left'; x.font = `700 32px ${F}`; x.fillText('Bisa lampaui skor ini?', 70, 1008);
    x.fillStyle = GOLD; x.textAlign = 'right'; x.font = `800 34px ${F}`; x.fillText(shortUrl(info), 1010, 1008);
  }
  return c;
}

/* ---------------- kartu "Bagikan" di layar hasil ---------------- */

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
let cur = null; // { key, info, story: { url, blob }, square: { url, blob } }
let size = 'story';
let note = '';

const toBlob = (canvas) => new Promise((res) => canvas.toBlob(res, 'image/png'));

/** Kedua gambar disiapkan di awal, supaya menu berbagi HP bisa dibuka langsung saat tombol ditekan. */
async function prepare(me) {
  const [mark, art] = await Promise.all([
    loadImage('/assets/octonaut-mark.svg'), loadArt(me.info.art),
    ...[500, 700, 800].map((w) => document.fonts.load(`${w} 40px "Plus Jakarta Sans"`).catch(() => null)),
  ]);
  for (const s of Object.keys(SIZES)) {
    const c = drawCard(me.info, s, { mark, art });
    me[s] = { url: c.toDataURL('image/png'), blob: await toBlob(c) };
  }
  if (cur === me) paint();
}
function paint() {
  const img = document.getElementById('share-img');
  if (img && cur) {
    const [w, h] = SIZES[size];
    img.src = cur[size] ? cur[size].url : BLANK;
    img.width = w; img.height = h;
    img.style.aspectRatio = `${w} / ${h}`;
  }
  document.querySelectorAll('[data-action="share-size"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.size === size)));
}

/** HTML kartu berbagi. Gambarnya menyusul begitu selesai dibuat. */
export function shareCard(info) {
  const key = JSON.stringify(info);
  if (!cur || cur.key !== key) { cur = { key, info }; note = ''; prepare(cur).catch(() => setNote('Gambar kartu tidak bisa dibuat di peramban ini. Salin teks tetap bisa dipakai.')); }
  const [w, h] = SIZES[size];
  const native = typeof navigator.share === 'function';
  const sz = (k, label) => `<button class="share-sz" data-action="share-size" data-size="${k}" aria-pressed="${size === k}">${label}</button>`;
  return `<section class="card share">
    <img class="share-img" id="share-img" src="${cur[size] ? cur[size].url : BLANK}" width="${w}" height="${h}" style="aspect-ratio:${w} / ${h}" alt="Kartu hasil: ${esc(info.title)}, Level ${info.level}, skor ${info.total} dari 100">
    <div class="share-body">
      <h3>${info.passed ? `Pamerkan kelulusan Level ${info.level}` : 'Bagikan skor Anda'}</h3>
      <p class="small muted" style="margin:0 0 10px">Kartu ini berisi skor, waktu bermain, level, peran, dan lencana Anda. Nama dan email tidak dicantumkan.</p>
      <div class="share-sizes" role="group" aria-label="Ukuran gambar">${sz('story', 'Story')}${sz('square', 'Persegi')}</div>
      <div class="share-btns">
        ${native ? '<button class="sbtn main" data-action="share-native">Bagikan…</button>' : ''}
        <button class="sbtn ig" data-action="share-ig">Instagram</button>
        <button class="sbtn li" data-action="share-li">LinkedIn</button>
        <button class="sbtn fb" data-action="share-fb">Facebook</button>
        <button class="sbtn x" data-action="share-x">X</button>
        <button class="sbtn" data-action="share-dl">Unduh gambar</button>
        <button class="sbtn" data-action="share-copy">Salin teks</button>
      </div>
      <div class="small share-note" id="share-note" role="status">${esc(note)}</div>
    </div>
  </section>`;
}

function setNote(t) { note = t; const n = document.getElementById('share-note'); if (n) n.textContent = t; }
async function copyCaption() {
  try { await navigator.clipboard.writeText(captionFull(cur.info)); return true; } catch (e) { return false; }
}
const fileName = () => `${cur.info.app.toLowerCase().replace(/\s/g, '')}-level${cur.info.level}-skor-${cur.info.total}-${size}.png`;
function download() {
  const a = document.createElement('a');
  a.href = cur[size].url; a.download = fileName();
  document.body.appendChild(a); a.click(); a.remove();
}
const imageFile = () => new File([cur[size].blob], fileName(), { type: 'image/png' });
const canShareImage = () => { try { return typeof navigator.share === 'function' && !!navigator.canShare && navigator.canShare({ files: [imageFile()] }); } catch (e) { return false; } };
const nativeShare = () => navigator.share(canShareImage() ? { files: [imageFile()], text: captionFull(cur.info) } : { text: captionFull(cur.info) });

const NET = { 'share-li': ['linkedin', 'LinkedIn'], 'share-fb': ['facebook', 'Facebook'], 'share-x': ['x', 'X'] };

/** Menangani semua tombol berawalan "share-". */
export async function handleShare(a, el) {
  if (!cur) return;
  if (a === 'share-size') { size = el && el.dataset.size === 'square' ? 'square' : 'story'; paint(); return; }
  if (a === 'share-copy') { setNote((await copyCaption()) ? 'Teks dan tagar disalin.' : 'Teks tidak bisa disalin otomatis di peramban ini.'); return; }
  if (!cur[size]) { setNote('Gambar masih disiapkan. Coba lagi sebentar.'); return; }
  const phone = matchMedia('(pointer: coarse)').matches && canShareImage();
  try {
    if (a === 'share-dl') { download(); setNote('Gambar kartu diunduh.'); }
    else if (a === 'share-native') { await nativeShare(); setNote('Terima kasih sudah berbagi.'); }
    else if (a === 'share-ig') {
      if (phone) { setNote('Pilih Instagram, lalu Story atau Feed, di menu berbagi.'); await nativeShare(); }
      else { download(); const ok = await copyCaption(); setNote(`Gambar diunduh${ok ? ' dan teks disalin' : ''}. Unggah gambarnya lewat aplikasi Instagram.`); }
    } else if (NET[a]) {
      const [k, name] = NET[a];
      if (phone) { setNote(`Pilih ${name} di menu berbagi.`); await nativeShare(); return; }
      download();
      const ok = k !== 'x' && await copyCaption();
      window.open(shareLinks(cur.info)[k], '_blank', 'noopener,noreferrer,width=640,height=680');
      setNote(`Gambar diunduh${ok ? ' dan teks disalin' : ''}. ${ok ? 'Tempel teksnya, lalu tambahkan' : 'Tambahkan'} gambarnya di postingan ${name}.`);
    }
  } catch (err) {
    if (err && err.name === 'AbortError') setNote('');
    else setNote('Menu berbagi tidak bisa dibuka. Coba Unduh gambar, lalu unggah manual.');
  }
}
