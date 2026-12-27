// Template proyek buatan pemain: Gedung Level 1 dan 2, Jembatan Level 1 dan 2. Model 3D, girder, alat, dan posisi crane
// diambil dari level Project Sim yang sudah ada (scn). Isi awal formulir adalah contoh yang sudah pasti bisa lulus.
import { SCENARIOS } from '../../js/data.js';

/** Isian angka: [label, satuan, min, maks, langkah]. Batasnya menjaga hitungan tetap masuk akal untuk template itu. */
const NUM_GEDUNG = (f) => ({
  lantai: ['Jumlah lantai', 'lantai', f[0], f[1], 1],
  tinggi: ['Tinggi per lantai', 'm', 3, 5, 0.1],
  panjang: ['Panjang gedung', 'm', 16, 50, 1],
  lebar: ['Lebar gedung', 'm', 10, 30, 1],
  beban: ['Beban terberat sekali angkat', 't', 0.5, 6, 0.1],
  angkatan: ['Jumlah angkatan per lantai', 'kali', 40, 600, 10],
  siklus: ['Target siklus per lantai', 'hari kerja', 3, 21, 1],
  bongkar: ['Jarak area bongkar material dari gedung', 'm', 4, 30, 1],
  jarakTetangga: ['Jarak zona larangan dari gedung', 'm', 3, 60, 1],
  angin: ['Angin harian di lokasi', 'km/jam', 10, 38, 1],
  batasUtil: ['Batas pemakaian kapasitas crane', '%', 60, 85, 1],
  durasi: ['Batas durasi pekerjaan crane', 'minggu', 3, 80, 1],
  anggaran: ['Anggaran pekerjaan crane', 'Rp jt', 100, 9000, 10],
});
const NUM_JEMBATAN = (w, n) => ({
  berat: ['Berat satu girder', 't', w[0], w[1], 1],
  panjang: ['Panjang girder', 'm', 12, 41, 0.1],
  tinggi: ['Tinggi girder', 'm', 0.6, 2.3, 0.1],
  jumlah: ['Jumlah girder', 'batang', n[0], n[1], 1],
  angin: ['Angin harian di lokasi', 'km/jam', 10, 38, 1],
  batasUtil: ['Batas pemakaian kapasitas crane', '%', 50, 75, 1],
  durasi: ['Batas durasi erection', 'minggu', 1, 30, 1],
  anggaran: ['Anggaran erection', 'Rp jt', 50, 9000, 10],
});

export const SISI = { utara: 'Utara', timur: 'Timur', selatan: 'Selatan', barat: 'Barat' };
export const TANAH = { lunak: { label: 'Lunak', f: 0.75 }, sedang: { label: 'Sedang', f: 1 }, keras: { label: 'Keras', f: 1.25 } };
const PIL_GEDUNG = {
  sisiBongkar: ['Sisi area bongkar material', SISI],
  tetangga: ['Zona larangan (tetangga, sekolah, atau jalan ramai)', { tidak: 'Tidak ada', ...SISI }],
};
const PIL_JEMBATAN = { tanah: ['Kondisi tanah dudukan crane', Object.fromEntries(Object.entries(TANAH).map(([k, v]) => [k, v.label]))] };

const o = (teks, nilai, alasan, biaya = 0, hari = 0) => ({ teks, nilai, alasan, biaya, hari });
const SOAL_GEDUNG = [
  { teks: 'Hujan deras turun saat pengecoran pelat baru berjalan separuh. Apa yang Anda lakukan?', opsi: [
    o('Hentikan di lokasi siar yang disetujui, tutup beton segar dengan terpal, lalu lanjutkan setelah hujan reda', 'tepat', 'Siar cor yang terencana dan beton yang terlindung menjaga mutu pelat.', 5, 1),
    o('Lanjutkan pengecoran supaya jadwal tidak mundur', 'salah', 'Air hujan menaikkan faktor air semen, sehingga kuat tekan turun dan permukaan rusak.', 40, 3),
    o('Hentikan di mana saja dan pulangkan regu', 'kurang', 'Berhenti memang benar, tetapi siar di lokasi sembarang melemahkan pelat dan perlu perbaikan.', 15, 2),
  ] },
  { teks: 'Anemometer di puncak tower crane menunjukkan 41 km/jam, sementara masih ada dua ikat besi yang harus naik.', opsi: [
    o('Hentikan pengangkatan dan bebaskan rem putar jib sampai angin turun', 'tepat', 'Permenaker 8/2020 Pasal 49 meminta operasi keran angkat dihentikan di atas 38 km/jam.', 0, 1),
    o('Selesaikan dua angkatan itu karena bebannya ringan', 'bahaya', 'Batas angin berlaku untuk crane, bukan hanya bebannya. Beban juga bisa berayun dan menghantam pekerja.', 0, 0),
    o('Turunkan kecepatan angkat dan pasang dua tagline', 'bahaya', 'Tagline membantu mengendalikan beban, tetapi tidak membuat crane aman di atas batas angin.', 0, 0),
  ] },
  { teks: 'Pengiriman besi terlambat empat hari, padahal pembesian lantai berikutnya mulai besok.', opsi: [
    o('Ambil besi dari pemasok cadangan untuk kebutuhan satu lantai dan geser regu ke pekerjaan lain hari ini', 'tepat', 'Biaya sedikit naik, tetapi siklus lantai dan produktivitas regu terjaga.', 20, 0),
    o('Tunggu kiriman dari pemasok utama', 'kurang', 'Tidak ada biaya tambahan langsung, tetapi regu dan crane menganggur.', 0, 4),
    o('Ganti dengan diameter lebih kecil yang ada di gudang', 'salah', 'Penggantian tulangan tanpa persetujuan perencana mengubah kekuatan struktur dan bisa dibongkar ulang.', 60, 5),
  ] },
];
const SOAL_JEMBATAN = [
  { teks: 'Saat uji angkat 10 cm, satu outrigger crane terlihat amblas 3 cm.', opsi: [
    o('Turunkan girder, perkuat dudukan dan perluas alas, lalu uji ulang', 'tepat', 'Uji angkat memang untuk menemukan masalah ini sebelum beban berada di ketinggian.', 15, 1),
    o('Lanjutkan karena penurunannya kecil', 'bahaya', 'Penurunan akan bertambah saat beban berputar. Crane bisa terguling.', 0, 0),
    o('Turunkan girder dan geser crane tanpa memeriksa tanah', 'kurang', 'Menurunkan beban sudah benar, tetapi posisi baru belum tentu lebih kuat.', 10, 1),
  ] },
  { teks: 'Trailer pembawa girder tiba dua jam terlambat, sehingga sisa jendela kerja hanya cukup untuk satu girder.', opsi: [
    o('Pasang satu girder dengan prosedur lengkap dan jadwalkan ulang sisanya', 'tepat', 'Pekerjaan angkat yang terburu-buru lebih mahal daripada menggeser jadwal.', 10, 1),
    o('Pasang dua girder dengan melewati uji angkat', 'bahaya', 'Uji angkat adalah pemeriksaan terakhir rigging, tanah, dan indikator beban.', 0, 0),
    o('Batalkan semua pekerjaan hari itu', 'kurang', 'Aman, tetapi satu girder sebenarnya masih sempat dipasang dengan benar.', 25, 2),
  ] },
  { teks: 'Girder pertama sudah duduk di bearing. Regu ingin langsung melepas sling dan mengangkat girder kedua.', opsi: [
    o('Pasang bracing sementara dulu, baru lepaskan sling', 'tepat', 'Girder tunggal mudah terguling ke samping sebelum diafragma terpasang.', 5, 0),
    o('Lepaskan sling, bracing dipasang setelah semua girder naik', 'bahaya', 'Angin atau senggolan kecil bisa menjatuhkan girder yang belum terikat.', 0, 0),
    o('Biarkan sling terpasang semalaman tanpa bracing', 'salah', 'Crane tertahan dan girder tetap tidak punya pengaku saat angin datang.', 30, 1),
  ] },
];

const lift1 = SCENARIOS.erection1.lift, lift2 = SCENARIOS.erection2.lift;

export const TEMPLATES = {
  gedung1: {
    jenis: 'gedung', level: 1, scn: 'gedung', nama: 'Gedung Level 1', ket: 'Gedung 3 sampai 6 lantai, tanpa basement', num: NUM_GEDUNG([3, 6]), pil: PIL_GEDUNG,
    awal: { nama: 'Gedung Kantor 4 Lantai', lokasi: 'Bekasi, Jawa Barat', ket: 'Rencanakan tower crane untuk struktur gedung kantor.', barang: 'Bucket beton 0,8 m³',
      lantai: 4, tinggi: 4, panjang: 24, lebar: 14, beban: 2.3, angkatan: 200, siklus: 6, bongkar: 8, sisiBongkar: 'selatan', tetangga: 'timur', jarakTetangga: 12, angin: 28, batasUtil: 85, durasi: 7, anggaran: 300 },
    soal: SOAL_GEDUNG,
  },
  gedung2: {
    jenis: 'gedung', level: 2, scn: 'gedung8', nama: 'Gedung Level 2', ket: 'Gedung 6 sampai 12 lantai dengan 1 basement', num: NUM_GEDUNG([6, 12]), pil: PIL_GEDUNG,
    awal: { nama: 'Gedung Kantor 8 Lantai', lokasi: 'Depok, Jawa Barat', ket: 'Rencanakan tower crane untuk struktur gedung di samping sekolah.', barang: 'Bucket beton 1 m³',
      lantai: 8, tinggi: 3.6, panjang: 30, lebar: 18, beban: 2.8, angkatan: 260, siklus: 7, bongkar: 10, sisiBongkar: 'selatan', tetangga: 'barat', jarakTetangga: 10, angin: 30, batasUtil: 85, durasi: 13, anggaran: 620 },
    soal: SOAL_GEDUNG,
  },
  jembatan1: {
    jenis: 'jembatan', level: 1, scn: 'erection1', nama: 'Jembatan Level 1', ket: 'Jembatan desa, girder pendek dengan mobile crane', num: NUM_JEMBATAN([8, 35], [4, 24]), pil: PIL_JEMBATAN, lift: lift1,
    awal: { nama: 'Jembatan Desa 2 x 20 m', lokasi: 'Garut, Jawa Barat', ket: 'Rencanakan erection girder di tepi sungai yang tanahnya lunak.', barang: 'I-girder 20,6 m',
      berat: 22, panjang: 20.6, tinggi: 0.9, jumlah: 10, tanah: 'sedang', angin: 28, batasUtil: 75, durasi: 2, anggaran: 170 },
    soal: SOAL_JEMBATAN,
  },
  jembatan2: {
    jenis: 'jembatan', level: 2, scn: 'erection2', nama: 'Jembatan Level 2', ket: 'Flyover di atas persimpangan, crane tunggal atau tandem', num: NUM_JEMBATAN([25, 80], [6, 36]), pil: PIL_JEMBATAN, lift: lift2,
    awal: { nama: 'Flyover Persimpangan 3 x 30,8 m', lokasi: 'Bandung, Jawa Barat', ket: 'Rencanakan erection girder malam hari di atas persimpangan.', barang: 'PCI girder H-170 30,8 m',
      berat: 48, panjang: 30.8, tinggi: 1.7, jumlah: 18, tanah: 'sedang', angin: 26, batasUtil: 75, durasi: 3, anggaran: 700 },
    soal: SOAL_JEMBATAN,
  },
};
