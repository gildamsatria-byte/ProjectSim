// Tampilan jalur Penataan Site Facility: editor denah Tata Letak Site, gambar desain, ikon level, dan laporan debriefing.
// Semua tombol memakai data-action (tanpa skrip inline, sesuai CSP). Logika hitungan ada di js/site.js.
import { FAC, CHECKS, FIRE_GAP, OFFICE_GAP, TOILET_GAP, rectOf, gateLane, siteCalc, cleanSite } from './site.js';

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
  for (const z of spec.zones.sutm || []) s += r2(z, 'sp-sutm') + `<path class="sp-sutm-l" d="M${(z.x + z.w / 2) * U} 0V${H}"/><text class="sp-zt sp-red" transform="translate(${(z.x + z.w / 2) * U + 3} ${H / 2}) rotate(-90)">SUTM 20 kV</text>`;
  // bangunan
  s += r2(B, opts.done ? 'sp-bld done' : 'sp-bld') + `<text class="sp-bt" x="${(B.x + B.w / 2) * U}" y="${(B.y + B.h / 2) * U + 1.5}">${esc(B.name)}${B.basement ? ' + basement' : ''}</text>`;
  // jalan, pagar, gerbang
  s += `<rect class="sp-road" y="${H}" width="${W}" height="${RD}"/><text class="sp-rt" x="2" y="${H + RD * 0.72}" style="text-anchor:start">jalan umum</text>`;
  s += `<path class="sp-fence" d="M0 ${H}H${W}"/>`;
  for (const g of spec.gates) {
    const on = g.x === site.gate;
    const gx = g.x * U;
    if (on) s += `<rect class="sp-gate on" x="${gx}" y="${H - 1}" width="${U}" height="2.5"/>${r2(gateLane(spec, g.x), 'sp-lane')}<path class="sp-arrow" d="M${gx + U / 2} ${H + RD - 2}V${H - U * 1.6}m-2.5 3l2.5 -3l2.5 3"/>`;
    s += `<g class="sp-gopt ${on ? 'on' : ''} ${g.bad ? 'bad' : ''}" ${opts.edit ? `data-action="site-gate" data-x="${g.x}" role="button" tabindex="0" aria-label="Gerbang ${esc(g.note)}"` : ''}><rect x="${gx + 1}" y="${H + 1}" width="${U - 2}" height="${RD - 2}" rx="1.5"/><text x="${gx + U / 2}" y="${H + RD * 0.68}">${on ? '▲' : '○'}</text></g>`;
  }
  // sel yang bisa diklik untuk memindahkan fasilitas terpilih
  if (opts.edit && opts.pick) {
    for (let y = 0; y < spec.rows; y++) for (let x = 0; x < spec.cols; x++) s += `<rect class="sp-cell" data-action="site-cell" data-x="${x}" data-y="${y}" x="${x * U}" y="${y * U}" width="${U}" height="${U}"/>`;
  }
  // fasilitas
  if (opts.facilities) {
    const R = calc.R;
    const badIds = new Set();
    const f = calc.fails;
    if (f.banjir) for (const id of Object.keys(R)) if (FAC[id].dry && (spec.zones.banjir || []).some((z) => ov(R[id], z))) badIds.add(id);
    if (f.api) { badIds.add('bbm'); }
    if (f.pos) badIds.add('pos');
    if (f.kantor) badIds.add('kantor');
    if (f.toilet) badIds.add('toilet');
    if (f.pindah) for (const id of Object.keys(R)) if ((spec.zones.pindah || []).some((z) => ov(R[id], z))) badIds.add(id);
    if (f.galian) for (const id of Object.keys(R)) if (FAC[id].heavy && near(spec, R[id], B)) badIds.add(id);
    if (f.jangkau || f.sutm || f.ayun) badIds.add('tc');
    if (calc.tc && calc.tc.center) {
      const [cx, cy] = calc.tc.center.map((v) => (v / spec.cell) * U);
      s += `<circle class="sp-jib ${f.sutm || f.ayun || f.jangkau ? 'bad' : ''}" cx="${cx}" cy="${cy}" r="${(calc.tc.radius / spec.cell) * U}"/>`;
    }
    if (f.api && R.bbm) s += `<circle class="sp-fire" cx="${(R.bbm.x + 0.5) * U}" cy="${(R.bbm.y + 0.5) * U}" r="${(FIRE_GAP / spec.cell) * U}"/>`;
    for (const [id, r] of Object.entries(R)) {
      const F = FAC[id];
      const sel = opts.pick === id;
      const tc = id === 'tc';
      s += `<g class="sp-fac ${sel ? 'sel' : ''} ${badIds.has(id) ? 'bad' : ''}" ${opts.edit ? `data-action="site-pick" data-id="${id}" role="button" tabindex="0" aria-label="${esc(F.name)}"` : ''}>
        ${tc ? `<rect x="${r.x * U + 1.5}" y="${r.y * U + 1.5}" width="${U - 3}" height="${U - 3}" fill="${F.color}"/><path d="M${r.x * U + 1.5} ${r.y * U + 1.5}l${U - 3} ${U - 3}M${r.x * U + U - 1.5} ${r.y * U + 1.5}l${-(U - 3)} ${U - 3}" stroke="#3D4A5C" stroke-width="1"/>`
    : `<rect x="${r.x * U + 0.6}" y="${r.y * U + 0.6}" width="${r.w * U - 1.2}" height="${r.h * U - 1.2}" rx="1.2" fill="${F.color}"/>`}
        <text x="${(r.x + r.w / 2) * U}" y="${(r.y + r.h / 2) * U + 1.6}">${esc(r.w * r.h >= 4 ? F.short : F.ico)}</text></g>`;
    }
  }
  const label = opts.title || (opts.done ? 'Denah site facility (tata letak acuan)' : 'Kondisi awal tapak');
  return `<svg class="site-plan ${opts.edit ? 'edit' : ''}" viewBox="-2 -2 ${W + 4} ${H + RD + 4}" role="img" aria-label="${esc(label)}">${s}</svg>`;
}
const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const near = (spec, a, b) => { const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)); const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)); return Math.hypot(dx, dy) < 1; };

/** Gambar desain kondisi awal (tapak kosong dan zonanya) dan rencana akhir (gedung jadi, tata letak acuan). */
export function sitePair(t) {
  const spec = t.site;
  const ref = cleanSite(spec, spec.ref);
  return `<div class="design"><figure>${siteSvg(spec, { gate: ref.gate, fac: {} }, { title: `Kondisi awal tapak ${t.siteGame.location}` })}<figcaption>Kondisi awal: tapak ${spec.cols * spec.cell} × ${spec.rows * spec.cell} m, zona genangan, pekerjaan berikutnya${spec.zones.sutm.length ? ', SUTM' : ''}${spec.zones.tetangga.length ? ', tetangga' : ''}</figcaption></figure>
    <figure>${siteSvg(spec, ref, { done: true, facilities: true })}<figcaption>Contoh denah site facility yang baik (salah satu kemungkinan)</figcaption></figure></div>`;
}

/** Ikon kartu level: denah kecil dengan gedung, gerbang, dan fasilitas. */
export function siteIcon(spec, svg, g) {
  const sx = 52 / spec.cols, sy = 30 / spec.rows, x0 = 6, y0 = g - 32;
  const B = spec.building;
  let b = `<rect class="i-l" x="${x0}" y="${y0}" width="52" height="30" rx="1" style="stroke:rgba(243,213,155,.9);stroke-width:1.1"/>`;
  b += `<rect class="i-b" x="${x0 + B.x * sx}" y="${y0 + B.y * sy}" width="${B.w * sx}" height="${B.h * sy}"/>`;
  const ref = cleanSite(spec, spec.ref);
  for (const [id, p] of Object.entries(ref.fac)) { const r = rectOf(id, p); b += `<rect class="i-bs" x="${x0 + r.x * sx + 0.4}" y="${y0 + r.y * sy + 0.4}" width="${r.w * sx - 0.8}" height="${r.h * sy - 0.8}"/>`; }
  if (spec.tc) { const r = rectOf('tc', ref.fac.tc); const cx = x0 + (r.x + 0.5) * sx, cy = y0 + (r.y + 0.5) * sy; b += `<circle class="i-c" cx="${cx}" cy="${cy}" r="${(spec.tc.radius / spec.cell) * sx}" style="fill:none;stroke-dasharray:2 2"/><path class="i-c" d="M${cx} ${cy} V8 M${cx - 10} 10 H${cx + 16}"/>`; }
  return svg(b);
}

const LEG = [['sp-banjir', 'genangan saat hujan'], ['sp-pindah', 'area pekerjaan berikutnya'], ['sp-tetangga', 'lahan tetangga'], ['sp-sutm', 'jalur SUTM']];

/** Tab Tata Letak Site: editor denah, daftar fasilitas, pemeriksaan, jarak angkut, dan biaya. */
export function siteTab(spec, plan, sum, dis, ui) {
  const site = cleanSite(spec, plan.site);
  const c = sum.site;
  const pick = ui.pick && spec.facilities.includes(ui.pick) ? ui.pick : null;
  const placed = (id) => !!site.fac[id];
  const legend = LEG.filter(([cls]) => (cls === 'sp-banjir' ? spec.zones.banjir : cls === 'sp-pindah' ? spec.zones.pindah : cls === 'sp-tetangga' ? spec.zones.tetangga : spec.zones.sutm).length)
    .map(([cls, t]) => `<span class="sp-leg"><svg viewBox="0 0 10 10" width="14" height="14"><rect class="${cls}" width="10" height="10"/></svg>${t}</span>`).join('');
  const pal = spec.facilities.map((id) => {
    const F = FAC[id];
    return `<button class="sp-palbtn ${pick === id ? 'on' : ''} ${placed(id) ? 'placed' : ''}" data-action="site-pick" data-id="${id}" ${dis}><i style="background:${F.color}"></i><span><b>${esc(F.short)}</b> <span class="muted small">${id === 'tc' ? `jib ${spec.tc.radius} m` : `${F.w * spec.cell} × ${F.h * spec.cell} m`}</span></span><span class="small ${placed(id) ? 'ok' : 'muted'}">${placed(id) ? '✓' : 'belum'}</span></button>`;
  }).join('');
  const F = pick ? FAC[pick] : null;
  const tools = pick ? `<div class="sp-tools"><span class="small"><b>${esc(F.name)}</b>. Klik sel di denah untuk menaruh sudut kiri atasnya.</span>
      ${pick !== 'tc' && F.w !== F.h && placed(pick) ? `<button class="btn ghost small-btn" data-action="site-rot" ${dis}>⟳ Putar</button>` : ''}
      ${placed(pick) ? `<button class="btn ghost small-btn" data-action="site-del" ${dis}>Lepas</button>` : ''}
      <button class="btn ghost small-btn" data-action="site-pick" data-id="">Selesai</button></div>`
    : '<div class="sp-tools small muted">Pilih fasilitas di daftar atau klik fasilitas di denah untuk memindahkannya. Klik tombol di jalan umum untuk memilih gerbang.</div>';
  const gate = spec.gates.find((g) => g.x === site.gate);
  const legs = c.legs.map((l) => `<div class="costline"><span>${esc(l.from === 'gate' ? 'Gerbang' : FAC[l.from].short)} → ${esc(l.to === 'gedung' ? 'gedung' : FAC[l.to].short)} <span class="muted small">× ${l.w} rit</span></span><span>${l.d} m</span></div>`).join('');
  return `<p class="muted small">Tata ${spec.facilities.length} fasilitas sementara di tapak ${spec.cols * spec.cell} × ${spec.rows * spec.cell} m (satu kotak ${spec.cell} × ${spec.cell} m). Hitungan di kanan berubah setiap kali Anda memindahkan fasilitas. Patokan: kantor maks ${OFFICE_GAP} m dari gerbang, tangki BBM min ${FIRE_GAP} m dari kantor, mess, dan area las, toilet maks ${TOILET_GAP} m dari gedung.</p>
    ${ui.msg ? `<div class="cf-warn small" role="status">${esc(ui.msg)}</div>` : ''}
    ${tools}
    <div class="sp-wrap">${siteSvg(spec, site, { edit: !dis, pick, facilities: true, calc: c })}</div>
    <div class="sp-legend small">${legend}<span class="sp-leg">gerbang: ${esc(gate.note)}</span><span class="spacer"></span><button class="btn ghost small-btn" data-action="site-reset" ${dis}>Kembalikan denah NPC</button><button class="btn ghost small-btn" data-action="site-clear" ${dis}>Kosongkan denah</button></div>
    <div class="lift-grid">
      <div class="lift-calc">
        <h4>Fasilitas</h4><div class="sp-pal">${pal}</div>
        ${c.tc && c.tc.center ? `<h4>Tower crane</h4><div class="costline"><span>Sudut gedung terjangkau</span><span>${Math.round(c.tc.cover * 4)} dari 4</span></div><div class="costline"><span>Stockyard besi</span><span>${c.tc.besi ? 'terjangkau' : 'di luar jib'}</span></div>${c.tc.sutmGap !== null ? `<div class="costline"><span>Ujung jib ke SUTM</span><span>${c.tc.sutmGap} m</span></div>` : ''}` : ''}
        <h4>Jarak angkut material per hari</h4>${legs}
        <div class="costline total"><span>Total</span><span>${fmt(c.haul)} m·rit (acuan ${fmt(spec.haulRef)})</span></div>
        <div class="small muted">${c.durF > 1 ? `Material bolak-balik jauh: pekerjaan struktur ${Math.round((c.durF - 1) * 100)}% lebih lama.` : 'Jarak angkut wajar, pekerjaan struktur tidak melambat.'}</div>
        <h4>Biaya</h4>
        <div class="costline"><span>Fasilitas${c.tc && c.R.tc ? ' dan sewa tower crane' : ''}</span><span>Rp${fmt(c.facCost)} jt</span></div>
        <div class="costline"><span>Ongkos angkut material</span><span>Rp${fmt(c.haulCost)} jt</span></div>
        <div class="costline total"><span>Masuk paket mobilisasi</span><span>Rp${fmt(c.cost)} jt</span></div>
      </div>
      <div class="lift-calc">
        <h4>Pemeriksaan</h4>
        ${c.checks.map((x) => `<div class="check"><span class="ic ${x.ok ? 'ok' : 'no'}">${x.ok ? '✓' : '!'}</span><span><b>${esc(CHECKS[x.key])}</b>${x.ok ? '' : `<br><span class="small">${esc(x.text)}</span>`}</span></div>`).join('')}
      </div>
    </div>`;
}

/** Debriefing: tata letak awal, masalah, dan perbaikan di lapangan. */
export function siteReport(spec, g, sc) {
  const c = siteCalc(spec, cleanSite(spec, g.plan.site));
  const lg = g.siteLog || {};
  const bad = c.checks.filter((x) => !x.ok);
  const fixed = bad.filter((x) => !g.site.fails[x.key]);
  const ev = sc.collapse ? g.log.find((l) => /_(kebakaran|longsor|setrum)$/.test(l.eventId)) : null;
  return `<section class="card ${sc.collapse ? 'investigasi' : ''}"><h3>${sc.collapse ? 'Laporan investigasi: kecelakaan akibat tata letak' : 'Tata letak site'}</h3>
    ${ev ? `<p>Minggu ${ev.week}: ${esc(ev.title)}. Skor K3 dan tata letak menjadi 0, dan skor level dibatasi 60.</p>` : ''}
    <div class="sp-wrap small-plan">${siteSvg(spec, cleanSite(spec, g.plan.site), { facilities: true, calc: c, title: 'Denah site facility Anda' })}</div>
    <div class="costline"><span>Jarak angkut material</span><span>${fmt(c.haul)} m·rit per hari (acuan ${fmt(spec.haulRef)})</span></div>
    ${bad.length ? `<b>Masalah di denah awal</b><ul class="small">${bad.map((x) => `<li>${esc(x.text)}${fixed.includes(x) ? ' <span class="pill green">dibereskan di lapangan</span>' : ''}</li>`).join('')}</ul>` : '<p class="small">Denah awal bersih: semua pemeriksaan tata letak terpenuhi.</p>'}
    ${lg.moved ? `<p class="small muted">${lg.moved} kali fasilitas dibongkar dan dipindah di tengah proyek.</p>` : ''}
    ${bad.length ? '<p class="small muted">Tips: letakkan pos dan kantor di gerbang, gudang dan besi di antara gerbang dan gedung, BBM jauh dari api dan orang, dan baca kontur serta urutan pekerjaan sebelum memasang fasilitas.</p>' : ''}
  </section>`;
}
