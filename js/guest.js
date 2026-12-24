// Main sebagai tamu, dipakai bersama oleh Project Sim, ArsitekSim, dan gim lain di situs ini (mis. BIMSim).
//
// Pola untuk gim baru:
//   1. Tanyakan progres ke API sendiri, lalu `const state = cloudState(r)`: 'on' (masuk), 'guest' (belum masuk),
//      atau 'off' (database belum dipasang). Saat 'guest', hanya Level 1 tiap jalur yang terbuka: `guestOpen(levelNo)`.
//   2. Hasil yang diraih tamu disimpan di antrean lokal: `queue('nama_antrean').add({ ...isi yang dikirim ke API })`.
//   3. Setelah login (state 'on'), kirim isi antrean ke API hasil lalu hapus: `await queue(...).flush(kirim)`.
//      Server tetap menilai ulang setiap hasil, jadi skor dari tamu tidak bisa diakali.
//   4. Ajak login dengan `loginUrl()`: setelah login, pemain kembali ke halaman yang sama dan permainannya
//      (tersimpan di localStorage) tetap ada.

export const LOGIN_PATH = '/masuk';

/** Alamat halaman masuk; setelah login berhasil pemain dikembalikan ke `next` (bawaan: halaman ini). */
export function loginUrl(next) {
  const n = next || (typeof location !== 'undefined' ? location.pathname + location.search : '/');
  return LOGIN_PATH + '?next=' + encodeURIComponent(n);
}

/** Status penyimpanan dari jawaban API progres ({ status, json }). */
export function cloudState(r) {
  if (r && r.status === 200 && r.json && r.json.cloud) return 'on';
  if (r && r.status === 401) return 'guest';
  return 'off';
}

/** Tamu hanya boleh memainkan level pertama setiap jalur. */
export const guestOpen = (levelNo) => levelNo === 1;

export const GUEST_LOCK = 'Masuk dengan Google untuk membuka level ini';

/** Antrean hasil di localStorage (maksimal `max` entri, yang terbaru dipertahankan). */
export function queue(key, max = 10) {
  const list = () => {
    try { const v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  };
  const set = (l) => { try { localStorage.setItem(key, JSON.stringify(l.slice(-max))); } catch (e) { /* penyimpanan penuh */ } };
  const drop = (rec) => { const k = JSON.stringify(rec); set(list().filter((r) => JSON.stringify(r) !== k)); };
  return {
    list,
    add: (rec) => set([...list(), rec]),
    drop,
    /**
     * Kirim setiap entri dengan `send(rec)` yang mengembalikan { status, json }. Entri yang diterima (200) atau
     * ditolak permanen (4xx selain 401/429) dihapus; yang gagal sementara tetap di antrean.
     * Mengembalikan jawaban yang diterima, berurutan.
     */
    async flush(send) {
      const done = [];
      for (const rec of list()) {
        let r;
        try { r = await send(rec); } catch (e) { return done; }
        if (r.status === 200) { done.push(r.json); drop(rec); }
        else if (r.status === 401) return done;
        else if (r.status < 500 && r.status !== 429) drop(rec);
      }
      return done;
    },
  };
}
