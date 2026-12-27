// Halaman Wall of Fame publik yang dirender di server, untuk pengunjung tanpa login dan mesin pencari.
//
// Isinya hanya nama tampilan pemain (nama depan dan inisial), skor, jumlah level lulus, dan lencana
// dan waktu bermain (store.publicFame). Tidak ada email, id akun, foto, atau tautan media sosial.
// Pemilik (OWNER_EMAILS) yang sedang masuk melihat satu bagian tambahan: percobaan ke berapa tiap pemain lolos.
//
// Menambah gim baru (mis. BIMSim): tambahkan satu entri di FAME_APPS (judul, deskripsi, jalur, nama level, kunci
// app di store.fame), lalu buat berkas functions/<jalur>/wall-of-fame/index.js berisi
//   export const onRequestGet = famePageHandler('<kunci>');
// dan tambahkan alamatnya ke PUBLIC di functions/_middleware.js, robots.txt, dan sitemap.xml.

import * as store from './store.js';
import { fmtClock } from '../../js/speed.js';
import { readSession, isOwner } from './auth.js';
import { PATHS, SCENARIOS, ROLES } from '../../js/data.js';
import { achievementById, playableAs } from '../../js/progress.js';
import * as ARS from '../../arsitek/js/engine.js';
import * as BIM from '../../bim/js/engine.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const FAME_APPS = {
  ps: {
    store: 'ps',
    name: 'Project Sim',
    path: '/wall-of-fame',
    proyek: true, // ajakan ke /proyek/
    play: '/',
    title: 'Wall of Fame Project Sim: Papan Peringkat Game Simulasi Manajemen Proyek Konstruksi',
    h1: 'Wall of Fame Project Sim',
    description: 'Papan peringkat pemain Project Sim, game simulasi manajemen proyek konstruksi gratis dari Octonaut Academy. Lihat skor terbaik tiap level Gedung Tinggi, Jalan & Jembatan, Bendungan, Erection Girder, dan Site Facility.',
    intro: 'Project Sim adalah game simulasi manajemen proyek konstruksi berbahasa Indonesia. Pemain berperan sebagai Project Manager, Kepala Lapangan, atau Manajer Gudang, menyusun jadwal dan risk register, lalu menghadapi masalah lapangan minggu demi minggu. Setiap keputusan dinilai dengan kurva S, EVM (SPI dan CPI), mutu, K3, dan logistik. Di halaman ini tercatat pemain terbaik dan juara setiap level.',
    keywords: 'simulasi manajemen proyek, game manajemen proyek konstruksi, project manager konstruksi, kurva S, EVM, SPI CPI, K3 konstruksi, latihan site manager, Octonaut',
    genre: 'Simulasi manajemen proyek konstruksi',
    roles: Object.values(ROLES).map((r) => ({ id: r.id, name: r.short })), // filter ?peran= dan gelar juara
    playableAs,
    scns: () => PATHS.flatMap((p) => p.scns),
    paths: () => PATHS.map((p) => ({ name: p.name, scns: p.scns })),
    levelName: (k) => (SCENARIOS[k] && SCENARIOS[k].scenario ? SCENARIOS[k].scenario.short : k),
    badge: (id) => { const a = achievementById(id); return a ? `${a.icon} ${a.name}` : ''; },
    other: { href: '/arsitek/wall-of-fame', text: 'Wall of Fame ArsitekSim' },
  },
  ars: {
    store: 'ars',
    name: 'ArsitekSim',
    path: '/arsitek/wall-of-fame',
    play: '/arsitek/',
    title: 'Wall of Fame ArsitekSim: Peringkat Latihan Arsitek dan Persiapan STRA',
    h1: 'Wall of Fame ArsitekSim',
    description: 'Papan peringkat ArsitekSim, latihan arsitek gratis untuk persiapan STRA dari Octonaut Academy: KDB, KLB, KDH dan GSB, aksesibilitas, keselamatan kebakaran, dan bangunan gedung hijau.',
    intro: 'ArsitekSim adalah latihan skenario arsitek berbahasa Indonesia untuk persiapan STRA. Pemain menerima brief dan aturan, merancang sendiri, lalu rancangannya diperiksa per kriteria lengkap dengan acuan peraturan: tapak dan regulasi (KDB, KLB, KDH, GSB), aksesibilitas (ram, toilet, parkir disabilitas), keselamatan kebakaran (eksit dan jarak tempuh), serta sustainability (OTTV dan bangunan gedung hijau). Di halaman ini tercatat arsitek terbaik dan juara setiap level.',
    keywords: 'latihan STRA arsitek, simulasi arsitek, KDB KLB KDH GSB, aksesibilitas bangunan, keselamatan kebakaran gedung, OTTV, bangunan gedung hijau, Octonaut',
    genre: 'Simulasi desain arsitektur',
    scns: () => ARS.ALL_SCNS,
    paths: () => ARS.PATHS.map((p) => ({ name: `${p.icon || ''} ${p.name}`.trim(), scns: p.scns })),
    levelName: (k) => (ARS.SCENARIOS[k] ? ARS.SCENARIOS[k].short : k),
    badge: (id) => { const a = ARS.achievementById(id); return a ? `${a.icon} ${a.name}` : ''; },
    other: { href: '/wall-of-fame', text: 'Wall of Fame Project Sim' },
  },
  bim: {
    store: 'bim',
    name: 'BIMSim',
    path: '/bim/wall-of-fame',
    play: '/bim/',
    title: 'Wall of Fame BIMSim: Peringkat Latihan BIM Modeller, Coordinator, dan Manager',
    h1: 'Wall of Fame BIMSim',
    description: 'Papan peringkat BIMSim, latihan BIM gratis berbahasa Indonesia dari Octonaut Academy untuk peran BIM Modeller, BIM Coordinator, dan BIM Manager: IFC, clash detection, CDE, BEP, TIDP dan MIDP.',
    intro: 'BIMSim adalah latihan peran BIM berbahasa Indonesia. Pemain memilih jalur BIM Modeller (kelas dan properti IFC, cek model, penamaan container), BIM Coordinator (memilah clash, QC container di CDE, review model terfederasi, LOIN), atau BIM Manager (BEP yang menjawab EIR, TIDP dan MIDP, alur persetujuan CDE). Setiap isian diperiksa per kriteria lengkap dengan penjelasannya. Di halaman ini tercatat pemain terbaik dan juara setiap level.',
    keywords: 'latihan BIM, BIM modeller, BIM coordinator, BIM manager, IFC, clash detection, CDE ISO 19650, BEP EIR, TIDP MIDP, Octonaut',
    genre: 'Simulasi Building Information Modeling',
    scns: () => BIM.ALL_SCNS,
    paths: () => BIM.PATHS.map((p) => ({ name: `${p.icon || ''} ${p.name}`.trim(), scns: p.scns })),
    levelName: (k) => (BIM.SCENARIOS[k] ? BIM.SCENARIOS[k].short || BIM.SCENARIOS[k].title : k),
    badge: (id) => { const a = BIM.achievementById(id); return a ? `${a.icon} ${a.name}` : ''; },
    other: { href: '/wall-of-fame', text: 'Wall of Fame Project Sim' },
  },
};

const fmtDate = (ms) => {
  if (!ms) return '';
  try { return new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }); } catch (e) { return ''; }
};

/** Ajakan ke proyek buatan pemain. Formulir GET biasa, karena halaman ini tanpa JavaScript. */
const PROYEK_OFFER = `<section class="card" id="proyek-pemain"><h2>🛠️ Proyek buatan pemain</h2><p>Punya kode undangan? Mainkan proyek gedung atau jembatan buatan pemain lain tanpa login. Pemain yang sudah lulus Level 5 di jalur mana pun bisa membuat proyek sendiri dan mengundang pemain.</p>
<form class="kode" action="/proyek/" method="get"><input name="kode" aria-label="Kode undangan" placeholder="Contoh: K7M2QX" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="120" required><button class="cta">Mainkan →</button><a class="cta ghost" href="/proyek/">Buat atau lihat proyek</a></form></section>`;

/** Bagian khusus pemilik. tries = hasil store.passTries. */
function triesSection(A, tries) {
  const label = {};
  for (const p of A.paths()) p.scns.forEach((k, i) => { label[k] = `${p.name}, Level ${i + 1}: ${A.levelName(k)}`; });
  const text = ({ min, max }) => (min === max ? `<b>${max}</b>` : `<b>${min} sampai ${max}</b>`);
  const rows = tries.flatMap((p) => p.levels.map((l, i) => `<tr>${i ? '' : `<th scope="rowgroup" rowspan="${p.levels.length}">${esc(p.name)}</th>`}<td>${esc(label[l.scn] || l.scn)}</td><td class="n">${text(l.tries)}</td><td class="n">${esc(fmtDate(l.tries.at))}</td></tr>`));
  const vague = tries.some((p) => p.levels.some((l) => l.tries.min !== l.tries.max));
  return `<section class="card" id="percobaan"><h2>🛡 Percobaan hingga lolos</h2><p class="muted">Hanya terlihat oleh pemilik. Yang dihitung adalah permainan yang diselesaikan dan tercatat di akun, dari semua peran, sampai skor 80 pertama di level itu.${vague ? ' Rentang seperti "1 sampai 3" berarti level itu lolos sebelum pencatatan ini ada, jadi angka pastinya tidak tersimpan.' : ''}</p>
${rows.length ? `<div class="scroll"><table><thead><tr><th scope="col">Pemain</th><th scope="col">Level</th><th scope="col" class="n">Percobaan</th><th scope="col" class="n">Pertama lolos</th></tr></thead><tbody>
${rows.join('\n')}
</tbody></table></div>` : '<p class="empty">Belum ada pemain yang lolos level.</p>'}</section>`;
}

/**
 * HTML lengkap halaman Wall of Fame publik. F = hasil store.publicFame, atau null bila database belum tersedia.
 * tries hanya diisi untuk pemilik. peran = isi ?peran=; yang tidak dikenal menampilkan papan gabungan.
 */
export function famePageHtml(key, F, origin, tries = null, peran = null) {
  const A = FAME_APPS[key];
  const url = origin + A.path;
  const roles = (A.roles || []).filter((r) => F && F.byRole && F.byRole[r.id]);
  const role = roles.find((r) => r.id === peran) || null;
  const B = role ? F.byRole[role.id] : F;
  const players = (B && B.players) || [];
  const lv = (B && B.levels) || {};
  const fast = (B && B.fast) || {};
  const everyone = (F && F.players) || []; // data terstruktur selalu memakai papan gabungan, sama dengan canonical
  const roleShort = (id) => (roles.find((r) => r.id === id) || {}).name || '';
  const recent = ((F && F.recent) || []).slice(0, 10);

  const champions = roles.length ? `<section class="card" id="juara-peran"><h2>Juara per peran</h2><ul class="titles">${roles.map((r) => {
    const w = F.byRole[r.id].players[0];
    return `<li><span class="lvn">👑 ${esc(r.name)} Terbaik</span>${w && w.passed ? `<b>${esc(w.name)}</b> <span class="muted">${w.passed} level lulus · ${w.points} poin</span>` : '<span class="muted">Belum ada juara</span>'}</li>`;
  }).join('')}</ul></section>` : '';
  const filter = roles.length ? `<nav class="filter" aria-label="Saring menurut peran">${[{ id: '', name: 'Semua peran' }, ...roles].map((r) => `<a href="${esc(A.path + (r.id ? `?peran=${r.id}` : ''))}#papan"${(role ? role.id : '') === r.id ? ' aria-current="true"' : ''}>${esc(r.name)}</a>`).join('')}</nav>` : '';

  const table = players.length
    ? `<table><caption>Peringkat pemain ${esc(A.name)}${role ? ` sebagai ${esc(role.name)}` : ''}</caption><thead><tr><th scope="col">#</th><th scope="col">Pemain</th><th scope="col" class="n">Level lulus</th><th scope="col" class="n">Total poin</th><th scope="col" class="n">⚡ Bonus</th>${role ? '' : '<th scope="col" class="n">Lencana</th>'}</tr></thead><tbody>
${players.map((p) => `<tr><td>${p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : p.rank}</td><td>${esc(p.name)}${(p.titles || []).map((t) => ` <span class="title">👑 ${esc(roleShort(t))} Terbaik</span>`).join('')}</td><td class="n">${p.passed}</td><td class="n">${p.points}</td><td class="n">${p.bonus ? `+${p.bonus}` : ''}</td>${role ? '' : `<td class="n">${p.badges}</td>`}</tr>`).join('\n')}
</tbody></table>`
    : `<p class="empty">Belum ada ${role ? esc(role.name) : 'pemain'} yang tercatat. Jadilah yang pertama!</p>`;

  const champs = A.paths().filter((p) => !role || p.scns.some((k) => A.playableAs(k, role.id))).map((p) => `<section class="path"><h3>${esc(p.name)}</h3><ol class="lv">
${p.scns.map((k, i) => { const list = lv[k] || []; return `<li><span class="lvn">Level ${i + 1}: ${esc(A.levelName(k))}</span> ${list.length ? list.map((x, j) => `<span class="champ">${['🥇', '🥈', '🥉'][j]} ${esc(x.name)} <b>${x.best}</b>${x.ms ? ` <span class="muted">${fmtClock(x.ms)}</span>` : ''}${!role && roleShort(x.role) ? ` <span class="muted">${esc(roleShort(x.role))}</span>` : ''}</span>`).join(' ') : '<span class="muted">Belum ada juara</span>'}${fast[k] ? `<div class="fast">⚡ Tercepat: ${fast[k].map((x) => `<span class="champ">${esc(x.name)} <b>${fmtClock(x.ms)}</b></span>`).join(' ')}</div>` : ''}</li>`; }).join('\n')}
</ol></section>`).join('\n');

  const rec = recent.length
    ? `<ul class="recent">${recent.map((r) => `<li>${esc(r.name)} meraih <b>${esc(A.badge(r.id) || r.id)}</b>${r.at ? ` <span class="muted">· ${esc(fmtDate(r.at))}</span>` : ''}</li>`).join('')}</ul>`
    : '<p class="muted">Belum ada pencapaian yang tercatat.</p>';

  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'WebPage', name: A.title, description: A.description, url, inLanguage: 'id-ID',
      isPartOf: { '@type': 'WebSite', name: 'Octonaut Academy', url: 'https://octonaut.id/' },
      about: { '@type': 'VideoGame', name: A.name, url: origin + A.play, genre: A.genre, inLanguage: 'id-ID', isAccessibleForFree: true, gamePlatform: 'Web browser', applicationCategory: 'Game', publisher: { '@type': 'Organization', name: 'Octonaut', url: 'https://octonaut.id/' } },
      mainEntity: { '@type': 'ItemList', name: `Peringkat pemain ${A.name}`, numberOfItems: everyone.length, itemListElement: everyone.slice(0, 10).map((p) => ({ '@type': 'ListItem', position: p.rank, name: `${p.name}: ${p.passed} level lulus, ${p.points} poin` })) },
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Octonaut', item: 'https://octonaut.id/' },
        { '@type': 'ListItem', position: 2, name: A.name, item: origin + A.play },
        { '@type': 'ListItem', position: 3, name: 'Wall of Fame', item: url },
      ],
    },
  ];

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(A.title)}</title>
<meta name="description" content="${esc(A.description)}">
<meta name="keywords" content="${esc(A.keywords)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(url)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:locale" content="id_ID">
<meta property="og:site_name" content="Octonaut Academy">
<meta property="og:title" content="${esc(A.title)}">
<meta property="og:description" content="${esc(A.description)}">
<meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>
@font-face{font-family:'Plus Jakarta Sans';font-weight:200 800;font-display:swap;src:url(/assets/fonts/plus-jakarta-sans-latin-wght-normal.woff2) format('woff2')}
*{box-sizing:border-box}
body{margin:0;font-family:'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',sans-serif;color:#E6EAF5;background:linear-gradient(180deg,#1A2040,#141932) fixed;line-height:1.6}
a{color:#A9C4F5}
header,main,footer{max-width:920px;margin:0 auto;padding:16px}
.brand{font-weight:700;letter-spacing:.14em;font-size:12px;color:#F3D59B;text-decoration:none}
h1{font-size:clamp(28px,6vw,42px);line-height:1.1;margin:8px 0 6px;letter-spacing:-.02em;color:#fff}
h2{font-size:22px;margin:28px 0 10px;color:#fff}
h3{font-size:17px;margin:18px 0 6px;color:#F3D59B}
.lede{color:#C9D2EA;margin:0 0 14px}
.cta{display:inline-block;font-weight:700;background:#F2C98A;color:#1A2040;text-decoration:none;border-radius:999px;padding:10px 18px;margin:4px 8px 4px 0}
.cta.ghost{background:transparent;color:#F2C98A;border:1px solid #F2C98A}
.card{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:14px 16px;margin:12px 0}
table{width:100%;border-collapse:collapse;font-size:15px}
caption{text-align:left;color:#A3AECB;font-size:13px;padding-bottom:6px}
th,td{padding:8px 6px;border-bottom:1px solid rgba(255,255,255,.1);text-align:left}
.n{text-align:right}
.scroll{overflow-x:auto}
th[scope=rowgroup]{vertical-align:top}
ol.lv{list-style:none;padding:0;margin:0}
ol.lv li{padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08)}
.lvn{display:block;font-size:14px;color:#C9D2EA}
.champ{display:inline-block;margin-right:10px}
.muted,.empty{color:#A3AECB}
.fast{font-size:14px;color:#C9D2EA}
ul.recent{padding-left:18px}
.titles{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
.title{display:inline-block;font-size:12px;font-weight:600;color:#F3D59B;border:1px solid rgba(243,213,155,.4);border-radius:999px;padding:1px 8px}
.filter{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
.filter a{border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:6px 14px;font-size:14px;text-decoration:none;color:#E6EAF5}
.filter a[aria-current]{background:#F2C98A;border-color:#F2C98A;color:#1A2040;font-weight:700}
#proyek-pemain h2{margin-top:4px}
.kode{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.kode input{flex:1 1 200px;max-width:280px;min-width:0;font:inherit;color:#fff;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:9px 16px}
.kode input::placeholder{color:#A3AECB;opacity:1}
button.cta{font:inherit;font-weight:700;border:0;cursor:pointer}
.kode .cta{margin:0}
footer{font-size:13px;color:#A3AECB}
</style>
</head>
<body>
<header>
<a class="brand" href="https://octonaut.id/">OCTONAUT ACADEMY</a>
<nav aria-label="Remah roti" class="muted" style="font-size:13px"><a href="https://octonaut.id/">Octonaut</a> › <a href="${esc(A.play)}">${esc(A.name)}</a> › Wall of Fame</nav>
</header>
<main>
<h1>🏆 ${esc(A.h1)}</h1>
<p class="lede">${esc(A.intro)}</p>
<p><a class="cta" href="${esc(A.play)}">Main gratis sekarang, tanpa login →</a><a class="cta ghost" href="${esc(A.other.href)}">${esc(A.other.text)}</a></p>
${A.proyek ? PROYEK_OFFER : ''}
${F ? '' : '<p class="card muted">Papan peringkat sedang tidak bisa dimuat. Coba lagi nanti.</p>'}
${champions}
<section class="card" id="papan"><h2>Pemain terbaik ${esc(A.name)}</h2>${filter}${table}</section>
${tries ? triesSection(A, tries) : ''}
<section class="card"><h2>Juara tiap level${role ? `: ${esc(role.name)}` : ''}</h2><p class="muted">Angka tebal adalah skor, di sebelahnya waktu bermain (menit:detik). Bila skornya sama, yang lebih cepat di atas. Bonus kecepatan dicatat terpisah dan tidak menambah skor.</p>${champs}</section>
<section class="card"><h2>Pencapaian terbaru</h2>${rec}</section>
<section class="card"><h2>Cara masuk Wall of Fame</h2><p>Mainkan Level 1 di jalur mana pun tanpa login. Raih skor minimal 80 untuk lulus, lalu masuk dengan akun Google untuk menyimpan skor, membuka level berikutnya, dan tampil di papan ini. Yang tampil hanya nama depan dan inisial nama belakang. Pemain bisa memilih tidak tampil kapan saja.</p></section>
</main>
<footer><a href="https://octonaut.id/">octonaut.id</a> · <a href="${esc(A.play)}">${esc(A.name)}</a> · <a href="/privacy.html">Privasi</a></footer>
</body>
</html>`;
}

/** Handler Pages Function untuk halaman Wall of Fame publik sebuah gim. */
export function famePageHandler(key) {
  return async ({ request, env }) => {
    const A = FAME_APPS[key];
    const { origin, searchParams } = new URL(request.url);
    let F = null;
    let tries = null;
    const who = await readSession(request, env);
    const owner = !!who && isOwner(who.email, env);
    const db = env && env.DB;
    if (db && typeof db.prepare === 'function') {
      try { await store.ensureSchema(db); F = await store.publicFame(db, A.scns(), A.store, (A.roles || []).map((r) => r.id)); } catch (e) { F = null; }
      if (F && owner) {
        try { tries = await store.passTries(db, A.scns(), A.store); } catch (e) { console.error('projectsim passTries', e && e.message); }
      }
    }
    return new Response(request.method === 'HEAD' ? null : famePageHtml(key, F, origin, tries, searchParams.get('peran')), {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': owner ? 'private, no-store' : 'public, max-age=300', vary: 'Cookie' },
    });
  };
}
