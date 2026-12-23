// Tampilan jalur Penataan Site Facility (gaya ArsitekSim): editor denah dengan seret dan lepas, gambar desain, ikon level,
// dan hasil Periksa per kriteria.
// Semua tombol memakai data-action (tanpa skrip inline, sesuai CSP). Logika hitungan ada di js/site.js.
import { FAC, FIRE_GAP, OFFICE_GAP, TOILET_GAP, DUST_GAP, MAST_CLEAR, CRITICAL_CAP, rectOf, gateLane, siteCalc, cleanSite } from './site.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => Math.round(n).toLocaleString('id-ID');
const U = 10; // satuan gambar per sel

/**
 * Denah tapak (SVG). opts.edit = editor interaktif, opts.pick = fasilitas terpilih, opts.done = gedung sudah jadi,
 * opts.facilities = tampilkan fasilitas, opts.calc = hasil siteCalc (untuk menandai masalah).
 */
export function siteSvg(spec, site, opts = {}) {
  const W = spec.cols * U, H = spec.rows * U, RD = U * 1.4;
  const calc = opts.calc || (opts.facilities ? siteCalc(spec, site) : null);
  const B = spec.building;
  const r2 = (r, cls, extra = '') => `<rect class="${cls}" x="${r.x * U}" y="${r.y * U}" width="${r.w * U}" height="${r.h * U}" ${extra}/>`;
  let s = `<rect class="sp-ground" width="${W}" height="${H}"/>`;
  // grid sel
  let grid = '';
  for (let x = 1; x < spec.cols; x++) grid += `M${x * U} 0V${H}`;
  for (let y = 1; y < spec.rows; y++) grid += `M0 ${y * U}H${W}`;
  s += `<path class="sp-grid" d="${grid}"/>`;
  // zona
  for (const z of spec.zones.banjir || []) s += r2(z, 'sp-banjir') + `<text class="sp-zt" x="${(z.x + z.w / 2) * U}" y="${(z.y + z.h - 0.35) * U}">genangan</text>`;
  for (const z of spec.zones.pindah || []) s += r2(z, 'sp-pindah') + `<text class="sp-zt" x="${(z.x + z.w / 2) * U}" y="${(z.y + 0.7) * U}">${esc(z.name.split(' ').slice(0, 2).join(' '))}</text>`;
  for (const z of spec.zones.tetangga || []) s += r2(z, 'sp-tetangga') + `<text class="sp-zt" transform="translate(${(z.x + z.w / 2) * U} ${(z.y + z.h / 2) * U}) rotate(-90)">${esc(z.name)}</text>`;
  for (const z of spec.zones.sutm || []) s += r2(z, 'sp-sutm') + `<path class="sp-sutm-l" d="M${(z.x + z.w / 2) * U} ${z.y * U}V${(z.y + z.h) * U}"/><text class="sp-zt sp-red" transform="translate(${(z.x + z.w / 2) * U + 3} ${(z.y + z.h / 2) * U}) rotate(-90)">SUTM 20 kV</text>`;
  // bangunan
  s += r2(B, opts.done ? 'sp-bld done' : 'sp-bld') + `<text class="sp-bt" x="${(B.x + B.w / 2) * U}" y="${(B.y + B.h / 2) * U + 1.5}">${esc(B.name)}${B.basement ? ' + basement' : ''}</text>`;
  // jalan, pagar, gerbang
  s += `<rect class="sp-road" y="${H}" width="${W}" height="${RD}"/><text class="sp-rt" x="${roadLabelX(spec) * U}" y="${H + RD * 0.72}">jalan umum</text>`;
  s += `<path class="sp-fence" d="M0 ${H}H${W}"/>`;
  for (const g of spec.gates) {
    const on = g.x === site.gate;
    const gx = g.x * U;
    if (on) s += `<rect class="sp-gate on" x="${gx}" y="${H - 1}" width="${U}" height="2.5"/>${r2(gateLane(spec, g.x), 'sp-lane')}<path class="sp-arrow" d="M${gx + U / 2} ${H + RD - 2}V${H - U * 1.6}m-2.5 3l2.5 -3l2.5 3"/>`;
    s += `<g class="sp-gopt ${on ? 'on' : ''} ${g.bad && on && opts.facilities && !opts.hideBad ? 'bad' : ''}" ${opts.edit ? `data-action="site-gate" data-x="${g.x}" role="button" tabindex="0" aria-label="Gerbang ${esc(g.note)}"` : ''}><rect x="${gx + 1}" y="${H + 1}" width="${U - 2}" height="${RD - 2}" rx="1.5"/><text x="${gx + U / 2}" y="${H + RD * 0.68}">${on ? '▲' : '○'}</text></g>`;
  }
  // sel yang bisa diklik untuk memindahkan fasilitas terpilih
  if (opts.edit && opts.pick) {
    for (let y = 0; y < spec.rows; y++) for (let x = 0; x < spec.cols; x++) s += `<rect class="sp-cell" data-action="site-cell" data-x="${x}" data-y="${y}" x="${x * U}" y="${y * U}" width="${U}" height="${U}"/>`;
  }
  // fasilitas
  if (opts.facilities) {
    const R = calc.R;
    const badIds = new Set();
    const f = opts.hideBad ? {} : calc.fails;
    if (f.banjir) for (const id of Object.keys(R)) if (FAC[id].dry && (spec.zones.banjir || []).some((z) => ov(R[id], z))) badIds.add(id);
    if (f.api) { badIds.add('bbm'); }
    if (f.pos) badIds.add('pos');
    if (f.cuci) badIds.add('cuci');
    if (f.debu) badIds.add('bp');
    if (f.kantor) badIds.add('kantor');
    if (f.toilet) badIds.add('toilet');
    if (f.pindah) for (const id of Object.keys(R)) if ((spec.zones.pindah || []).some((z) => ov(R[id], z))) badIds.add(id);
    if (f.galian) for (const id of Object.keys(R)) if (FAC[id].heavy && near(spec, R[id], B)) badIds.add(id);
    if (f.jangkau || f.sutm || f.ayun || f.tabrak) { badIds.add('tc'); badIds.add('tc2'); }
    if (calc.tc) for (const ctr of calc.tc.centers) {
      const [cx, cy] = ctr.map((v) => (v / spec.cell) * U);
      s += `<circle class="sp-jib ${f.sutm || f.ayun || f.jangkau || f.tabrak ? 'bad' : ''}" cx="${cx}" cy="${cy}" r="${(calc.tc.radius / spec.cell) * U}"/>`;
    }
    if (f.api && R.bbm) s += `<circle class="sp-fire" cx="${(R.bbm.x + 0.5) * U}" cy="${(R.bbm.y + 0.5) * U}" r="${(FIRE_GAP / spec.cell) * U}"/>`;
    for (const [id, r] of Object.entries(R)) {
      const F = FAC[id];
      const sel = opts.pick === id;
      const tc = !!F.crane;
      s += `<g class="sp-fac ${sel ? 'sel' : ''} ${badIds.has(id) ? 'bad' : ''}" ${opts.edit ? `data-action="site-pick" data-id="${id}" data-drag="${id}" role="button" tabindex="0" aria-label="${esc(F.name)}"` : ''}>
        ${tc ? `<rect x="${r.x * U + 1.5}" y="${r.y * U + 1.5}" width="${U - 3}" height="${U - 3}" fill="${F.color}"/><path d="M${r.x * U + 1.5} ${r.y * U + 1.5}l${U - 3} ${U - 3}M${r.x * U + U - 1.5} ${r.y * U + 1.5}l${-(U - 3)} ${U - 3}" stroke="#3D4A5C" stroke-width="1"/>`
    : `<rect x="${r.x * U + 0.6}" y="${r.y * U + 0.6}" width="${r.w * U - 1.2}" height="${r.h * U - 1.2}" rx="1.2" fill="${F.color}"/>`}
        <text x="${(r.x + r.w / 2) * U}" y="${(r.y + r.h / 2) * U + 1.6}">${esc(r.w * r.h >= 4 ? F.short : F.ico)}</text></g>`;
    }
  }
  if (opts.edit) s += '<rect id="sp-ghost" class="sp-ghost" x="0" y="0" width="0" height="0" visibility="hidden"/>';
  const label = opts.title || (opts.done ? 'Denah site facility (tata letak acuan)' : 'Kondisi awal tapak');
  return `<svg class="site-plan ${opts.edit ? 'edit' : ''}" data-cols="${spec.cols}" data-rows="${spec.rows}" viewBox="-2 -2 ${W + 4} ${H + RD + 4}" role="img" aria-label="${esc(label)}">${s}</svg>`;
}
/** Titik tengah ruas jalan terpanjang yang tidak ditempati tombol gerbang, agar label tidak menimpa gerbang. */
function roadLabelX(spec) {
  const xs = [-1, ...spec.gates.map((g) => g.x).sort((a, b) => a - b), spec.cols];
  let best = [0, 0];
  for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] - 1 > best[1] - best[0]) best = [xs[i - 1] + 1, xs[i]];
  return (best[0] + best[1]) / 2;
}
const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const near = (spec, a, b) => { const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)); const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)); return Math.hypot(dx, dy) < 1; };

/** Gambar desain: kondisi awal tapak dan denah awal yang harus diperbaiki pemain (contoh jawaban tidak ditampilkan). */
export function sitePair(t) {
  const spec = t.site;
  const def = cleanSite(spec, spec.default);
  return `<div class="design"><figure>${siteSvg(spec, { gate: def.gate, fac: {} }, { title: `Kondisi awal tapak ${t.siteGame.location}` })}<figcaption>Kondisi awal: tapak ${spec.cols * spec.cell} × ${spec.rows * spec.cell} m, genangan dan lokasi pekerjaan berikutnya</figcaption></figure>
    <figure>${siteSvg(spec, def, { facilities: true, hideBad: true, title: 'Denah awal dari tim sebelumnya' })}<figcaption>Denah awal dari tim sebelumnya: geser fasilitas sampai lolos pemeriksaan</figcaption></figure></div>`;
}

/** Ikon kartu level: denah kecil dengan gedung, gerbang, dan fasilitas. */
export function siteIcon(spec, svg, g) {
  const sx = 52 / spec.cols, sy = 30 / spec.rows, x0 = 6, y0 = g - 32;
  const B = spec.building;
  let b = `<rect class="i-l" x="${x0}" y="${y0}" width="52" height="30" rx="1" style="stroke:rgba(243,213,155,.9);stroke-width:1.1"/>`;
  b += `<rect class="i-b" x="${x0 + B.x * sx}" y="${y0 + B.y * sy}" width="${B.w * sx}" height="${B.h * sy}"/>`;
  const ref = cleanSite(spec, spec.default);
  for (const [id, p] of Object.entries(ref.fac)) { const r = rectOf(id, p); b += `<rect class="i-bs" x="${x0 + r.x * sx + 0.4}" y="${y0 + r.y * sy + 0.4}" width="${r.w * sx - 0.8}" height="${r.h * sy - 0.8}"/>`; }
  if (spec.tc) for (const tid of ['tc', 'tc2']) { if (!ref.fac[tid]) continue; const r = rectOf(tid, ref.fac[tid]); const cx = x0 + (r.x + 0.5) * sx, cy = y0 + (r.y + 0.5) * sy; b += `<circle class="i-c" cx="${cx}" cy="${cy}" r="${(spec.tc.radius / spec.cell) * sx}" style="fill:none;stroke-dasharray:2 2"/><path class="i-c" d="M${cx} ${cy} V8 M${cx - 10} 10 H${cx + 16}"/>`; }
  return svg(b);
}

const LEG = [['sp-banjir', 'genangan saat hujan'], ['sp-pindah', 'area pekerjaan berikutnya'], ['sp-tetangga', 'lahan tetangga'], ['sp-sutm', 'jalur SUTM']];

/** Editor penataan: daftar fasilitas, denah yang bisa diseret, dan ringkasan jarak angkut. */
export function siteEditor(spec, site, ui) {
  const c = siteCalc(spec, site);
  const pick = ui.pick && spec.facilities.includes(ui.pick) ? ui.pick : null;
  const placed = (id) => !!site.fac[id];
  const legend = LEG.filter(([cls]) => (cls === 'sp-banjir' ? spec.zones.banjir : cls === 'sp-pindah' ? spec.zones.pindah : cls === 'sp-tetangga' ? spec.zones.tetangga : spec.zones.sutm).length)
    .map(([cls, t]) => `<span class="sp-leg"><svg viewBox="0 0 10 10" width="14" height="14"><rect class="${cls}" width="10" height="10"/></svg>${t}</span>`).join('');
  const pal = spec.facilities.map((id) => {
    const F = FAC[id];
    return `<button class="sp-palbtn ${pick === id ? 'on' : ''} ${placed(id) ? 'placed' : ''}" data-action="site-pick" data-id="${id}" data-drag="${id}"><i style="background:${F.color}"></i><span><b>${esc(F.short)}</b> <span class="muted small">${F.crane ? `jib ${spec.tc.radius} m` : `${F.w * spec.cell} × ${F.h * spec.cell} m`}</span><br><span class="muted small">${esc(F.name)}</span></span><span class="small ${placed(id) ? 'ok' : 'muted'}">${placed(id) ? '✓' : 'belum'}</span></button>`;
  }).join('');
  const F = pick ? FAC[pick] : null;
  const tools = pick ? `<div class="sp-tools"><span class="small"><b>${esc(F.short)}</b> dipilih. Seret di denah, atau klik sel untuk menaruh sudut kiri atasnya.</span>
      ${!F.crane && F.w !== F.h && placed(pick) ? '<button class="btn ghost small-btn" data-action="site-rot">⟳ Putar</button>' : ''}
      ${placed(pick) ? '<button class="btn ghost small-btn" data-action="site-del">Lepas</button>' : ''}
      <button class="btn ghost small-btn" data-action="site-pick" data-id="">Selesai</button></div>`
    : '<div class="sp-tools small muted">Seret fasilitas di denah untuk menggesernya, atau seret dari daftar ke denah. Klik tombol bulat di jalan umum untuk memindahkan gerbang.</div>';
  const gate = spec.gates.find((g) => g.x === site.gate);
  return `${ui.msg ? `<div class="cf-warn small" role="status">${esc(ui.msg)}</div>` : ''}
    <div class="site-grid">
      <div>
        ${tools}
        <div class="sp-wrap">${siteSvg(spec, site, { edit: true, pick, facilities: true, calc: c, hideBad: !ui.checked })}</div>
        <div class="sp-legend small">${legend}<span class="sp-leg">gerbang: ${esc(gate.note)}</span></div>
      </div>
      <div class="sp-side">
        <h4>Fasilitas</h4><div class="sp-pal">${pal}</div>
        <div class="costline" style="margin-top:10px"><span>Jarak angkut material</span><span>${Math.round(c.haul).toLocaleString('id-ID')} m·rit/hari</span></div>
        ${c.tc && c.tc.center ? `<div class="costline"><span>Jangkauan jib ${c.tc.radius} m</span><span>${c.tc.multi ? `${Math.round(c.tc.cover * 100)} persen bangunan` : `${Math.round(c.tc.cover * 4)} dari 4 sudut`}</span></div>` : ''}
        ${c.tc && c.tc.mast !== null ? `<div class="costline"><span>Jarak antar tiang TC</span><span>${c.tc.mast} m (min ${c.tc.radius + MAST_CLEAR} m)</span></div>` : ''}
        <p class="small muted">Patokan: kantor maks ${OFFICE_GAP} m dari gerbang, tangki BBM min ${FIRE_GAP} m dari kantor, mess, dan area las, toilet maks ${spec.toiletGap || TOILET_GAP} m dari gedung${spec.facilities.includes('bp') ? `, batching plant min ${DUST_GAP} m dari kantor, mess, dan tetangga` : ''}${spec.facilities.includes('cuci') ? ', cuci roda menempel jalur gerbang' : ''}.</p>
        <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn ghost small-btn" data-action="site-reset">Kembalikan denah awal</button><button class="btn ghost small-btn" data-action="site-clear">Kosongkan</button></div>
      </div>
    </div>`;
}

/** Hasil Periksa: skor, nilai per kriteria, penjelasan, dan acuan (bentuk sama dengan ArsitekSim). */
export function siteResult(spec, res, extra = '') {
  const rows = res.rows.map((r) => `<div class="crit ${r.ok ? 'ok' : 'no'}">
      <div class="crit-h"><span class="ic">${r.ok ? '✓' : '✗'}</span><b>${esc(r.title)}</b>${r.critical && !r.ok ? '<span class="pill red">K3 berat</span>' : ''}<span class="spacer"></span><span class="crit-s">${fmtS(r.got)} / ${fmtS(r.w)}</span></div>
      <div class="small"><span class="muted">Hasil Anda:</span> ${esc(r.value)}</div>
      <div class="small"><span class="muted">Syarat:</span> ${esc(r.req)}</div>
      ${r.ok ? '' : `<div class="small crit-why">${esc(r.why)}</div>`}
      <div class="small muted">Acuan: ${esc(r.ref)}</div>
    </div>`).join('');
  return `<section class="card site-res ${res.passed ? 'pass' : 'fail'}" id="site-hasil">
      <div class="row" style="align-items:center;gap:14px"><div class="site-score"><b>${res.total}</b><span>dari 100</span></div>
        <div><h3 style="margin:0">${res.passed ? 'Lulus' : 'Belum lulus'} · nilai ${res.grade}</h3>
        <div class="small muted">${res.passed ? 'Tata letak memenuhi syarat. Level berikutnya terbuka.' : `Butuh skor 80 untuk lulus. Perbaiki kriteria bertanda ✗ lalu periksa lagi.`}${res.capped ? ` Ada pelanggaran K3 berat, jadi skor dibatasi ${CRITICAL_CAP}.` : ''}</div></div></div>
      ${extra}
      <div class="crit-list">${rows}</div>
    </section>`;
}
const fmtS = (v) => (Math.round(v * 10) / 10).toLocaleString('id-ID');
