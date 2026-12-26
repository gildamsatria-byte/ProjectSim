# Pengujian

## Menjalankan uji

```
npm test
```

Butuh Node.js 22.5 atau lebih baru (uji progres memakai modul `node:sqlite`). Tidak ada dependensi yang perlu dipasang. Uji memakai `node --test`:

| Berkas | Cakupan |
|---|---|
| `tests/backend.test.mjs` | Middleware dan API login: gagal tertutup tanpa secret, berkas publik, 401 untuk aset, verifikasi token, cookie, CSRF, pembatas laju, daftar izin, mode redirect, header keamanan |
| `tests/progress.test.mjs` | Jalur Gedung Tinggi 7 level, permainan acak tiap level, keseimbangan (pemain ahli lulus, pemain asal-asalan tidak), putar ulang identik, rekaman palsu ditolak, aturan skor 80, pencapaian, serta API progres, simpan, dan Wall of Fame dengan SQLite bawaan Node sebagai pengganti D1 |
| `tests/engine.test.mjs` | Mesin simulasi: jadwal dan jalur kritis, batas kontrak, rencana baik vs buruk, opsi terkunci, kecelakaan akibat lembur, permainan acak semua peran, Last Planner dan PPC, kapasitas make-ready, BIM dan clash, serta permainan acak untuk skenario jalan, bendungan, dan seawall |

Saat dokumentasi ini ditulis, 68 uji lulus.

## Mencoba di komputer sendiri

```
python3 -m http.server 8000
```

Lalu buka http://localhost:8000. Server statis ini tidak menjalankan `functions/`, jadi gerbang login tidak aktif dan
`login-gate.js` hanya gagal memanggil `/api/me` tanpa mengganggu permainan.

Untuk mencoba gerbang login dan penyimpanan D1 secara lokal, gunakan Wrangler:

```
npx wrangler pages dev . --binding SESSION_SECRET=<teks-acak-32-karakter> --d1 DB
```

Login Google hanya berhasil dari origin yang terdaftar di OAuth client.

## Mengatur ulang permainan

Hapus kunci `projectsim_v1` (keadaan permainan), `projectsim_best_v1` (skor terbaik), `projectsim_ach_v1`
(pencapaian lokal), dan `projectsim_pending_v1` (hasil tertunda) di DevTools, Application, Local Storage. Progres di
akun (D1) tetap ada; hapus barisnya di D1 bila perlu.
