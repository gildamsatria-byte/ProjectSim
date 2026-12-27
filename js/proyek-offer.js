// Ajakan ke /proyek/ (proyek buatan pemain) di beranda dan Wall of Fame.
// Formulir kode memakai GET biasa: /proyek/?kode=... langsung membuka undangan.

import { canCreate, CREATOR_LEVEL } from '../proyek/js/engine.js';

export function proyekOffer(levels, owner = false) {
  const can = canCreate(levels, owner);
  return `<section class="card proyek-offer" id="proyek-pemain">
    <div class="po-t"><span class="po-ic" aria-hidden="true">🛠️</span><div><h3>Proyek buatan pemain</h3>
      <p class="muted small">Mainkan proyek gedung atau jembatan buatan pemain lain dengan kode undangan, tanpa login. ${can
    ? 'Anda sudah bisa membuat proyek sendiri dan mengundang pemain.'
    : `Lulus Level ${CREATOR_LEVEL} di jalur mana pun untuk membuat proyek sendiri dan mengundang pemain.`}</p></div></div>
    <div class="po-b"><form class="po-form" action="/proyek/" method="get"><input name="kode" aria-label="Kode undangan" placeholder="Contoh: K7M2QX" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="120" required><button class="btn">Mainkan →</button></form>
      <a class="btn ghost" href="/proyek/">${can ? 'Buat proyek' : 'Lihat menu proyek'}</a></div>
  </section>`;
}
