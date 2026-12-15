// Komunikasi dengan API progres pemain. Semua permintaan ke situs sendiri, membawa cookie sesi dan header CSRF.
// Bila server tidak bisa dihubungi, hasil permainan disimpan di antrean lokal dan dikirim ulang saat aplikasi dibuka lagi.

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

export function pending() {
  try { const v = JSON.parse(localStorage.getItem(PENDING)); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function setPending(list) {
  try { localStorage.setItem(PENDING, JSON.stringify(list.slice(-10))); } catch (e) { /* penyimpanan penuh */ }
}
export function addPending(rec) { setPending([...pending(), rec]); }
export function dropPending(rec) {
  const key = JSON.stringify(rec);
  setPending(pending().filter((r) => JSON.stringify(r) !== key));
}
