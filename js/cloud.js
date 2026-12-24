// Komunikasi dengan API progres pemain. Semua permintaan ke situs sendiri, membawa cookie sesi dan header CSRF.
// Bila server tidak bisa dihubungi, atau pemain belum masuk (tamu), hasil permainan disimpan di antrean lokal dan
// dikirim saat aplikasi dibuka lagi dalam keadaan masuk.

import { queue } from './guest.js';

const PENDING = 'projectsim_pending_v1';

export async function api(path, body, method) {
  const m = method || (body !== undefined ? 'POST' : 'GET');
  const res = await fetch(path, {
    method: m,
    credentials: 'same-origin',
    headers: m === 'POST' ? { 'X-Requested-With': 'projectsim', 'Content-Type': 'application/json' } : { Accept: 'application/json' },
    body: m === 'POST' ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch (e) { json = null; }
  return { status: res.status, json };
}

const Q = queue(PENDING);
export const pending = Q.list;
export const addPending = Q.add;
export const dropPending = Q.drop;
