# Octonaut Project Sim

Game simulasi manajemen proyek konstruksi untuk Octonaut Academy (octonaut.id), tayang di https://projectsim.octonaut.id. Pemain memilih peran,
menyusun rencana proyek, lalu menghadapi masalah lapangan minggu demi minggu. Keputusan dinilai dengan
indikator EVM (SPI, CPI), mutu, K3, logistik, dan kepuasan stakeholder.

Game terdiri atas lima jalur: **Gedung Tinggi** (7 level, sampai gedung 36 lantai dengan 4 basement
top-down), **Jalan & Jembatan** (7 level, sampai jembatan cable-stayed bentang 450 m), **Bendungan & Tanggul Air** (7 level,
sampai bendungan beton RCC 120 m dengan PLTA), dan **Erection Girder** (5 level, sampai box girder full span 880 t
dengan launching gantry), dan **Penataan Site Facility** (prototipe 2 level, menuju 7 level). Tiga peran bisa dimainkan: Project Manager, Kepala Lapangan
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

## Jalur Erection Girder (5 level)

| Level | Proyek | Girder | Alat yang bisa dipilih | Tantangan |
|---|---|---|---|---|
| 1 | Jembatan desa 2 x 20 m | I-girder 20,6 m, 22 t | Mobile crane 60 t atau 120 t | Load chart, radius, tanah lunak tepi sungai |
| 2 | Flyover persimpangan kota | PCI H-170 30,8 m, 48 t | Mobile crane 120 t (tunggal/tandem), crawler 250 t | Penutupan lajur malam, beban tandem, spreader beam |
| 3 | Overpass di atas tol aktif | PCI H-210 40,8 m, 85 t | Crawler 250 t atau 400 t (tunggal/tandem) | Jendela 23.00 sampai 04.00, bidang angin besar |
| 4 | Jembatan di atas rel ganda | U-girder 40 m, 110 t | Crawler 250 t / 400 t, launcher truss 200 t | Window time KAI, kabel LAA |
| 5 | Tol layang full span | Box girder 40 m, 880 t | Launching gantry 1.000 t atau 1.100 t | Siklus gantry, angin saat launching |

Level ini menambah modul perencanaan **Rencana Angkat** (`js/lift.js`, diisi PM dan Kepala Lapangan; Manajer Gudang
memakai rencana NPC). Pemain memilih alat, metode (tunggal, tandem, launcher, gantry), posisi crane (radius dan daya
dukung tanah), alas crane, rigging, dan jumlah malam kerja. Kalkulator menghitung:

- **Beban angkat**: berat girder + rigging + hook block; tandem = setengah beban + 10 persen + hook per crane.
- **Kapasitas**: dari load chart (disederhanakan) pada radius terpilih. Utilisasi di atas 75 persen (90 persen untuk
  launcher dan gantry) = critical lift: lebih lambat dan batas angin turun 20 persen. Di atas 100 persen LMI menolak.
- **Daya dukung tanah**: tekanan outrigger terberat (mobile crane) atau setengah track (crawler) dibanding daya dukung
  tanah di posisi itu; alas kayu atau pelat baja memperluas bidang tekan.
- **Angin**: batas tabel 9,8 m/s diturunkan bila bidang angin girder lebih dari 1,2 m² per ton beban.
- **Produktivitas dan biaya**: girder per minggu, durasi erection, sewa, mobilisasi, alas, rigging, dan izin. Biaya ini
  masuk ke paket erection.

Rencana yang salah berakibat di lapangan (`js/events-erection.js`): LMI menolak dan alat harus diganti, dudukan crane
amblas, girder melintir karena sling landai, angin di atas batas lifting plan. Memaksa angkatan (bypass LMI, angkat di atas
batas angin dengan margin tipis, lanjut di atas tanah yang amblas) membuat **girder jatuh**: animasi 3D (crane miring,
girder jatuh, debu, peringatan merah, tanpa korban), laporan investigasi berisi hitungan yang seharusnya, skor K3 dan
Keselamatan Angkat menjadi 0, dan skor level dibatasi 60. Komponen skor **Keselamatan Angkat** berbobot 15 persen di
jalur ini. Angka berat, load chart, dan biaya adalah pendekatan untuk pembelajaran, bukan data pabrikan.

## Jalur Penataan Site Facility (prototipe 2 level)

| Level | Proyek | Tapak | Fasilitas | Tantangan |
|---|---|---|---|---|
| 1 | Gedung sekolah 3 lantai | 60 × 40 m | Gerbang, pos, kantor, gudang, stockyard besi, toilet, parkir, BBM | Gerbang dekat simpang, cekungan tergenang, lokasi ground tank yang akan digali |
| 2 | Rumah sakit 8 lantai + 1 basement | 100 × 70 m | + tower crane jib 35 m, mess pekerja, TPS limbah | SUTM 20 kV di barat, RS lama beroperasi di timur, tepi galian basement, jalur ramp |

Modul perencanaan **Tata Letak Site** (`js/site.js` untuk hitungan, `js/site-ui.js` untuk editor denah) bisa diisi
ketiga peran. Pemain memilih gerbang dan menaruh fasilitas di grid tapak (sel 5 × 5 m). Kalkulator memeriksa:

- **Akses**: gerbang tidak di simpang atau depan IGD, pos satpam menempel gerbang, kantor maks 15 m dari gerbang,
  jalur truk di belakang gerbang tetap kosong.
- **Genangan dan pekerjaan berikutnya**: gudang, kantor, mess, BBM, dan TPS tidak di area genangan; tidak ada fasilitas
  di lokasi ground tank atau jalur ramp yang akan dikerjakan.
- **Api**: tangki BBM dan genset minimal 15 m dari kantor, mess, dan area las besi.
- **Tepi galian**: gudang dan stockyard besi tidak menempel tepi galian basement (beban tambahan pada dinding penahan).
- **Tower crane**: jib menjangkau keempat sudut gedung dan stockyard besi, ujung jib minimal 5 m dari SUTM, dan tidak
  melintas di atas mess pekerja atau RS lama. TC boleh berdiri di dalam tapak gedung.
- **Jarak angkut**: rit harian × jarak (gerbang → gudang/besi/TPS → gedung). Di atas acuan, pekerjaan struktur melambat
  sampai 30 persen. Biaya fasilitas, sewa TC, dan ongkos angkut masuk paket mobilisasi.

Masalah di denah memicu kejadian (`js/events-site.js`): antrean truk dan teguran Dishub, besi dicuri, fasilitas terendam,
percikan las dekat BBM, fasilitas harus dibongkar untuk pekerjaan berikutnya, retak di tepi galian, PLN menegur jib dekat
SUTM, TC tidak menjangkau, beban di atas orang. Membiarkan bahaya berujung **kebakaran BBM, longsor tepi galian, atau sling
tersambar SUTM**: skor K3 dan Tata Letak menjadi 0 dan skor level dibatasi 60. Komponen skor **Tata letak site** berbobot
15 persen. Uji keseimbangan: ahli 94 sampai 95, denah NPC yang dibereskan di lapangan 68 sampai 71, membiarkan bahaya 13 sampai 21.
Level 3 sampai 7 (misalnya superblok dua TC, base camp jalan tol dengan batching plant, kawasan industri) menyusul setelah
prototipe dinilai.

**Aturan naik level**: Level N+1 baru terbuka setelah skor terbaik di Level N minimal **80** (dari peran mana pun).
Level 1 setiap jalur selalu terbuka, percobaan ulang tidak dibatasi, dan percobaan yang lebih buruk tidak mengunci
kembali. Uji keseimbangan memastikan pemain ahli bisa lulus di setiap level (skor 81 sampai 92), sedangkan pemain
asal-asalan tidak (45 sampai 76). Aturan dan daftar pencapaian ada di `js/progress.js`.

## ArsitekSim (`/arsitek/`)

Simulasi skenario arsitek untuk persiapan STRA, terpisah dari permainan manajemen proyek tetapi memakai login,
tampilan, database, profil, dan aturan naik level yang sama (skor 80). Pemain menerima brief dan aturan, merancang
sendiri, lalu sistem memeriksa rancangan per kriteria (total 100) lengkap dengan penjelasan dan acuan peraturan,
seperti simulasi kebakaran di Jalur Arsitek octonaut.id.

| Jalur | Level | Skenario | Yang dinilai |
|---|---|---|---|
| Tapak & Regulasi | 1 | Rumah tinggal 12 × 20 m | Hitung batas KRK, KDB, KLB, KDH, GSB, tinggi, kebutuhan luas, carport |
| | 2 | Kantor kecil di kavling sudut 24 × 30 m | Dua GSB, parkir permukaan memakan daerah hijau, jumlah lantai optimal |
| | 3 | Gedung kantor 40 × 50 m | Jarak bebas bertambah dengan tinggi, parkir permukaan vs basement (tanpa lapis berlebih) |
| Aksesibilitas | 1 | Klinik pratama, beda tinggi 45 cm | Ram (kemiringan, lebar, tepi pengaman, pegangan), pintu, toilet, parkir disabilitas |
| | 2 | Kantor kecamatan, 90 cm, ruang 9 m | Bordes, ram berbalik, 2 toilet, koridor 2 kursi roda, tangga |
| | 3 | Gedung pelayanan publik, 150 cm | Semua di atas, 180 parkir (tabel 3.3), jalur pemandu tunanetra |
| Keselamatan Kebakaran | 1 | Kantor sewa 64 × 24 m, inti di tengah | Beban hunian, jumlah dan lebar eksit, arah bukaan, jarak tempuh, pemisahan eksit, titik terjauh, APAR |
| | 2 | Aula serbaguna 30 × 24 m, kursi lepas | Beban hunian tinggi: 3 eksit, lebar total, bukaan ke luar |
| | 3 | Sekolah 72 × 18 m, bersprinkler | Bangunan panjang: letak eksit di ujung koridor menentukan jarak tempuh |
| Sustainability | 1 | Rumah tropis 12 × 8 m, 2 lantai | Orientasi, teritis (P/H), jendela timur/barat, cahaya alami, ventilasi silang 5%, warna, sumur resapan |
| | 2 | Selubung kantor ber-AC 40 × 16 m | OTTV ≤ 35 W/m² per SNI 6389:2020, WWR < 30%, kaca, peneduh, dinding, anggaran fasad |
| | 3 | Gedung kantor hijau (BGH) 8 lantai | OTTV, ruang terbuka hijau, air hujan (tangki + sumur), fixture hemat air, albedo atap, anggaran |

- Mesin penilaian murni ada di `arsitek/js/engine.js`; tampilan di `arsitek/js/app.js` dan `arsitek/arsitek.css`.
- Jalur Keselamatan Kebakaran dipindahkan dari simulasi kebakaran di octonaut.id: mesin jarak tempuh (grid 25 cm,
  16 arah, Permen PU 26/2008, Permenaker 04/1980, NFPA 10) di `arsitek/js/kebakaran.js` dan editor denah di
  `arsitek/js/kebakaran-ui.js`. Pencarian jalurnya dipercepat (heap typed array dan tabel langkah per sel) karena
  ikut dijalankan di server; hasilnya sama persis dengan versi lama. Tautan `/arsitek/?level=ars-api1` membuka level langsung.
- Jalur Sustainability ada di `arsitek/js/hijau.js`: OTTV = α·Uw·(1−WWR)·TDEk + WWR·Uf·ΔT + WWR·SC·SF dengan
  faktor radiasi matahari Jakarta (SNI 6389:2020 Tabel 8), dirata-rata menurut luas fasad. Penyederhanaan: SC
  efektif peneduh diringkas menjadi pilihan P/H 0 / 0,25 / 0,5 / 1,0, nilai kaca dan harga material adalah contoh.
  Anggaran mencegah jalan pintas "semua material termahal", dan WWR < 10% membatasi skor 60.
- API: `GET /api/ars-progress`, `POST /api/ars-result` (server menilai ulang rancangan, skor dari browser diabaikan),
  `GET /api/ars-fame`. Kode level dan id pencapaian berawalan `ars-`, sehingga progres, lencana, dan Wall of Fame
  ArsitekSim tidak tercampur dengan Project Sim, walaupun tabelnya sama.
- Halaman masuk otomatis bermerek ArsitekSim untuk alamat `/arsitek/`. Bila nanti `arsiteksim.octonaut.id` dipasang
  sebagai custom domain proyek Pages yang sama, halaman utamanya langsung diarahkan ke `/arsitek/` (tambahkan juga
  domain itu ke Authorized JavaScript origins klien OAuth).
- Acuan: PP 16/2021 (KDB, KLB, KDH, sempadan) dengan angka KRK contoh per skenario, dan Permen PUPR 14/PRT/M/2017
  Lampiran II dan III (ram, pintu, koridor, tangga, jalur pemandu, toilet, tabel 3.3 parkir disabilitas),
  SNI 6389:2020 (OTTV), Permen PUPR 21/2021 (Bangunan Gedung Hijau), SNI 03-6572-2001 (ventilasi alami),
  SNI 03-2396-2001 (pencahayaan alami), SNI 8456:2017 (sumur resapan).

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
  44 pencapaian. Hanya nama depan dan inisial yang tampil; pemain bisa memilih tidak tampil.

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
dan permainan acak untuk semua peran), serta jalur Erection Girder (hitungan angkat, keseimbangan level, LMI,
girder jatuh, dan putar ulang).

Untuk mencoba tampilan tanpa login di komputer sendiri: `python3 -m http.server 8000` lalu buka `http://localhost:8000`
(gerbang login hanya aktif di Cloudflare).
