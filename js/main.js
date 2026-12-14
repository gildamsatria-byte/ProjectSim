// Antarmuka Project Sim. Semua tombol memakai data-action (tanpa onclick inline, sesuai CSP).
import { SCENARIO, SCENARIOS, ROLES, MODES, MATERIALS, RISKS, MAX_RISKS, DEFAULT_PLAN, MATERI, LEAN, CONSTRAINT_TYPES, BIM_LEVELS, CLASHES, PATHS, pathOf } from './data.js';
import { useScenario } from './scenario.js';
import { scoreCanvas, shareLinks, captionFull, canvasBlob } from './share.js';
import { eventById } from './events.js';
import {
  planSummary, newGame, advanceWeek, decide, optionStatus, indicators, score, fmt, effectivePlan, pvAt,
  COMPONENT_MATERI, COMPONENT_LABEL, lookahead, makeReady, workable, openConstraints, ppc, lookWeeks, mrCapacity, clashList, buildSchedule,
} from './engine.js';
import { play, soundOn, setSound } from './sfx.js';

const KEY = 'projectsim_v1';
const BEST = 'projectsim_best_v1';
const app = document.getElementById('app');
const top = document.getElementById('topinfo');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clone = (o) => JSON.parse(JSON.stringify(o));
const pct = (v) => `${Math.round(v * 100)}%`;
const num2 = (v) => v.toFixed(2).replace('.', ',');

let S = load() || { screen: 'home', role: null, plan: null, tab: 'jadwal', game: null, fb: null };
S.menu = null;
S.scn = (S.game && S.game.scn) || S.scn || 'gedung';
useScenario(S.scn);
if (!S.plan || !Object.keys(S.plan.modes || {}).every((k) => k in DEFAULT_PLAN.modes)) S.plan = clone(DEFAULT_PLAN);
const bestKey = (scn, role) => (scn === 'gedung' ? role : `${scn}:${role}`);

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.screen ? s : null; } catch (e) { return null; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* penyimpanan penuh atau diblokir */ }
}
function best() {
  try { return JSON.parse(localStorage.getItem(BEST)) || {}; } catch (e) { return {}; }
}

function render() {
  save();
  renderTop();
  if (S.screen === 'plan') app.innerHTML = viewPlan();
  else if (S.screen === 'play' && S.game) app.innerHTML = S.game.finished ? viewDebrief() : viewPlay();
  else app.innerHTML = viewHome();
  app.classList.toggle('wide', S.screen === 'play' && !!S.game && !S.game.finished);
  const slot = document.getElementById('v3d-slot');
  if (slot && S.game) import('./view3d.js').then((m) => m.attach(slot, S.game)).catch((e) => { slot.innerHTML = '<p class="muted small">Model 3D tidak dapat ditampilkan di perangkat ini.</p>'; console.warn(e); });
}

const soundBtn = () => `<button class="linkbtn" data-action="sound" aria-pressed="${soundOn()}" title="Efek suara">${soundOn() ? 'Suara: nyala' : 'Suara: mati'}</button>`;

function renderTop() {
  if (S.screen === 'home') { top.innerHTML = soundBtn(); return; }
  const g = S.game;
  const parts = [`<span class="ti-meta">${esc(SCENARIO.short)}</span>`, `<span class="ti-meta">Peran: <b>${esc(ROLES[S.role].name)}</b></span>`];
  if (S.screen === 'play' && g) parts.push(`<span>Minggu <b>${g.week}</b> dari batas <b>${g.deadline}</b></span>`);
  if (S.screen === 'play' && g && !g.finished && !S.menu) {
    const nx = g.week + 1;
    parts.unshift(g.currentEvent
      ? `<button class="btn toprun wait" data-action="top-wait" title="Ada kejadian minggu ini. Pilih tindakan dulu.">Pilih tindakan dulu ↓</button>`
      : `<button class="btn toprun" data-action="top-run" title="${g.overtime ? 'Lembur aktif' : 'Tanpa lembur'}">▶ Jalankan minggu ${nx}${g.overtime ? ' · lembur' : ''}</button>`);
  }
  if (S.screen === 'play' && g && !g.finished) parts.push('<button class="linkbtn" data-action="gm-restart" title="Ulangi permainan dari awal">↻ Ulangi</button>', '<button class="linkbtn" data-action="gm-quit" title="Hentikan permainan">■ Hentikan</button>');
  parts.push(soundBtn());
  parts.push('<button class="linkbtn" data-action="home">Menu</button>');
  top.innerHTML = parts.join('');
}

/* ---------------- beranda ---------------- */

function viewHome() {
  const b = best();
  const saved = S.game && !S.game.finished;
  const roleCard = (r) => `<button class="role" data-action="role" data-role="${r.id}">
      <img class="ava" src="assets/role-${r.id}.svg" alt="" loading="lazy">
      <span class="rname">${esc(r.name)}</span>
      <span class="muted small">${esc(r.desc)}</span>
      <span class="row small">Merencanakan: ${r.plans.map((p) => `<span class="pill">${esc(p)}</span>`).join(' ')}</span>
      ${b[bestKey(S.scn, r.id)] ? `<span class="small">Skor terbaik: <b>${b[bestKey(S.scn, r.id)].total}</b> (${b[bestKey(S.scn, r.id)].grade})</span>` : ''}
    </button>`;
  const tile = (k, lv) => { const sc = SCENARIOS[k].scenario; return `<button class="tile ${k} ${S.scn === k ? 'on' : ''}" data-action="scn" data-scn="${k}" aria-pressed="${S.scn === k}" aria-label="Pilih skenario ${esc(sc.title)}">
      <span class="tile-badge">${S.scn === k ? `✓ Level ${lv}` : `Level ${lv}`}</span>
      <span class="tile-in"><span class="tile-t">${esc(sc.short)}</span><span class="tile-s">Rp${fmt(sc.contract / 1000)} miliar · ${sc.deadline} minggu</span></span></button>`; };
  const pathCard = (p) => `<section class="path ${S.scn && p.scns.includes(S.scn) ? 'on' : ''}">
      <div class="path-h"><span class="path-k">Jalur</span><h3>${esc(p.name)}</h3><p class="muted small">${esc(p.desc)}</p></div>
      <div class="path-levels">${p.scns.map((k, i) => tile(k, i + 1)).join('')}
        <div class="tile-soon"><span class="tile-badge gray">Level ${p.scns.length + 1}</span><span>${esc(p.next)}</span><span class="muted small">Segera hadir</span></div></div>
    </section>`;
  const cur = pathOf(S.scn);
  return `<div class="stack">
    <div class="home-top">
      <section class="banner" role="img" aria-label="Ilustrasi kartun lokasi proyek konstruksi">
        <div class="banner-in">
          <div class="kicker">OCTONAUT ACADEMY · JALUR PROJECT MANAGEMENT</div>
          <h1>Project Sim</h1>
          <p>Pilih proyek dan peran, susun rencana, lalu hadapi masalah lapangan minggu demi minggu. Setiap keputusan memengaruhi biaya, waktu, mutu, K3, dan kepuasan owner.</p>
        </div>
      </section>
    </div>
    <h2 class="paths-title">Pilih jalur dan level</h2>
    <div class="paths">${PATHS.map(pathCard).join('')}</div>
    ${saved ? `<div class="card row"><div><b>Permainan tersimpan</b><div class="muted small">${esc(SCENARIOS[S.game.scn || 'gedung'].scenario.short)} · ${esc(ROLES[S.game.role].name)}, minggu ${S.game.week}</div></div><span class="spacer"></span><button class="btn" data-action="resume">Lanjutkan</button></div>` : ''}
    <section class="card">
      <span class="pill">Jalur ${esc(cur.path.name)} · Level ${cur.level} · ${esc(SCENARIO.location)}</span>
      <h2 style="margin:8px 0 4px">${esc(SCENARIO.title)}</h2>
      <p class="muted" style="margin:0 0 12px">${esc(SCENARIO.tagline)}</p>
      <div class="brief">${SCENARIO.brief.map((x) => `<div>${esc(x)}</div>`).join('')}</div>
      ${designPair(SCENARIO.key)}
    </section>
    <h2 style="margin:6px 0 0">Pilih peran Anda</h2>
    <div class="grid3">
      ${Object.values(ROLES).map(roleCard).join('')}
    </div>
    <div class="grid3">
      <button class="role" disabled><span class="rname">Engineering Manager</span><span class="muted small">Metode kerja, shop drawing, RFI, value engineering.</span><span class="pill gray">Segera hadir</span></button>
      <button class="role" disabled><span class="rname">Supervisor</span><span class="muted small">Pengawasan mandor, mutu, dan K3 harian.</span><span class="pill gray">Segera hadir</span></button>
      <button class="role" disabled><span class="rname">Quantity Surveyor</span><span class="muted small">Volume, biaya, termin, dan klaim.</span><span class="pill gray">Segera hadir</span></button>
    </div>
  </div>`;
}

/* ---------------- perencanaan ---------------- */

const TABS = { jadwal: 'Jadwal', material: 'Material', risiko: 'Risk register', kontingensi: 'Kontingensi', bim: 'BIM' };

/** Gambar desain skematik: kondisi awal dan rencana hasil akhir. Klik untuk membuka ukuran penuh. */
function designPair(key) {
  const fig = (k, cap) => `<figure><a href="assets/design-${key}-${k}.svg" target="_blank" rel="noopener" title="Buka ukuran penuh"><img src="assets/design-${key}-${k}.svg" alt="${cap}: ${esc(SCENARIO.title)}" loading="lazy"></a><figcaption>${cap}</figcaption></figure>`;
  return `<div class="design">${fig('awal', 'Kondisi awal')}${fig('akhir', 'Rencana hasil akhir')}</div>`;
}

function viewPlan() {
  const role = ROLES[S.role];
  const plan = effectivePlan(S.role, S.plan);
  const sum = planSummary(plan);
  const can = (m) => role.plans.includes(m) || m === 'risiko';
  const lockNote = (m) => (can(m) ? '' : `<div class="locked">Modul ini diatur oleh Project Manager (NPC) dengan nilai bawaan. Peran Anda tidak mengubahnya.</div>`);
  const dis = (m) => (can(m) ? '' : 'disabled');
  let body = '';
  if (S.tab === 'jadwal') {
    body = `${lockNote('jadwal')}
      <p class="muted small">Atur jumlah regu tiap paket pekerjaan. Regu tambahan mempercepat 25 persen tetapi biaya naik 8 persen. Batang merah = jalur kritis.</p>
      <table><thead><tr><th>Paket pekerjaan</th><th>Mode</th><th class="num">Durasi</th><th class="num">Biaya (Rp jt)</th><th class="num">Float</th></tr></thead><tbody>
      ${sum.sched.map((a) => `<tr><td>${esc(a.name)}</td><td><select data-action="mode" data-id="${a.id}" ${dis('jadwal')}>${Object.entries(MODES).map(([k, m]) => `<option value="${k}" ${plan.modes[a.id] === k ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></td><td class="num">${a.dur} mgg</td><td class="num">${fmt(a.cost)}</td><td class="num">${a.float}</td></tr>`).join('')}
      </tbody></table>
      <div class="chart" style="margin-top:14px">${gantt(sum.sched, null, SCENARIO.deadline)}</div>`;
  } else if (S.tab === 'material') {
    body = `${lockNote('material')}
      <p class="muted small">Stok pengaman menahan pekerjaan tetap jalan saat pasokan terganggu, tetapi menambah biaya simpan dan modal yang tertahan.</p>
      <table><thead><tr><th>Material</th><th>Stok pengaman</th></tr></thead><tbody>
      ${MATERIALS.map((m) => `<tr><td>${esc(m.name)}<div class="muted small">Dipakai: ${m.usedBy.join(', ')}</div></td><td><div class="levels">${Object.entries(m.levels).map(([k, l]) => `<label class="${plan.buffers[m.id] === k ? 'on' : ''}"><input type="radio" name="buf-${m.id}" data-action="buffer" data-id="${m.id}" value="${k}" ${plan.buffers[m.id] === k ? 'checked' : ''} ${dis('material')}>${k} · Rp${l.cost} jt · ${l.cover} mgg</label>`).join('')}</div></td></tr>`).join('')}
      </tbody></table>`;
  } else if (S.tab === 'risiko') {
    body = `<p class="muted small">Pilih maksimal ${MAX_RISKS} risiko yang paling mungkin terjadi di proyek ini. Risiko yang direncanakan membuka opsi tindakan yang lebih murah saat kejadian muncul.</p>
      ${RISKS.map((r) => { const on = plan.risks.includes(r.id); const full = !on && plan.risks.length >= MAX_RISKS; return `<label class="risk ${on ? 'on' : ''}"><input type="checkbox" data-action="risk" data-id="${r.id}" ${on ? 'checked' : ''} ${full ? 'disabled' : ''}><span><b>${esc(r.name)}</b><br><span class="muted small">Respons: ${esc(r.response)}</span></span></label>`; }).join('')}
      <p class="small muted">${plan.risks.length} dari ${MAX_RISKS} dipilih.</p>`;
  } else if (S.tab === 'bim') {
    const lv = plan.bim || 'tanpa';
    const direct = buildSchedule({ ...plan, bim: 'tanpa' }).reduce((t, x) => t + x.cost, 0);
    body = `${lockNote('bim')}
      <p class="muted small">BIM (Building Information Modeling) menyatukan model struktur, arsitektur, MEP, dan utilitas. Clash desain yang tidak terdeteksi baru ketahuan di lapangan, lalu harus dibongkar-pasang (rework).</p>
      ${Object.entries(BIM_LEVELS).map(([k, l]) => `<label class="risk ${lv === k ? 'on' : ''}"><input type="radio" name="bim" data-action="bim" value="${k}" ${lv === k ? 'checked' : ''} ${dis('bim')}><span><b>${esc(l.label)}</b> <span class="small">· Rp${fmt(Math.round(direct * l.costPct / 100))} jt</span><br><span class="muted small">${esc(l.desc)}</span></span></label>`).join('')}
      <div class="bim-box">${lv === 'tanpa'
        ? `<b>Clash desain: belum diketahui</b><div class="small muted">Tanpa koordinasi model, clash baru ketahuan saat pekerjaan berjalan.</div>`
        : `<b>Hasil clash detection: ${CLASHES.length} clash ditemukan</b>${CLASHES.map((c) => `<div class="small">⚠ ${esc(c.name)} <span class="muted">(${esc((SCENARIO && ACT_NAME()[c.act]) || c.act)})</span></div>`).join('')}<div class="small muted" style="margin-top:4px">Clash ini masuk look-ahead sebagai hambatan yang bisa dibereskan di model sebelum pekerjaannya dimulai.</div>`}</div>`;
  } else {
    body = `${lockNote('kontingensi')}
      <p class="muted small">Kontingensi adalah cadangan biaya untuk risiko yang terjadi. Terlalu kecil membuat proyek rugi saat ada masalah, terlalu besar membuat penawaran tidak kompetitif.</p>
      <div class="row"><input type="range" min="0" max="10" step="1" value="${plan.contingencyPct}" data-action="cont" ${dis('kontingensi')} aria-label="Persentase kontingensi"><b>${plan.contingencyPct}%</b> <span class="muted">= Rp${fmt(sum.contingency)} jt</span></div>`;
  }
  const used = sum.total / SCENARIO.contract;
  const mods = Object.keys(TABS).filter(can);
  const seen = S.visited || [];
  const banner = `<section class="plan-remind" role="note">
      <div class="pr-ic" aria-hidden="true">!</div>
      <div><b>Buat planning dulu sebelum mulai</b>: waktu (jadwal), material, dan sumber daya (regu kerja, risiko, kontingensi).
      <div class="small">Buka setiap modul di bawah, sesuaikan, lalu cek nilai kesiapan di kanan sebelum menekan Mulai proyek.</div>
      <div class="pr-steps">${mods.map((k) => `<button class="pr-step ${seen.includes(k) ? 'ok' : ''}" data-action="tab" data-tab="${k}">${seen.includes(k) ? '✓' : '○'} ${TABS[k]}</button>`).join('')}</div></div>
    </section>`;
  let modal = '';
  if (S.confirm) {
    const unseen = mods.filter((k) => !seen.includes(k));
    const issues = [...unseen.map((k) => `Modul ${TABS[k]} belum Anda buka.`), ...sum.checks.filter((c) => !c.ok).map((c) => c.text)];
    modal = `<div class="modal-bg"><div class="modal card" role="dialog" aria-modal="true" aria-labelledby="cf-title">
      <h2 id="cf-title">Apakah Anda yakin dengan planning Anda?</h2>
      <p class="muted small">Setelah proyek dimulai, rencana tidak bisa diubah lagi. Keputusan selanjutnya diambil saat kejadian muncul di lapangan.</p>
      <div class="costline"><span>Waktu</span><span>selesai minggu ${sum.finish} dari batas ${SCENARIO.deadline}</span></div>
      <div class="costline"><span>Biaya</span><span>Rp${fmt(sum.total)} jt dari kontrak Rp${fmt(SCENARIO.contract)} jt</span></div>
      <div class="costline"><span>Material</span><span>stok pengaman Rp${fmt(sum.buffer)} jt</span></div>
      <div class="costline"><span>BIM</span><span>${esc(BIM_LEVELS[plan.bim || 'tanpa'].label.split(':')[0])}</span></div>
      <div class="costline"><span>Risiko dan kontingensi</span><span>${plan.risks.length} risiko · ${plan.contingencyPct}%</span></div>
      <div class="costline total"><span>Nilai kesiapan</span><span>${sum.readiness}</span></div>
      ${issues.length ? `<div class="cf-warn"><b>Perlu dicek:</b><ul>${issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : '<div class="cf-ok">Semua pemeriksaan rencana terpenuhi.</div>'}
      <div class="row" style="margin-top:14px;justify-content:flex-end;gap:10px">
        <button class="btn ghost" data-action="start-cancel">Periksa lagi</button>
        <button class="btn" data-action="start-go" autofocus>Ya, mulai proyek</button>
      </div>
    </div></div>`;
  }
  return `${banner}<details class="card design-card" open><summary><b>Gambar desain</b> <span class="muted small">kondisi awal lahan dan rencana hasil akhir ${esc(SCENARIO.title)}</span></summary>${designPair(SCENARIO.key)}</details><div class="grid2">
    <section class="card">
      <h2>Fase perencanaan</h2>
      <div class="tabs">${Object.entries(TABS).map(([k, t]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-action="tab" data-tab="${k}">${t}${can(k) ? '' : ' (NPC)'}</button>`).join('')}</div>
      ${body}
    </section>
    <aside class="stack">
      <section class="card">
        <h3>Ringkasan rencana</h3>
        <div class="costline"><span>Biaya langsung</span><span>Rp${fmt(sum.direct)} jt</span></div>
        <div class="costline"><span>Stok pengaman</span><span>Rp${fmt(sum.buffer)} jt</span></div>
        <div class="costline"><span>Kontingensi</span><span>Rp${fmt(sum.contingency)} jt</span></div>
        <div class="costline"><span>BIM</span><span>Rp${fmt(sum.bim)} jt</span></div>
        <div class="costline total"><span>Total rencana</span><span>Rp${fmt(sum.total)} jt</span></div>
        <div class="costline muted"><span>Nilai kontrak</span><span>Rp${fmt(SCENARIO.contract)} jt</span></div>
        <div class="bar" title="Pemakaian nilai kontrak"><i style="width:${Math.min(100, used * 100)}%;background:${used > 1 ? 'var(--red)' : 'var(--blue)'}"></i></div>
      </section>
      <section class="card">
        <h3>Nilai kesiapan ${sum.readiness}</h3>
        ${sum.checks.map((c) => `<div class="check"><span class="ic ${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '!'}</span><span>${esc(c.text)}</span></div>`).join('')}
        <div class="row" style="margin-top:12px"><button class="btn big" data-action="start" ${sum.valid ? '' : 'disabled'}>Mulai proyek</button></div>
        ${sum.valid ? '' : '<p class="small" style="color:var(--red)">Kurangi biaya agar rencana tidak melebihi kontrak.</p>'}
      </section>
    </div>
  </div>${modal}`;
}

/* ---------------- permainan ---------------- */

function kpi(k, v, cls, s) {
  return `<div class="kpi"><div class="k">${k}</div><div class="v ${cls || ''}">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
}
const tone = (v, good, warn) => (v >= good ? 'good' : v >= warn ? 'warn' : 'bad');

function viewPlay() {
  const g = S.game;
  const ind = indicators(g);
  const ev = g.currentEvent ? eventById(g.currentEvent) : null;
  const next = g.week + 1;
  let right;
  if (ev) {
    right = `<section class="event">
      <div class="from">Minggu ${next} · dari ${esc(ev.from)}</div>
      <h3>${esc(ev.title)}</h3>
      <p>${esc(ev.text(g))}</p>
      <div class="small muted">Pilih tindakan:</div>
      ${ev.options.map((o, i) => { const st = optionStatus(g, o); return `<button class="opt${st.ok ? '' : ' off'}" data-action="opt" data-i="${i}" ${st.ok ? '' : 'aria-disabled="true"'}>${esc(o.label)}${st.ok ? '' : `<span class="why">${esc(st.reason)}</span>`}</button>`; }).join('')}
    </section>`;
  } else {
    right = `<section class="stack">
      ${S.fb ? `<div class="feedback"><b>${esc(S.fb.choice)}</b><br>${esc(S.fb.feedback)}<div class="small muted" style="margin-top:6px">Dampak: ${esc(S.fb.impact)}</div>${S.fb.locked.length ? `<div class="small" style="margin-top:6px">Opsi yang terkunci: ${S.fb.locked.map(esc).join('; ')}. Rencanakan risikonya di permainan berikutnya.</div>` : ''}<div class="small" style="margin-top:6px">Materi: <a href="${MATERI[S.fb.materi].url}" target="_blank" rel="noopener">${esc(MATERI[S.fb.materi].name)}</a></div></div>` : `<div class="quiet">Tidak ada kejadian khusus minggu ${next}. Pantau indikator lalu jalankan minggu.</div>`}
      ${leanPanel(g)}
      <div class="runrow">
        <label class="toggle ot-mini" title="Progres +25 persen, biaya pekerjaan +15 persen, kelelahan bertambah"><input type="checkbox" data-action="ot" ${g.overtime ? 'checked' : ''}><span><b>Lembur</b><br><span class="small muted">progres +25%, biaya +15%</span></span></label>
        <button class="btn big" data-action="run">Jalankan minggu ${next}</button>
      </div>
    </section>`;
  }
  const fat = g.fatigue;
  return `<div class="stack play">
      <div class="kpis">
        ${kpi('Progres', pct(ind.progress), '', `rencana ${pct(ind.pv / g.bac)}`)}
        ${kpi('SPI', num2(ind.spi), tone(ind.spi, 0.98, 0.9), ind.spi >= 1 ? 'sesuai jadwal' : 'terlambat')}
        ${kpi('CPI', num2(ind.cpi), tone(ind.cpi, 0.98, 0.92), ind.cpi >= 1 ? 'hemat' : 'boros')}
        ${kpi('EAC', `${(ind.eac / 1000).toFixed(1).replace('.', ',')} M`, ind.eac + g.bufferCost + (g.bimCost || 0) <= g.contract ? 'good' : 'bad', `kontrak ${(g.contract / 1000).toFixed(1).replace('.', ',')} M`)}
        ${kpi('Mutu', Math.round(g.quality), tone(g.quality, 80, 65))}
        ${kpi('K3', g.incidents ? `${g.incidents} insiden` : 'Aman', g.incidents ? 'bad' : 'good', `kelelahan ${fat}`)}
        ${kpi('Owner', Math.round(g.owner), tone(g.owner, 70, 55))}
        ${kpi('Moral tim', Math.round(g.morale), tone(g.morale, 65, 50))}
        ${g.constraints ? (() => { const p = ppc(g); const last = g.ppcHist[g.ppcHist.length - 1]; return kpi('PPC', p === null ? '–' : pct(p), p === null ? '' : tone(p, 0.8, 0.65), last ? `M${last.week}: ${last.done}/${last.committed}` : 'belum ada'); })() : ''}
      </div>
      <div class="vis3">
        <section class="card vis-3d"><h3>Model 3D proyek</h3><div id="v3d-slot"></div></section>
        <section class="card chart"><h3>Kurva S (Rp jt)</h3>${sCurve(g, true)}</section>
        <div class="stack act-col">${right}</div>
      </div>
    <div class="grid2 actrow">
      <section class="card chart"><h3>Jadwal dan progres</h3>${gantt(g.acts, g.week, g.deadline)}</section>
      <section class="card"><h3>Catatan keputusan</h3>${g.log.length ? `<ul class="log">${[...g.log].reverse().map((l) => `<li><span class="wk">M${l.week}</span>${esc(l.title)}<div class="muted small">${esc(l.choice)}</div></li>`).join('')}</ul>` : '<p class="muted small">Belum ada keputusan.</p>'}</section>
    </div>
  </div>${gameMenu()}`;
}

/** Jendela konfirmasi untuk mengulang atau menghentikan permainan yang sedang berjalan. */
function gameMenu() {
  if (!S.menu) return '';
  const g = S.game;
  const body = S.menu === 'restart'
    ? `<h2 id="gm-title">Ulangi permainan?</h2>
      <p class="muted small">Progres minggu ${g.week} akan dibuang. Pilih cara mengulang:</p>
      <button class="opt" data-action="gm-same"><b>Mulai ulang dengan rencana yang sama</b><span class="why muted">Langsung kembali ke minggu 0 dengan jadwal, material, risiko, kontingensi, dan BIM yang sama.</span></button>
      <button class="opt" data-action="gm-plan"><b>Kembali ke fase perencanaan</b><span class="why muted">Ubah rencana dulu, lalu mulai lagi. Rencana terakhir Anda tetap tersimpan.</span></button>`
    : `<h2 id="gm-title">Hentikan permainan?</h2>
      <p class="muted small">Permainan di minggu ${g.week} akan dihentikan dan tidak disimpan. Skornya tidak dicatat sebagai skor terbaik.</p>
      <div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn danger" data-action="gm-stop">Ya, hentikan dan kembali ke menu</button></div>`;
  return `<div class="modal-bg"><div class="modal card" role="dialog" aria-modal="true" aria-labelledby="gm-title">
    ${body}
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-action="gm-cancel">Batal, lanjutkan bermain</button></div>
  </div></div>`;
}

/* ---------------- lean: Last Planner ---------------- */

function leanPanel(g) {
  if (!g.constraints) return '';
  const la = lookahead(g);
  const cap = mrCapacity(g);
  const left = cap - g.mrUsed;
  const work = workable(g);
  const commit = new Set(g.commit || work.map((a) => a.id));
  const last = g.ppcHist[g.ppcHist.length - 1];
  const lastBox = last && last.week === g.week ? `<div class="lp-last ${last.done === last.committed ? 'ok' : ''}"><b>Hasil komitmen minggu ${last.week}: ${last.done} dari ${last.committed} tuntas</b>${last.fails.map((f) => `<div class="small">✗ ${esc(nameOf(g, f.act))}: ${esc(f.reason)} (${esc(f.detail)})</div>`).join('')}</div>` : '';
  const rows = la.map((l) => l.constraints.every((c) => c.cleared) ? `<div class="lp-act lp-ready"><span><b>${esc(l.act.name)}</b> <span class="muted small">${l.act.progress > 0 ? 'berjalan' : `mulai ±M${l.start}`}</span></span><span class="lp-s ${l.constraints.some((c) => c.how === 'mendadak' || c.how === 'rework') ? 'late' : ''}">✓ siap</span></div>` : `<div class="lp-act"><div class="lp-h"><b>${esc(l.act.name)}</b><span class="muted small">${l.act.progress > 0 ? 'sedang berjalan' : `mulai ±M${l.start}`}</span></div>
      ${l.constraints.map((c) => `<div class="lp-c ${c.cleared ? 'done' : ''}"><span class="lp-t">${esc(CONSTRAINT_TYPES[c.type])}</span><span class="lp-n">${esc(c.name)}</span>${c.cleared ? `<span class="lp-s ${c.how === 'mendadak' || c.how === 'rework' ? 'late' : ''}">${c.how === 'mendadak' ? 'dikejar mendadak' : c.how === 'rework' ? 'rework di lapangan' : c.how === 'model BIM' ? '✓ beres di model' : '✓ beres'}</span>` : `<button class="lp-b" data-action="mr" data-id="${c.id}" ${left > 0 ? '' : 'aria-disabled="true"'}>Bereskan</button>`}</div>`).join('')}
    </div>`).join('');
  return `<section class="lp card">
    <h3>Last Planner <span class="muted small">lean construction</span></h3>
    ${bimLine(g)}
    ${lastBox}
    <div class="lp-sec"><b>1. Look-ahead ${lookWeeks(g)} minggu</b> <span class="small muted">· bereskan hambatan sebelum pekerjaan dimulai · kapasitas minggu ini ${left} dari ${cap}</span></div>
    ${rows || '<p class="small muted">Tidak ada pekerjaan baru dalam ${lookWeeks(g)} minggu ke depan.</p>'}
    <div class="lp-sec"><b>2. Rencana kerja minggu ${g.week + 1}</b> <span class="small muted">· janjikan hanya pekerjaan yang siap</span></div>
    ${work.map((a) => { const oc = openConstraints(g, a.id); return `<label class="lp-w"><input type="checkbox" data-action="commit" data-id="${a.id}" ${commit.has(a.id) ? 'checked' : ''}><span>${esc(a.name)}</span><span class="lp-s ${oc.length ? 'late' : 'ok'}">${oc.length ? `${oc.length} hambatan terbuka` : 'siap'}</span></label>`; }).join('')}
    <details class="lp-help"><summary class="small">Cara kerja Last Planner</summary><p class="small muted" style="margin:4px 0 0">Hambatan terbuka menurunkan produktivitas ${Math.round((1 - LEAN.blockedF) * 100)}% dan dikejar mendadak (Rp${LEAN.reactiveCost} jt). Pekerjaan yang tidak masuk rencana mingguan berjalan ${Math.round(LEAN.unplannedF * 100)}%. PPC = komitmen tuntas ÷ komitmen, target minimal 80%.</p></details>
  </section>`;
}
function bimLine(g) {
  const cl = clashList(g);
  const lv = BIM_LEVELS[g.plan.bim || 'tanpa'];
  if (g.plan.bim === 'tanpa' || !g.plan.bim) return `<div class="bim-line off">BIM: tidak dipakai${cl.length ? ` · ${cl.length} clash ketahuan di lapangan` : ' · clash desain belum diketahui'}</div>`;
  return `<div class="bim-line">${esc(lv.label.split(':')[0])} · clash ${cl.filter((c) => c.cleared).length} dari ${cl.length} beres di model</div>`;
}
const ACT_NAME = () => Object.fromEntries(buildSchedule(DEFAULT_PLAN).map((a) => [a.id, a.name]));
const nameOf = (g, id) => (g.acts.find((a) => a.id === id) || {}).name || id;

function ppcChart(g) {
  const h = g.ppcHist || [];
  if (!h.length) return '<p class="muted small">Belum ada komitmen mingguan.</p>';
  const W = 680, H = 150, L = 34, B = 22, T = 10, bw = (W - L - 8) / h.length;
  const y = (v) => T + (1 - v) * (H - T - B);
  const reasons = {};
  h.forEach((r) => r.fails.forEach((f) => { reasons[f.reason] = (reasons[f.reason] || 0) + 1; }));
  const top = Object.entries(reasons).sort((a, b) => b[1] - a[1]);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="PPC per minggu">
    ${[0, 0.5, 0.8, 1].map((v) => `<line x1="${L}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0.8 ? '#7FD6AE' : 'rgba(255,255,255,.10)'}" ${v === 0.8 ? 'stroke-dasharray="4 4"' : ''}/><text x="${L - 4}" y="${y(v) + 4}" font-size="10.5" text-anchor="end" fill="#A3AECB">${v * 100}%</text>`).join('')}
    ${h.map((r, i) => { const v = r.done / r.committed; return `<rect x="${L + i * bw + 2}" y="${y(v)}" width="${Math.max(2, bw - 4)}" height="${y(0) - y(v)}" rx="2" fill="${v >= 0.8 ? '#7FD6AE' : v >= 0.5 ? '#F2C98A' : '#F09A9A'}"><title>Minggu ${r.week}: ${r.done}/${r.committed}</title></rect><text x="${L + i * bw + bw / 2}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#A3AECB">${r.week}</text>`; }).join('')}
  </svg>
  <div class="small">${top.length ? `Penyebab komitmen gagal: ${top.map(([k, n]) => `${esc(k)} (${n})`).join(', ')}.` : 'Semua komitmen mingguan tuntas.'} Hambatan dibereskan terencana ${g.constraints.filter((c) => c.how === 'terencana').length}, mendadak ${g.constraints.filter((c) => c.how === 'mendadak').length}. Clash desain: ${g.constraints.filter((c) => c.how === 'model BIM').length} beres di model BIM, ${g.constraints.filter((c) => c.how === 'rework').length} jadi rework di lapangan.</div>`;
}

/* ---------------- berbagi skor ---------------- */

function shareInfo(g, sc) {
  const p = ppc(g);
  return {
    title: SCENARIOS[g.scn || 'gedung'].scenario.title, role: ROLES[g.role].name, total: sc.total, grade: sc.grade, gradeText: sc.gradeText,
    finish: sc.finish, deadline: g.deadline, ppc: p === null ? null : Math.round(p * 100), incidents: g.incidents,
    margin: `${sc.marginPct >= 0 ? '+' : ''}${sc.marginPct.toFixed(1).replace('.', ',')}%`,
    bim: BIM_LEVELS[g.plan.bim || 'tanpa'].label.split(':')[0].replace(' (gambar 2D)', ''),
  };
}

let shareCache = null;
function shareCard(g, sc) {
  const info = shareInfo(g, sc);
  const key = JSON.stringify(info);
  if (!shareCache || shareCache.key !== key) { const c = scoreCanvas(info); shareCache = { key, info, canvas: c, url: c.toDataURL('image/png') }; }
  const native = typeof navigator.share === 'function';
  return `<section class="card share">
    <img class="share-img" src="${shareCache.url}" alt="Kartu skor ${esc(info.total)} grade ${esc(info.grade)}" width="220" height="220">
    <div class="share-body">
      <h3>Bagikan skor Anda</h3>
      <p class="small muted" style="margin:0 0 10px">Pamerkan hasil simulasi dan ajak rekan mencoba. Yang dibagikan hanya skor, skenario, dan peran.</p>
      <div class="share-btns">
        ${native ? '<button class="sbtn main" data-action="share-native">Bagikan…</button>' : ''}
        <button class="sbtn ig" data-action="share-ig">Instagram</button>
        <button class="sbtn fb" data-action="share-fb">Facebook</button>
        <button class="sbtn li" data-action="share-li">LinkedIn</button>
        <button class="sbtn x" data-action="share-x">X</button>
        <button class="sbtn" data-action="share-dl">Unduh gambar</button>
        <button class="sbtn" data-action="share-copy">Salin teks</button>
      </div>
      <div class="small share-note" id="share-note" role="status"></div>
    </div>
  </section>`;
}

const shareNote = (t) => { const n = document.getElementById('share-note'); if (n) n.textContent = t; };
async function copyCaption() {
  try { await navigator.clipboard.writeText(captionFull(shareCache.info)); return true; } catch (e) { return false; }
}
function downloadImage() {
  const a = document.createElement('a');
  a.href = shareCache.url; a.download = `projectsim-skor-${shareCache.info.total}.png`;
  document.body.appendChild(a); a.click(); a.remove();
}
async function nativeShare() {
  const blob = await canvasBlob(shareCache.canvas);
  const file = new File([blob], `projectsim-skor-${shareCache.info.total}.png`, { type: 'image/png' });
  const text = captionFull(shareCache.info);
  if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text });
  else await navigator.share({ text });
}
async function handleShare(a) {
  if (!shareCache) return;
  play('click');
  const open = (url) => window.open(url, '_blank', 'noopener,noreferrer,width=640,height=680');
  try {
    if (a === 'share-native') { await nativeShare(); shareNote('Terima kasih sudah berbagi.'); }
    else if (a === 'share-dl') { downloadImage(); shareNote('Gambar kartu skor diunduh.'); }
    else if (a === 'share-copy') shareNote((await copyCaption()) ? 'Teks dan tagar disalin.' : 'Teks tidak bisa disalin otomatis di peramban ini.');
    else if (a === 'share-x') open(shareLinks(shareCache.info).x);
    else if (a === 'share-fb' || a === 'share-li') {
      const ok = await copyCaption();
      open(shareLinks(shareCache.info)[a === 'share-fb' ? 'facebook' : 'linkedin']);
      shareNote(`${ok ? 'Teks sudah disalin, tempel di kolom postingan. ' : ''}Unggah juga gambar kartu skor (tombol Unduh gambar) agar postingan lebih menarik.`);
    } else if (a === 'share-ig') {
      const mobile = matchMedia('(pointer: coarse)').matches;
      if (mobile && typeof navigator.share === 'function') { await nativeShare(); shareNote('Pilih Instagram (Feed atau Story) di menu berbagi.'); }
      else { downloadImage(); const ok = await copyCaption(); shareNote(`Gambar diunduh${ok ? ' dan teks disalin' : ''}. Instagram tidak menerima posting dari web, jadi unggah gambar ini lewat aplikasi Instagram lalu tempel teksnya.`); }
    }
  } catch (err) {
    if (err && err.name !== 'AbortError') shareNote('Berbagi dibatalkan atau tidak didukung. Coba Unduh gambar lalu unggah manual.');
  }
}

/* ---------------- debriefing ---------------- */

function viewDebrief() {
  const g = S.game;
  const sc = score(g);
  const weakest = Object.keys(sc.parts).sort((a, b) => sc.parts[a] - sc.parts[b]).slice(0, 2);
  return `<div class="stack">
    <section class="card row" style="gap:24px">
      <div class="grade ${sc.grade}">${sc.grade}</div>
      <div><h1 style="margin:0">${esc(sc.gradeText)}</h1><div class="muted">Skor ${sc.total} dari 100 sebagai ${esc(ROLES[g.role].name)} · nilai kesiapan rencana ${g.readiness}</div></div>
      <span class="spacer"></span>
      <button class="btn" data-action="again">Main lagi</button>
      <button class="btn ghost" data-action="home">Ganti peran</button>
    </section>
    ${shareCard(g, sc)}
    <div class="grid2">
      <div class="stack">
        <section class="card">
          <h3>Komponen skor</h3>
          ${Object.keys(sc.parts).map((k) => `<div class="comp"><span>${COMPONENT_LABEL[k]} <span class="w">bobot ${sc.weights[k]}%</span></span><div class="bar"><i style="width:${sc.parts[k]}%;background:${sc.parts[k] >= 80 ? 'var(--green)' : sc.parts[k] >= 60 ? 'var(--blue)' : 'var(--red)'}"></i></div><b>${Math.round(sc.parts[k])}</b></div>`).join('')}
        </section>
        ${S.game.constraints ? `<section class="card chart"><h3>Keandalan rencana mingguan (PPC ${ppc(g) === null ? '–' : pct(ppc(g))})</h3>${ppcChart(g)}</section>` : ''}
        <section class="card"><h3>Model 3D akhir</h3><div id="v3d-slot"></div></section>
        <section class="card chart"><h3>Kurva S akhir (Rp jt)</h3>${sCurve(g)}</section>
        <section class="card"><h3>Linimasa keputusan</h3>
          <ul class="log">${g.log.map((l) => `<li><span class="wk">M${l.week}</span><b>${esc(l.title)}</b><div>${esc(l.choice)}</div><div class="muted small">${esc(l.feedback)}</div><div class="small muted">Dampak: ${esc(l.impact)}</div></li>`).join('')}</ul>
        </section>
      </div>
      <aside class="stack">
        <section class="card">
          <h3>Hasil proyek</h3>
          <div class="costline"><span>Selesai</span><span>minggu ${sc.finish}${sc.unfinished ? ' (belum tuntas)' : ''}</span></div>
          <div class="costline"><span>Batas waktu</span><span>minggu ${g.deadline}</span></div>
          <div class="costline"><span>Keterlambatan</span><span>${sc.delay} minggu</span></div>
          <div class="costline"><span>Denda</span><span>Rp${fmt(sc.penalty)} jt</span></div>
          <div class="costline"><span>Biaya aktual total</span><span>Rp${fmt(sc.totalCost)} jt</span></div>
          <div class="costline"><span>Nilai kontrak akhir</span><span>Rp${fmt(g.contract)} jt</span></div>
          <div class="costline total"><span>Margin</span><span style="color:${sc.margin >= 0 ? 'var(--green)' : 'var(--red)'}">Rp${fmt(sc.margin)} jt (${sc.marginPct.toFixed(1).replace('.', ',')}%)</span></div>
          <div class="costline"><span>CPI akhir</span><span>${num2(sc.cpi)}</span></div>
          <div class="costline"><span>BIM</span><span>${esc(BIM_LEVELS[g.plan.bim || 'tanpa'].label.split(':')[0])} · Rp${fmt(g.bimCost || 0)} jt</span></div>
          <div class="costline"><span>Insiden K3</span><span>${g.incidents}</span></div>
          <div class="costline"><span>Minggu lembur</span><span>${g.otWeeks}</span></div>
        </section>
        ${sc.key ? `<section class="card"><h3>Momen kunci</h3><p><b>Minggu ${sc.key.week}: ${esc(sc.key.title)}</b></p><p>Anda memilih: ${esc(sc.key.choice)}.</p><p class="muted small">${esc(sc.key.feedback)}</p>${sc.key.best ? `<div class="feedback">Alternatif yang lebih baik saat itu: <b>${esc(sc.key.best)}</b></div>` : ''}${sc.key.locked.length ? `<p class="small">Opsi yang terkunci karena rencana: ${sc.key.locked.map(esc).join('; ')}</p>` : ''}</section>` : ''}
        <section class="card">
          <h3>Materi yang disarankan</h3>
          <ul>${weakest.map((k) => `<li><a href="${MATERI[COMPONENT_MATERI[k]].url}" target="_blank" rel="noopener">${esc(MATERI[COMPONENT_MATERI[k]].name)}</a> <span class="muted small">(${COMPONENT_LABEL[k]} ${Math.round(sc.parts[k])})</span></li>`).join('')}</ul>
        </section>
      </aside>
    </div>
  </div>`;
}

/* ---------------- grafik SVG ---------------- */

function sCurve(g, compact = false) {
  const W = compact ? 440 : 680, H = compact ? 300 : 260, L = 54, R = 16, T = 14, B = 34;
  const maxW = Math.max(g.deadline, g.planFinish, g.week) + 1;
  const maxY = Math.max(g.bac, ...g.history.map((h) => h.ac)) * 1.05;
  const x = (w) => L + (w / maxW) * (W - L - R);
  const y = (v) => T + (1 - v / maxY) * (H - T - B);
  const pvPts = [];
  for (let w = 0; w <= maxW; w++) pvPts.push(`${x(w).toFixed(1)},${y(pvAt(g, w)).toFixed(1)}`);
  const line = (key) => g.history.map((h) => `${x(h.week).toFixed(1)},${y(h[key]).toFixed(1)}`).join(' ');
  const yt = [];
  const step = maxY > 10000 ? 3000 : 2000;
  for (let v = 0; v <= maxY; v += step) yt.push(v);
  const xt = [];
  for (let w = 0; w <= maxW; w += 4) xt.push(w);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Kurva S rencana, nilai hasil, dan biaya aktual">
    ${yt.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(255,255,255,.10)"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#A3AECB">${fmt(v)}</text>`).join('')}
    ${xt.map((w) => `<text x="${x(w)}" y="${H - 14}" font-size="11" text-anchor="middle" fill="#A3AECB">${w}</text>`).join('')}
    <text x="${W - R}" y="${H - 2}" font-size="11" text-anchor="end" fill="#A3AECB">minggu</text>
    <line x1="${x(g.deadline)}" x2="${x(g.deadline)}" y1="${T}" y2="${H - B}" stroke="#F09A9A" stroke-dasharray="4 4"/>
    <text x="${x(g.deadline) - 4}" y="${T + 10}" font-size="11" text-anchor="end" fill="#F09A9A">batas</text>
    <polyline points="${pvPts.join(' ')}" fill="none" stroke="#8A93A3" stroke-width="2" stroke-dasharray="6 4"/>
    <polyline points="${line('ac')}" fill="none" stroke="#F4B27E" stroke-width="2.5"/>
    <polyline points="${line('ev')}" fill="none" stroke="#8DB3F5" stroke-width="2.5"/>
  </svg>
  <div class="legend"><span><i style="background:#8A93A3"></i>PV rencana</span><span><i style="background:#8DB3F5"></i>EV nilai hasil</span><span><i style="background:#F4B27E"></i>AC biaya aktual</span></div>`;
}

function gantt(acts, week, deadline, compact = false) {
  const W = compact ? 460 : 720, L = compact ? 172 : 250, R = 12, rowH = compact ? 32 : 26, T = 22;
  const maxW = Math.max(deadline, ...acts.map((a) => a.end), week || 0) + 1;
  const H = T + acts.length * rowH + 8;
  const x = (w) => L + (w / maxW) * (W - L - R);
  const ticks = [];
  for (let w = 0; w <= maxW; w += 2) ticks.push(w);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gantt jadwal">
    ${ticks.map((w) => `<line x1="${x(w)}" x2="${x(w)}" y1="${T - 4}" y2="${H - 6}" stroke="rgba(255,255,255,.07)"/><text x="${x(w)}" y="${T - 8}" font-size="10.5" text-anchor="middle" fill="#A3AECB">${w}</text>`).join('')}
    <line x1="${x(deadline)}" x2="${x(deadline)}" y1="${T - 4}" y2="${H - 6}" stroke="#F09A9A" stroke-dasharray="4 4"/>
    ${week ? `<line x1="${x(week)}" x2="${x(week)}" y1="${T - 4}" y2="${H - 6}" stroke="#F3D59B" stroke-width="1.5"/>` : ''}
    ${acts.map((a, i) => {
      const yy = T + i * rowH + 4;
      const plan = `<rect x="${x(a.start)}" y="${yy}" width="${x(a.end) - x(a.start)}" height="${rowH - 10}" rx="4" fill="${week === null && a.critical ? 'rgba(255,107,107,.22)' : 'rgba(255,255,255,.10)'}" stroke="${week === null && a.critical ? '#F09A9A' : 'rgba(255,255,255,.22)'}"/>`;
      const prog = week !== null && a.progress > 0 ? `<rect x="${x(a.start)}" y="${yy + 3}" width="${(x(a.end) - x(a.start)) * a.progress}" height="${rowH - 16}" rx="3" fill="${a.progress >= 1 ? '#7FD6AE' : '#8DB3F5'}"/>` : '';
      return `<text x="4" y="${yy + 13}" font-size="12" fill="#E6EAF5">${esc(a.name)}</text>${plan}${prog}${week !== null && a.progress > 0 && a.progress < 1 ? `<text x="${x(a.end) + 4}" y="${yy + 13}" font-size="10.5" fill="#C9D6F5">${Math.round(a.progress * 100)}%</text>` : ''}`;
    }).join('')}
  </svg>`;
}

/* ---------------- interaksi ---------------- */

app.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action]');
  if (!t || t.disabled) return;
  if (t.getAttribute('aria-disabled') === 'true') { play('locked'); return; }
  const a = t.dataset.action;
  if (a.startsWith('share-')) { handleShare(a); return; }
  if (a === 'role') {
    play('select');
    S.role = t.dataset.role;
    if (S.game && !S.game.finished && (S.game.scn || 'gedung') !== S.scn) S.game = null;
    useScenario(S.scn);
    S.plan = clone(DEFAULT_PLAN);
    S.tab = ROLES[S.role].plans[0];
    S.visited = [S.tab];
    S.confirm = false;
    S.screen = 'plan';
    S.game = null;
  } else if (a === 'scn') {
    play('select');
    S.scn = t.dataset.scn;
    useScenario(S.scn);
    S.plan = clone(DEFAULT_PLAN);
    if (S.game && S.game.finished) S.game = null;
  } else if (a === 'resume') {
    play('start');
    S.scn = S.game.scn || 'gedung';
    useScenario(S.scn);
    S.role = S.game.role;
    S.screen = 'play';
  } else if (a === 'tab') {
    play('click');
    S.tab = t.dataset.tab;
    S.visited = [...new Set([...(S.visited || []), S.tab])];
  } else if (a === 'start') {
    const sum = planSummary(effectivePlan(S.role, S.plan));
    const unseen = Object.keys(TABS).filter((k) => ROLES[S.role].plans.includes(k) || k === 'risiko').filter((k) => !(S.visited || []).includes(k));
    play(unseen.length || sum.checks.some((c) => !c.ok) ? 'warn' : 'select');
    S.confirm = true;
  } else if (a === 'start-cancel') {
    play('click');
    S.confirm = false;
  } else if (a === 'gm-cancel') {
    play('click');
    S.menu = null;
  } else if (a === 'gm-same') {
    S.menu = null;
    S.game = newGame(S.role, S.plan);
    S.fb = null;
    play('start');
    if (S.game.currentEvent) setTimeout(() => play('event'), 450);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (a === 'gm-plan') {
    play('click');
    S.menu = null; S.game = null; S.fb = null; S.confirm = false;
    S.screen = 'plan';
  } else if (a === 'gm-stop') {
    play('toggleOff');
    S.menu = null; S.game = null; S.fb = null;
    S.screen = 'home';
  } else if (a === 'start-go') {
    S.confirm = false;
    S.game = newGame(S.role, S.plan);
    S.fb = null;
    S.screen = 'play';
    play('start');
    if (S.game.currentEvent) setTimeout(() => play('event'), 450);
  } else if (a === 'opt') {
    const before = snap(S.game);
    decide(S.game, Number(t.dataset.i));
    S.fb = S.game.log[S.game.log.length - 1];
    play(S.fb.harm < 8 ? 'decideGood' : 'decideBad');
    statusSounds(before, snap(S.game), 250);
  } else if (a === 'run') {
    const before = snap(S.game);
    play(S.game.overtime ? 'overtime' : 'week');
    advanceWeek(S.game);
    S.fb = null;
    if (S.game.finished) {
      recordBest();
      const g = score(S.game).grade;
      setTimeout(() => play(g === 'A' || g === 'B' ? 'finishGood' : g === 'C' ? 'finishOk' : 'finishBad'), 350);
    } else {
      const delay = statusSounds(before, snap(S.game), 300);
      if (S.game.currentEvent) setTimeout(() => play('event'), delay + 150);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (a === 'mr') {
    try { makeReady(S.game, t.dataset.id); play('complete'); } catch (err) { play('locked'); }
  } else if (a === 'again') {
    play('click');
    S.screen = 'plan';
    S.game = null;
  } else if (a === 'home') {
    play('click');
    S.screen = 'home';
  } else return;
  render();
});

app.addEventListener('change', (e) => {
  const t = e.target;
  const a = t.dataset.action;
  if (a === 'mode') { S.plan.modes[t.dataset.id] = t.value; play('select'); }
  else if (a === 'bim') { S.plan.bim = t.value; play('select'); }
  else if (a === 'buffer') { S.plan.buffers[t.dataset.id] = t.value; play('select'); }
  else if (a === 'risk') {
    const set = new Set(S.plan.risks);
    if (t.checked && set.size < MAX_RISKS) { set.add(t.dataset.id); play('toggleOn'); } else { set.delete(t.dataset.id); play('toggleOff'); }
    S.plan.risks = [...set];
  } else if (a === 'cont') S.plan.contingencyPct = Number(t.value);
  else if (a === 'commit') {
    const g = S.game;
    const set = new Set(g.commit || workable(g).map((x) => x.id));
    if (t.checked) set.add(t.dataset.id); else set.delete(t.dataset.id);
    g.commit = [...set];
    play(t.checked ? 'toggleOn' : 'toggleOff');
  } else if (a === 'ot') { S.game.overtime = t.checked; play(t.checked ? 'toggleOn' : 'toggleOff'); save(); renderTop(); return; }
  else return;
  render();
});
app.addEventListener('input', (e) => {
  if (e.target.dataset.action === 'cont') { S.plan.contingencyPct = Number(e.target.value); render(); const r = app.querySelector('[data-action=cont]'); if (r) r.focus(); }
});
top.addEventListener('click', (e) => {
  if (e.target.closest('[data-action=top-run]')) { const b = app.querySelector('[data-action=run]'); if (b) b.click(); return; }
  if (e.target.closest('[data-action=top-wait]')) { const ev = app.querySelector('.event'); if (ev) { play('click'); ev.scrollIntoView({ behavior: 'smooth', block: 'center' }); } return; }
  const gm = e.target.closest('[data-action=gm-restart],[data-action=gm-quit]');
  if (gm && S.game && !S.game.finished) { play('warn'); S.menu = gm.dataset.action === 'gm-restart' ? 'restart' : 'stop'; render(); return; }
  if (e.target.closest('[data-action=sound]')) { setSound(!soundOn()); play('select'); renderTop(); return; }
  if (e.target.closest('[data-action=home]')) { play('click'); S.screen = 'home'; render(); }
});


/* ---------------- suara status ---------------- */

function snap(g) {
  const ind = indicators(g);
  return { spi: ind.spi, cpi: ind.cpi, quality: g.quality, owner: g.owner, morale: g.morale, incidents: g.incidents, done: g.acts.filter((a) => a.progress >= 1).length, week: g.week };
}

/** Bunyikan perubahan status penting. Mengembalikan jeda (ms) setelah suara terakhir. */
function statusSounds(b, a, delay) {
  const q = [];
  if (a.incidents > b.incidents) q.push('alarm');
  if (a.done > b.done) q.push('complete');
  const worse = (a.week > 0 && ((b.spi >= 0.9 && a.spi < 0.9) || (b.cpi >= 0.92 && a.cpi < 0.92)))
    || (b.quality >= 65 && a.quality < 65) || (b.owner >= 55 && a.owner < 55) || (b.morale >= 50 && a.morale < 50);
  const better = a.week > 0 && ((b.spi < 0.9 && a.spi >= 0.9) || (b.cpi < 0.92 && a.cpi >= 0.92));
  if (worse) q.push('warn');
  else if (better) q.push('recover');
  q.forEach((n, i) => setTimeout(() => play(n), delay + i * 450));
  return delay + q.length * 450;
}

function recordBest() {
  const sc = score(S.game);
  const b = best();
  const k = bestKey(S.game.scn || 'gedung', S.game.role);
  if (!b[k] || sc.total > b[k].total) {
    b[k] = { total: sc.total, grade: sc.grade };
    try { localStorage.setItem(BEST, JSON.stringify(b)); } catch (e) { /* abaikan */ }
  }
}

render();

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (S.confirm || S.menu)) { S.confirm = false; S.menu = null; render(); }
});
