# Octonaut Project Sim

Game simulasi manajemen proyek konstruksi untuk Octonaut Academy (octonaut.id), tayang di https://projectsim.octonaut.id. Pemain memilih peran,
menyusun rencana proyek, lalu menghadapi masalah lapangan minggu demi minggu. Keputusan dinilai dengan
indikator EVM (SPI, CPI), mutu, K3, logistik, dan kepuasan stakeholder.

Saat ini ada empat skenario dalam tiga jalur: **Gedung Tinggi** (Gedung Kantor 4 Lantai), **Jalan & Jembatan**
(Jalan Akses dan Jalan Layang), serta **Bendungan & Tanggul Air** (Bendungan Irigasi, Tanggul Laut Teluk Jakarta).
Tiap skenario bisa dimainkan dengan tiga peran: Project Manager, Kepala Lapangan (Site Manager), dan Manajer Gudang.

## Dokumentasi

Dokumentasi lengkap ada di folder [`docs/`](docs/README.md):

- [Panduan pemain](docs/panduan-pemain.md): alur permainan, peran, Last Planner, BIM, skor
- [Arsitektur](docs/arsitektur.md): struktur berkas, alur modul, keadaan aplikasi, model 3D
- [Mesin simulasi](docs/mesin-simulasi.md): rumus jadwal, progres, EVM, lean, skor
- [Menambah skenario dan kejadian](docs/menambah-skenario.md): format data dan langkah menambah skenario
- [Keamanan dan deploy](docs/keamanan-dan-deploy.md): gerbang login, API, variabel lingkungan, deploy
- [Pengujian](docs/pengujian.md): menjalankan uji dan mencoba di komputer sendiri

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

Menambah kejadian cukup dengan menambah objek di `js/events.js`. Progres pemain disimpan di localStorage browser.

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
| `ALLOWED_DOMAINS` | Variable | Tidak | Mis. `octonaut.id`. Bila keduanya kosong, semua akun Google terverifikasi boleh masuk. |
| `GOOGLE_CLIENT_ID` | Variable | Tidak | Bawaan: client ID Google yang sama dengan LiteBIM. |
| `LOGIN_LOG_ENDPOINT` | Variable | Tidak | URL Apps Script pencatat pengunjung (bawaan sama dengan LiteBIM, dengan `app: ProjectSim`); `off` untuk mematikan. |
| `CSP_REPORT_ONLY` | Variable | Tidak | `1` = CSP hanya melapor (masa uji). |

4. Custom domain, misalnya `projectsim.octonaut.id`.
5. **Google Cloud Console** → APIs & Services → Credentials → OAuth client yang dipakai LiteBIM → tambahkan domain baru
   (dan `*.pages.dev` bila perlu) ke **Authorized JavaScript origins**. Tanpa ini tombol login Google menolak domain baru.
6. Setelah mengubah variabel: Deployments → Retry deployment.

## Uji

```
npm test
```

Menguji backend login dan mesin simulasi (jadwal, batas kontrak, opsi terkunci, kecelakaan akibat lembur,
dan permainan acak untuk semua peran).

Untuk mencoba tampilan tanpa login di komputer sendiri: `python3 -m http.server 8000` lalu buka `http://localhost:8000`
(gerbang login hanya aktif di Cloudflare).
