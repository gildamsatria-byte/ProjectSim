# Octonaut Project Sim

Game simulasi manajemen proyek konstruksi untuk Octonaut Academy (octonaut.id), tayang di https://projectsim.octonaut.id. Pemain memilih peran,
menyusun rencana proyek, lalu menghadapi masalah lapangan minggu demi minggu. Keputusan dinilai dengan
indikator EVM (SPI, CPI), mutu, K3, logistik, dan kepuasan stakeholder.

Game terdiri atas lima jalur: **Gedung Tinggi** (7 level, sampai gedung 36 lantai dengan 4 basement
top-down), **Jalan & Jembatan** (7 level, sampai jembatan cable-stayed bentang 450 m), **Bendungan & Tanggul Air** (7 level,
sampai bendungan beton RCC 120 m dengan PLTA), dan **Erection Girder** (6 level, sampai box girder full span 880 t
dengan launching gantry dan balance cantilever bentang 100 m), dan **Penataan Site Facility** (teka-teki tata letak ala ArsitekSim, 3 level). Tiga peran bisa dimainkan: Project Manager, Kepala Lapangan
(Site Manager), dan Manajer Gudang. Ada juga dua aplikasi pendamping dengan akun dan database yang sama: **ArsitekSim** (`/arsitek/`)
dan **BIMSim** (`/bim/`, tiga peran BIM × 7 level).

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

## Jalur Erection Girder (6 level)

| Level | Proyek | Girder | Alat yang bisa dipilih | Tantangan |
|---|---|---|---|---|
| 1 | Jembatan desa 2 x 20 m | I-girder 20,6 m, 22 t | Mobile crane 60 t atau 120 t | Load chart, radius, tanah lunak tepi sungai |
| 2 | Flyover persimpangan kota | PCI H-170 30,8 m, 48 t | Mobile crane 120 t (tunggal/tandem), crawler 250 t | Penutupan lajur malam, beban tandem, spreader beam |
| 3 | Overpass di atas tol aktif | PCI H-210 40,8 m, 85 t | Crawler 250 t atau 400 t (tunggal/tandem) | Jendela 23.00 sampai 04.00, bidang angin besar |
| 4 | Jembatan di atas rel ganda | U-girder 40 m, 110 t | Crawler 250 t / 400 t, launcher truss 200 t | Window time KAI, kabel LAA |
| 5 | Tol layang full span | Box girder 40 m, 880 t | Launching gantry 1.000 t atau 1.100 t | Siklus gantry, angin saat launching |
| 6 | Balance cantilever bentang 100 m di atas tol | 56 segmen pracetak, terberat 85 t | Sepasang lifting frame 90 t atau 120 t, crawler 400 t | Keseimbangan pier, camber, closure |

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

Level 6 menambah tiga pilihan di Rencana Angkat (`balanceCalc` di `js/lift.js`, geometri di `cant` pada data level):

- **Urutan angkat**: bersamaan (butuh sepasang lifting frame), bergantian (selisih 1 segmen), atau dua segmen per sisi.
- **Stabilisasi pier**: kunci bearing 1.200 t.m, tendon vertikal 4.500 t.m, atau tendon + perancah 9.000 t.m. Momen tak
  seimbang dihitung saat lengan paling panjang: selisih segmen × lengan + variasi berat sendiri 2,5 persen + beban kerja
  0,05 t/m² di satu lengan + frame yang maju lebih dulu. Faktor aman guling minimal 1,5.
- **Survei camber**: makin jarang, makin besar perkiraan selisih elevasi di closure (batas 25 mm).

Faktor aman di bawah 1 yang dipaksakan membuat kantilever berputar dan segmen jatuh; antara 1 dan 1,5 kepala pier retak.
Melepas alat angkat sebelum tendon ditarik juga menjatuhkan segmen. Kejadian lain: trailer satu sisi terlambat, elevasi
menyimpang, dan waktu pengecoran closure. Level lain tidak berubah.

Rencana yang salah berakibat di lapangan (`js/events-erection.js`): LMI menolak dan alat harus diganti, dudukan crane
amblas, girder melintir karena sling landai, angin di atas batas lifting plan. Memaksa angkatan (bypass LMI, angkat di atas
batas angin dengan margin tipis, lanjut di atas tanah yang amblas) membuat **girder jatuh**: animasi 3D (crane miring,
girder jatuh, debu, peringatan merah, tanpa korban), laporan investigasi berisi hitungan yang seharusnya, skor K3 dan
Keselamatan Angkat menjadi 0, dan skor level dibatasi 60. Komponen skor **Keselamatan Angkat** berbobot 15 persen di
jalur ini. Angka berat, load chart, dan biaya adalah pendekatan untuk pembelajaran, bukan data pabrikan.

## Jalur Penataan Site Facility (3 level)

Jalur ini berupa teka-teki tata letak, mirip ArsitekSim, bukan simulasi mingguan. Pemain menerima denah awal dari tim
sebelumnya yang masih bermasalah, lalu **menggeser** fasilitas (seret di denah, atau seret dari daftar ke denah), memutar,
memindahkan gerbang, dan menekan **Periksa**. Sistem menilai per kriteria (total 100, lulus 80) lengkap dengan syarat,
alasan, dan acuan. Hitungan ada di `js/site.js` (`siteScore`), editor dan hasil di `js/site-ui.js`, data level di
`js/scn-site.js`.

| Level | Proyek | Tapak | Fasilitas | Tantangan |
|---|---|---|---|---|
| 1 | Gedung sekolah 3 lantai | 60 × 40 m | Gerbang, pos, kantor, gudang, stockyard besi, toilet, parkir, BBM | Gerbang dekat simpang, cekungan tergenang, lokasi ground tank yang akan digali |
| 2 | Apartemen 6 lantai + 1 basement | 80 × 50 m | + mess pekerja, TPS limbah | Permukiman warga di barat, gerbang depan sekolah, tepi galian basement, jalur ramp, titik rendah |
| 3 | Rumah sakit 8 lantai + 1 basement | 100 × 70 m | + tower crane jib 35 m | SUTM 20 kV di barat, RS lama beroperasi di timur, depan IGD, tepi galian, jalur ramp |
| 4 | Kantor 15 lantai + 2 basement, Jakarta Selatan | 70 × 50 m | Level 3 tanpa mess, + area cuci roda | Tapak sempit, gedung tetangga di timur (jib 30 m tidak boleh di atasnya), halte dan putaran balik di depan, saluran kota meluap |
| 5 | Superblok podium mal + 2 tower 30 lantai, Surabaya | 120 × 80 m | + tower crane kedua (jib 40 m) | Satu crane tidak cukup, jarak antar tiang min jib + 5 m, kampung kota di barat, JPO dan flyover di depan, titik rob |
| 6 | RSUD 5 lantai, Merauke | 110 × 80 m | + batching plant (tanpa cuci roda, satu TC) | Debu batching plant min 20 m dari kantor, mess, dan permukiman, tetapi dekat gerbang dan gedung; rawa, SUTM, lokasi IPAL |
| 7 | Kantor kementerian 12 lantai + 1 basement, IKN | 160 × 100 m | Semua: 2 TC, batching plant, cuci roda, mess, TPS | SUTM di barat, gedung kementerian beroperasi di timur, jalur ramp, terowongan utilitas (MUT), cekungan air hujan |

Kriteria: kelengkapan, gerbang aman, pos menempel gerbang, cuci roda menempel gerbang (level 4, 5, 7), kantor dekat
gerbang, bebas genangan, jarak api BBM (K3 berat), debu batching plant min 20 m dari kantor, mess, dan tetangga
(level 6 dan 7), jarak toilet, tidak menghalangi pekerjaan berikutnya, tepi galian (K3 berat), jangkauan, jarak antar
tiang dua TC min jib + 5 m (K3 berat, level 5 dan 7), jarak aman SUTM (K3 berat), dan ayunan TC (untuk level dengan
tower crane), serta jarak angkut material. Satu TC harus menjangkau keempat sudut bangunan; dua TC bersama-sama harus
menjangkau setiap titik grid bangunan. Bobot dinormalkan ke kriteria
yang berlaku di level itu. Fasilitas yang belum lengkap membatasi skor 60, dan pelanggaran K3 berat membatasi skor 70.
Server menilai ulang denah yang dikirim (`/api/result` dengan `{ scn, site }`), skor dari peramban diabaikan.
Level baru ditambahkan di `LEVELS` (paket pekerjaan, kendala, dan pemakaian material per level lewat `acts`, `ct`, dan
`use`); level bertanda `draft: true` disimpan di `SITE_DRAFTS` dan tidak tampil di jalur.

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
| | 4 | Hotel bisnis di kavling sudut 30 × 40 m | Dua GSB dan jarak bebas yang melebar: 7 lantai tidak cukup, minimal 8 lantai, basement 1 lapis |
| | 5 | Apartemen 45 × 60 m, KDH 30% | Jumlah lantai yang pas antara KDB, KLB 5, KDH tinggi, dan 2 lapis basement |
| | 6 | Kantor di bawah KKOP 60 × 60 m | Tinggi dibatasi 6 lantai, basement 1 lapis, parkir permukaan wajib tetapi KDH tetap 20% |
| | 7 | Menara campuran di kavling sudut CBD 50 × 70 m | Semua aturan sekaligus: dua GSB, jarak bebas melebar, KLB 9, 4 lapis basement + parkir permukaan |
| Aksesibilitas | 1 | Klinik pratama, beda tinggi 45 cm | Ram (kemiringan, lebar, tepi pengaman, pegangan), pintu, toilet, parkir disabilitas |
| | 2 | Kantor kecamatan, 90 cm, ruang 9 m | Bordes, ram berbalik, 2 toilet, koridor 2 kursi roda, tangga |
| | 3 | Gedung pelayanan publik, 150 cm | Semua di atas, 180 parkir (tabel 3.3), jalur pemandu tunanetra |
| | 4 | Stasiun komuter, ram dalam 120 cm | Ram di dalam bangunan (1:10), dua bordes di concourse 7 m, park and ride 300 mobil |
| | 5 | Rumah sakit rujukan, 100 cm | Koridor brankar 240 cm, 6 toilet, 450 parkir |
| | 6 | Gelanggang olahraga, 180 cm | 1.200 parkir (di atas 1.000 mobil: 22 lot), 8 toilet, ram panjang |
| | 7 | Terminal bandara, 240 cm | Ram dilipat 4 lintasan di ruang 10 m, 2.500 parkir (35 lot), 12 toilet |
| Keselamatan Kebakaran | 1 | Kantor sewa 64 × 24 m, inti di tengah | Beban hunian, jumlah dan lebar eksit, arah bukaan, jarak tempuh, pemisahan eksit, titik terjauh, APAR |
| | 2 | Aula serbaguna 30 × 24 m, kursi lepas | Beban hunian tinggi: 3 eksit, lebar total, bukaan ke luar |
| | 3 | Sekolah 72 × 18 m, bersprinkler | Bangunan panjang: letak eksit di ujung koridor menentukan jarak tempuh |
| | 4 | Pasar swalayan 56 × 32 m | Beban hunian gabungan penjualan + gudang (497 orang, tepat di bawah 3 eksit), rak gondola, batas 46 m |
| | 5 | Bangsal rawat inap RS 72 × 24 m | Perawatan kesehatan bersprinkler (61 m), eksit lebar di ujung koridor |
| | 6 | Pabrik garmen 64 × 30 m | Industri umum, lini jahit memanjang, gudang tertutup, APAR menjangkau semua ruang |
| | 7 | Mal 60 × 32 m dengan food court dan ruang serbaguna | Beban hunian tiga fungsi (1.150 orang): 4 eksit, lebar total, pemisahan |
| Sustainability | 1 | Rumah tropis 12 × 8 m, 2 lantai | Orientasi, teritis (P/H), jendela timur/barat, cahaya alami, ventilasi silang 5%, warna, sumur resapan |
| | 2 | Selubung kantor ber-AC 40 × 16 m | OTTV ≤ 35 W/m² per SNI 6389:2020, WWR < 30%, kaca, peneduh, dinding, anggaran fasad |
| | 3 | Gedung kantor hijau (BGH) 8 lantai | OTTV, ruang terbuka hijau, air hujan (tangki + sumur), fixture hemat air, albedo atap, anggaran |
| | 4 | Hotel dengan fasad timur-barat | Arah massa terkunci, kamar butuh jendela di timur dan barat: OTTV lewat kaca, peneduh, anggaran |
| | 5 | Retrofit kantor lama 8 lantai | Dinding bata lama dipertahankan; kaca pengganti, WWR baru, fixture hemat air, anggaran terbatas |
| | 6 | Rumah sakit hijau (BGH) | Perkerasan minimal 1.800 m², hujan 60 mm, taman, air hujan, fixture, anggaran |
| | 7 | Kantor pusat 16 lantai (BGH) | Semua kriteria, fasad sangat luas, hujan 70 mm |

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

## BIMSim (`/bim/`)

Latihan pekerjaan BIM menurut peran, dengan login, profil, database, dan aturan naik level (skor 80) yang sama dengan
Project Sim. Setiap level adalah tabel keputusan nyata (elemen, file, clash, butir BEP, deliverable); sistem menilai
per kriteria (total 100) dan menjelaskan setiap jawaban yang salah beserta acuannya. Level dengan denah menampilkan
penanda bernomor yang bisa diketuk untuk melompat ke barisnya.

| Peran | Level | Skenario | Kompetensi |
|---|---|---|---|
| BIM Modeller | 1 | Rumah tipe 36 | Kelas IFC tiap elemen (tanpa proxy) |
| | 2 | Ruko 2 lantai | IsExternal, LoadBearing, FireRating (rating api salah membatasi skor 70) |
| | 3 | Klinik pratama | Review model sendiri sebelum dibagikan |
| | 4 | Sekolah 2 gedung | Nama container (volume, level, tipe, peran) |
| | 5 | Kantor 5 lantai | Review model MEP sebelum Shared |
| | 6 | Rumah sakit | Kelas IFC dan sistem MEP ruang operasi |
| | 7 | Gedung negara | Quality control: container mana yang siap naik ke S1 |
| BIM Coordinator | 1 | Rumah 2 lantai | Memilah clash: asli, toleransi, duplikat, bukaan, placeholder |
| | 2 | Ruko 3 lantai | Status clash dan tim yang memperbaiki |
| | 3 | Sekolah | QC container masuk Shared: nama, status, revisi, format, koordinat, LOIN |
| | 4 | Klinik | Review model terfederasi: grid dan titik acuan, elemen ganda, FFL vs SSL |
| | 5 | Kantor 8 lantai | Koordinasi desain: status, tim, prioritas |
| | 6 | Rumah sakit | Cek LOIN tahap DED (kurang dan berlebih) |
| | 7 | Gedung 30 lantai | Sesi koordinasi besar: ruang servis, ruang bebas ramp dan koridor evakuasi |
| BIM Manager | 1 | Rumah dinas | BEP pra-kontrak menjawab EIR |
| | 2 | Sekolah 2 gedung | BEP pasca-kontrak |
| | 3 | Gudang logistik | TIDP tim struktur: lingkup, milestone, urutan |
| | 4 | Kantor 8 lantai | MIDP dari semua tim dengan ketergantungan antar tim |
| | 5 | Rumah sakit | Alur persetujuan di CDE (WIP, Shared, Published, otorisasi, revisi) |
| | 6 | Rumah sakit rujukan | BEP: klasifikasi, COBie, keamanan informasi, vendor alat medis |
| | 7 | Gedung negara | MIDP lima milestone termasuk simulasi energi BGH dan volume 5D |

- Data level dan kunci jawaban ada di `bim/js/levels.js`; mesin penilaian murni di `bim/js/engine.js`; tampilan di
  `bim/js/app.js` dan `bim/bim.css` (memakai gaya ArsitekSim).
- Penilaian: jawaban setengah benar (masalah ditandai dengan jenis yang salah) mendapat setengah poin. Kriteria dipisah
  supaya strategi asal-asalan tidak lulus: semua clash dianggap asli, semua container ditolak, atau semua deliverable
  dimasukkan selalu di bawah 80. Kesalahan kritis (rating api kompartemen, model bergeser yang lolos, jalur evakuasi,
  informasi terbit tanpa otorisasi) membatasi skor 70.
- API: `GET /api/bim-progress`, `POST /api/bim-result` (server menilai ulang isian, skor dari browser diabaikan),
  `GET /api/bim-fame`. Kode level dan id pencapaian berawalan `bim-`, sehingga progres, lencana, dan Wall of Fame BIMSim
  terpisah dari Project Sim dan ArsitekSim walaupun tabelnya sama.
- Mode tamu: bila `/api/bim-progress` menjawab 401, Level 1 tiap peran bisa dimainkan dan skor disimpan di perangkat;
  pemain diajak masuk untuk menyimpan skor ke Wall of Fame. Gerbang login perlu meloloskan `/bim/*` untuk tamu.
- Halaman masuk bermerek BIMSim untuk `/bim/`; subdomain `bimsim.*` (bila dipasang) diarahkan ke `/bim/`.
- Acuan: ISO 19650-1, -2, dan -5, Lampiran Nasional UK (penamaan, status, revisi), IFC4 (ISO 16739-1) dan Pset_*Common,
  ISO 7817-1 (LOIN), Permen PUPR 22/PRT/M/2018, Permen PUPR 21/2021 (BGH). Kode proyek, perusahaan, dan isi EIR adalah contoh.

## Model 3D ArsitekSim

Setiap soal ArsitekSim menampilkan model 3D yang dibangun dari rancangan pemain dengan pembersih dan hitungan yang sama dengan
mesin penilaian. Warna benar/salah (amplop sempadan, OTTV per fasad, peta jarak tempuh) baru tampil setelah diuji.

- `arsitek/js/scenes3d.js`: model tiap jalur dan animasi "Uji rancangan" (massa naik lalu amplop, kursi roda mencoba ram, contoh
  sampai 80 penghuni menuju eksit, matahari satu hari lalu hujan). Animasi evakuasi bersifat skematik: antrean di pintu tidak dihitung.
- `arsitek/js/kit3d.js`: bahan, tekstur kanvas, penggabung geometri, dan benda pengisi. `arsitek/js/viewer3d.js` (dipakai juga oleh BIMSim): kanvas, sudut pandang,
  posisi matahari Jakarta, simpan gambar. Modul 3D dimuat saat soal dibuka, tidak di beranda.
- Pemain dengan setelan "kurangi gerakan" langsung melihat skor tanpa animasi.
- `assets/ars3d/*.jpg` (gambar kartu level) dibuat ulang dengan `node tools/render-arsitek.mjs` bila modelnya berubah. Rancangan kartunya ada di `tools/ars-cards.js`.

## Model 3D BIMSim

Sepuluh level yang soalnya tentang bentuk dan letak memakai model 3D: kelas IFC (Modeller 1, 2, 6), review model (Modeller 3, 5 dan
Coordinator 4), dan koordinasi clash (Coordinator 1, 2, 5, 7). Level penamaan, QC container, LOIN, BEP, TIDP/MIDP, dan alur CDE berisi
keputusan dokumen, jadi sengaja tanpa 3D. Daftarnya ada di `bim/js/level3d.js`.

- `bim/js/scenes3d.js`: bangunan dan elemen tiap level. Nomor penanda sama dengan nomor baris dan letaknya mengikuti `at` di `levels.js`.
  `bim/js/kit-bim.js`: elemen bangunan dan MEP, warna disiplin, penanda, dan animasi. `bim/js/view3d.js`: penampil bersama.
- Mengetuk nomor di model atau memilih baris menyorot elemennya. Benar/salah dan perbaikan baru tampil setelah "Periksa jawaban".
- Animasi: kamera mendatangi tiap elemen; jawaban benar memperbaiki masalahnya (duct turun, elemen ganda hilang), yang salah tetap merah.
  Rumah tipe 36 dirakit dari tampilan terurai, ruko diuji asap kebakaran, dan ruang operasi menampilkan aliran udara.
- `assets/bim3d/*.jpg` (gambar kartu level) dibuat ulang dengan `node tools/render-bim.mjs` bila modelnya berubah.

## Proyek buatan pemain (`/proyek/`)

Pemain yang sudah lulus Level 5 di jalur Project Sim mana pun bisa membuat proyek sendiri dari empat template (Gedung Level 1
dan 2, Jembatan Level 1 dan 2), lalu mengundang pemain lain dengan kode 6 karakter atau tautan `/proyek/?kode=ABC234`. Pemain
yang diundang tidak terkena syarat level dan boleh bermain tanpa login.

- **Isi proyek**: data proyek (ukuran, beban, angin, durasi, anggaran) dan 3 sampai 10 soal kejadian lapangan. Rentang isian
  di `proyek/js/templates.js` menjaga batas keselamatan: pembuat bisa memperketat, tidak bisa melonggarkan.
- **Penilaian** (`proyek/js/engine.js`): rencana 70, soal 30, lulus minimal 80. Gedung menghitung tower crane (kapasitas di radius
  terjauh, jangkauan, zona larangan, siklus lantai, waktu, biaya). Jembatan memakai Rencana Angkat dari `js/lift.js`. Kelebihan
  beban, angin, kru tanpa lisensi, zona larangan, tanah, dan jawaban "berbahaya" adalah pelanggaran fatal: skor maksimal 60.
- **Acuan**: batas angin 38 km/jam dari Permenaker 8/2020 Pasal 49 ayat (2) huruf g, Lisensi K3 dari Pasal 140 dan 141. Batas
  kapasitas 85% (tower crane) dan 75% (crane girder), tabel beban, produktivitas, dan biaya adalah asumsi pembelajaran.
- **Cek kelayakan**: browser pembuat mencoba semua kombinasi rencana dan mengirim satu solusi; server menilai ulang solusi itu dan
  menolak proyek yang tidak bisa lulus.
- **API** (`functions/_lib/proyek.js`): `GET /api/proyek`, `GET /api/proyek-saya`, `POST /api/proyek-buat`, `proyek-nilai`, `proyek-ubah`,
  `proyek-hapus`. Kunci jawaban tidak dikirim ke pemain. Skor pemain yang masuk dicatat di `custom_results`, terpisah dari Wall of Fame.
- **Ajakan**: kartu dengan isian kode di beranda dan Wall of Fame dalam gim (`js/proyek-offer.js`), tombol di bilah atas, dan di halaman
  publik `/wall-of-fame` (`functions/_lib/famePage.js`, hanya Project Sim).
- Syarat pembuat diubah lewat `CREATOR_LEVEL`, batas proyek per pembuat lewat `MAX_PROJECTS` (keduanya di `proyek/js/engine.js`).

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
- **Filter dan gelar per peran**: papan utama tetap gabungan, dengan filter Project Manager, Site Manager, dan Logistik untuk
  papan peringkat, juara per level, dan waktu tercepat. Peringkat 1 tiap peran yang sudah lulus minimal satu level memegang gelar
  "... Terbaik". Datanya ada di `byRole` dan `titles` dari `store.fame`; di halaman publik filternya memakai `?peran=pm`,
  `pelaksana`, atau `gudang`. Site Facility tidak punya pilihan peran dan tercatat sebagai Site Manager.
- **Avatar bawaan** (`js/avatars.js`, gambar di `assets/avatar/`): pemain yang belum punya foto bisa memilih salah satu dari
  12 avatar di kartu "Profil Wall of Fame saya", atau tetap memakai inisial. Avatar tidak perlu moderasi. Urutan yang tampil: foto
  yang sudah disetujui, avatar, lalu inisial. Pilihan disimpan di kolom `profiles.avatar`, yang ditambahkan otomatis.
- **Ajakan mengisi akun sosmed** (`js/social-nudge.js`): pemain yang sudah masuk, sudah lulus level, dan belum mengisi satu
  tautan pun diajak ke kartu "Profil Wall of Fame saya". Muncul di hasil level ketiga aplikasi dan di beranda Project Sim.
  "Nanti saja" menyembunyikannya 7 hari di perangkat itu; pemain yang memilih tidak tampil tidak diajak.
- **Selebrasi lulus level** (`js/celebrate.js`): kembang api dan ucapan selamat sekitar 5 detik setiap kali pemain lulus level di
  ketiga aplikasi, lebih meriah di level terakhir jalur. Ketuk layar atau tekan Esc untuk menutup. Bila perangkat pemain
  meminta gerak dikurangi, hanya ucapannya yang tampil. Suara ledakan mengikuti tombol suara Project Sim.
- **Kartu hasil untuk dibagikan** (`js/share.js`): setelah lulus level di ketiga aplikasi, pemain mendapat gambar berisi skor, waktu bermain,
  level, peran, dan lencana dalam ukuran Story (1080 x 1920) dan persegi (1080 x 1080). Gambar dibuat di peramban, tanpa nama
  atau email. Di HP menu berbagi bawaan terbuka dengan gambarnya; di komputer gambar diunduh dan teksnya disalin.
  Pratinjau tautan memakai tag Open Graph di `index.html` tiap aplikasi dan `assets/og-*.jpg`.

- **Waktu penyelesaian dan bonus kecepatan** (`js/speed.js`): stopwatch menghitung waktu bermain aktif sejak level dimulai
  (termasuk perencanaan), dan berhenti saat pemain membuka menu atau meninggalkan halaman. Lulus dalam waktu target memberi
  bonus +10, sampai 25 persen lebih lama +5. Bonus terpisah dari skor dan tidak memengaruhi syarat lulus 80. Waktu target
  per level ada di `TARGET_MIN`. Wall of Fame menampilkan total bonus, waktu juara, dan tiga pemain tercepat per level; skor yang
  sama diurutkan menurut waktu (per level) atau bonus (papan utama). Di level berbentuk teka-teki, waktunya melekat pada
  isian, jadi memeriksa ulang isian yang sudah jadi tidak menghasilkan rekor. Waktu dihitung di peramban dan dikirim sebagai `ms`:
  server hanya menolak nilai yang mustahil, jadi berbeda dengan skor, waktu tidak bisa dibuktikan server. Kolom: `best_ms`, `fast_ms`, `bonus`;
  kelulusan lama tetap tanpa waktu.
- **Tantang teman** (`js/challenge.js`): setelah lulus, pemain bisa mengirim tautan
  `/?tantang=<level>&dari=<nama tampilan>&peran=<peran>&waktu=<detik>&skor=<angka>` (juga di `/arsitek/` dan `/bim/`). Teman langsung bisa
  memainkan level itu, walaupun level itu masih terkunci baginya atau ia belum masuk, lalu skornya dibandingkan dengan target. Bila skornya sama, yang lebih cepat menang.
  Main di level yang syarat skornya belum terpenuhi hanya percobaan: tidak dicatat, tidak membuka level, dan tidak memberi
  pencapaian; server tetap menolaknya. Skor di tautan hanya target tampilan dan tidak pernah dicatat. Nama pengirim hanya
  disertakan bila ia masuk dan tampil di Wall of Fame. Pratinjau tautan dibuat di `functions/_lib/duelMeta.js`.

Penyimpanan memakai **Cloudflare D1** (binding `DB`). Tabel dibuat otomatis saat pertama dipakai
(lihat `functions/_lib/store.js`). Bila D1 belum dipasang, game tetap jalan dan progres disimpan di browser saja;
hasil yang tertunda karena koneksi putus dikirim ulang otomatis.

## Keamanan dan hosting (Cloudflare Pages)

Sama seperti LiteBIM: aplikasi harus di-host di **Cloudflare Pages** karena folder `functions/` tidak berjalan di GitHub Pages.

- Login Google diverifikasi di server, lalu server menerbitkan cookie sesi bertanda tangan (`__Host-projectsim`, HttpOnly, Secure, 7 hari).
- **Main sebagai tamu** (bawaan): berkas game terkirim tanpa login, dan Level 1 setiap jalur Project Sim,
  ArsitekSim, dan BIMSim bisa langsung dimainkan. Level berikutnya, simpanan di akun, dan Wall of Fame butuh login. Hasil tamu
  disimpan di antrean lokal dan dikirim ke `/api/result`, `/api/ars-result`, atau `/api/bim-result` setelah login; server tetap memutar
  ulang atau menilai ulang sendiri. Halaman masuk ada di `/masuk?next=/alamat-kembali`. `GUEST_PLAY=off` mengembalikan
  perilaku lama (berkas game tidak terkirim sebelum login).
- Pola tamu untuk gim baru (mis. BIMSim) ada di `js/guest.js`: `cloudState`, `guestOpen`, `queue`, `loginUrl`.
- **Wall of Fame publik**: `/wall-of-fame`, `/arsitek/wall-of-fame`, dan `/bim/wall-of-fame` dirender di server (`functions/_lib/famePage.js`)
  dengan judul, meta description, canonical, Open Graph, dan data terstruktur (WebPage, VideoGame, ItemList,
  BreadcrumbList), lalu didaftarkan di `robots.txt` dan `sitemap.xml`. `GET /api/fame`, `/api/ars-fame`, dan `/api/bim-fame` tanpa login
  menjawab versi publik. Versi publik hanya berisi nama tampilan (nama depan + inisial), skor, level lulus, lencana,
  waktu bermain, bonus kecepatan, dan tanggal; tanpa email, id akun, foto, atau tautan media sosial.
- **Percobaan hingga lolos (khusus pemilik)**: akun di `OWNER_EMAILS` yang membuka halaman Wall of Fame itu dalam keadaan
  masuk melihat bagian tambahan, yaitu percobaan ke berapa tiap pemain lolos per level (`store.passTries`). Angka pasti
  dicatat di kolom `pass_attempts`; level yang lolos sebelum kolom itu ada ditampilkan sebagai rentang.
- Gagal tertutup bila `SESSION_SECRET` belum diisi (tidak ada yang bisa masuk; tamu tetap bisa main Level 1), CSP bernonce, HSTS, perlindungan CSRF, pembatas laju login.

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
| `GUEST_PLAY` | Variable | Tidak | `off` = wajib login sebelum berkas game terkirim. Bawaan: tamu boleh main Level 1. |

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
