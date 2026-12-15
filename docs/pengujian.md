# Pengujian

## Menjalankan uji

```
npm test
```

Butuh Node.js 18 atau lebih baru. Tidak ada dependensi yang perlu dipasang. Uji memakai `node --test`:

| Berkas | Cakupan |
|---|---|
| `tests/backend.test.mjs` | Middleware dan API login: gagal tertutup tanpa secret, berkas publik, 401 untuk aset, verifikasi token, cookie, CSRF, pembatas laju, daftar izin, mode redirect, header keamanan |
| `tests/engine.test.mjs` | Mesin simulasi: jadwal dan jalur kritis, batas kontrak, rencana baik vs buruk, opsi terkunci, kecelakaan akibat lembur, permainan acak semua peran, Last Planner dan PPC, kapasitas make-ready, BIM dan clash, serta permainan acak untuk skenario jalan, bendungan, dan seawall |

Saat dokumentasi ini ditulis, 55 uji lulus.

## Mencoba di komputer sendiri

```
python3 -m http.server 8000
```

Lalu buka http://localhost:8000. Server statis ini tidak menjalankan `functions/`, jadi gerbang login tidak aktif dan
`login-gate.js` hanya gagal memanggil `/api/me` tanpa mengganggu permainan.

Untuk mencoba gerbang login secara lokal, gunakan Wrangler:

```
npx wrangler pages dev . --binding SESSION_SECRET=<teks-acak-32-karakter>
```

Login Google hanya berhasil dari origin yang terdaftar di OAuth client.

## Mengatur ulang permainan

Hapus kunci `projectsim_v1` (keadaan permainan) dan `projectsim_best_v1` (skor terbaik) di DevTools, Application,
Local Storage.
