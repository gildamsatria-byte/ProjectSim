// Antarmuka proyek buatan pemain. Tanpa framework dan tanpa skrip inline (sesuai CSP); semua tombol memakai data-action.
// Alamat: /proyek/ (masukkan kode, proyek saya) dan /proyek/?kode=ABC234 (langsung memainkan undangan).
import {
  TEMPLATES, SISI, PASS_SCORE, CREATOR_LEVEL, SOAL_MIN, SOAL_MAX, OPSI_MIN, OPSI_MAX, NILAI, TEKS, TEKS_SOAL, DAMPAK,
  TOWER, POSISI, BAGI, JAM, KRU, PEMBATAS, ANGIN_G, ANGIN_J, cleanCode, cleanProject, cleanPlan, problems, starter, solve, score, hitung, geometri, liftSpec,
} from './engine.js';
import { EQUIP, METHODS, MATS, RIGS, methodFits } from '/js/lift.js';
import * as cloud from '/js/cloud.js';
import { loginUrl, queue } from '/js/guest.js';
import { celebrate } from '/js/celebrate.js';
import { preview3d } from './preview.js';

const KEY = 'projectsim_proyek_v1';
const app = document.getElementById('app');
const topbar = document.getElementById('topinfo');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = (v, d = 1) => Number(v).toLocaleString('id-ID', { maximumFractionDigits: d });
const clone = (o) => JSON.parse(JSON.stringify(o));
// jawaban tamu yang dikirim ulang setelah ia masuk, supaya skornya tercatat
const GUEST = queue('projectsim_proyek_pending_v1');

function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
/** L.draft = proyek yang sedang dibuat, L.main[kode] = { plan, answers } isian pemain. */
const L = Object.assign({ draft: null, main: {} }, load());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch (e) { /* penyimpanan penuh */ } };

/** akun: 'loading' | 'on' | 'guest' | 'off'. saya = jawaban /api/proyek-saya. */
const S = { screen: 'home', akun: 'loading', saya: null, main: null, hasil: null, msg: '', baru: null, cek: null, sibuk: false, hapus: null };

const get = (path) => cloud.api('/api/' + path);
const send = (path, body) => cloud.api('/api/' + path, body);
const errText = (r) => (r.json && r.json.error) || 'Server tidak bisa dihubungi. Coba lagi.';
const NETWORK = 'Tidak bisa terhubung ke server. Periksa koneksi, lalu coba lagi.';
const link = (kode) => `${location.origin}/proyek/?kode=${kode}`;

/* ---------------- data ---------------- */

async function loadMine() {
  try {
    const r = await get('proyek-saya');
    S.akun = r.status === 200 ? 'on' : r.status === 401 ? 'guest' : 'off';
    S.saya = r.status === 200 ? r.json : null;
    if (S.akun === 'on') await GUEST.flush((rec) => send('proyek-nilai', rec));
  } catch (e) { S.akun = 'off'; }
}

async function openCode(raw) {
  const kode = cleanCode(raw);
  if (!kode) { S.msg = 'Kode terdiri dari 6 huruf dan angka, misalnya K7M2QX.'; render(); return; }
  S.msg = '';
  try {
    const r = await get('proyek?kode=' + kode);
    if (r.status !== 200) { S.screen = 'home'; S.msg = errText(r); render(); return; }
    startPlay({ ...r.json });
  } catch (e) { S.msg = NETWORK; render(); }
}

function startPlay(m) {
  S.main = m; S.hasil = null; S.screen = 'main'; S.msg = '';
  if (m.kode) history.replaceState(null, '', '/proyek/?kode=' + m.kode);
  render(true);
}

const P = () => S.main.project;
const isian = () => {
  const k = S.main.kode || 'uji';
  const v = L.main[k] || (L.main[k] = { plan: {}, answers: [] });
  v.plan = cleanPlan(P(), v.plan);
  return v;
};

/* ---------------- kerangka ---------------- */

function render(top = false) {
  const y = window.scrollY;
  topbar.innerHTML = (S.akun === 'guest' ? `<a class="cloud-dot" href="${esc(loginUrl())}">👤 tamu · masuk</a>` : S.akun === 'on' ? '<span class="cloud-dot on">☁ akun</span>' : '')
    + (S.screen === 'home' ? '' : '<button class="linkbtn" data-action="home">Menu</button>');
  app.innerHTML = S.screen === 'buat' ? viewBuat() : S.screen === 'main' ? viewMain() : S.screen === 'bagi' ? viewBagi() : viewHome();
  const slot = document.getElementById('v3d-slot');
  if (slot) preview3d(slot, TEMPLATES[P().tpl].scn);
  if (S.screen === 'buat') jadwalCek();
  window.scrollTo(0, top ? 0 : y);
}

const pesan = () => (S.msg ? `<div class="card cf-warn pr-msg" role="alert">${esc(S.msg)}</div>` : '');
const option = (v, label, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(label)}</option>`;
const options = (obj, cur, lab = (x) => x) => Object.entries(obj).map(([k, v]) => option(k, lab(v), cur)).join('');

/* ---------------- beranda ---------------- */

const tplChip = (tpl) => `${TEMPLATES[tpl].jenis === 'gedung' ? '🏢' : '🌉'} ${esc(TEMPLATES[tpl].nama)}`;

function viewHome() {
  const m = S.saya;
  return `<div class="stack">
    <section class="ars-hero"><div class="kicker">PROJECT SIM</div><h1>Proyek buatan pemain</h1>
      <p>Mainkan proyek yang dibuat pemain lain dengan kode undangan, atau buat proyek gedung dan jembatan dengan soal Anda sendiri.</p>
      <form class="row pr-kode" data-form="kode"><label class="small" for="kode">Punya kode undangan?</label><input id="kode" name="kode" placeholder="K7M2QX" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="120"><button class="btn big">Mainkan →</button></form></section>
    ${pesan()}
    <h2 class="paths-title">Buat proyek</h2>
    ${S.akun === 'loading' ? '<p class="loading">Memuat akun…</p>' : S.akun === 'guest' ? `<section class="card row"><div class="pr-grow"><b>Masuk untuk membuat proyek</b><div class="muted small">Pembuat harus sudah meraih skor ${PASS_SCORE} di Level ${CREATOR_LEVEL} salah satu jalur Project Sim. Pemain yang Anda undang tidak perlu login.</div></div><a class="btn" href="${esc(loginUrl('/proyek/'))}">Masuk dengan Google</a></section>`
    : S.akun === 'off' ? '<section class="card">Proyek buatan pemain sedang tidak tersedia. Coba lagi nanti.</section>'
    : !m.canCreate ? `<section class="card row"><span class="pr-ic" aria-hidden="true">🔒</span><div class="pr-grow"><b>Terbuka setelah Anda lulus Level ${CREATOR_LEVEL}</b><div class="muted small">Raih skor minimal ${PASS_SCORE} di Level ${CREATOR_LEVEL} jalur mana pun di Project Sim.</div></div><a class="btn" href="/">Lanjut bermain</a></section>`
    : `${L.draft ? `<section class="card row"><div class="pr-grow"><b>Lanjutkan proyek yang belum dibagikan</b><div class="muted small">${tplChip(L.draft.tpl)} · ${esc(L.draft.data.nama || 'Tanpa nama')}</div></div><button class="btn" data-action="draft-buka">Lanjutkan</button></section>` : ''}
      <p class="muted" style="margin:0">Pilih template. Data dan soal contohnya sudah terisi, jadi Anda tinggal mengubahnya.${L.draft ? ' Memilih template baru mengganti proyek yang belum dibagikan.' : ''}</p>
      <div class="pr-tpl">${Object.entries(TEMPLATES).map(([k, t]) => `<button class="ars-tile" data-action="tpl" data-tpl="${k}"><span class="tile-badge">Level ${t.level}</span><span class="ars-tile-t">${t.jenis === 'gedung' ? '🏢 Gedung' : '🌉 Jembatan'}</span><span class="muted small">${esc(t.ket)}</span></button>`).join('')}</div>`}
    ${m && m.projects.length ? `<h2 class="paths-title">Proyek saya</h2><div class="stack">${m.projects.map(kartuProyek).join('')}</div>` : ''}
  </div>`;
}

function kartuProyek(c) {
  const del = S.hapus === c.kode;
  return `<section class="card pr-proj"><div class="row"><div class="pr-grow"><b>${esc(c.nama)}</b><div class="muted small">${tplChip(c.tpl)} · ${c.pemain} pemain, ${c.lulus} lulus${c.open ? '' : ' · undangan ditutup'}</div></div><span class="pr-code">${c.kode}</span></div>
    ${del ? `<div class="row pr-del"><span class="pr-grow">Hapus proyek ini beserta semua skornya? Ini tidak bisa dibatalkan.</span><button class="btn danger" data-action="hapus-ya" data-kode="${c.kode}">Hapus</button><button class="btn ghost" data-action="hapus-batal">Batal</button></div>`
    : `<div class="row pr-acts"><button class="btn" data-action="bagikan" data-kode="${c.kode}">Undang pemain</button><button class="btn ghost" data-action="buka" data-kode="${c.kode}">Buka</button><button class="btn ghost" data-action="salin-proyek" data-kode="${c.kode}">Salin dan ubah</button><button class="linkbtn" data-action="tutup" data-kode="${c.kode}" data-open="${c.open ? '0' : '1'}">${c.open ? 'Tutup undangan' : 'Buka undangan'}</button><button class="linkbtn" data-action="hapus" data-kode="${c.kode}">Hapus</button></div>`}</section>`;
}

/* ---------------- undang pemain ---------------- */

function viewBagi() {
  const { kode, nama } = S.baru;
  const teks = `Coba proyek buatan saya di Project Sim: ${nama}. Kode: ${kode}. Langsung main tanpa login: ${link(kode)}`;
  return `<div class="stack"><section class="card pr-share"><h2>Undang pemain ke ${esc(nama)}</h2>
    <p class="muted">Bagikan kode atau tautan ini. Siapa pun yang memilikinya bisa langsung bermain, tanpa login dan tanpa syarat level.</p>
    <div class="pr-bigcode" aria-label="Kode undangan">${kode}</div>
    <label class="small" for="tautan">Tautan undangan</label><input id="tautan" class="duel-link" readonly value="${esc(link(kode))}">
    <div class="row"><a class="btn duel-wa" href="https://wa.me/?text=${encodeURIComponent(teks)}" target="_blank" rel="noopener noreferrer">Kirim lewat WhatsApp</a><button class="btn ghost" data-action="copy" data-text="${esc(link(kode))}">Salin tautan</button><button class="btn ghost" data-action="copy" data-text="${kode}">Salin kode</button><span class="small" id="copy-msg" role="status"></span></div>
    <p class="muted small" style="margin:0">Pemain yang masuk dengan Google tercatat di papan skor proyek ini. Skornya terpisah dari Wall of Fame.</p></section>
    <button class="btn ghost" data-action="home" style="align-self:flex-start">Selesai</button></div>`;
}

/* ---------------- membuat proyek ---------------- */

const D = () => L.draft;

function viewBuat() {
  const d = D(), T = TEMPLATES[d.tpl];
  const teks = (k, label, area) => `<label class="pr-f ${area ? 'pr-wide' : ''}"><span>${label}</span>${area ? `<textarea data-in="data.${k}" maxlength="${TEKS[k]}" rows="2">${esc(d.data[k])}</textarea>` : `<input data-in="data.${k}" maxlength="${TEKS[k]}" value="${esc(d.data[k])}">`}</label>`;
  const angka = ([k, [label, sat, min, max, step]]) => `<label class="pr-f"><span>${esc(label)}</span><span class="ars-in"><input type="number" inputmode="decimal" data-in="data.${k}" data-num min="${min}" max="${max}" step="${step}" value="${d.data[k]}"><i>${esc(sat)}</i></span><small class="muted">${nf(min)} sampai ${nf(max)}</small></label>`;
  const pil = ([k, [label, opts]]) => `<label class="pr-f"><span>${esc(label)}</span><select data-in="data.${k}">${options(opts, d.data[k])}</select></label>`;
  return `<div class="stack">
    <div><span class="pill">${tplChip(d.tpl)}</span><h1 style="margin-top:8px">Buat proyek</h1><p class="muted" style="margin:0">Rencana pemain dinilai otomatis dari data di bawah. Tersimpan otomatis di perangkat ini.</p></div>
    ${pesan()}
    <section class="card"><h2>1. Proyek</h2><div class="pr-form">${teks('nama', 'Nama proyek')}${teks('lokasi', 'Lokasi')}${teks('barang', T.jenis === 'gedung' ? 'Barang terberat yang diangkat' : 'Jenis girder')}${teks('ket', 'Penjelasan untuk pemain', true)}</div></section>
    <section class="card"><h2>2. Data dan syarat lulus</h2><div class="pr-form">${Object.entries(T.num).map(angka).join('')}${Object.entries(T.pil).map(pil).join('')}</div>
      <p class="muted small" style="margin:12px 0 0">Syarat bisa diperketat, tetapi batas keselamatan tidak bisa dilonggarkan. Angin maksimal 38 km/jam mengikuti Permenaker 8/2020 Pasal 49. Batas kapasitas ${T.jenis === 'gedung' ? 85 : 75}% adalah acuan belajar di game ini.</p></section>
    <section class="card"><h2>3. Soal kejadian lapangan</h2><p class="muted small">${SOAL_MIN} sampai ${SOAL_MAX} soal, bernilai 30 dari 100. Pilihan jawaban diacak urutannya bagi setiap pemain. Biaya dan hari ditambahkan ke rencana pemain yang memilihnya.</p>
      <div class="stack">${d.soal.map(formSoal).join('')}</div>${d.soal.length < SOAL_MAX ? '<button class="btn ghost" data-action="soal-tambah" style="margin-top:14px">+ Tambah soal</button>' : ''}</section>
    <section class="card pr-cek" aria-live="polite"><h2>4. Cek dan bagikan</h2><div id="cek">${viewCek()}</div></section>
  </div>`;
}

function formSoal(q, i) {
  return `<fieldset class="pr-soal"><legend>Soal ${i + 1}</legend>
    <label class="pr-f"><span>Kejadian di lapangan</span><textarea data-in="soal.${i}.teks" maxlength="${TEKS_SOAL.soal}" rows="2">${esc(q.teks)}</textarea></label>
    ${q.opsi.map((x, j) => `<div class="pr-opsi"><div class="row"><b class="pr-grow">Pilihan ${j + 1}</b>${q.opsi.length > OPSI_MIN ? `<button class="linkbtn" data-action="opsi-hapus" data-i="${i}" data-j="${j}">Hapus pilihan</button>` : ''}</div>
      <textarea aria-label="Isi pilihan ${j + 1}" data-in="soal.${i}.opsi.${j}.teks" maxlength="${TEKS_SOAL.opsi}" rows="2">${esc(x.teks)}</textarea>
      <div class="pr-dampak"><label class="pr-f"><span>Penilaian</span><select data-in="soal.${i}.opsi.${j}.nilai">${options(NILAI, x.nilai, (v) => v.label)}</select></label>
        <label class="pr-f"><span>Biaya tambahan (Rp jt)</span><input type="number" inputmode="numeric" min="0" max="${DAMPAK.biaya}" data-num data-in="soal.${i}.opsi.${j}.biaya" value="${x.biaya}"></label>
        <label class="pr-f"><span>Tambahan hari</span><input type="number" inputmode="numeric" min="0" max="${DAMPAK.hari}" data-num data-in="soal.${i}.opsi.${j}.hari" value="${x.hari}"></label></div>
      <label class="pr-f"><span>Alasan yang dibaca pemain setelah menjawab</span><textarea data-in="soal.${i}.opsi.${j}.alasan" maxlength="${TEKS_SOAL.alasan}" rows="2">${esc(x.alasan)}</textarea></label></div>`).join('')}
    <div class="row">${q.opsi.length < OPSI_MAX ? `<button class="btn ghost small-btn" data-action="opsi-tambah" data-i="${i}">+ Tambah pilihan</button>` : ''}<span class="spacer"></span><button class="linkbtn" data-action="soal-hapus" data-i="${i}">Hapus soal ${i + 1}</button></div></fieldset>`;
}

/** Kesulitan dari bagian kombinasi rencana yang lulus bila semua soal dijawab tepat. */
const sulit = (c) => { const r = c.lulus / c.semua; return r > 0.08 ? 'Mudah' : r > 0.03 ? 'Sedang' : 'Sulit'; };

function viewCek() {
  const c = S.cek;
  if (!c) return '<p class="loading">Memeriksa…</p>';
  const ada = c.best && c.best.passed;
  const gagal = c.best ? c.best.res.kriteria.filter((k) => !k.ok) : [];
  const siap = !c.kurang.length && ada;
  return `${c.kurang.length ? `<div class="cf-warn"><b>Lengkapi dulu:</b><ul>${c.kurang.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${ada ? `<div class="cf-ok">Proyek ini bisa diselesaikan. ${c.lulus} dari ${nf(c.semua, 0)} kombinasi rencana lulus. Tingkat kesulitan: ${sulit(c)}.</div>${gagal.length ? `<div class="cf-warn">Tetapi tidak ada rencana yang memenuhi semua syarat. Yang selalu meleset: ${esc(gagal.map((k) => `${k.title.toLowerCase()} (${k.hasil})`).join(', '))}.</div>` : ''}`
    : `<div class="cf-warn"><b>Belum ada rencana yang bisa lulus.</b>${gagal.length ? ` Rencana terbaik masih gagal di:<ul>${gagal.map((k) => `<li>${esc(k.title)}: ${esc(k.hasil)}. Syaratnya: ${esc(k.syarat.toLowerCase())}.</li>`).join('')}</ul>` : ' Periksa penilaian jawaban di soal Anda.'}</div>`}
    <div class="row" style="margin-top:14px"><button class="btn ghost" data-action="uji">Coba mainkan</button><button class="btn big" data-action="terbit" ${siap && !S.sibuk ? '' : 'disabled'}>${S.sibuk ? 'Membuat kode…' : 'Buat kode undangan'}</button></div>
    <p class="muted small" style="margin:10px 0 0">Setelah dibagikan, isi proyek tidak bisa diubah supaya semua pemain mengerjakan soal yang sama. Untuk versi baru, pakai "Salin dan ubah". Nama depan dan inisial Anda tampil sebagai pembuat.</p>`;
}

let cekTimer = null;
function jadwalCek() {
  clearTimeout(cekTimer);
  cekTimer = setTimeout(cekSekarang, 350);
}
function cekSekarang() {
  clearTimeout(cekTimer);
  if (!D()) return;
  const p = cleanProject(D());
  S.cek = { kurang: problems(p), ...solve(p) };
  const el = document.getElementById('cek');
  if (el) el.innerHTML = viewCek();
}

function setPath(path, v) {
  const ks = path.split('.');
  let o = D();
  for (const k of ks.slice(0, -1)) o = o[k];
  o[ks[ks.length - 1]] = v;
}

async function terbit() {
  cekSekarang();
  if (S.cek.kurang.length || !S.cek.best.passed || S.sibuk) return;
  const project = cleanProject(D());
  S.sibuk = true; S.msg = ''; render();
  try {
    const r = await send('proyek-buat', { project, solusi: { plan: S.cek.best.plan, answers: S.cek.best.answers } });
    if (r.status === 200) {
      S.baru = { kode: r.json.kode, nama: project.data.nama };
      L.draft = null; delete L.main.uji; save();
      S.screen = 'bagi';
      await loadMine();
    } else S.msg = errText(r);
  } catch (e) { S.msg = NETWORK; }
  S.sibuk = false;
  render(true);
}

/* ---------------- memainkan proyek ---------------- */

function viewMain() {
  const m = S.main, p = P(), d = p.data, T = TEMPLATES[p.tpl], v = isian();
  return `<div class="stack">
    <section class="card"><span class="pill">${tplChip(p.tpl)}${d.lokasi ? ` · ${esc(d.lokasi)}` : ''}</span><h1 style="margin:8px 0 4px">${esc(d.nama)}</h1>
      <p class="muted small" style="margin:0 0 8px">${m.uji ? 'Percobaan pembuat. Hasilnya tidak dicatat.' : `Dibuat oleh ${esc(m.pembuat)} · kode ${m.kode}${m.open ? '' : ' · undangan ditutup'}`}</p>
      ${d.ket ? `<p>${esc(d.ket)}</p>` : ''}
      <div class="pr-facts">${fakta(p).map(([k, x]) => `<div><span>${esc(k)}</span><b>${esc(x)}</b></div>`).join('')}</div></section>
    ${pesan()}
    <div class="grid2 ars-work"><section class="card"><h2>1. Rencana ${T.jenis === 'gedung' ? 'tower crane' : 'angkat'}</h2><div class="pr-form pr-plan">${T.jenis === 'gedung' ? planGedung(v.plan) : planJembatan(p, v.plan)}</div><div id="live">${viewLive()}</div></section>
      <section class="card">${T.jenis === 'gedung' ? `<h3>Denah jangkauan</h3><div class="ars-svg" id="denah">${denah(d, v.plan)}</div>` : ''}<h3 ${T.jenis === 'gedung' ? 'style="margin-top:14px"' : ''}>Model 3D</h3><div id="v3d-slot" class="pr-3d"></div><p class="muted small" style="margin:6px 0 0">Ilustrasi dari template, ukurannya tidak mengikuti data proyek ini.</p></section></div>
    <section class="card"><h2>2. Kejadian lapangan</h2><div class="stack">${p.soal.map((q, i) => `<fieldset class="pr-soal"><legend>Soal ${i + 1}</legend><p class="pr-q">${esc(q.teks)}</p>${urut(q, i).map((j) => `<label class="pr-jwb ${v.answers[i] === j ? 'on' : ''}"><input type="radio" name="q${i}" data-q="${i}" value="${j}" ${v.answers[i] === j ? 'checked' : ''}><span>${esc(q.opsi[j].teks)}</span></label>`).join('')}</fieldset>`).join('')}</div></section>
    <div class="row"><button class="btn big" data-action="nilai" ${S.sibuk ? 'disabled' : ''}>${S.sibuk ? 'Menilai…' : 'Periksa rencana saya'}</button><span class="muted small">Lulus dengan skor minimal ${PASS_SCORE} tanpa pelanggaran fatal. Bisa dicoba berkali-kali.</span></div>
    <div id="hasil">${S.hasil ? viewHasil() : ''}</div>
    ${m.papan && m.papan.length ? papan(m.papan) : ''}
    ${m.admin && !m.author && !m.uji ? `<section class="card row"><div class="pr-grow small">Mode pemilik: hapus proyek ini bila isinya tidak pantas.</div>${S.hapus === m.kode ? `<button class="btn danger" data-action="hapus-ya" data-kode="${m.kode}">Ya, hapus permanen</button><button class="btn ghost" data-action="hapus-batal">Batal</button>` : `<button class="btn ghost" data-action="hapus" data-kode="${m.kode}">Hapus proyek</button>`}</section>` : ''}
  </div>`;
}

const papan = (l) => `<section class="card"><h2>Papan skor proyek ini</h2><table><thead><tr><th>#</th><th>Pemain</th><th class="num">Skor</th><th class="num">Percobaan</th></tr></thead><tbody>${l.map((x, i) => `<tr class="${x.me ? 'pr-me' : ''}"><td>${i + 1}</td><td>${esc(x.name)}${x.me ? ' (Anda)' : ''}</td><td class="num">${x.best}${x.passed ? ' ✓' : ''}</td><td class="num">${x.attempts || '-'}</td></tr>`).join('')}</tbody></table></section>`;

/** Urutan pilihan diacak per perangkat dan proyek, supaya jawaban tepat tidak selalu di posisi pembuat menulisnya. */
function urut(q, i) {
  const v = isian();
  v.acak = v.acak || Math.floor(Math.random() * 1e6);
  let s = v.acak + i * 7919;
  const a = q.opsi.map((_, j) => j);
  for (let k = a.length - 1; k > 0; k--) { s = (s * 1103515245 + 12345) % 2147483648; const j = Math.floor((s / 2147483648) * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
  return a;
}

function fakta(p) {
  const d = p.data, T = TEMPLATES[p.tpl];
  const n = (k) => `${nf(d[k])} ${T.num[k][1]}`;
  const akhir = [['Angin harian', n('angin')], ['Pemakaian kapasitas', `maks. ${d.batasUtil}%`], ['Durasi', `maks. ${n('durasi')}`], ['Anggaran', `Rp${nf(d.anggaran)} jt`]];
  return T.jenis === 'gedung'
    ? [['Gedung', `${d.lantai} lantai, ${nf(d.panjang)} × ${nf(d.lebar)} m`], ['Tinggi per lantai', n('tinggi')], [d.barang, `${nf(d.beban)} t`], ['Angkatan', `${nf(d.angkatan)} per lantai`], ['Siklus lantai', `maks. ${n('siklus')}`], ['Bongkar material', `${SISI[d.sisiBongkar]}, ${nf(d.bongkar)} m dari gedung`], ['Zona larangan', d.tetangga === 'tidak' ? 'Tidak ada' : `${SISI[d.tetangga]}, ${nf(d.jarakTetangga)} m dari gedung`], ...akhir]
    : [[d.barang, `${nf(d.berat)} t, ${d.jumlah} batang`], ['Ukuran girder', `${nf(d.panjang)} m, tinggi ${nf(d.tinggi)} m`], ['Tanah', T.pil.tanah[1][d.tanah]], ...akhir];
}

const sel = (k, label, body) => `<label class="pr-f"><span>${label}</span><select data-plan="${k}">${body}</select></label>`;
function planGedung(v) {
  return sel('crane', 'Tower crane', options(TOWER, v.crane, (c) => c.name)) + sel('pos', 'Posisi tiang', options(POSISI, v.pos, (x) => x[0])) + sel('bagi', 'Cara mengangkat', options(BAGI, v.bagi))
    + sel('jam', 'Jam kerja per hari', options(JAM, v.jam, (x) => x.label)) + sel('batas', 'Hentikan crane bila angin di atas', ANGIN_G.map((x) => option(x, `${x} km/jam`, v.batas)).join(''))
    + sel('zona', 'Pengaman ayunan', options(PEMBATAS, v.zona, (x) => x.label)) + sel('kru', 'Kru angkat', options(KRU, v.kru, (x) => x.label));
}
function planJembatan(p, v) {
  const s = liftSpec(p), eq = EQUIP[v.equip];
  return sel('equip', 'Crane', s.equip.map((k) => option(k, EQUIP[k].name, v.equip)).join('')) + sel('method', 'Metode', s.methods.filter((k) => methodFits(k, eq)).map((k) => option(k, METHODS[k].label, v.method)).join(''))
    + sel('radius', 'Radius, posisi, dan daya dukung tanah', s.radii.map((r) => option(r.r, `${r.r} m, ${r.note}, ${r.soil} kPa`, v.radius)).join('')) + sel('mat', 'Alas crane', options(MATS, v.mat, (x) => x.label))
    + sel('rig', 'Rigging', s.rigs.map((k) => option(k, RIGS[k].label, v.rig)).join('')) + sel('nights', `Jumlah ${esc(s.window.unit)} per minggu`, s.window.opts.map((x) => option(x, x, v.nights)).join(''))
    + sel('batas', 'Hentikan crane bila angin di atas', ANGIN_J.map((x) => option(x, `${x} km/jam`, v.batas)).join('')) + sel('kru', 'Kru angkat', options(KRU, v.kru, (x) => x.label));
}

/** Tabel beban dan hitungan langsung. Menampilkan angka saja; pemain sendiri yang membandingkannya dengan syarat. */
function viewLive() {
  const p = P(), plan = isian().plan, h = hitung(p, plan), gedung = TEMPLATES[p.tpl].jenis === 'gedung';
  const chart = (gedung ? TOWER[plan.crane] : EQUIP[plan.equip]).chart;
  const cell = [['Beban total' + (h.n === 2 ? ' per crane' : ''), `${nf(h.total)} t`], ['Radius terjauh', `${nf(h.radius)} m`], ['Kapasitas di radius itu', h.cap ? `${nf(h.cap)} t` : 'di luar tabel'],
    ...(gedung ? [['Angkatan per jam', nf(h.perJam)]] : [['Tekanan ke tanah', `${h.tekanan} kPa`], ['Batas angin tabel', `${h.batasAngin} km/jam`]]), ['Durasi', `${nf(h.minggu)} minggu`], ['Biaya', `Rp${nf(h.biaya, 0)} jt`]];
  return `<div class="pr-facts pr-live">${cell.map(([k, x]) => `<div><span>${k}</span><b>${x}</b></div>`).join('')}</div>
    <details class="pr-chart"><summary>Tabel beban crane ini</summary><div class="pr-scroll"><table><tr><th>Radius (m)</th>${chart.map(([r]) => `<td class="num">${r}</td>`).join('')}</tr><tr><th>Kapasitas (t)</th>${chart.map(([, c]) => `<td class="num">${nf(c, 2)}</td>`).join('')}</tr></table></div></details>`;
}

function denah(d, plan) {
  const G = geometri(d, plan.pos), h = hitung(P(), plan), jib = TOWER[plan.crane].jib;
  const R = Math.max(G.hx, G.hy) + 34, f = R / 22;
  const t = (x, y, s, c = '') => `<text x="${x}" y="${y}" font-size="${f}" class="pr-t ${c}">${s}</text>`;
  const z = G.zona && ({ timur: [G.zona.x, -R, R, 2 * R], barat: [-R, -R, R + G.zona.x, 2 * R], utara: [-R, -R, 2 * R, R + G.zona.y], selatan: [-R, G.zona.y, 2 * R, R] })[G.zona.sisi];
  const zt = G.zona && ({ timur: [Math.min(G.zona.x + f * 3, R - f * 3), -R + f * 2], barat: [Math.max(G.zona.x - f * 3, -R + f * 3), -R + f * 2], utara: [0, G.zona.y - f], selatan: [0, G.zona.y + f * 1.6] })[G.zona.sisi];
  return `<svg viewBox="${-R} ${-R} ${2 * R} ${2 * R}" role="img" aria-label="Denah: tiang di ${esc(POSISI[plan.pos][0].toLowerCase())}, radius terjauh ${nf(h.radius)} meter, jib ${jib} meter">
    ${z ? `<rect x="${z[0]}" y="${z[1]}" width="${z[2]}" height="${z[3]}" class="pr-zona"/>${t(zt[0], zt[1], 'Zona larangan', 'z')}` : ''}
    <rect x="${-G.hx}" y="${-G.hy}" width="${2 * G.hx}" height="${2 * G.hy}" class="mass" style="cursor:default"/>${t(0, 0, 'Gedung')}
    <circle cx="${G.tiang.x}" cy="${G.tiang.y}" r="${jib}" class="pr-jib"/><circle cx="${G.tiang.x}" cy="${G.tiang.y}" r="${h.radius}" class="pr-rad"/>
    <rect x="${G.ambil.x - 2}" y="${G.ambil.y - 2}" width="4" height="4" class="pr-ambil"/>${t(G.ambil.x, G.ambil.y + f * 1.9 + 1, 'Bongkar material')}
    <rect x="${G.tiang.x - 1.2}" y="${G.tiang.y - 1.2}" width="2.4" height="2.4" class="pr-tiang"/>
  </svg><div class="legend"><span><i class="pr-l1"></i>Radius kerja terjauh</span><span><i class="pr-l2"></i>Ujung jib</span><span>Utara di atas</span></div>`;
}

async function nilai() {
  const v = isian(), p = P(), kosong = p.soal.findIndex((q, i) => !Number.isInteger(v.answers[i]));
  if (kosong >= 0) {
    S.msg = `Soal ${kosong + 1} belum dijawab.`; render();
    const el = app.querySelector(`[data-q="${kosong}"]`); el.closest('fieldset').scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true });
    return;
  }
  const rec = { kode: S.main.kode, plan: clone(v.plan), answers: p.soal.map((q, i) => v.answers[i]) };
  S.msg = ''; S.hasil = null;
  if (S.main.uji) S.hasil = { hasil: score(S.main.penuh, rec.plan, rec.answers), uji: true };
  else {
    S.sibuk = true; render();
    try {
      const r = await send('proyek-nilai', rec);
      if (r.status === 200) {
        S.hasil = r.json; S.main.papan = r.json.papan; S.main.saya = r.json.saya;
        if (!S.main.masuk) GUEST.add(rec);
      } else S.msg = errText(r);
    } catch (e) { S.msg = NETWORK; }
    S.sibuk = false;
  }
  S.jawab = rec.answers;
  render();
  if (!S.hasil) return;
  document.getElementById('hasil').scrollIntoView({ block: 'start' });
  if (S.hasil.hasil.passed) celebrate({ level: TEMPLATES[p.tpl].level, total: S.hasil.hasil.total, proyek: true });
}

function viewHasil() {
  const { hasil: r, uji, dicatat, author } = S.hasil, p = P();
  const catatan = uji || author ? 'Percobaan pembuat tidak masuk papan skor.' : dicatat ? `Tercatat di papan skor proyek ini. Skor terbaik Anda ${S.hasil.saya.best}.` : 'Masuk dengan Google supaya skor ini tercatat di papan skor proyek.';
  return `<div class="stack"><section class="card ars-score ${r.passed ? 'pass' : 'fail'}"><div class="row"><div class="ars-big">${r.total}<small>/100</small></div><div class="pr-grow"><div class="ars-grade">${r.passed ? 'Lulus' : 'Belum lulus'}</div><div class="muted small">${catatan}</div></div>${!uji && !author && !dicatat ? `<a class="btn" href="${esc(loginUrl())}">Masuk</a>` : ''}</div>
      ${r.fatal.length ? `<p class="ars-cap"><b>Pelanggaran fatal:</b> ${esc(r.fatal.join(', '))}. Skor dibatasi 60 sampai ini diperbaiki.</p>` : ''}</section>
    <section class="card"><h3>Rencana</h3><div class="ars-crit">${r.kriteria.map((k) => `<details class="${k.ok ? 'ok' : k.poin > 0 ? 'mid' : 'bad'}" ${k.ok ? '' : 'open'}><summary><span>${k.ok ? '✓' : '✗'} ${esc(k.title)}${k.fatal ? ' (fatal)' : ''}</span><span class="ars-cp">${nf(k.poin)} / ${nf(k.max)}</span></summary><div class="ars-cd"><div><span class="k">Hasil Anda</span>${esc(k.hasil)}</div><div><span class="k">Syarat</span>${esc(k.syarat)}</div><p class="muted">${esc(k.alasan)}</p></div></details>`).join('')}</div></section>
    <section class="card"><h3>Kejadian lapangan</h3><div class="ars-crit">${r.soal.map((s, i) => `<details class="${s.nilai === 'tepat' ? 'ok' : s.nilai === 'kurang' ? 'mid' : 'bad'}" open><summary><span>Soal ${i + 1}: ${esc(s.nilai ? NILAI[s.nilai].label : 'Tidak dijawab')}</span><span class="ars-cp">${nf(s.poin)} / ${nf(s.max)}</span></summary><div class="ars-cd">${S.jawab && Number.isInteger(S.jawab[i]) ? `<div><span class="k">Jawaban Anda</span>${esc(p.soal[i].opsi[S.jawab[i]].teks)}</div>` : ''}<p>${esc(s.alasan)}</p>${s.biaya || s.hari ? `<p class="muted small">Dampak: ${[s.biaya && `biaya +Rp${nf(s.biaya)} jt`, s.hari && `waktu +${s.hari} hari`].filter(Boolean).join(', ')}</p>` : ''}</div></details>`).join('')}</div></section>
    ${uji ? '<button class="btn" data-action="draft-buka" style="align-self:flex-start">← Kembali ke formulir</button>' : ''}</div>`;
}

/* ---------------- aksi ---------------- */

const kosongOpsi = (nilai) => ({ teks: '', nilai, alasan: '', biaya: 0, hari: 0 });
const goHome = () => { S.screen = 'home'; S.main = null; S.hasil = null; S.msg = ''; S.hapus = null; history.replaceState(null, '', '/proyek/'); render(true); };

app.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.dataset.form === 'kode') openCode(e.target.elements.kode.value); });
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-action]');
  if (!t || t.disabled) return;
  const a = t.dataset.action, d = D(), i = Number(t.dataset.i), kode = t.dataset.kode;
  if (a === 'home') { goHome(); if (S.akun === 'on') { await loadMine(); if (S.screen === 'home') render(); } }
  else if (a === 'tpl') { L.draft = starter(t.dataset.tpl); delete L.main.uji; save(); S.cek = null; S.msg = ''; S.screen = 'buat'; render(true); }
  else if (a === 'draft-buka') { S.main = null; S.hasil = null; S.cek = null; S.msg = ''; S.screen = 'buat'; render(true); }
  else if (a === 'soal-tambah') { d.soal.push({ teks: '', opsi: [kosongOpsi('tepat'), kosongOpsi('salah')] }); save(); render(); }
  else if (a === 'soal-hapus') { d.soal.splice(i, 1); save(); render(); }
  else if (a === 'opsi-tambah') { d.soal[i].opsi.push(kosongOpsi('salah')); save(); render(); }
  else if (a === 'opsi-hapus') { d.soal[i].opsi.splice(Number(t.dataset.j), 1); save(); render(); }
  else if (a === 'uji') {
    const p = cleanProject(d);
    // isian percobaan lama bisa menunjuk ke pilihan yang sudah dihapus
    if (L.main.uji) L.main.uji.answers = p.soal.map((q, k) => (L.main.uji.answers[k] < q.opsi.length ? L.main.uji.answers[k] : null));
    startPlay({ uji: true, project: p, penuh: p });
  }
  else if (a === 'terbit') terbit();
  else if (a === 'nilai') nilai();
  else if (a === 'buka') openCode(kode);
  else if (a === 'bagikan') { S.baru = S.saya.projects.find((x) => x.kode === kode); S.screen = 'bagi'; render(true); }
  else if (a === 'copy') {
    const say = (x) => { document.getElementById('copy-msg').textContent = x; };
    const manual = () => { const el = document.getElementById('tautan'); el.focus(); el.select(); say('Tekan lama atau Ctrl+C untuk menyalin.'); };
    if (navigator.clipboard) navigator.clipboard.writeText(t.dataset.text).then(() => say('Disalin.'), manual); else manual();
  }
  else if (a === 'hapus') { S.hapus = kode; render(); }
  else if (a === 'hapus-batal') { S.hapus = null; render(); }
  else if (a === 'salin-proyek' || a === 'tutup' || a === 'hapus-ya') {
    try {
      const r = a === 'salin-proyek' ? await get(`proyek?kode=${kode}&penuh=1`) : a === 'tutup' ? await send('proyek-ubah', { kode, open: t.dataset.open === '1' }) : await send('proyek-hapus', { kode });
      if (r.status !== 200) { S.msg = errText(r); render(); return; }
      if (a === 'salin-proyek') { L.draft = cleanProject(r.json.project); save(); S.cek = null; S.msg = ''; S.screen = 'buat'; render(true); return; }
      if (a === 'hapus-ya') { delete L.main[kode]; save(); if (S.screen === 'main') goHome(); }
      S.hapus = null; S.msg = '';
      await loadMine();
    } catch (err) { S.msg = NETWORK; }
    render();
  }
});

app.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset.in) return;
  setPath(el.dataset.in, el.value);
  save(); jadwalCek();
});
app.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.in && el.dataset.num !== undefined) {
    // angka di luar rentang dijepit, dan pemain langsung melihat nilai yang dipakai
    const v = el.dataset.in.split('.').reduce((o, k) => o[k], cleanProject(D()));
    setPath(el.dataset.in, v); el.value = v;
    save(); jadwalCek();
  } else if (el.dataset.plan) {
    const v = isian();
    v.plan = cleanPlan(P(), { ...v.plan, [el.dataset.plan]: el.value });
    save();
    if (el.dataset.plan === 'equip') { render(); app.querySelector('[data-plan="equip"]').focus({ preventScroll: true }); return; } // pilihan metode mengikuti alat
    document.getElementById('live').innerHTML = viewLive();
    const dn = document.getElementById('denah');
    if (dn) dn.innerHTML = denah(P().data, v.plan);
  } else if (el.dataset.q) {
    isian().answers[Number(el.dataset.q)] = Number(el.value);
    save();
    el.closest('fieldset').querySelectorAll('.pr-jwb').forEach((x) => x.classList.toggle('on', x.contains(el)));
  }
});

/* ---------------- mulai ---------------- */

if (L.draft) L.draft = cleanProject(L.draft);
render();
const awal = new URLSearchParams(location.search).get('kode');
loadMine().then(() => (awal ? openCode(awal) : render()));
