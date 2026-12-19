# Panduan pemain

## Gambaran

Anda memimpin satu proyek konstruksi dari perencanaan sampai serah terima. Setiap minggu bisa muncul kejadian
lapangan (pasokan telat, tanah lunak, hujan, kecelakaan, perubahan desain) yang harus diputuskan. Rencana yang baik
membuka pilihan yang lebih murah saat masalah datang.

## 1. Pilih skenario (beranda)

Skenario dikelompokkan dalam tiga jalur. Setiap skenario adalah satu level di jalurnya.

| Jalur | Level | Skenario | Lokasi | Kontrak | Batas waktu |
|---|---|---|---|---|---|
| Gedung Tinggi | 1 | Gedung Kantor 4 Lantai | Bekasi | Rp12 miliar | 24 minggu |
| Gedung Tinggi | 2 | 8 lantai + 1 basement (open cut, dewatering) | Depok | Rp48 miliar | 42 minggu |
| Gedung Tinggi | 3 | 12 lantai + 2 basement (bottom-up, soldier pile, ground anchor) | Jakarta Selatan | Rp96 miliar | 55 minggu |
| Gedung Tinggi | 4 | 18 lantai + 2 basement (core wall jump form) | Jakarta Pusat | Rp165 miliar | 57 minggu |
| Gedung Tinggi | 5 | 24 lantai + 3 basement (diaphragm wall, strutting) | TB Simatupang | Rp260 miliar | 73 minggu |
| Gedung Tinggi | 6 | 30 lantai + 3 basement (semi top-down) | Sudirman | Rp360 miliar | 80 minggu |
| Gedung Tinggi | 7 | 36 lantai + 4 basement (full top-down, king post) | Mega Kuningan | Rp480 miliar | 84 minggu |
| Jalan & Jembatan | 1 | Jalan Akses dan Jalan Layang | Karawang | Rp35,4 miliar | 27 minggu |
| Bendungan & Tanggul Air | 1 | Bendungan Irigasi | Kuningan | Rp45,9 miliar | 30 minggu |
| Bendungan & Tanggul Air | 2 | Tanggul Laut Teluk Jakarta | Teluk Jakarta | Rp51,9 miliar | 31 minggu |

**Aturan naik level**: Level 1 setiap jalur selalu terbuka. Level N+1 baru terbuka setelah skor terbaik Anda di
Level N minimal **80**, dari peran mana pun. Percobaan ulang tidak dibatasi, dan hasil yang lebih buruk tidak mengunci
kembali level yang sudah terbuka.

Setiap skenario punya brief proyek dan gambar desain kondisi awal lahan serta rencana hasil akhir. Denda keterlambatan
1 permil nilai kontrak per hari (dibatasi 5 persen nilai kontrak).

## 2. Pilih peran

Peran menentukan modul perencanaan yang bisa Anda ubah dan bobot skor. Modul yang bukan wewenang Anda diatur NPC
dengan nilai bawaan.

| Peran | Modul yang bisa diubah | Bobot skor terbesar |
|---|---|---|
| Project Manager | Jadwal, material, risiko, kontingensi, BIM | Waktu 25, biaya 25 |
| Kepala Lapangan (Site Manager) | Jadwal, risiko, BIM | Waktu 30, mutu 20, K3 20 |
| Manajer Gudang (Logistik) | Material, risiko, BIM | Logistik 35 |

Beberapa opsi kejadian hanya terbuka untuk peran tertentu, misalnya menerima addendum kontrak hanya wewenang
Project Manager. Peran lain mendapat opsi eskalasi.

## 3. Perencanaan

| Tab | Yang diatur |
|---|---|
| Jadwal | Mode regu tiap paket pekerjaan: **Hemat** (durasi x1,25, biaya x0,95), **Normal**, **Dipercepat** (durasi x0,75, biaya x1,08). Gantt menandai jalur kritis. |
| Material | Stok pengaman per material: rendah, sedang, tinggi. Makin tinggi makin mahal, tetapi bisa menutup 1 sampai 2 minggu kekurangan pasokan. |
| Risk register | Pilih maksimal 4 risiko. Risiko yang direncanakan membuka opsi yang lebih murah saat kejadiannya muncul. |
| Kontingensi | Persentase cadangan biaya. Wajar 3 sampai 8 persen. |
| BIM | Tanpa BIM, BIM 3D koordinasi (0,8 persen biaya langsung), atau BIM 4D/5D (1,6 persen). |

Daftar periksa kesiapan menilai empat hal: ada cadangan waktu minimal 1 minggu, total rencana tidak melebihi kontrak,
kontingensi 3 sampai 8 persen, dan minimal 3 risiko di risk register. **Rencana yang melebihi nilai kontrak tidak
bisa dimulai.** Sebelum mulai, aplikasi meminta konfirmasi.

## 4. Loop mingguan

Layar main menampilkan model 3D proyek, kurva S (PV, EV, AC), Gantt, kartu indikator, dan panel aksi.

Setiap minggu:

1. **Putuskan kejadian** bila ada. Opsi yang terkunci menjelaskan syaratnya (misalnya risiko belum direncanakan atau
   stok pengaman kurang). Sebagian keputusan memicu kejadian lanjutan beberapa minggu kemudian.
2. **Last Planner** (lihat bawah): bereskan hambatan di look-ahead dan tentukan rencana kerja mingguan.
3. **Lembur** bila perlu. Lembur menambah produktivitas 25 persen dengan biaya 15 persen lebih mahal, tetapi
   menumpuk kelelahan yang menurunkan skor K3 dan bisa memicu kecelakaan.
4. **Jalankan minggu.**

Tombol **Ulangi** memulai ulang permainan dengan rencana yang sama, **Hentikan** kembali ke perencanaan atau beranda.

### Last Planner System (lean construction)

- **Look-ahead 3 minggu** menampilkan paket pekerjaan yang akan mulai beserta hambatannya (izin, gambar, material,
  alat, tenaga, inspeksi, area kerja, clash desain).
- **Make-ready**: setiap minggu Anda bisa membereskan 2 hambatan. Hambatan yang dibiarkan membuat produktivitas paket
  itu turun ke 70 persen dan akhirnya dibereskan mendadak dengan biaya tambahan.
- **Rencana kerja mingguan**: paket yang Anda komitmenkan. Paket yang dikerjakan di luar komitmen hanya 75 persen
  produktif.
- **PPC** (Percent Plan Complete): persentase komitmen yang tuntas (progres minimal 85 persen target). PPC masuk skor
  dengan bobot 10.

### BIM

Tanpa BIM, clash desain tersembunyi dan baru ketahuan di lapangan sebagai pekerjaan bongkar-pasang (biaya sekitar
0,4 persen nilai kontrak per clash). Dengan BIM koordinasi, clash terlihat sejak awal dan bisa dibereskan lewat
make-ready. BIM 4D/5D menambah look-ahead menjadi 5 minggu, kapasitas make-ready +1, dan memangkas biaya langsung
1,5 persen.

## 5. Debriefing dan skor

Permainan selesai saat semua paket tuntas, atau dihentikan otomatis bila molor sampai minggu ke-40 atau 1,5 kali batas
waktu (mana yang lebih besar).

| Komponen | Cara hitung singkat |
|---|---|
| Waktu | 85 bila tepat waktu, +5 per minggu lebih cepat, -20 per minggu terlambat |
| Biaya | 50 + 8 x margin (persen kontrak) |
| Mutu | Nilai mutu akhir (mulai 85) |
| K3 | 100 - 40 per insiden - 5 per tingkat kelelahan puncak di atas 2 |
| Logistik | 100 - 15 per minggu kehabisan material - 5 per material berstok tinggi |
| Stakeholder | Rata-rata kepuasan owner dan moral tim |
| Keandalan rencana (PPC) | PPC x 100 |

Skor total adalah rata-rata berbobot sesuai peran. Nilai: **A** 85 ke atas (Proyek teladan), **B** 70 ke atas
(Proyek sehat), **C** 55 ke atas (Selesai dengan catatan), **D** di bawahnya (Proyek bermasalah).

Debriefing juga menampilkan kurva S akhir, momen kunci (keputusan paling merugikan dan alternatif yang lebih baik),
opsi yang terkunci karena kurang perencanaan, serta tautan materi belajar di octonaut.id. Skor bisa dibagikan sebagai
gambar kartu ke Instagram, Facebook, LinkedIn, dan X.

## 6. Simpan, lanjut di perangkat lain, dan Wall of Fame

- Permainan yang sedang berjalan tersimpan otomatis di browser dan, bila penyimpanan cloud aktif, di akun Anda.
  Masuk dengan akun Google yang sama di perangkat lain, lalu pilih **Lanjutkan dari akun Anda** di beranda.
- Hasil permainan dikirim ke server, yang menghitung ulang skornya dari rekaman tindakan Anda. Bila koneksi putus,
  hasil disimpan dulu di browser dan dikirim ulang otomatis.
- **Wall of Fame** menampilkan peringkat pemain (level lulus, lalu total skor), juara tiap level, dan pencapaian
  terbaru. Hanya nama depan dan inisial nama belakang yang tampil, tidak pernah email. Anda bisa memilih tidak tampil.
- Ada 21 pencapaian, misalnya Lulus tiap level, Proyek Teladan (grade A), Nihil Kecelakaan, Lebih Cepat dari Jadwal,
  Untung Sehat (margin minimal 5 persen), Last Planner (PPC minimal 90 persen), BIM Champion, Serba Bisa (lulus satu
  level dengan ketiga peran), Master Top-Down, dan Tuntas Jalur Gedung Tinggi.
