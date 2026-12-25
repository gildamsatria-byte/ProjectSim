// Ajakan mengisi akun media sosial, dipakai bersama oleh Project Sim, ArsitekSim, dan BIMSim.
// Ikon media sosial di Wall of Fame hanya muncul bila pemain mengisinya sendiri di kartu "Profil Wall of Fame saya",
// jadi pemain yang sudah lulus level tetapi belum punya satu tautan pun diajak ke kartu itu.

const KEY = 'projectsim_sosmed_nanti_v1';
export const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/** Alamat yang langsung membuka kartu profil (dipakai dari ArsitekSim dan BIMSim). */
export const PROFILE_PARAM = 'profil';
export const PROFILE_URL = `/?${PROFILE_PARAM}=sosmed`;

function snoozedAt() { try { return Number(localStorage.getItem(KEY)) || 0; } catch (e) { return 0; } }

/** "Nanti saja": sembunyikan ajakan di perangkat ini selama 7 hari. */
export function snoozeSocial(now = Date.now()) { try { localStorage.setItem(KEY, String(now)); } catch (e) { /* abaikan */ } }

/** Perlu diajak: sudah masuk, tampil di Wall of Fame, belum mengisi satu akun pun, dan tidak sedang menunda. */
export function needsSocial(state, me, now = Date.now(), at = snoozedAt()) {
  if (state !== 'on' || !me || !me.handles || me.showInFame === false) return false;
  if (Object.values(me.handles).some(Boolean)) return false;
  return !(at && now - at < SNOOZE_MS);
}

/** Kartu ajakan. `button` = isi tombol utama di aplikasi ini (Project Sim); tanpa itu dipakai tautan ke Project Sim. */
export function socialNudge(state, me, { button = false } = {}) {
  if (!needsSocial(state, me)) return '';
  const label = 'Isi akun sosmed →';
  return `<section class="card row soc-nudge"><span class="socs" aria-hidden="true"><span class="soc soc-ig">IG</span><span class="soc soc-fb">FB</span><span class="soc soc-x">X</span><span class="soc soc-li">in</span></span>
    <div class="soc-nudge-t"><b>Tampilkan akun sosmed Anda di Wall of Fame</b><div class="muted small">Isi Instagram, Facebook, X, atau LinkedIn supaya pemain lain bisa terhubung dengan Anda. Tautan hanya terlihat oleh pemain yang masuk.</div></div>
    <div class="row soc-nudge-b">${button ? `<button class="btn" data-action="social-open">${label}</button>` : `<a class="btn" href="${PROFILE_URL}">${label}</a>`}<button class="linkbtn" data-action="social-later">Nanti saja</button></div></section>`;
}
