# Octonaut Project Sim

Game simulasi manajemen proyek konstruksi untuk Octonaut Academy (octonaut.id), tayang di https://projectsim.octonaut.id. Pemain memilih peran,
menyusun rencana proyek, lalu menghadapi masalah lapangan minggu demi minggu. Keputusan dinilai dengan
indikator EVM (SPI, CPI), mutu, K3, logistik, dan kepuasan stakeholder.

Game terdiri atas tiga jalur, masing-masing 7 level: **Gedung Tinggi** (sampai gedung 36 lantai dengan 4 basement
top-down), **Jalan & Jembatan** (sampai jembatan cable-stayed bentang 450 m), dan **Bendungan & Tanggul Air** (sampai
bendungan beton RCC 120 m dengan PLTA). Tiga peran bisa dimainkan: Project Manager, Kepala Lapangan
(Site Manager), dan Manajer Gudang.

## Jalur Gedung Tinggi (7 level)

| Level | Gedung | Basement | Fokus |
|---|---|---|---|
| 1 | 4 lantai | tanpa | Urutan kerja dasar (pondasi, struktur, MEP, finishing) |
| 2 | 8 lantai | 1, open cut | Bored pile dan dewatering |
| 3 | 12 lantai | 2, bottom-up | Soldier pile dan ground anchor, siklus cor per lantai |
| 4 | 18 lantai | 2, bottom-up | Core wall jump form (siklus 7 hari), fasad dan MEP mengikuti struktur |
| 5 | 24 lantai | 3, bottom-up | Diaphragm wall dan strutting, logistik vertikal |
| 6 | 30 lantai | 3, semi top-down | Pelat lantai dasar dicor dulu, galian di bawahnya |
| 7 | 36 lantai | 4, full top-down | D-wall dan king post kolom baja, atas dan bawah paralel |

Level 2 sampai 7 dibangkitkan dari parameter di `js/scn-tower.js` (lantai, basement, metode, siklus lantai), lengkap
dengan kejadian khusus per metode di `js/events-tower.js` (dewatering, anchor gagal, D-wall bocor, jump form,
ventilasi galian, bukaan alat, king post miring, sinkronisasi atas dan bawah).

## Jalur Jalan & Jembatan (7 level)

| Level | Proyek | Fokus |
|---|---|---|
| 1 | Jalan akses dan jalan layang | Girder pracetak di atas persimpangan yang tetap dilalui |
| 2 | Jembatan girder 3 bentang | Pier pertama di sungai, cofferdam, launcher girder |
| 3 | Flyover box segmental 1,2 km | Casting yard, span by span, kerja malam di atas lalu lintas |
| 4 | Rangka baja 2 x 120 m | Fabrikasi baja, perakitan kantilever, lalu lintas kapal |
| 5 | Tol layang 5 km full span | Launching gantry, produksi girder harian, dua front kerja |
| 6 | Kantilever seimbang bentang 180 m | Slip form pier 45 m, form traveller, lendutan dan closure |
| 7 | Cable-stayed bentang 450 m | Pilon 160 m di laut, stressing kabel bertahap, angin dan gelombang |

## Jalur Bendungan & Tanggul Air (7 level)

| Level | Proyek | Fokus |
|---|---|---|
| 1 | Bendungan irigasi | Pengelak sungai, grouting, timbunan inti |
| 2 | Giant sea wall | Pasang surut, gelombang, dan reklamasi |
| 3 | Bendung gerak dan saluran induk | Pintu radial, cofferdam bertahap, saluran induk 14 km |
| 4 | Urugan tanah 45 m | Kepadatan dan kadar air timbunan, pelimpah samping |
| 5 | Urugan batu inti tegak 70 m | Quarry dan crushing plant, zona inti, filter, dan batu |
| 6 | CFRD 100 m | Pelat muka beton slip form, plinth, retak pelat muka |
| 7 | RCC 120 m dan PLTA 2 x 55 MW | Suhu beton, cooling plant, pipa pesat, commissioning PLTA |

Level baru di kedua jalur dibangkitkan dari parameter di `js/scn-jembatan.js` dan `js/scn-air.js` (pembantu bersama
di `js/scn-util.js`), dengan kejadian khusus per metode di `js/events-infra.js`. Model 3D (`kitBridge`, `kitDam` di
`js/view3d.js`) dan gambar desain skematik ikut dibangkitkan dari parameter yang sama.

**Aturan naik level**: Level N+1 baru terbuka setelah skor terbaik di Level N minimal **80** (dari peran mana pun).
Level 1 setiap jalur selalu terbuka, percobaan ulang tidak dibatasi, dan percobaan yang lebih buruk tidak mengunci
kembali. Uji keseimbangan memastikan pemain ahli bisa lulus di setiap level (skor 81 sampai 92), sedangkan pemain
asal-asalan tidak (45 sampai 76). Aturan dan daftar pencapaian ada di `js/progress.js`.

## Cara bermain

1. **Pilih peran.** Peran menentukan modul perencanaan yang bisa Anda ubah dan bobot skor. Modul lain diatur NPC.
2. **Perencanaan.** Atur mode regu tiap paket pekerjaan (jadwal dan jalur kritis), stok pengaman material,
   risk register (maksimal 4), dan kontingensi. Rencana tidak boleh melebihi nilai kontrak.
3. **Loop mingguan.** Setiap minggu bisa muncul kejadian. Pilih tindakan; sebagian opsi hanya terbuka bila risikonya
   sudah direncanakan atau sesuai wewenang peran. Atur lembur, lalu jalankan minggu.
4. **Debriefing.** Nilai A sampai D, komponen skor, kurva S akhir, momen kunci, dan materi yang disarankan.

## Struktur

| Berkas | Isi |
|---|---|
| `js/data.js` | Skenario, peran dan bobot skor, aktivitas, material, risk register |
| `js/events.js` | 14 kejadian bercabang: pemicu, opsi, syarat, dampak, umpan balik |
| `js/engine.js` | Mesin simulasi murni (jadwal, progres mingguan, EVM, skor), bisa diuji tanpa browser |
| `js/main.js` | Antarmuka (tanpa framework, tanpa skrip inline) |
| `js/sfx.js` | Efek suara disintesis Web Audio (tanpa berkas audio), bisa dimatikan dari tombol Suara |
| `js/data.js` (LEAN, CONSTRAINTS) | Unsur lean construction: Last Planner System, look-ahead 3 minggu, make-ready hambatan, rencana kerja mingguan, dan PPC |
| `js/scn-jalan.js`, `js/events-jalan.js` | Skenario 2: jalan akses dan jalan layang (9 paket pekerjaan, 17 kejadian) |
| `js/scn-bendungan.js`, `js/events-bendungan.js` | Skenario 3: bendungan irigasi urugan inti tanah (9 paket pekerjaan, 18 kejadian) |
| `js/scn-seawall.js`, `js/events-seawall.js` | Skenario 4: tanggul laut (giant sea wall) Teluk Jakarta (9 paket pekerjaan, 17 kejadian) |
| `assets/design-*-awal.svg`, `assets/design-*-akhir.svg` | Gambar desain skematik tiap skenario: kondisi awal dan rencana hasil akhir |
| `js/scenario.js` | Mengganti skenario aktif (data dan kejadian) |
| `data.js` (BIM_LEVELS, clash) | Modul BIM: tanpa BIM, koordinasi 3D dan clash detection, 4D/5D |
| `js/view3d.js` | Model 3D skematik interaktif (three.js): gedung naik per paket kerja, crane, pekerja, lembur, hujan, penanda kejadian, hover untuk detail |
| `vendor/three-lite.min.js` | Subset three.js r187 + OrbitControls (lisensi MIT, lihat `vendor/THREE-LICENSE.txt`) |
| `functions/` | Gerbang login di Cloudflare Pages Functions, pola yang sama dengan LiteBIM |

Menambah kejadian cukup dengan menambah objek di `js/events.js`.

## Simpan journey, lanjut di perangkat lain, dan Wall of Fame

Setiap tindakan pemain direkam (`state.actions`). Mesin simulasi deterministik, jadi rekaman rencana + tindakan
cukup untuk membangun ulang permainan (`js/replay.js`). Dengan begitu:

- **Simpanan kecil**: satu slot per level berisi rekaman 1 sampai 5 KB, bukan seluruh keadaan permainan.
- **Lanjut di perangkat lain**: masuk dengan akun Google yang sama, beranda menampilkan "Lanjutkan dari akun Anda".
- **Skor tidak bisa diakali**: server memutar ulang rekaman dan menghitung skornya sendiri sebelum mencatat
  skor terbaik, membuka level, atau memberi pencapaian. Level terkunci ditolak di server.
- **Wall of Fame**: papan peringkat pemain (level lulus, total skor), juara tiap level, pencapaian terbaru, dan
  21 pencapaian. Hanya nama depan dan inisial yang tampil; pemain bisa memilih tidak tampil.

Penyimpanan memakai **Cloudflare D1** (binding `DB`). Tabel dibuat otomatis saat pertama dipakai
(lihat `functions/_lib/store.js`). Bila D1 belum dipasang, game tetap jalan dan progres disimpan di browser saja;
hasil yang tertunda karena koneksi putus dikirim ulang otomatis.

## Keamanan dan hosting (Cloudflare Pages)

Sama seperti LiteBIM: aplikasi harus di-host di **Cloudflare Pages** karena folder `functions/` tidak berjalan di GitHub Pages.

- Login Google diverifikasi di server, lalu server menerbitkan cookie sesi bertanda tangan (`__Host-projectsim`, HttpOnly, Secure, 7 hari).
- Berkas game (`index.html`, `js/*`, `css/*`) tidak terkirim sebelum login. Yang publik hanya `privacy.html`.
- Gagal tertutup bila `SESSION_SECRET` belum diisi, CSP bernonce, HSTS, perlindungan CSRF, pembatas laju login.

### Langkah deploy

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pilih repo `ProjectSim`.
2. Framework preset: **None**. Build command: kosong. Build output directory: `/`.
3. Settings → Variables and Secrets (Production dan Preview):

| Nama | Jenis | Wajib | Keterangan |
|---|---|---|---|
| `SESSION_SECRET` | Secret | **Ya** | Teks acak minimal 32 karakter. |
| `ALLOWED_EMAILS` | Variable | Tidak | Daftar email dipisah koma. |
| `OWNER_EMAILS` | Variable | Tidak | Email pemilik/editor, dipisah koma. Akun ini bisa memainkan semua level tanpa syarat skor 80. |
| `ALLOWED_DOMAINS` | Variable | Tidak | Mis. `octonaut.id`. Bila keduanya kosong, semua akun Google terverifikasi boleh masuk. |
| `GOOGLE_CLIENT_ID` | Variable | Tidak | Bawaan: client ID Google yang sama dengan LiteBIM. |
| `LOGIN_LOG_ENDPOINT` | Variable | Tidak | URL Apps Script pencatat pengunjung (bawaan sama dengan LiteBIM, dengan `app: ProjectSim`); `off` untuk mematikan. |
| `CSP_REPORT_ONLY` | Variable | Tidak | `1` = CSP hanya melapor (masa uji). |

4. **Database progres (D1)**: Workers & Pages → D1 SQL Database → Create, beri nama `projectsim`. Lalu di proyek
   Pages: Settings → Bindings → Add → D1 database, nama variabel **`DB`**, pilih database `projectsim`
   (Production dan Preview). Tidak perlu menjalankan migrasi; tabel dibuat otomatis.
5. Custom domain, misalnya `projectsim.octonaut.id`.
6. **Google Cloud Console** → APIs & Services → Credentials → OAuth client yang dipakai LiteBIM → tambahkan domain baru
   (dan `*.pages.dev` bila perlu) ke **Authorized JavaScript origins**. Tanpa ini tombol login Google menolak domain baru.
7. Setelah mengubah variabel atau binding: Deployments → Retry deployment.

## Uji

```
npm test
```

Menguji backend login (45 uji), progres pemain (7 level, aturan skor 80, simpan dan lanjut, Wall of Fame dengan SQLite
sebagai pengganti D1), dan mesin simulasi (jadwal, batas kontrak, opsi terkunci, kecelakaan akibat lembur,
dan permainan acak untuk semua peran).

Untuk mencoba tampilan tanpa login di komputer sendiri: `python3 -m http.server 8000` lalu buka `http://localhost:8000`
(gerbang login hanya aktif di Cloudflare).
