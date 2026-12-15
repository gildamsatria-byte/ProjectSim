# Progres pemain dan Wall of Fame

Berkas terkait: `js/progress.js` (aturan), `js/replay.js` (putar ulang), `js/cloud.js` (panggilan API dari browser),
`functions/api/[[path]].js` (API), `functions/_lib/store.js` (tabel dan kueri D1).

## Aturan naik level (js/progress.js)

- `PASS_SCORE = 80`.
- `isUnlocked(scn, levels)`: Level 1 setiap jalur selalu terbuka. Level N+1 terbuka bila skor terbaik di Level N,
  dari peran mana pun, minimal 80.
- `summarizeLevels(rows)` merangkum baris progres per peran menjadi `{ [scn]: { best, grade, role, attempts, roles } }`.
- Modul ini murni, jadi browser memakainya untuk tampilan (gembok, tanda lulus) dan server memakainya sebagai aturan
  yang berlaku.

## Rekaman dan putar ulang (js/replay.js)

Permainan disimpan sebagai rekaman kecil, bukan seluruh keadaan:

```js
{ scn: 'gedung12', role: 'pm', plan: { modes, buffers, risks, contingencyPct, bim }, actions: [['d', 1], ['m', 'A3-0'], ['w', 0, ['A2']], ...] }
```

`replay(rec)` membersihkan rencana dengan `cleanPlan` (nilai yang tidak dikenal diganti bawaan), membuat permainan
baru, lalu menjalankan setiap tindakan lewat fungsi mesin yang sama. Rekaman ditolak bila skenario atau peran tidak
dikenal, rencana melebihi kontrak, ada tindakan yang tidak mungkin (opsi terkunci, hambatan di luar look-ahead),
ada tindakan setelah proyek selesai, atau lebih dari 3.000 tindakan. Format tindakan dijelaskan di
[mesin simulasi](mesin-simulasi.md#rekaman-tindakan).

## Alur di browser

1. Saat aplikasi dibuka, browser memanggil `GET /api/progress`. Jawaban 503 berarti D1 belum aktif; game tetap jalan
   dengan penyimpanan lokal saja.
2. Selama bermain, rekaman dikirim ke `POST /api/save` paling cepat 2,5 detik setelah tindakan terakhir, dan langsung
   saat tab disembunyikan.
3. Saat proyek selesai, rekaman dikirim ke `POST /api/result`. Bila gagal karena koneksi, rekaman masuk antrean
   `projectsim_pending_v1` dan dikirim ulang saat aplikasi dibuka lagi.
4. Beranda menampilkan simpanan akun sebagai "Lanjutkan dari akun Anda". Memilihnya memanggil `GET /api/save?scn=`
   lalu memutar ulang rekaman di browser.

## API

Semua rute butuh sesi login. POST butuh header `X-Requested-With: projectsim` dan origin yang sama. Batas 240
permintaan per menit per pemain. Tanpa binding `DB`: 503 dengan header `x-cloud: off`.

| Rute | Metode | Masukan | Keluaran |
|---|---|---|---|
| `/api/progress` | GET | | `levels`, `achievements`, `saves`, `me` (nama publik, tampil di Wall of Fame), `passScore` |
| `/api/save` | GET | `?scn=` | `save`: rekaman tersimpan, atau 404 |
| `/api/save` | POST | Rekaman permainan yang belum selesai | `week`, `updated_at`. 409 bila permainan sudah selesai |
| `/api/save-delete` | POST | `{ scn }` | `ok` |
| `/api/result` | POST | Rekaman permainan selesai | `total`, `grade`, `passed`, `unlocked` (level yang baru terbuka), `levels`, `newAchievements`, `achievements`. 409 bila belum selesai |
| `/api/profile` | POST | `{ showInFame: boolean }` | `ok`, `showInFame` |
| `/api/fame` | GET | | `players`, `levels`, `recent` |

Untuk `save` dan `result`, server lebih dulu memeriksa level tidak terkunci (403), lalu memutar ulang rekaman
(400 bila tidak sah). Skor yang dicatat adalah hasil hitungan server, bukan angka dari browser. Isi permintaan
maksimal 96 KB.

## Tabel D1 (functions/_lib/store.js)

Tabel dibuat otomatis dengan `CREATE TABLE IF NOT EXISTS` saat permintaan pertama.

| Tabel | Kunci | Isi |
|---|---|---|
| `players` | `email` | Nama, `show_in_fame`, waktu dibuat dan diperbarui |
| `level_progress` | `email, scn, role` | Skor terbaik, grade, jumlah percobaan, waktu skor terbaik, waktu pertama lulus |
| `saves` | `email, scn` | Satu simpanan per level: peran, minggu, rekaman JSON |
| `achievements` | `email, id` | Pencapaian dan waktu diraih |

## Pencapaian

`ACHIEVEMENTS` di `js/progress.js` berisi 21 pencapaian: satu "Lulus level" untuk setiap skenario (dibangkitkan dari
`PATHS`), ditambah Proyek Teladan, Nihil Kecelakaan, Lebih Cepat dari Jadwal, Untung Sehat, Last Planner,
BIM Champion, Serba Bisa, Pantang Menyerah, Master Top-Down, Puncak Sempurna, dan Tuntas Jalur Gedung Tinggi.
`achievementsFor({ scn, state, sc, levels })` menentukan pencapaian yang dipenuhi satu permainan selesai. Server
hanya menambah yang belum dimiliki dan mengembalikannya sebagai `newAchievements`.

## Wall of Fame

- **Peringkat pemain** (25 teratas): urut jumlah level lulus, lalu total skor terbaik semua level, lalu yang lebih dulu.
- **Juara per level**: 3 pemain teratas tiap level.
- **Pencapaian terbaru**: 15 terakhir.
- Hanya pemain dengan `show_in_fame = 1`. Nama ditampilkan lewat `publicName()`: nama depan dan inisial nama belakang.
  Email tidak pernah dikirim ke browser; baris milik pemain sendiri ditandai `me`.
