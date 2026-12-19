# Dokumentasi Octonaut Project Sim

Project Sim adalah game simulasi manajemen proyek konstruksi untuk Octonaut Academy, tayang di
https://projectsim.octonaut.id. Pemain memilih skenario dan peran, menyusun rencana, lalu menjalankan proyek minggu
demi minggu sambil menghadapi kejadian lapangan. Hasilnya dinilai dengan indikator EVM, mutu, K3, logistik,
stakeholder, dan keandalan rencana (PPC).

| Dokumen | Untuk siapa | Isi |
|---|---|---|
| [Panduan pemain](panduan-pemain.md) | Pemain, pengajar | Alur permainan, peran, perencanaan, Last Planner, BIM, skor dan nilai |
| [Arsitektur](arsitektur.md) | Pengembang | Struktur berkas, alur modul, keadaan aplikasi, model 3D |
| [Mesin simulasi](mesin-simulasi.md) | Pengembang, perancang skenario | Rumus jadwal, progres mingguan, EVM, lean, dan skor |
| [Menambah skenario dan kejadian](menambah-skenario.md) | Perancang skenario | Format data skenario, format kejadian, langkah menambah skenario baru |
| [Progres pemain dan Wall of Fame](progres-dan-wall-of-fame.md) | Pengembang, pengelola | Aturan naik level, rekaman dan putar ulang, simpan di akun, pencapaian, API dan tabel D1 |
| [Keamanan dan deploy](keamanan-dan-deploy.md) | Pengelola | Gerbang login, API, header keamanan, variabel lingkungan, langkah deploy Cloudflare Pages |
| [Pengujian](pengujian.md) | Pengembang | Menjalankan uji, cakupan uji, mencoba aplikasi di komputer sendiri |

## Ringkasan cepat

- Tanpa framework dan tanpa langkah build. Berkas statis (HTML, CSS, ES module) ditambah Cloudflare Pages Functions.
- Mesin simulasi (`js/engine.js`) berupa fungsi murni tanpa DOM, sehingga bisa diuji dengan `node --test`.
- Sepuluh skenario dalam tiga jalur: Gedung Tinggi (7 level, dari 4 lantai sampai 36 lantai + 4 basement top-down),
  Jalan & Jembatan (1 level), Bendungan & Tanggul Air (2 level). Level berikutnya terbuka dengan skor minimal 80.
- Tiga peran: Project Manager, Kepala Lapangan (Site Manager), dan Manajer Gudang (Logistik).
- Progres disimpan di `localStorage` browser dan, bila binding D1 terpasang, di akun pemain (Cloudflare D1) agar bisa
  dilanjutkan di perangkat lain. Server memutar ulang rekaman tindakan untuk menghitung skor sendiri.
- Satuan di seluruh data: biaya dalam **juta rupiah (Rp jt)**, waktu dalam **minggu**.
