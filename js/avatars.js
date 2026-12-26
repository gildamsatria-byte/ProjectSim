// Avatar bawaan untuk pemain yang belum menambahkan foto profil. Dipakai oleh kartu profil (js/main.js) dan server
// (functions/_lib/store.js): server hanya menerima id dari daftar ini. Gambarnya ada di assets/avatar/<id>.svg.
// Id tersimpan di database, jadi jangan mengganti id yang sudah dipakai.

export const AVATARS = [
  { id: 'helm-kuning', name: 'Helm kuning' },
  { id: 'hijab-biru', name: 'Hijab biru, helm putih' },
  { id: 'helm-putih', name: 'Kacamata, helm putih' },
  { id: 'rambut-panjang', name: 'Rambut panjang, helm oranye' },
  { id: 'helm-merah', name: 'Berjanggut, helm merah' },
  { id: 'hijab-hijau', name: 'Hijab hijau, helm kuning' },
  { id: 'kumis', name: 'Berkumis, helm hijau' },
  { id: 'rambut-bob', name: 'Rambut pendek, helm biru' },
  { id: 'gurita', name: 'Gurita Octonaut' },
  { id: 'robot', name: 'Robot proyek' },
  { id: 'ekskavator', name: 'Ekskavator' },
  { id: 'tower-crane', name: 'Tower crane' },
];

const IDS = new Set(AVATARS.map((a) => a.id));
export const isAvatar = (id) => typeof id === 'string' && IDS.has(id);

/** Alamat gambar avatar, atau null bila id tidak dikenal. */
export const avatarUrl = (id) => (isAvatar(id) ? `/assets/avatar/${id}.svg` : null);
