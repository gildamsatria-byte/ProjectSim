# Arsitektur

Project Sim adalah aplikasi web statis tanpa framework dan tanpa langkah build. Browser memuat ES module langsung dari
folder `js/`. Satu-satunya kode server adalah Cloudflare Pages Functions di `functions/` untuk login.

## Struktur berkas

```
index.html            Kerangka halaman: header, <main id="app">, footer. Tanpa skrip inline.
privacy.html          Kebijakan privasi, satu-satunya halaman publik.
login-gate.js         Penampil sesi di browser (chip email + tombol Keluar). Bukan penjaga login.
css/style.css         Seluruh gaya (tema lembut, huruf Plus Jakarta Sans, panel kaca).
js/
  main.js             Antarmuka: render tiap layar, penanganan klik, simpan ke localStorage.
  engine.js           Mesin simulasi murni (tanpa DOM).
  data.js             Peran, mode regu, materi belajar, lean, BIM, skenario gedung, registri skenario dan jalur.
  scn-jalan.js        Data skenario Jalan Akses dan Jalan Layang.
  scn-bendungan.js    Data skenario Bendungan Irigasi.
  scn-seawall.js      Data skenario Tanggul Laut Teluk Jakarta.
  events.js           Kejadian skenario gedung, registri kejadian semua skenario.
  events-*.js         Kejadian skenario jalan, bendungan, dan seawall.
  scenario.js         useScenario(key): mengganti data dan kejadian aktif sekaligus.
  view3d.js           Model 3D skematik per skenario (three.js), dimuat lazy.
  share.js            Kartu skor (canvas) dan tautan bagikan ke media sosial.
  sfx.js              Efek suara disintesis dengan Web Audio, tanpa berkas audio.
assets/               Ilustrasi SVG (skenario, peran, gambar desain awal/akhir), ikon, huruf.
vendor/               three-lite.min.js: subset three.js r187 + OrbitControls (MIT).
functions/            Gerbang login dan API di Cloudflare Pages Functions.
tests/                Uji backend login dan mesin simulasi (node --test).
```

## Alur modul

```
index.html
 ├─ login-gate.js ──> /api/me, /api/logout
 └─ js/main.js
     ├─ data.js ──┬─ scn-jalan.js, scn-bendungan.js, scn-seawall.js
     ├─ events.js ┴─ events-jalan.js, events-bendungan.js, events-seawall.js
     ├─ scenario.js (setScenario + setEventSet)
     ├─ engine.js (membaca data.js dan events.js)
     ├─ share.js, sfx.js
     └─ view3d.js (import() dinamis saat layar main dibuka) ──> vendor/three-lite.min.js
```

### Skenario aktif sebagai "binding hidup"

`data.js` mengekspor `let SCENARIO, ACTIVITIES, MATERIALS, RISKS, DEFAULT_PLAN, CONSTRAINTS, CLASHES` dan `events.js`
mengekspor `let EVENTS`. Karena ES module mengekspor binding hidup, setelah `useScenario(key)` dipanggil semua modul
(termasuk `engine.js`) langsung membaca data skenario yang baru tanpa perlu meneruskan parameter. Akibatnya:

- Panggil `useScenario(key)` sebelum `newGame()` dan sebelum memuat permainan tersimpan.
- `eventById(id)` mencari di semua skenario, sehingga kejadian lanjutan tetap ditemukan.

## Keadaan aplikasi (main.js)

Seluruh keadaan antarmuka ada di satu objek `S` yang disimpan utuh ke `localStorage`:

| Kunci localStorage | Isi |
|---|---|
| `projectsim_v1` | `S`: layar (`home`, `plan`, `play`), skenario, peran, rencana, tab aktif, dan keadaan permainan `S.game` |
| `projectsim_best_v1` | Skor terbaik per skenario dan peran (kunci `peran` untuk gedung, `skenario:peran` untuk lainnya) |
| `octo_login_projectsim` | Email sebagai petunjuk tampilan (bukan izin), ditulis `login-gate.js` |

Setiap aksi mengubah `S`, lalu `render()` menggambar ulang `#app` dengan template string dan menyimpan `S`. Event
didelegasikan lewat atribut `data-action` pada elemen. Tidak ada skrip atau handler inline karena CSP memakai nonce.

Keadaan permainan (`S.game`) dibuat oleh `newGame()` di `engine.js` dan hanya berisi data biasa (bisa di-JSON-kan),
sehingga permainan bisa dilanjutkan setelah halaman dimuat ulang.

## Layar

| Layar | Fungsi render | Isi |
|---|---|---|
| Beranda | `viewHome` | Tiga jalur skenario dengan level, pilihan peran, skor terbaik |
| Perencanaan | `viewPlan` | Brief, gambar desain, tab Jadwal/Material/Risk register/Kontingensi/BIM, daftar periksa kesiapan, konfirmasi mulai |
| Main | `viewPlay` | Model 3D, kurva S, Gantt, kartu indikator, kejadian, Last Planner, lembur, tombol jalankan minggu |
| Debriefing | `viewDebrief` | Nilai, komponen skor, kurva S akhir, momen kunci, materi, bagikan skor |

## Model 3D (view3d.js)

`attach(slot, game)` membangun adegan sekali per skenario lalu memperbaruinya setiap render. Kerangka bersama
(`build`) menyiapkan kamera, cahaya, OrbitControls, pekerja, hujan, penanda kejadian, dan lapisan BIM. Bagian khusus
skenario ada di fungsi kit: `kitGedung`, `kitJalan`, `kitBendungan`, `kitSeawall`. Setiap kit memetakan paket
pekerjaan ke objek 3D yang tumbuh sesuai progres, serta menentukan posisi kamera awal, target, jarak zoom, dan kabut.

Bila WebGL tidak tersedia, layar main menampilkan pesan pengganti dan permainan tetap berjalan.
