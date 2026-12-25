// Tantangan skor ke teman, dipakai bersama oleh Project Sim, ArsitekSim, dan BIMSim.
//
// Pemain yang lulus mengirim tautan /?tantang=<level>&dari=<nama tampilan>&peran=<peran>&skor=<angka>. Teman yang
// membukanya langsung bisa memainkan level itu, juga bila level itu masih terkunci baginya atau ia belum masuk.
// Main di level yang masih terkunci hanya PERCOBAAN: skornya dibandingkan dengan target, tetapi tidak dicatat, tidak
// membuka level, dan tidak memberi pencapaian. Aturan naik level di server (js/progress.js) tidak berubah.
//
// Isi tautan bisa diubah siapa saja, jadi angkanya hanya target yang ditampilkan, tidak pernah dicatat sebagai skor.

export const DUEL_PARAM = 'tantang';
const HOME = { ps: '/', ars: '/arsitek/', bim: '/bim/' };
const APP_NAME = { ps: 'Project Sim', ars: 'ArsitekSim', bim: 'BIMSim' };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Nama pengirim hanya diterima dalam bentuk nama tampilan Wall of Fame ("Budi S."), supaya tautan tidak bisa membawa teks bebas. */
export function cleanSender(v) {
  const s = String(v || '').trim();
  return /^[\p{L}\p{M}'’-]{1,24}\.?( \p{L}\.)?$/u.test(s) ? s : '';
}

/** Tantangan dari query string, atau null bila levelnya tidak dikenal atau skornya bukan 1 sampai 100. */
export function parseDuel(search, { known, roles = [] }) {
  const q = new URLSearchParams(search);
  const scn = q.get(DUEL_PARAM);
  const raw = q.get('skor') || '';
  const skor = /^\d{1,3}$/.test(raw) ? Number(raw) : 0;
  if (!scn || !known(scn) || skor < 1 || skor > 100) return null;
  const peran = q.get('peran');
  return { scn, skor, peran: roles.includes(peran) ? peran : null, dari: cleanSender(q.get('dari')) };
}

export function duelUrl(origin, app, { scn, skor, peran, dari }) {
  // skor ditaruh terakhir: aplikasi chat membuang titik di ujung tautan, padahal nama tampilan berakhir dengan titik
  const q = new URLSearchParams({ [DUEL_PARAM]: scn });
  if (cleanSender(dari)) q.set('dari', cleanSender(dari));
  if (peran) q.set('peran', peran);
  q.set('skor', String(skor));
  return origin + HOME[app] + '?' + q.toString();
}

/** Menang bila skornya lebih tinggi dan proyeknya tuntas. */
export const duelOutcome = (target, total, done = true) => (done && total > target ? 'menang' : done && total === target ? 'seri' : 'kalah');

const same = (a, b) => !!a && !!b && ['scn', 'skor', 'peran', 'dari'].every((k) => a[k] === b[k]);

/**
 * Tantangan yang sedang diterima, disimpan di perangkat supaya tetap ada setelah login atau muat ulang.
 * opts = { known(scn), roles }. `fresh` = tautannya baru dibuka di tab ini (bukan muat ulang atau kembali dari login).
 */
export function openDuel(app, opts) {
  const KEY = `projectsim_tantangan_${app}_v1`;
  let ch = null;
  try { ch = JSON.parse(localStorage.getItem(KEY)); } catch (e) { ch = null; }
  if (!ch || typeof ch !== 'object' || !opts.known(ch.scn)) ch = null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ch)); } catch (e) { /* penyimpanan penuh */ } };
  let fresh = false;
  const link = parseDuel(location.search, opts);
  if (link) {
    fresh = true;
    try { fresh = sessionStorage.getItem(KEY) !== location.search; sessionStorage.setItem(KEY, location.search); } catch (e) { /* abaikan */ }
    if (!same(ch, link)) ch = { ...link, best: null };
    ch.closed = false;
    save();
  }
  return {
    fresh,
    /** Tantangan yang masih tampil, atau null. */
    get: () => (ch && !ch.closed ? ch : null),
    /** Level ini boleh dibuka karena tantangan. */
    opens: (scn) => !!ch && !ch.closed && ch.scn === scn,
    /** Level ini pernah dibuka lewat tantangan (juga setelah kartunya ditutup, untuk permainan yang belum selesai). */
    covers: (scn) => !!ch && ch.scn === scn,
    record(scn, total, done = true) {
      if (!ch || ch.scn !== scn || !done) return;
      ch.best = Math.max(ch.best || 0, total);
      save();
    },
    close() {
      if (!ch) return;
      ch.closed = true;
      save();
      if (new URLSearchParams(location.search).has(DUEL_PARAM)) history.replaceState(null, '', location.pathname);
    },
  };
}

const who = (ch) => ch.dari || 'Teman Anda';

/** Penanda singkat target tantangan, untuk bilah atas selama bermain. */
export const duelChip = (ch) => `<span class="duel-chip" title="Tantangan dari ${esc(who(ch))}">⚔️ Target <b>${ch.skor}</b></span>`;

/**
 * Kartu tantangan yang diterima.
 * o = { level, pathName, title, roleName, locked, button (label tombol mulai; kosong = tanpa tombol), note }
 */
export function duelBanner(ch, o) {
  const won = ch.best !== null && duelOutcome(ch.skor, ch.best) === 'menang';
  return `<section class="card duel-in"><span class="duel-ic" aria-hidden="true">⚔️</span><div class="duel-t">
      <h2>${won ? `Tantangan ${esc(who(ch))} sudah Anda kalahkan!` : `${ch.dari ? `${esc(ch.dari)} menantang Anda` : 'Anda ditantang'}: kalahkan skor ${ch.skor}`}</h2>
      <div>${esc(o.pathName)} · Level ${o.level} · <b>${esc(o.title)}</b>${o.roleName ? `, sebagai ${esc(o.roleName)}` : ''}</div>
      ${ch.best !== null ? `<div class="small">Skor terbaik Anda di tantangan ini: <b>${ch.best}</b>${won ? ` dari target ${ch.skor}` : ''}.</div>` : ''}
      ${o.locked ? `<div class="muted small">Level ini belum terbuka untuk Anda, tetapi lewat tantangan ini bisa langsung dicoba. Skornya belum dicatat di Wall of Fame dan belum membuka level berikutnya.</div>` : ''}
      ${o.note ? `<div class="small duel-note">${esc(o.note)}</div>` : ''}
    </div><div class="row duel-b">${o.button ? `<button class="btn big" data-action="duel-play">${esc(won ? 'Main lagi' : o.button)}</button>` : ''}<button class="linkbtn" data-action="duel-close">Tutup</button></div></section>`;
}

/** Keterangan hasil percobaan di level yang masih terkunci. o = { level, guest } */
export const trialText = ({ level, guest }) => `Skor percobaan ini tidak dicatat karena Level ${level} belum terbuka untuk Anda. Untuk membukanya, raih skor 80 di Level ${level - 1}${guest ? ' dan masuk dengan Google' : ''}.`;

/** Perbandingan skor setelah level tantangan selesai. o = { total, done, start (HTML tombol ke level pertama yang belum lulus) } */
export function duelResult(ch, o) {
  const r = duelOutcome(ch.skor, o.total, o.done);
  const gap = ch.skor - o.total;
  const head = r === 'menang' ? `Anda mengalahkan ${esc(who(ch))}!` : r === 'seri' ? `Seri dengan ${esc(who(ch))}` : `${esc(who(ch))} masih unggul`;
  const text = r === 'menang' ? `Unggul ${-gap} poin.` : r === 'seri' ? 'Satu poin lagi untuk menang.' : gap >= 0 ? `Butuh ${gap + 1} poin lagi untuk menang. Coba ulangi levelnya.` : 'Skor Anda lebih tinggi, tetapi proyeknya belum tuntas.';
  return `<section class="card duel-in ${r}"><span class="duel-ic" aria-hidden="true">${r === 'menang' ? '🏆' : '⚔️'}</span><div class="duel-t"><h2>${head}</h2><div>${text}</div></div>
    <div class="duel-vs"><span><b>${o.total}</b>Anda</span><i>vs</i><span><b>${ch.skor}</b>${esc(who(ch))}</span></div>${o.start || ''}</section>`;
}

/** Teks ajakan yang dikirim bersama tautan. */
export const duelText = (o) => `Skor saya ${o.skor} di ${o.pathName} Level ${o.level} (${o.title}), ${APP_NAME[o.app]} Octonaut. Bisa kalahkan? Langsung main tanpa login: ${o.url}`;

/** Kartu "Tantang teman" setelah lulus. o = { app, scn, skor, peran, me ({ name, showInFame } atau null), level, pathName, title, back (tantangan yang dikalahkan) } */
export function duelCard(o) {
  const dari = o.me && o.me.showInFame !== false ? cleanSender(o.me.name) : '';
  const url = duelUrl(location.origin, o.app, { scn: o.scn, skor: o.skor, peran: o.peran, dari });
  const text = duelText({ ...o, url });
  const native = typeof navigator.share === 'function';
  return `<section class="card duel-out"><span class="duel-ic" aria-hidden="true">⚔️</span><div class="duel-t">
      <h3>${o.back ? `Tantang balik ${esc(who(o.back))}` : 'Tantang teman Anda'}</h3>
      <div class="muted small">Kirim tautan ini. Teman Anda langsung masuk ke Level ${o.level} dan mencoba mengalahkan skor <b>${o.skor}</b>, tanpa perlu login.${dari ? ` Nama Anda tampil sebagai <b>${esc(dari)}</b>` : ''}</div>
      <input class="duel-link" type="text" readonly value="${esc(url)}" aria-label="Tautan tantangan">
      <div class="row duel-btns"><a class="btn duel-wa" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer">Kirim lewat WhatsApp</a>
        <button class="btn ghost" data-action="duel-copy">Salin tautan</button>${native ? `<button class="btn ghost" data-action="duel-native" data-text="${esc(text)}">Bagikan lewat…</button>` : ''}
        <span class="small duel-msg" role="status"></span></div>
    </div></section>`;
}

/** Tombol di kartu "Tantang teman". Mengembalikan true bila aksinya ditangani di sini. */
export function handleDuelShare(btn) {
  const a = btn.dataset.action;
  if (a !== 'duel-copy' && a !== 'duel-native') return false;
  const card = btn.closest('.duel-out');
  const input = card.querySelector('.duel-link');
  const say = (t) => { card.querySelector('.duel-msg').textContent = t; };
  if (a === 'duel-native') navigator.share({ text: btn.dataset.text }).catch((e) => { if (e && e.name !== 'AbortError') say('Menu berbagi tidak bisa dibuka. Salin tautannya saja.'); });
  else {
    const manual = () => { input.focus(); input.select(); say('Tekan lama atau Ctrl+C untuk menyalin tautan yang sudah dipilih.'); };
    if (navigator.clipboard) navigator.clipboard.writeText(input.value).then(() => say('Tautan disalin.'), manual); else manual();
  }
  return true;
}
