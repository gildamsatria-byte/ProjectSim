// Kejadian bercabang. Setiap kejadian punya pemicu (jendela minggu dan/atau syarat kondisi), pengirim (NPC),
// dan 2 sampai 4 opsi. Opsi bisa terkunci bila syaratnya tidak terpenuhi (risiko belum direncanakan, peran tertentu).
// effect(state) mengembalikan dampak: cost, quality, owner, morale, incidents, stockout, mods, flags, chain, contract, deadline.

const hasRisk = (s, id) => s.plan.risks.includes(id);
const active = (s, id) => { const a = s.acts.find((x) => x.id === id); return a && a.started && a.progress < 1; };
const cover = (s, mat) => ({ rendah: 0, sedang: 1, tinggi: 2 })[s.plan.buffers[mat]];

import { JALAN_EVENTS } from './events-jalan.js';
import { BENDUNGAN_EVENTS } from './events-bendungan.js';
import { SEAWALL_EVENTS } from './events-seawall.js';
import { TOWER_EVENTS } from './events-tower.js';
import { BRIDGE_EVENTS, DAM_EVENTS } from './events-infra.js';
import { ERECTION_EVENTS } from './events-erection.js';
import { SITE_EVENTS } from './events-site.js';

const GEDUNG_EVENTS = [
  {
    id: 'tanah_lunak', title: 'Tanah lunak di titik bor B-7', from: 'Supervisor', to: ['pm', 'pelaksana'],
    week: [1, 3], when: (s) => active(s, 'A1'),
    text: () => 'Saat pengeboran tiang, titik B-7 menunjukkan tanah lunak lebih dalam dari data penyelidikan tanah. Pondasi di area itu berisiko turun bila tidak ditangani.',
    options: [
      { label: 'Pakai hasil soil test tambahan untuk desain ulang tiang', requires: { risk: 'r_tanah' },
        effect: () => ({ cost: 40, mods: [{ acts: ['A1'], factor: 0.9, weeks: 1 }] }),
        feedback: 'Karena risiko tanah sudah direncanakan, data tambahan tersedia dan desain ulang cepat. Biaya kecil, jadwal hampir tidak terganggu.', materi: 'risiko' },
      { label: 'Perdalam tiang di area B-7 (tambah biaya)',
        effect: () => ({ cost: 180, mods: [{ acts: ['A1'], factor: 0.75, weeks: 1 }] }),
        feedback: 'Solusi teknis aman tetapi mahal karena dilakukan tanpa data. Biaya Rp180 jt dan pondasi melambat satu minggu.', materi: 'mutu' },
      { label: 'Lanjutkan sesuai desain awal',
        effect: () => ({ flags: { risiko_penurunan: true }, chain: { id: 'retak_dinding', in: 14 } }),
        feedback: 'Tidak ada biaya sekarang, tetapi risiko penurunan pondasi tetap ada dan bisa muncul sebagai retak di kemudian hari.', materi: 'risiko' },
    ],
  },
  {
    id: 'besi_telat', title: 'Pengiriman besi D16 telat 2 minggu', from: 'Pemasok besi', to: ['gudang', 'pelaksana', 'pm'],
    week: [5, 8], when: (s) => active(s, 'A2') || active(s, 'A3'),
    text: (s) => {
      const c = cover(s, 'besi');
      return 'Pabrik pemasok mengalami gangguan produksi. Besi D16 untuk struktur baru datang 2 minggu lagi. ' +
        (c >= 2 ? 'Stok pengaman di gudang cukup untuk 2 minggu kerja.' : c === 1 ? 'Stok pengaman di gudang hanya cukup untuk 1 minggu kerja.' : 'Stok besi D16 di gudang sudah di bawah minimum.');
    },
    options: [
      { label: 'Pakai stok pengaman dan tunggu pengiriman', requires: { test: (s) => cover(s, 'besi') >= 2, reason: 'Butuh stok pengaman besi tinggi' },
        effect: () => ({}),
        feedback: 'Stok pengaman yang direncanakan menutup seluruh keterlambatan. Pekerjaan berjalan normal tanpa biaya tambahan.', materi: 'material' },
      { label: 'Pesan ke pemasok cadangan', requires: { risk: 'r_besi' },
        effect: () => ({ cost: 18 }),
        feedback: 'Kontrak pemasok cadangan yang disiapkan di risk register membuat besi datang tepat waktu dengan selisih harga kecil (Rp18 jt).', materi: 'risiko' },
      { label: 'Beli mendadak di toko besi lokal',
        effect: () => ({ cost: 95, quality: -5 }),
        feedback: 'Pekerjaan tidak berhenti, tetapi harga beli mendadak jauh lebih mahal dan mutu besi perlu diuji ulang.', materi: 'material' },
      { label: 'Geser regu besi ke bekisting lantai berikutnya',
        effect: (s) => ({ stockout: Math.max(0, 2 - cover(s, 'besi')), mods: [{ acts: ['A2', 'A3'], factor: 0.6, weeks: Math.max(1, 2 - cover(s, 'besi')) }], flags: { butuh_kejar: true } }),
        feedback: 'Resequencing mengurangi waktu menganggur, tetapi struktur tetap melambat dan perlu dikejar dengan lembur.', materi: 'jadwal' },
      { label: 'Tunggu pengiriman',
        effect: (s) => {
          const short = Math.max(0, 2 - cover(s, 'besi'));
          return short ? { cost: 40 * short, stockout: short, mods: [{ acts: ['A2', 'A3'], factor: 0, weeks: short }], chain: { id: 'mandor_protes', in: 1 } } : {};
        },
        feedback: 'Regu menganggur dibayar tanpa hasil (biaya idle Rp40 jt per minggu) dan jalur kritis bergeser.', materi: 'material' },
    ],
  },
  {
    id: 'mandor_protes', title: 'Mandor besi protes regunya menganggur', from: 'Mandor besi', to: ['pelaksana', 'pm'], chainOnly: true,
    text: () => 'Mandor besi mengeluh regunya dibayar setengah upah selama menunggu material. Beberapa tukang mengancam pindah ke proyek lain.',
    options: [
      { label: 'Bayar uang tunggu penuh', effect: () => ({ cost: 30, morale: 5 }),
        feedback: 'Moral regu terjaga dengan biaya Rp30 jt. Hubungan dengan mandor menjadi modal untuk minggu sibuk berikutnya.', materi: 'sdm' },
      { label: 'Pindahkan sementara ke pekerjaan pembersihan', effect: () => ({ morale: -5, mods: [{ acts: 'all', factor: 0.95, weeks: 2 }] }),
        feedback: 'Biaya tertahan, tetapi tukang terampil dikerjakan di luar keahliannya sehingga produktivitas turun sedikit.', materi: 'sdm' },
      { label: 'Abaikan, tunggu material datang', effect: () => ({ morale: -20, mods: [{ acts: 'all', factor: 0.85, weeks: 3 }] }),
        feedback: 'Beberapa tukang terbaik pindah. Produktivitas turun selama 3 minggu karena regu baru perlu adaptasi.', materi: 'sdm' },
    ],
  },
  {
    id: 'tukang_kurang', title: 'Tukang mudik, regu kekurangan 30 persen', from: 'Kepala Lapangan', to: ['pelaksana', 'pm'],
    week: [9, 11], when: (s) => s.acts.some((a) => a.started && a.progress < 1),
    text: () => 'Menjelang libur panjang, sekitar 30 persen tukang pulang kampung lebih awal. Pekerjaan struktur lantai atas kekurangan orang selama 2 minggu.',
    options: [
      { label: 'Panggil subkon cadangan dari daftar', requires: { risk: 'r_tenaga' }, effect: () => ({ cost: 60 }),
        feedback: 'Subkon cadangan sudah dikenal mutunya dan bisa masuk dalam 2 hari. Produktivitas terjaga dengan biaya Rp60 jt.', materi: 'sdm' },
      { label: 'Rekrut tukang lokal harian', effect: () => ({ cost: 45, quality: -8, mods: [{ acts: 'all', factor: 0.9, weeks: 2 }] }),
        feedback: 'Tenaga tersedia, tetapi keterampilan belum teruji sehingga mutu pekerjaan perlu pengawasan ekstra.', materi: 'sdm' },
      { label: 'Kejar dengan lembur regu yang tersisa', effect: () => ({ fatigue: 2, mods: [{ acts: 'all', factor: 0.85, weeks: 2 }] }),
        feedback: 'Tanpa biaya rekrut, tetapi regu yang tersisa kelelahan. Kelelahan menumpuk menaikkan peluang kecelakaan kerja.', materi: 'k3' },
      { label: 'Terima perlambatan', effect: () => ({ mods: [{ acts: 'all', factor: 0.7, weeks: 2 }] }),
        feedback: 'Biaya tertahan, tetapi progres turun 30 persen selama 2 minggu dan jalur kritis mundur.', materi: 'jadwal' },
    ],
  },
  {
    id: 'hujan', title: 'Hujan deras 5 hari berturut-turut', from: 'BMKG dan Supervisor', to: ['pelaksana', 'pm', 'gudang'],
    week: [11, 13], when: (s) => s.acts.some((a) => a.started && a.progress < 1),
    text: () => 'Prakiraan cuaca menunjukkan hujan deras selama 5 hari. Jadwal pengecoran pelat sudah terkunci dengan pemasok beton siap pakai.',
    options: [
      { label: 'Pasang tenda dan terpal cor yang sudah disiapkan', requires: { risk: 'r_cuaca' }, effect: () => ({ cost: 15, mods: [{ acts: 'all', factor: 0.9, weeks: 1 }] }),
        feedback: 'Perlengkapan cuaca sudah tersedia sehingga pengecoran tetap jalan dengan mutu terjaga.', materi: 'risiko' },
      { label: 'Sewa tenda darurat', effect: () => ({ cost: 55, mods: [{ acts: 'all', factor: 0.8, weeks: 1 }] }),
        feedback: 'Pengecoran terlindungi, tetapi sewa mendadak mahal dan pemasangan memakan waktu.', materi: 'risiko' },
      { label: 'Tunda pengecoran, kerjakan pekerjaan dalam ruang', effect: () => ({ cost: 10, mods: [{ acts: 'all', factor: 0.55, weeks: 1 }] }),
        feedback: 'Mutu aman, tetapi progres minggu ini turun hampir setengah. Pembatalan beton siap pakai dikenai biaya.', materi: 'jadwal' },
      { label: 'Tetap cor saat hujan', effect: () => ({ quality: -15, flags: { beton_hujan: true }, chain: { id: 'beton_gagal', in: 3 } }),
        feedback: 'Jadwal aman, tetapi air hujan menaikkan faktor air semen. Mutu beton berisiko tidak tercapai.', materi: 'mutu' },
    ],
  },
  {
    id: 'semen_rusak', title: '80 sak semen menggumpal kena rembesan', from: 'Staf gudang', to: ['gudang', 'pm'],
    week: [12, 14], when: (s) => s.plan.buffers.semen !== 'rendah',
    text: () => 'Atap gudang sementara bocor saat hujan. Sekitar 80 sak semen menggumpal. Material ini belum dipakai.',
    options: [
      { label: 'Klaim ke pemasok dan perbaiki atap gudang', effect: () => ({ cost: 12, owner: 0 }),
        feedback: 'Sebagian kerugian kembali lewat klaim dan sumber masalah (atap bocor) diperbaiki, sehingga tidak berulang.', materi: 'material' },
      { label: 'Pakai saja untuk pekerjaan non-struktur', effect: () => ({ quality: -10 }),
        feedback: 'Semen menggumpal kehilangan kekuatan. Dipakai di plester pun hasilnya rawan retak rambut.', materi: 'mutu' },
      { label: 'Buang dan beli baru', effect: () => ({ cost: 6 }),
        feedback: 'Aman untuk mutu, tetapi gudang tetap bocor sehingga risiko kerusakan material berikutnya masih ada.', materi: 'material' },
    ],
  },
  {
    id: 'beton_gagal', title: 'Hasil uji silinder beton di bawah mutu rencana', from: 'Laboratorium uji', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Uji tekan silinder umur 28 hari untuk pelat yang dicor saat hujan menunjukkan kuat tekan 82 persen dari mutu rencana.',
    options: [
      { label: 'Core drill dan perkuatan dengan FRP', effect: () => ({ cost: 220, quality: 8, mods: [{ acts: 'all', factor: 0.8, weeks: 1 }] }),
        feedback: 'Kekuatan struktur dipulihkan dengan biaya Rp220 jt. Ini harga dari keputusan cor saat hujan.', materi: 'mutu' },
      { label: 'Bongkar dan cor ulang pelat', effect: () => ({ cost: 380, quality: 15, mods: [{ acts: 'all', factor: 0.5, weeks: 2 }] }),
        feedback: 'Mutu terjamin, tetapi biaya dan waktu sangat besar. Opsi ini benar secara teknis namun mahal.', materi: 'mutu' },
      { label: 'Terima dengan catatan, tidak ditindaklanjuti', effect: () => ({ quality: -25, owner: -20 }),
        feedback: 'Konsultan pengawas dan owner kehilangan kepercayaan. Catatan mutu ini akan muncul lagi saat serah terima.', materi: 'mutu' },
    ],
  },
  {
    id: 'change_order', title: 'Owner minta ruang rapat tambahan di atap', from: 'Owner', to: ['pm'],
    week: [13, 16], when: () => true,
    text: () => 'Owner meminta ruang rapat 120 m2 di atap. Estimasi biaya tambahan Rp400 jt dan pekerjaan tambah sekitar 2 minggu.',
    options: [
      { label: 'Terima dengan addendum biaya dan waktu', requires: { role: 'pm' },
        effect: () => ({ cost: 400, contract: 450, deadline: 2, owner: -3, mods: [{ acts: ['A5', 'A6', 'A7'], factor: 0.85, weeks: 3 }] }),
        feedback: 'Langkah kontrak yang benar: pekerjaan tambah dihitung dan dituangkan dalam addendum sebelum dikerjakan.', materi: 'kontrak' },
      { label: 'Terima tanpa addendum demi hubungan baik',
        effect: () => ({ cost: 400, owner: 15, mods: [{ acts: ['A5', 'A6', 'A7'], factor: 0.85, weeks: 3 }] }),
        feedback: 'Owner senang, tetapi biaya Rp400 jt dan tambahan waktu ditanggung kontraktor, termasuk risiko denda keterlambatan.', materi: 'kontrak' },
      { label: 'Eskalasi ke Project Manager', requires: { notRole: 'pm' },
        effect: () => ({ cost: 400, contract: 450, deadline: 2, owner: -3, morale: -3, mods: [{ acts: ['A5', 'A6', 'A7'], factor: 0.85, weeks: 3 }] }),
        feedback: 'Keputusan kontrak memang wewenang PM. PM menyetujui dengan addendum. Langkah tepat sesuai kewenangan peran Anda.', materi: 'kontrak' },
      { label: 'Tolak permintaan owner',
        effect: () => ({ owner: -20 }),
        feedback: 'Lingkup terlindungi, tetapi owner kecewa. Change order sebaiknya dinegosiasikan, bukan ditolak mentah.', materi: 'kontrak' },
    ],
  },
  {
    id: 'kecelakaan', title: 'Pekerja jatuh dari perancah lantai 3', from: 'HSE Officer', to: ['pelaksana', 'pm'],
    when: (s) => s.fatigue >= (s.plan.risks.includes('r_k3') ? 5 : 3) && !s.flags.kecelakaan,
    text: () => 'Seorang pekerja jatuh dari perancah setinggi 4 meter setelah beberapa minggu lembur. Korban dirawat di rumah sakit. Pengawas Disnaker akan datang.',
    options: [
      { label: 'Stop work, investigasi, perbaiki perancah', effect: () => ({ cost: 35, incidents: 1, fatigue: -4, morale: 5, flags: { kecelakaan: true }, mods: [{ acts: 'all', factor: 0.5, weeks: 1 }] }),
        feedback: 'Langkah K3 yang benar. Progres hilang setengah minggu, tetapi akar masalah (kelelahan dan perancah) ditangani.', materi: 'k3' },
      { label: 'Lanjutkan kerja dengan safety briefing', effect: () => ({ cost: 35, incidents: 1, morale: -10, flags: { kecelakaan: true } }),
        feedback: 'Jadwal aman, tetapi akar masalah tidak ditangani. Moral pekerja turun dan risiko kecelakaan berikutnya tetap tinggi.', materi: 'k3' },
    ],
  },
  {
    id: 'termin_telat', title: 'Pembayaran termin 3 terlambat', from: 'Bagian keuangan', to: ['pm'],
    week: [15, 17], when: () => true,
    text: () => 'Owner menunda pembayaran termin 3 sebesar Rp1,8 miliar selama sebulan. Kas proyek hanya cukup untuk 2 minggu.',
    options: [
      { label: 'Cairkan fasilitas kredit modal kerja', requires: { risk: 'r_kas' }, effect: () => ({ cost: 15 }),
        feedback: 'Fasilitas kredit yang disiapkan sejak awal menutup kekurangan kas dengan bunga kecil.', materi: 'kas' },
      { label: 'Pinjaman jangka pendek mendadak', effect: () => ({ cost: 55 }),
        feedback: 'Proyek tetap jalan, tetapi bunga pinjaman mendadak lebih tinggi.', materi: 'kas' },
      { label: 'Perlambat pekerjaan sampai termin cair', effect: () => ({ mods: [{ acts: 'all', factor: 0.6, weeks: 2 }], morale: -5 }),
        feedback: 'Kas aman, tetapi progres turun dan risiko denda keterlambatan naik.', materi: 'kas' },
    ],
  },
  {
    id: 'clash_mep', title: 'Pipa air bersih menabrak balok lantai 2', from: 'Engineering', to: ['pm', 'pelaksana'],
    week: [16, 21], when: (s) => active(s, 'A6'),
    text: () => 'Saat pemasangan, jalur pipa air bersih diameter 100 mm menabrak balok induk di 6 titik. Gambar MEP dan struktur tidak dikoordinasikan.',
    options: [
      { label: 'Selesaikan dari model BIM terkoordinasi', requires: { risk: 'r_bim', orBim: true }, effect: () => ({ cost: 8 }),
        feedback: 'Clash sudah terdeteksi di model BIM sehingga jalur alternatif siap dipakai. Hampir tanpa biaya.', materi: 'bim' },
      { label: 'Ajukan RFI dan reroute pipa', effect: () => ({ cost: 60, mods: [{ acts: ['A6'], factor: 0.6, weeks: 1 }] }),
        feedback: 'Prosedur benar lewat RFI, tetapi reroute tanpa model memakan waktu dan material.', materi: 'bim' },
      { label: 'Bobok balok untuk lewat pipa', effect: () => ({ quality: -25, owner: -10, incidents: 0 }),
        feedback: 'Cepat dan murah, tetapi melubangi balok induk tanpa perhitungan membahayakan struktur.', materi: 'mutu' },
    ],
  },
  {
    id: 'retak_dinding', title: 'Retak diagonal di dinding area B-7', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Muncul retak diagonal di dinding lantai 1 area B-7. Pengukuran menunjukkan penurunan pondasi 2 cm, sesuai temuan tanah lunak di awal proyek.',
    options: [
      { label: 'Grouting tanah dan perbaikan dinding', effect: () => ({ cost: 240, quality: 5, mods: [{ acts: ['A5', 'A7'], factor: 0.7, weeks: 2 }] }),
        feedback: 'Masalah diselesaikan dengan benar, tetapi jauh lebih mahal daripada menanganinya saat pondasi.', materi: 'risiko' },
      { label: 'Tambal retak dan cat ulang', effect: () => ({ cost: 10, quality: -20, owner: -15 }),
        feedback: 'Retak akan muncul lagi karena penyebabnya tidak ditangani. Owner menilai ini sebagai cacat tersembunyi.', materi: 'mutu' },
    ],
  },
  {
    id: 'keramik_kosong', title: 'Keramik motif pilihan owner kosong', from: 'Pemasok finishing', to: ['gudang', 'pm'],
    when: (s) => active(s, 'A7') && !s.flags.keramik_done,
    text: (s) => 'Distributor mengabarkan keramik motif pilihan owner kosong 2 minggu. ' + (cover(s, 'finishing') >= 2 ? 'Stok pengaman finishing di gudang cukup untuk 2 minggu.' : cover(s, 'finishing') === 1 ? 'Stok pengaman finishing hanya cukup 1 minggu.' : 'Tidak ada stok pengaman finishing.'),
    options: [
      { label: 'Pakai stok pengaman', requires: { test: (s) => cover(s, 'finishing') >= 1, reason: 'Butuh stok pengaman finishing' },
        effect: (s) => { const short = Math.max(0, 2 - cover(s, 'finishing')); return { flags: { keramik_done: true }, stockout: short, mods: short ? [{ acts: ['A7'], factor: 0.6, weeks: short }] : [] }; },
        feedback: 'Stok pengaman menahan pekerjaan finishing tetap berjalan selama pasokan kosong.', materi: 'material' },
      { label: 'Usulkan motif setara ke owner', effect: () => ({ owner: -8, flags: { keramik_done: true }, mods: [{ acts: ['A7'], factor: 0.85, weeks: 1 }] }),
        feedback: 'Pekerjaan jalan dengan persetujuan owner atas material setara. Owner sedikit kecewa.', materi: 'kontrak' },
      { label: 'Tunggu motif aslinya', effect: () => ({ stockout: 2, flags: { keramik_done: true }, mods: [{ acts: ['A7'], factor: 0.3, weeks: 2 }] }),
        feedback: 'Owner mendapat pilihannya, tetapi finishing hampir berhenti 2 minggu di jalur kritis.', materi: 'material' },
    ],
  },
  {
    id: 'punch_list', title: 'Owner menyerahkan 46 item punch list', from: 'Owner', to: ['pm', 'pelaksana'],
    when: (s) => active(s, 'A8') && !s.flags.punch,
    text: (s) => 'Saat inspeksi serah terima, owner mencatat 46 item cacat kecil.' + (s.quality < 70 ? ' Banyak di antaranya terkait catatan mutu sebelumnya.' : ''),
    options: [
      { label: 'Bentuk tim khusus perbaikan', effect: () => ({ cost: 45, owner: 8, quality: 5, flags: { punch: true } }),
        feedback: 'Tim khusus menyelesaikan punch list dengan cepat. Serah terima berjalan baik.', materi: 'mutu' },
      { label: 'Perbaiki sambil jalan oleh regu yang ada', effect: () => ({ flags: { punch: true }, mods: [{ acts: ['A8'], factor: 0.5, weeks: 2 }] }),
        feedback: 'Tanpa biaya tambahan, tetapi serah terima mundur.', materi: 'jadwal' },
      { label: 'Minta owner terima dulu, perbaikan di masa pemeliharaan', effect: () => ({ owner: -15, flags: { punch: true } }),
        feedback: 'Serah terima cepat, tetapi owner merasa dipaksa. Kepuasan owner turun.', materi: 'kontrak' },
    ],
  },
];

const SETS = { gedung: GEDUNG_EVENTS, jalan: JALAN_EVENTS, bendungan: BENDUNGAN_EVENTS, seawall: SEAWALL_EVENTS, ...TOWER_EVENTS, ...BRIDGE_EVENTS, ...DAM_EVENTS, ...ERECTION_EVENTS, ...SITE_EVENTS };
const ALL = Object.values(SETS).flat();

// Binding hidup: daftar kejadian skenario yang sedang aktif.
export let EVENTS = GEDUNG_EVENTS;
export function setEventSet(key) { EVENTS = SETS[key] || GEDUNG_EVENTS; }

export const eventById = (id) => ALL.find((e) => e.id === id);
