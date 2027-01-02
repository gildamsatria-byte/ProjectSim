# Menambah skenario dan kejadian

Semua angka biaya dalam **juta rupiah (Rp jt)**, waktu dalam **minggu**. Angka skenario saat ini adalah usulan
awal prototipe dan bisa diseimbangkan setelah uji main.

## Menambah kejadian ke skenario yang sudah ada

Tambahkan objek ke array kejadian skenario (`GEDUNG_EVENTS` di `js/events.js`, atau `js/events-jalan.js`,
`js/events-bendungan.js`, `js/events-seawall.js`). Urutan di array adalah prioritas: bila dua kejadian sama-sama
memenuhi syarat di minggu yang sama, yang lebih atas muncul lebih dulu.

```js
{
  id: 'besi_telat',                     // unik di SEMUA skenario (eventById mencari di semua)
  title: 'Pengiriman besi D16 telat 2 minggu',
  from: 'Pemasok besi',                  // pengirim, tampil di kartu kejadian
  to: ['gudang', 'pelaksana', 'pm'],     // peran yang relevan (dokumentasi untuk perancang)
  week: [5, 8],                          // opsional: jendela minggu kemunculan
  when: (s) => active(s, 'A2'),          // opsional: syarat kondisi
  // chainOnly: true,                    // hanya muncul sebagai kejadian lanjutan
  text: (s) => 'Narasi kejadian...',     // boleh membaca keadaan, misalnya stok pengaman
  options: [
    {
      label: 'Pesan ke pemasok cadangan',
      requires: { risk: 'r_besi' },      // opsional, lihat tabel syarat
      effect: (s) => ({ cost: 18 }),     // dampak, lihat tabel dampak
      feedback: 'Penjelasan yang tampil setelah memilih.',
      materi: 'risiko',                  // kunci MATERI di data.js untuk tautan belajar
    },
    // 2 sampai 4 opsi, minimal satu opsi tanpa syarat agar pemain tidak buntu
  ],
}
```

Fungsi bantu di awal berkas kejadian: `active(s, id)` (paket sedang dikerjakan), `hasRisk(s, id)`, dan
`cover(s, material)` (minggu yang bisa ditutup stok pengaman: 0, 1, atau 2).

### Syarat opsi (`requires`)

| Kunci | Arti |
|---|---|
| `risk: 'r_x'` | Risiko harus ada di risk register |
| `orBim: true` | Bersama `risk`: opsi juga terbuka bila memakai BIM |
| `role: 'pm'` | Hanya untuk peran ini |
| `notRole: 'pm'` | Tidak untuk peran ini |
| `test: (s) => bool`, `reason: '...'` | Syarat bebas dengan alasan yang ditampilkan saat terkunci |

### Dampak (`effect` mengembalikan objek)

| Kunci | Arti |
|---|---|
| `cost` | Biaya tambahan (masuk AC) |
| `quality`, `owner`, `morale` | Perubahan nilai 0 sampai 100 |
| `incidents` | Jumlah insiden K3 |
| `stockout` | Minggu kehabisan material |
| `fatigue` | Perubahan kelelahan |
| `contract`, `deadline` | Addendum nilai kontrak dan batas waktu |
| `mods: [{ acts: ['A2'] atau 'all', factor: 0.6, weeks: 2 }]` | Pengubah produktivitas sementara |
| `flags: { nama: true }` | Penanda keadaan, bisa dibaca kejadian lain lewat `s.flags` |
| `chain: { id: 'kejadian_lain', in: 14 }` | Memicu kejadian `chainOnly` setelah N minggu |

Setelah menambah kejadian, jalankan `npm test`. Uji "pilihan acak untuk semua peran" akan menangkap kejadian yang
membuat permainan macet.

## Menambah skenario baru

Contoh berikut memakai kunci `pelabuhan`.

### 1. Data skenario: `js/scn-pelabuhan.js`

Salin `js/scn-jalan.js` sebagai titik awal. Berkas harus mengekspor satu objek:

```js
export const PELABUHAN = { scenario, activities, materials, risks, defaultPlan, constraints, clashes };
```

| Bagian | Isi |
|---|---|
| `scenario` | `id`, `key` (`'pelabuhan'`), `short`, `tagline`, `title`, `location`, `owner`, `contract`, `deadline`, `penaltyPerWeek` (1 permil x 7 hari dari kontrak), `brief` (array kalimat) |
| `activities` | Paket pekerjaan `{ id, name, dur, cost, deps }`, urut topologis (pendahulu selalu di atas) |
| `materials` | Material dengan `usedBy` dan `levels` rendah/sedang/tinggi `{ cost, cover }` |
| `risks` | Daftar risiko `{ id, name, response }`, sebaiknya 8 agar pemain harus memilih |
| `defaultPlan` | Rencana bawaan yang dipakai NPC untuk modul di luar wewenang peran |
| `constraints` | Hambatan per paket `{ type, name }`, `type` dari `CONSTRAINT_TYPES` |
| `clashes` | Clash desain `{ act, name, pos: [x, y, z] }`, `pos` adalah posisi penanda di model 3D |

Pastikan total biaya langsung mode normal ditambah stok pengaman sedang dan kontingensi 5 persen masih di bawah nilai
kontrak, dan jadwal normal selesai dengan cadangan 1 sampai 3 minggu.

### 2. Kejadian: `js/events-pelabuhan.js`

Ekspor `PELABUHAN_EVENTS` (sekitar 15 sampai 18 kejadian), lalu daftarkan di `js/events.js`:

```js
import { PELABUHAN_EVENTS } from './events-pelabuhan.js';
const SETS = { ..., pelabuhan: PELABUHAN_EVENTS };
```

`ALL` dibentuk otomatis dari `SETS`.

### 3. Registri di `js/data.js`

```js
import { PELABUHAN } from './scn-pelabuhan.js';
export const SCENARIOS = { ..., pelabuhan: PELABUHAN };
```

Lalu tambahkan kunci ke jalur yang sesuai di `PATHS` (`scns: [...]` menentukan urutan level), atau buat jalur baru.
Isi `next` dengan nama level berikutnya yang "segera hadir", atau `null` bila jalur sudah lengkap.

Aturan naik level, lencana "Lulus level", dan validasi server (`ALL_SCNS` di API) otomatis mengikuti `PATHS`, jadi
tidak perlu diubah. Pencapaian khusus jalur ditambahkan di `ACHIEVEMENTS` dan `achievementsFor()` di `js/progress.js`.

### 4. Gambar

| Berkas | Dipakai di |
|---|---|
| `assets/scn-pelabuhan.svg` | Kartu skenario di beranda |
| `assets/design-pelabuhan-awal.svg` | Gambar desain kondisi awal lahan |
| `assets/design-pelabuhan-akhir.svg` | Gambar desain rencana hasil akhir |

### 5. Model 3D: `js/view3d.js`

Buat fungsi `kitPelabuhan(scene)` dengan meniru kit yang ada (misalnya `kitJalan`), lalu daftarkan di `build()`:

```js
const kit = key === 'jalan' ? kitJalan(scene) : ... : key === 'pelabuhan' ? kitPelabuhan(scene) : kitGedung(scene);
```

Kit memetakan setiap paket pekerjaan ke objek yang tumbuh sesuai progres, serta mengisi `home`, `target`, `minD`,
`maxD`, dan `fog` untuk kamera.

### Alternatif: skenario yang dibangkitkan dari parameter

Level 2 sampai 7 jalur Gedung Tinggi tidak ditulis manual. `js/scn-tower.js` berisi daftar `LEVELS` (lantai,
basement, metode basement, nilai kontrak, siklus lantai, cadangan waktu) dan membangkitkan paket pekerjaan, biaya,
material, risiko, hambatan, clash, dan batas waktu dari parameter itu. `js/events-tower.js` membangkitkan kejadian per
level sesuai metode. Menambah level gedung cukup dengan menambah satu entri di `LEVELS`; skala biaya kejadian
otomatis mengikuti `costScale`.

### 6. Uji

Tambahkan uji di `tests/engine.test.mjs` seperti "skenario bendungan bisa dimainkan semua peran": panggil
`useScenario('pelabuhan')`, mainkan dengan pilihan acak untuk tiap peran, dan pastikan permainan selesai. Untuk level yang ikut aturan naik level, tambahkan juga ke uji keseimbangan di
`tests/progress.test.mjs` (pemain ahli harus bisa mencapai skor 80, pemain asal-asalan tidak).
