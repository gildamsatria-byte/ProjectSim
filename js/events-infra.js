// Kejadian bercabang untuk jalur Jalan & Jembatan (Level 2 sampai 7) dan Bendungan & Tanggul Air (Level 3 sampai 7).
// Dibangkitkan per level dari data scn-jembatan.js dan scn-air.js: biaya diskalakan dengan nilai kontrak, paket
// pekerjaan mengikuti peran (pondasi, superstruktur, tubuh bendungan, dan seterusnya), dan kejadian khusus metode
// (launching gantry, kabel stay, form traveller, RCC, pelat muka) hanya muncul di level yang relevan.
// Id kejadian diawali kunci skenario (mis. jembatan7_kabel) agar unik di seluruh permainan.
import { BRIDGES } from './scn-jembatan.js';
import { DAMS } from './scn-air.js';

const hasRisk = (s, id) => s.plan.risks.includes(id);
const act = (s, id) => s.acts.find((x) => x.id === id);
const active = (s, id) => { const a = act(s, id); return !!a && a.started && a.progress < 1; };
const anyActive = (s, ids) => ids.some((id) => id && active(s, id));
const prog = (s, id) => (act(s, id) || { progress: 0 }).progress;
const cover = (s, mat) => ({ rendah: 0, sedang: 1, tinggi: 2 })[s.plan.buffers[mat]];
const rp = (v) => (v >= 1000 ? `Rp${(v / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} miliar` : `Rp${v} jt`);

/** Kejadian umum yang ada di semua level: tenaga kerja, cuaca, mutu beton, K3, kas, dan change order. */
export function commonEvents(key, x) {
  const { S, at, id, main, mainLast, finishIds, L } = x;
  const E = [];
  E.push({
    id: id('tukang'), title: 'Pekerja mudik Lebaran, regu kekurangan 30 persen', from: 'Kepala Lapangan', to: ['pelaksana', 'pm'],
    week: [at(0.35), at(0.55)], when: (s) => s.acts.some((a) => a.started && a.progress < 1),
    text: () => 'Menjelang Lebaran, sekitar 30 persen pekerja dan operator pulang kampung lebih awal. Proyek kekurangan orang selama 2 minggu.',
    options: [
      { label: 'Panggil subkon cadangan', requires: { test: (s) => s.plan.risks.length >= 4, reason: 'Butuh risk register lengkap (4 risiko)' }, effect: () => ({ cost: S(60) }),
        feedback: 'Daftar subkon cadangan dari perencanaan risiko yang lengkap menutup kekurangan dalam dua hari.', materi: 'sdm' },
      { label: 'Rekrut pekerja harian lokal', effect: () => ({ cost: S(45), quality: -8, mods: [{ acts: 'all', factor: 0.9, weeks: 2 }] }),
        feedback: 'Tenaga tersedia, tetapi keterampilan belum teruji sehingga mutu perlu pengawasan ekstra.', materi: 'sdm' },
      { label: 'Kejar dengan lembur regu tersisa', effect: () => ({ fatigue: 2, mods: [{ acts: 'all', factor: 0.85, weeks: 2 }] }),
        feedback: 'Tanpa biaya rekrut, tetapi kelelahan menumpuk dan menaikkan peluang kecelakaan.', materi: 'k3' },
      { label: 'Terima perlambatan', effect: () => ({ mods: [{ acts: 'all', factor: 0.7, weeks: 2 }] }),
        feedback: 'Biaya tertahan, tetapi progres turun 30 persen selama 2 minggu.', materi: 'jadwal' },
    ],
  });
  E.push({
    id: id('hujan'), title: x.rainTitle, from: 'BMKG dan Supervisor', to: ['pelaksana', 'pm', 'gudang'],
    week: [at(0.25), at(0.6)], when: (s) => anyActive(s, main),
    text: () => x.rainText,
    options: [
      { label: 'Pakai perlengkapan cuaca yang sudah disiapkan', requires: { risk: 'r_cuaca' }, effect: () => ({ cost: S(15), mods: [{ acts: 'all', factor: 0.9, weeks: 1 }] }),
        feedback: 'Perlengkapan cuaca dari risk register tersedia sehingga pekerjaan tetap jalan dengan mutu terjaga.', materi: 'risiko' },
      { label: 'Sewa penutup dan pompa darurat', effect: () => ({ cost: S(55), mods: [{ acts: 'all', factor: 0.8, weeks: 1 }] }),
        feedback: 'Pekerjaan terlindungi, tetapi sewa mendadak mahal.', materi: 'risiko' },
      { label: 'Hentikan pekerjaan terbuka sampai cuaca membaik', effect: () => ({ cost: S(10), mods: [{ acts: 'all', factor: 0.55, weeks: 1 }] }),
        feedback: 'Mutu aman, tetapi progres minggu ini turun hampir setengah.', materi: 'jadwal' },
      { label: 'Tetap kerja saat hujan', effect: () => ({ quality: -15, chain: { id: id('mutu'), in: 4 } }),
        feedback: x.rainBadFeedback, materi: 'mutu' },
    ],
  });
  E.push({
    id: id('mutu'), title: x.qualityTitle, from: 'Laboratorium uji', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => x.qualityText,
    options: [
      { label: x.qualityFix, effect: () => ({ cost: S(220), quality: 8, mods: [{ acts: main, factor: 0.8, weeks: 1 }] }),
        feedback: 'Mutu dipulihkan. Ini harga dari keputusan tetap bekerja saat hujan.', materi: 'mutu' },
      { label: 'Terima dengan catatan', effect: () => ({ quality: -25, owner: -20 }),
        feedback: 'Konsultan dan owner kehilangan kepercayaan. Catatan ini muncul lagi saat serah terima.', materi: 'mutu' },
    ],
  });
  E.push({
    id: id('mandor'), title: 'Mandor protes regunya menganggur', from: 'Mandor lapangan', to: ['pelaksana', 'pm'], chainOnly: true,
    text: () => 'Mandor mengeluh regunya dibayar setengah upah selama menunggu material atau alat. Beberapa operator terampil mengancam pindah ke proyek lain.',
    options: [
      { label: 'Bayar uang tunggu penuh', effect: () => ({ cost: S(30), morale: 5 }),
        feedback: 'Moral regu terjaga. Hubungan dengan mandor menjadi modal untuk tahap berikutnya.', materi: 'sdm' },
      { label: 'Pindahkan sementara ke pekerjaan bantu', effect: () => ({ morale: -5, mods: [{ acts: 'all', factor: 0.95, weeks: 2 }] }),
        feedback: 'Biaya tertahan, tetapi pekerja terampil bekerja di luar keahliannya.', materi: 'sdm' },
      { label: 'Abaikan', effect: () => ({ morale: -20, mods: [{ acts: 'all', factor: 0.85, weeks: 3 }] }),
        feedback: 'Beberapa operator terbaik pindah. Produktivitas turun selama regu baru beradaptasi.', materi: 'sdm' },
    ],
  });
  E.push({
    id: id('change'), title: x.changeTitle, from: 'Owner', to: ['pm'],
    week: [at(0.45), at(0.7)], when: () => true,
    text: () => `${x.changeText} Estimasi biaya tambahan ${rp(S(400))} dan pekerjaan tambah sekitar 2 minggu.`,
    options: [
      { label: 'Terima dengan addendum biaya dan waktu', requires: { role: 'pm' },
        effect: () => ({ cost: S(400), contract: S(450), deadline: 2, owner: -3, mods: [{ acts: finishIds, factor: 0.85, weeks: 3 }] }),
        feedback: 'Langkah kontrak yang benar: pekerjaan tambah dituangkan dalam addendum sebelum dikerjakan.', materi: 'kontrak' },
      { label: 'Terima tanpa addendum demi hubungan baik',
        effect: () => ({ cost: S(400), owner: 15, mods: [{ acts: finishIds, factor: 0.85, weeks: 3 }] }),
        feedback: 'Owner senang, tetapi biaya dan waktu tambahan ditanggung kontraktor.', materi: 'kontrak' },
      { label: 'Eskalasi ke Project Manager', requires: { notRole: 'pm' },
        effect: () => ({ cost: S(400), contract: S(450), deadline: 2, owner: -3, morale: -3, mods: [{ acts: finishIds, factor: 0.85, weeks: 3 }] }),
        feedback: 'Keputusan kontrak memang wewenang PM. PM menyetujui dengan addendum.', materi: 'kontrak' },
      { label: 'Tolak permintaan owner', effect: () => ({ owner: -20 }),
        feedback: 'Lingkup terlindungi, tetapi owner kecewa. Change order sebaiknya dinegosiasikan.', materi: 'kontrak' },
    ],
  });
  E.push({
    id: id('kecelakaan'), title: x.accidentTitle, from: 'HSE Officer', to: ['pelaksana', 'pm'],
    when: (s) => s.fatigue >= (hasRisk(s, 'r_k3') ? 5 : 3) && !s.flags.kecelakaan,
    text: () => `${x.accidentText} Korban dirawat di rumah sakit dan pengawas Disnaker akan datang.`,
    options: [
      { label: 'Stop work, investigasi, perbaiki pengaman', effect: () => ({ cost: S(35), incidents: 1, fatigue: -4, morale: 5, flags: { kecelakaan: true }, mods: [{ acts: 'all', factor: 0.5, weeks: 1 }] }),
        feedback: 'Langkah K3 yang benar. Progres hilang setengah minggu, tetapi akar masalah ditangani.', materi: 'k3' },
      { label: 'Lanjutkan kerja dengan safety briefing', effect: () => ({ cost: S(35), incidents: 1, morale: -10, flags: { kecelakaan: true } }),
        feedback: 'Akar masalah (kelelahan dan pengaman) tidak ditangani.', materi: 'k3' },
    ],
  });
  E.push({
    id: id('termin'), title: 'Pembayaran termin terlambat sebulan', from: 'Bagian keuangan', to: ['pm'],
    week: [at(0.55), at(0.75)], when: () => true,
    text: () => `Owner menunda pembayaran termin sebesar ${rp(Math.round(x.contract * 0.15))} selama sebulan. Kas proyek hanya cukup untuk 2 minggu.`,
    options: [
      { label: 'Cairkan fasilitas kredit modal kerja', requires: { risk: 'r_kas' }, effect: () => ({ cost: S(15) }),
        feedback: 'Fasilitas kredit yang disiapkan sejak awal menutup kekurangan kas dengan bunga kecil.', materi: 'kas' },
      { label: 'Pinjaman jangka pendek mendadak', effect: () => ({ cost: S(55) }),
        feedback: 'Proyek tetap jalan dengan bunga lebih tinggi.', materi: 'kas' },
      { label: 'Perlambat pekerjaan sampai termin cair', effect: () => ({ morale: -5, mods: [{ acts: 'all', factor: 0.6, weeks: 2 }] }),
        feedback: 'Kas aman, tetapi progres turun dan risiko denda naik.', materi: 'kas' },
    ],
  });
  // kejadian akhir proyek ada di masing-masing jalur (uji beban jembatan, rembesan pengisian bendungan)
  void L; void mainLast;
  return E;
}

/* =====================================================================
   Jalur Jalan & Jembatan
   ===================================================================== */

function bridgeEvents(key, t) {
  const c = t.bridge;
  const R = c.role;
  const k = c.k;
  const hard = 1 + 0.16 * Math.max(0, c.level - 2); // level makin tinggi, dampak biaya kejadian makin berat
  const S = (v) => Math.max(1, Math.round(v * k * hard));
  const fin = c.schedule.finish;
  const at = (f) => Math.max(1, Math.round(fin * f));
  const id = (n) => `${key}_${n}`;
  const L = c.level;
  const sup = R.super;
  const struct = [R.found, R.sub, ...sup];
  const water = !!c.water;
  const ty = c.type;
  const E = [];

  E.push({
    id: id('tanah'), title: water ? 'Lapisan batu keras miring di dasar sungai' : 'Lapisan lensa pasir lepas di titik bor', from: 'Supervisor geoteknik', to: ['pm', 'pelaksana'],
    when: (s) => active(s, R.found),
    text: () => water
      ? 'Saat pemancangan pier sungai, beberapa tiang menumbuk lapisan batu yang miring dan tidak ada di data penyelidikan tanah. Tiang berisiko bengkok dan panjang tanam tidak tercapai.'
      : 'Saat pengeboran, beberapa titik bored pile menembus lensa pasir lepas yang tidak ada di data penyelidikan tanah. Dinding lubang bor berisiko runtuh dan daya dukung tiang bisa kurang.',
    options: [
      { label: 'Pakai data bor tambahan, revisi panjang tiang', requires: { risk: 'r_tanah' },
        effect: () => ({ cost: S(45), mods: [{ acts: [R.found], factor: 0.9, weeks: 1 }] }),
        feedback: 'Karena risiko tanah sudah direncanakan, data tambahan tersedia dan revisi desain cepat.', materi: 'risiko' },
      { label: water ? 'Ganti tiang dengan bor batu (rock socket)' : 'Pasang casing penuh dan perdalam tiang', effect: () => ({ cost: S(180), mods: [{ acts: [R.found], factor: 0.75, weeks: 2 }] }),
        feedback: 'Aman secara teknis tetapi mahal karena dikerjakan tanpa data. Pondasi melambat.', materi: 'mutu' },
      { label: 'Lanjutkan sesuai desain awal', effect: () => ({ flags: { tiang_kurang: true }, chain: { id: id('pda'), in: 2 } }),
        feedback: 'Tidak ada biaya sekarang, tetapi tiang di titik itu belum tentu memikul beban rencana.', materi: 'risiko' },
    ],
  });

  E.push({
    id: id('pda'), title: 'Uji PDA tiang pier hanya 70 persen beban rencana', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Uji beban dinamis (PDA) pada tiang di titik bermasalah hanya mencapai 70 persen daya dukung rencana. Konsultan melarang pengecoran pile cap di atasnya.',
    options: [
      { label: 'Tambah tiang dan perbesar pile cap', effect: () => ({ cost: S(240), quality: 4, mods: [{ acts: [R.found, R.sub], factor: 0.7, weeks: 2 }] }),
        feedback: 'Daya dukung terpenuhi, tetapi jauh lebih mahal daripada revisi desain di awal.', materi: 'risiko' },
      { label: 'Minta uji beban statis ulang', effect: () => ({ cost: S(60), quality: -10, owner: -10, mods: [{ acts: [R.sub], factor: 0.5, weeks: 2 }] }),
        feedback: 'Hasil uji ulang tetap di bawah syarat. Waktu terbuang dan owner kehilangan kepercayaan.', materi: 'mutu' },
    ],
  });

  if (water) {
    E.push({
      id: id('banjir'), title: ty === 'cable' ? 'Gelombang 2,5 m, ponton kerja tidak bisa sandar' : 'Banjir kiriman, cofferdam pier terendam', from: 'Pelaksana pondasi', to: ['pelaksana', 'pm'],
      when: (s) => anyActive(s, [R.found, R.sub]),
      text: () => ty === 'cable'
        ? 'Musim angin barat datang lebih awal. Gelombang setinggi 2,5 m membuat crane ponton dan kapal pengangkut tiang tidak bisa bekerja di pile cap pilon.'
        : 'Hujan deras di hulu menaikkan muka air sungai 2 m dalam semalam. Air melimpasi cofferdam pier sungai dan lubang bor yang sedang dikerjakan terendam lumpur.',
      options: [
        { label: ty === 'cable' ? 'Pakai jendela kerja dari data gelombang' : 'Cofferdam ditinggikan sesuai rencana risiko', requires: { risk: 'r_banjir' },
          effect: () => ({ cost: S(35), mods: [{ acts: [R.found, R.sub], factor: 0.85, weeks: 1 }] }),
          feedback: 'Persiapan risiko banjir dan gelombang membuat gangguan hanya beberapa hari.', materi: 'risiko' },
        { label: 'Pompa, bersihkan, dan perkuat cofferdam', effect: () => ({ cost: S(150), mods: [{ acts: [R.found, R.sub], factor: 0.65, weeks: 2 }] }),
          feedback: 'Pekerjaan pulih dengan biaya mendadak dan pondasi tertunda dua minggu.', materi: 'jadwal' },
        { label: 'Cor tiang yang terendam setelah dibersihkan seadanya', effect: () => ({ quality: -18, chain: { id: id('pda'), in: 2 } }),
          feedback: 'Jadwal aman sementara, tetapi lumpur di dasar lubang bor menurunkan daya dukung tiang.', materi: 'mutu' },
      ],
    });
    E.push({
      id: id('navigasi'), title: 'Tongkang menyerempet perancah pier', from: 'KSOP dan pengawas lapangan', to: ['pm', 'pelaksana'],
      when: (s) => anyActive(s, [R.sub, sup[0]]),
      text: () => 'Tongkang batu bara yang hanyut terbawa arus menyerempet perancah pier sungai. Tidak ada korban, tetapi KSOP meminta alur pelayaran diatur ulang sebelum pekerjaan berlanjut.',
      options: [
        { label: 'Aktifkan rambu navigasi dan kapal patroli', requires: { risk: 'r_navigasi' }, effect: () => ({ cost: S(30) }),
          feedback: 'Rencana pengamanan alur dari risk register langsung dijalankan dan KSOP mengizinkan kerja berlanjut.', materi: 'risiko' },
        { label: 'Perbaiki perancah, pasang fender sementara', effect: () => ({ cost: S(110), mods: [{ acts: [R.sub, sup[0]], factor: 0.7, weeks: 1 }] }),
          feedback: 'Aman, tetapi mahal karena dikerjakan mendadak.', materi: 'k3' },
        { label: 'Lanjut kerja tanpa pengaturan alur', effect: () => ({ owner: -10, quality: -6, flags: { navigasi_rawan: true } }),
          feedback: 'KSOP mencatat pelanggaran dan risiko tabrakan berikutnya tetap ada.', materi: 'k3' },
      ],
    });
  } else {
    E.push({
      id: id('utilitas'), title: 'Kabel fiber optik dan pipa gas tak terpetakan', from: 'Pelaksana', to: ['pm', 'pelaksana'],
      when: (s) => anyActive(s, [R.prep, R.found]),
      text: () => 'Galian untuk pile cap menemukan kabel fiber optik operator seluler dan pipa gas yang tidak ada di peta utilitas. Pemilik utilitas meminta pekerjaan dihentikan sampai relokasi disepakati.',
      options: [
        { label: 'Pakai hasil survei georadar, relokasi terjadwal', requires: { risk: 'r_utilitas' }, effect: () => ({ cost: S(40), mods: [{ acts: [R.found], factor: 0.9, weeks: 1 }] }),
          feedback: 'Survei georadar di awal sudah memetakan utilitas sehingga relokasi bisa langsung dijadwalkan.', materi: 'risiko' },
        { label: 'Hentikan galian, koordinasi relokasi mendadak', effect: () => ({ cost: S(120), mods: [{ acts: [R.found], factor: 0.6, weeks: 2 }] }),
          feedback: 'Aman, tetapi pondasi di jalur kritis tertunda dua minggu.', materi: 'jadwal' },
        { label: 'Geser titik tiang tanpa revisi desain', effect: () => ({ quality: -15, owner: -8, flags: { tiang_geser: true } }),
          feedback: 'Tiang tidak lagi sesuai hitungan struktur dan konsultan menolak pile cap.', materi: 'mutu' },
      ],
    });
    E.push({
      id: id('lalin'), title: 'Macet parah, warga dan DPRD mengeluh', from: 'Dinas Perhubungan', to: ['pm'],
      when: (s) => anyActive(s, [R.sub, ...sup]),
      text: () => 'Penyempitan lajur membuat antrean kendaraan mengular 3 km di jam sibuk. Keluhan warga viral dan Dinas Perhubungan mengancam membatasi jam kerja proyek.',
      options: [
        { label: 'Jalankan rekayasa lalu lintas dan kerja malam', requires: { risk: 'r_lalin' }, effect: () => ({ cost: S(40), fatigue: 1 }),
          feedback: 'Rencana manajemen lalu lintas sudah siap. Pekerjaan berat dipindah ke malam dan antrean terurai.', materi: 'risiko' },
        { label: 'Sewa petugas pengatur dan buka lajur sementara', effect: () => ({ cost: S(90), mods: [{ acts: [R.sub, ...sup], factor: 0.85, weeks: 2 }] }),
          feedback: 'Lalu lintas membaik, tetapi ruang kerja menyempit dan produktivitas turun.', materi: 'jadwal' },
        { label: 'Abaikan keluhan', effect: () => ({ owner: -18, mods: [{ acts: sup, factor: 0.6, weeks: 2 }] }),
          feedback: 'Dinas Perhubungan membatasi jam kerja dan owner kecewa.', materi: 'kontrak' },
      ],
    });
  }

  const supName = { girder: 'Girder PCI', segmental: 'Segmen box girder', truss: 'Batang rangka baja', elevated: 'Box girder full span', cantilever: 'Tendon dan angkur prategang', cable: 'Kabel stay dan segmen gelagar baja' }[ty];
  E.push({
    id: id('komponen'), title: `${supName} telat dari pabrik`, from: 'Pemasok superstruktur', to: ['gudang', 'pelaksana', 'pm'],
    week: [at(0.35), at(0.75)], when: (s) => anyActive(s, [...sup, R.extra]),
    text: (s) => `${supName} untuk tahap berikutnya terlambat 2 minggu karena antrean produksi di pabrik. ` +
      (cover(s, 'super') >= 2 ? 'Stok di stockyard cukup untuk 2 minggu pemasangan.' : cover(s, 'super') === 1 ? 'Stok di stockyard hanya cukup untuk 1 minggu.' : 'Stockyard kosong.'),
    options: [
      { label: 'Pakai stok pengaman dan tunggu pengiriman', requires: { test: (s) => cover(s, 'super') >= 2, reason: 'Butuh stok pengaman superstruktur tinggi' }, effect: () => ({}),
        feedback: 'Stok pengaman menutup seluruh keterlambatan tanpa biaya tambahan.', materi: 'material' },
      { label: 'Aktifkan slot produksi cadangan', requires: { risk: 'r_super' }, effect: () => ({ cost: S(30) }),
        feedback: 'Slot produksi cadangan dari risk register membuat pasokan tetap mengalir.', materi: 'risiko' },
      { label: 'Bayar lembur pabrik dan kirim kilat', effect: () => ({ cost: S(140), quality: -4 }),
        feedback: 'Komponen tiba tepat waktu dengan harga mahal, dan inspeksi pabrik dipersingkat.', materi: 'material' },
      { label: 'Tunggu pengiriman',
        effect: (s) => { const sh = Math.max(0, 2 - cover(s, 'super')); return sh ? { cost: S(50) * sh, stockout: sh, mods: [{ acts: sup, factor: 0.2, weeks: sh }], chain: { id: id('mandor'), in: 1 } } : {}; },
        feedback: 'Regu erection dan alat berat menganggur di jalur kritis.', materi: 'material' },
    ],
  });

  E.push({
    id: id('angin'), title: L >= 6 ? 'Angin 18 m/s di ketinggian, pengangkatan dilarang' : 'Angin kencang saat jadwal pengangkatan', from: 'Operator crane', to: ['pelaksana', 'pm'],
    when: (s) => anyActive(s, sup) && prog(s, sup[0]) > 0.2,
    text: () => `Anemometer mencatat angin ${L >= 6 ? '18 m/s' : '12 m/s'} selama tiga hari. Batas pabrikan alat angkat terlampaui${ty === 'cable' ? ' dan gelagar kantilever panjang bergetar' : ''}.`,
    options: [
      { label: 'Geser jadwal angkat ke jam angin tenang', requires: { risk: 'r_cuaca' }, effect: () => ({ mods: [{ acts: sup, factor: 0.85, weeks: 1 }] }),
        feedback: 'Jadwal angkat fleksibel yang sudah direncanakan memanfaatkan jam angin tenang.', materi: 'risiko' },
      { label: 'Hentikan pengangkatan sampai angin reda', effect: () => ({ cost: S(35), mods: [{ acts: sup, factor: 0.6, weeks: 1 }] }),
        feedback: 'Keputusan K3 yang benar. Progres superstruktur turun minggu ini.', materi: 'k3' },
      { label: 'Tetap angkat dengan tali kendali tambahan', effect: () => ({ incidents: 1, quality: -6, morale: -8, flags: { angin_insiden: true } }),
        feedback: 'Satu komponen berayun dan menghantam struktur. Mengangkat di atas batas angin pabrikan tidak pernah sepadan.', materi: 'k3' },
    ],
  });

  if (ty === 'segmental' || ty === 'elevated') {
    E.push({
      id: id('gantry'), title: 'Launching gantry macet di tengah bentang', from: 'Engineer metode kerja', to: ['pelaksana', 'pm'],
      when: (s) => anyActive(s, sup) && prog(s, sup[0]) > 0.15,
      text: () => 'Sistem hidraulik launching gantry bocor saat meluncur ke pier berikutnya. Gantry tertahan di tengah bentang di atas lalu lintas dan pemasangan berhenti.',
      options: [
        { label: 'Datangkan teknisi vendor dan suku cadang kritis', effect: () => ({ cost: S(70), mods: [{ acts: sup, factor: 0.8, weeks: 1 }] }),
          feedback: 'Vendor memperbaiki sistem dan menambahkan inspeksi harian. Gangguan terbatas satu minggu.', materi: 'jadwal' },
        { label: 'Perbaiki dengan bengkel lokal', effect: () => ({ cost: S(25), quality: -8, mods: [{ acts: sup, factor: 0.5, weeks: 2 }] }),
          feedback: 'Murah, tetapi perbaikan lambat dan gantry belum tersertifikasi ulang.', materi: 'mutu' },
        { label: 'Lanjut meluncurkan dengan kapasitas dikurangi', effect: () => ({ incidents: 1, quality: -10, morale: -10 }),
          feedback: 'Gantry bergeser tidak terkendali dan nyaris jatuh. Alat angkat yang rusak harus dihentikan.', materi: 'k3' },
      ],
    });
  }

  if (ty === 'segmental' || ty === 'elevated' || ty === 'cantilever' || ty === 'cable') {
    E.push({
      id: id('geometri'), title: ty === 'cable' ? 'Elevasi ujung gelagar menyimpang 18 cm' : ty === 'cantilever' ? 'Lendutan kantilever melebihi prediksi' : 'Elevasi segmen tidak sesuai camber rencana',
      from: 'Surveyor geometri', to: ['pm', 'pelaksana'],
      when: (s) => anyActive(s, sup) && prog(s, sup[sup.length - 1]) > 0.1 || (active(s, sup[0]) && prog(s, sup[0]) > 0.5),
      text: () => ty === 'cable'
        ? 'Survei malam menunjukkan ujung gelagar bentang utama 18 cm di bawah elevasi rencana. Kalau dibiarkan, closure di tengah bentang tidak akan bertemu.'
        : 'Survei menunjukkan elevasi ujung segmen 6 cm di bawah prediksi analisis tahapan konstruksi. Kesalahan kecil di setiap segmen akan menumpuk di closure.',
      options: [
        { label: 'Koreksi dari survei tiap tahap dan analisis ulang', requires: { risk: 'r_geometri' }, effect: () => ({ cost: S(30), mods: [{ acts: sup, factor: 0.9, weeks: 1 }] }),
          feedback: 'Pemantauan geometri yang direncanakan menangkap deviasi lebih awal sehingga koreksinya kecil.', materi: 'mutu' },
        { label: ty === 'cable' ? 'Hentikan pemasangan, stressing ulang kabel' : 'Hentikan dan kalibrasi ulang camber', effect: () => ({ cost: S(150), mods: [{ acts: sup, factor: 0.6, weeks: 2 }] }),
          feedback: 'Geometri kembali benar, tetapi koreksi mendadak mahal dan jalur kritis tertunda.', materi: 'jadwal' },
        { label: 'Lanjutkan, koreksi saat closure', effect: () => ({ quality: -20, owner: -10, flags: { geometri_salah: true } }),
          feedback: 'Closure dipaksa dengan dongkrak. Gaya dalam gelagar menyimpang dari desain dan konsultan mencatat temuan berat.', materi: 'mutu' },
      ],
    });
  }

  if (ty === 'cable' || ty === 'cantilever') {
    E.push({
      id: id('pilon'), title: ty === 'cable' ? 'Climbing form pilon tersendat di ketinggian 90 m' : 'Slip form pier utama berhenti mendadak',
      from: 'Pelaksana struktur', to: ['pelaksana', 'pm'],
      when: (s) => active(s, R.sub) && prog(s, R.sub) > 0.3,
      text: () => ty === 'cable'
        ? 'Siklus climbing form pilon melambat dari 6 hari menjadi 10 hari per lift karena tulangan angkur kabel sangat padat dan crane sering menunggu angin reda.'
        : 'Pasokan beton terhenti 3 jam saat slip form berjalan. Beton di cetakan mulai mengeras dan cetakan berisiko macet.',
      options: [
        { label: ty === 'cable' ? 'Prefabrikasi tulangan angkur di darat' : 'Aktifkan batching plant cadangan', effect: () => ({ cost: S(80), mods: [{ acts: [R.sub], factor: 1.1, weeks: 3 }] }),
          feedback: 'Metode kerja diperbaiki dan siklus kembali mendekati rencana.', materi: 'jadwal' },
        { label: 'Kejar dengan lembur regu struktur', effect: () => ({ fatigue: 2, mods: [{ acts: [R.sub], factor: 0.95, weeks: 2 }] }),
          feedback: 'Tanpa biaya langsung, tetapi kelelahan di ketinggian menaikkan risiko kecelakaan.', materi: 'k3' },
        { label: 'Terima siklus lambat', effect: () => ({ mods: [{ acts: [R.sub], factor: 0.75, weeks: 3 }] }),
          feedback: 'Pier atau pilon mundur, dan seluruh superstruktur yang menunggunya ikut bergeser.', materi: 'jadwal' },
      ],
    });
  }

  if (ty === 'cable') {
    E.push({
      id: id('kabel'), title: 'Gaya kabel stay menyimpang dari analisis', from: 'Konsultan perencana', to: ['pm', 'pelaksana'],
      when: (s) => active(s, R.extra) && prog(s, R.extra) > 0.3,
      text: () => 'Uji lift-off menunjukkan gaya di 6 kabel stay berbeda lebih dari 5 persen dari analisis tahapan. Perencana meminta pemasangan segmen berikutnya ditahan.',
      options: [
        { label: 'Analisis balik dan stressing ulang bertahap', effect: () => ({ cost: S(90), quality: 4, mods: [{ acts: [R.extra, sup[1]], factor: 0.8, weeks: 1 }] }),
          feedback: 'Gaya kabel disetel ulang sesuai model yang dikalibrasi. Langkah yang benar untuk struktur kabel.', materi: 'mutu' },
        { label: 'Lanjutkan, setel ulang di akhir', effect: () => ({ quality: -16, chain: { id: id('geometri'), in: 2 } }),
          feedback: 'Penyimpangan gaya menumpuk dan geometri gelagar ikut bergeser.', materi: 'mutu' },
      ],
    });
  }

  E.push({
    id: id('clash'), title: ty === 'cable' ? 'Angkur kabel stay menabrak tendon gelagar' : 'Selongsong tendon menabrak tulangan diafragma', from: 'Engineering', to: ['pm', 'pelaksana'],
    when: (s) => anyActive(s, sup) && prog(s, sup[0]) > 0.05,
    text: () => 'Saat perakitan tulangan, selongsong tendon dan angkur bertabrakan dengan tulangan diafragma. Gambar struktur dan gambar prategang tidak dikoordinasikan.',
    options: [
      { label: 'Selesaikan dari model BIM terkoordinasi', requires: { risk: 'r_bim', orBim: true }, effect: () => ({ cost: S(8) }),
        feedback: 'Clash sudah terdeteksi di model sehingga detail alternatif siap dipakai.', materi: 'bim' },
      { label: 'Ajukan RFI dan ubah detail tulangan', effect: () => ({ cost: S(80), mods: [{ acts: sup, factor: 0.7, weeks: 2 }] }),
        feedback: 'Prosedur benar lewat RFI, tetapi revisi di banyak segmen memakan waktu.', materi: 'bim' },
      { label: 'Potong tulangan agar tendon bisa lewat', effect: () => ({ quality: -25, owner: -10 }),
        feedback: 'Memotong tulangan tanpa perhitungan melemahkan diafragma di banyak titik.', materi: 'mutu' },
    ],
  });

  E.push({
    id: id('aspal'), title: 'Suhu hotmix tiba di bawah spesifikasi', from: 'Quality control', to: ['pelaksana', 'gudang'],
    when: (s) => active(s, R.pave),
    text: () => 'Truk hotmix dari AMP tertahan macet 2 jam. Suhu campuran saat tiba 115°C, di bawah syarat minimal 125°C untuk penghamparan.',
    options: [
      { label: 'Pakai AMP cadangan dekat lokasi', requires: { risk: 'r_aspal' }, effect: () => ({ cost: S(20) }),
        feedback: 'Kontrak AMP cadangan dari risk register menjaga suhu hotmix tetap memenuhi.', materi: 'risiko' },
      { label: 'Tolak muatan dan pesan ulang', effect: () => ({ cost: S(60), mods: [{ acts: [R.pave], factor: 0.7, weeks: 1 }] }),
        feedback: 'Mutu terjaga, tetapi biaya material dan waktu hilang.', materi: 'mutu' },
      { label: 'Hampar saja, padatkan lebih banyak', effect: () => ({ quality: -14, owner: -6 }),
        feedback: 'Kepadatan lapisan tidak tercapai dan retak dini akan muncul dalam masa pemeliharaan.', materi: 'mutu' },
    ],
  });

  E.push({
    id: id('ujibeban'), title: 'Lendutan uji beban melebihi prediksi', from: 'Tim uji beban', to: ['pm', 'pelaksana'],
    when: (s) => active(s, R.test) && !s.flags.uji_beban,
    text: (s) => `Saat uji beban statis dengan truk berisi pasir, lendutan di tengah bentang ${s.quality < 70 ? '20' : '8'} persen di atas prediksi. Tim laik fungsi meminta penjelasan sebelum menerbitkan rekomendasi.${s.flags.geometri_salah ? ' Catatan geometri closure ikut diperiksa.' : ''}`,
    options: [
      { label: 'Kalibrasi model dengan data uji dan uji ulang', effect: () => ({ cost: S(45), owner: 6, quality: 5, flags: { uji_beban: true } }),
        feedback: 'Model dikalibrasi dan uji ulang memenuhi. Rekomendasi laik fungsi terbit tepat waktu.', materi: 'mutu' },
      { label: 'Perbaiki bearing dan uji ulang minggu depan', effect: () => ({ flags: { uji_beban: true }, mods: [{ acts: [R.test], factor: 0.5, weeks: 2 }] }),
        feedback: 'Tanpa biaya besar, tetapi serah terima mundur.', materi: 'jadwal' },
      { label: 'Minta owner terima dulu, uji menyusul', effect: () => ({ owner: -18, flags: { uji_beban: true } }),
        feedback: 'Jembatan tanpa rekomendasi laik fungsi tidak boleh dibuka untuk umum. Owner merasa dipaksa.', materi: 'kontrak' },
    ],
  });

  E.push(...commonEvents(key, {
    S, at, id, L, main: struct, mainLast: sup[sup.length - 1], finishIds: [sup[sup.length - 1], R.deck], contract: c.contract,
    rainTitle: 'Hujan deras 5 hari saat jadwal cor',
    rainText: 'Prakiraan cuaca menunjukkan hujan deras selama 5 hari. Pengecoran pier dan pelat lantai sudah terkunci dengan pemasok beton siap pakai.',
    rainBadFeedback: 'Jadwal aman, tetapi air hujan menaikkan faktor air semen dan mutu beton berisiko tidak tercapai.',
    qualityTitle: 'Uji silinder beton di bawah mutu rencana', qualityText: 'Uji tekan umur 28 hari untuk beton yang dicor saat hujan hanya mencapai 80 persen mutu rencana.',
    qualityFix: 'Core drill dan perkuatan FRP',
    changeTitle: water ? 'Owner minta jalur pejalan kaki dan sepeda' : 'Owner minta tambahan ramp ke jalan lokal',
    changeText: water ? 'Owner meminta trotoar dan jalur sepeda di kedua sisi jembatan.' : 'Owner meminta satu ramp tambahan untuk akses ke jalan lokal.',
    accidentTitle: 'Pekerja terjatuh dari tepi lantai jembatan', accidentText: 'Seorang pekerja terjatuh dari tepi lantai jembatan yang belum dipasang pengaman setelah beberapa minggu lembur.',
  }));

  return E;
}

/* =====================================================================
   Jalur Bendungan & Tanggul Air
   ===================================================================== */

function damEvents(key, t) {
  const c = t.dam;
  const R = c.role;
  const k = c.k;
  const hard = 1 + 0.16 * Math.max(0, c.level - 2); // level makin tinggi, dampak biaya kejadian makin berat
  const S = (v) => Math.max(1, Math.round(v * k * hard));
  const fin = c.schedule.finish;
  const at = (f) => Math.max(1, Math.round(fin * f));
  const id = (n) => `${key}_${n}`;
  const L = c.level;
  const ty = c.type;
  const body = R.body;
  const fill = ty === 'weir' ? ['W4'] : body;
  const E = [];

  E.push({
    id: id('banjir'), title: 'Banjir besar melimpasi cofferdam', from: 'Pelaksana pengelak', to: ['pelaksana', 'pm'],
    when: (s) => anyActive(s, [R.divert, R.found]) || (active(s, body[0]) && prog(s, body[0]) < 0.5),
    text: () => `Hujan ekstrem di hulu membuat debit sungai naik tiga kali lipat. Air ${ty === 'weir' ? 'melimpasi cofferdam tahap 2' : 'melimpasi cofferdam karena terowongan pengelak belum mampu mengalirkan banjir'} dan area galian pondasi terendam.`,
    options: [
      { label: 'Cofferdam sudah dirancang dengan jagaan banjir', requires: { risk: 'r_banjir' }, effect: () => ({ cost: S(40), mods: [{ acts: [R.found], factor: 0.85, weeks: 1 }] }),
        feedback: 'Tinggi jagaan dan peringatan dini dari risk register membuat banjir lewat tanpa merusak galian.', materi: 'risiko' },
      { label: 'Pompa, bersihkan lumpur, dan perbaiki cofferdam', effect: () => ({ cost: S(170), mods: [{ acts: [R.found, body[0]], factor: 0.6, weeks: 2 }] }),
        feedback: 'Pekerjaan pulih dengan biaya mendadak dan pondasi tertunda dua minggu.', materi: 'jadwal' },
      { label: 'Lanjut kerja setelah air surut tanpa pembersihan penuh', effect: () => ({ quality: -18, chain: { id: id('rembesan'), in: Math.round(fin * 0.4) } }),
        feedback: 'Lumpur tertinggal di permukaan pondasi dan menjadi jalur rembesan saat waduk diisi.', materi: 'mutu' },
    ],
  });

  E.push({
    id: id('geologi'), title: 'Zona sesar dan batuan lapuk di pondasi', from: 'Ahli geologi', to: ['pm', 'pelaksana'],
    when: (s) => active(s, R.found) && prog(s, R.found) > 0.2,
    text: () => 'Pemetaan galian menemukan zona sesar selebar 6 m berisi batuan lapuk di dasar sungai, tidak terdeteksi oleh bor inti. Daya dukung dan kekedapan pondasi di zona itu meragukan.',
    options: [
      { label: 'Pakai bor inti tambahan, desain perbaikan cepat', requires: { risk: 'r_tanah' }, effect: () => ({ cost: S(50), mods: [{ acts: [R.found], factor: 0.9, weeks: 1 }] }),
        feedback: 'Data tambahan yang direncanakan membuat perbaikan (dental concrete dan grouting rapat) cepat disetujui.', materi: 'risiko' },
      { label: 'Gali lebih dalam dan ganti dengan beton', effect: () => ({ cost: S(200), mods: [{ acts: [R.found], factor: 0.7, weeks: 2 }] }),
        feedback: 'Aman secara teknis tetapi mahal karena dikerjakan tanpa data.', materi: 'mutu' },
      { label: 'Grouting biasa dan lanjutkan', effect: () => ({ quality: -12, flags: { sesar: true }, chain: { id: id('rembesan'), in: Math.round(fin * 0.5) } }),
        feedback: 'Tidak ada biaya tambahan sekarang, tetapi zona sesar tetap menjadi jalur rembesan.', materi: 'risiko' },
    ],
  });

  E.push({
    id: id('grouting'), title: 'Serapan grout jauh di atas rencana', from: 'Pelaksana grouting', to: ['pm', 'gudang'],
    when: (s) => active(s, R.found) && prog(s, R.found) > 0.45,
    text: (s) => `Beberapa lubang grouting menyerap semen tiga kali dari perkiraan karena rekahan batuan saling terhubung. ${cover(s, 'beton') >= 1 ? 'Stok semen di lokasi masih cukup untuk seminggu.' : 'Stok semen hampir habis.'}`,
    options: [
      { label: 'Pakai stok semen dan ubah ke grout bertahap', requires: { test: (s) => cover(s, 'beton') >= 1, reason: 'Butuh stok pengaman semen' }, effect: () => ({ cost: S(40) }),
        feedback: 'Stok pengaman memberi waktu untuk mengganti metode ke grouting bertahap dengan campuran lebih kental.', materi: 'material' },
      { label: 'Beli semen mendadak dan lanjutkan', effect: () => ({ cost: S(120), mods: [{ acts: [R.found], factor: 0.8, weeks: 1 }] }),
        feedback: 'Grouting tuntas, tetapi pembelian mendadak mahal dan sempat menunggu.', materi: 'material' },
      { label: 'Hentikan grouting di batas volume kontrak', effect: () => ({ quality: -14, chain: { id: id('rembesan'), in: Math.round(fin * 0.4) } }),
        feedback: 'Tirai grout tidak menutup rekahan sepenuhnya. Rembesan akan muncul saat pengisian.', materi: 'mutu' },
    ],
  });

  if (ty !== 'weir') {
    E.push({
      id: id('terowongan'), title: 'Terowongan pengelak menembus batuan lunak', from: 'Pelaksana terowongan', to: ['pelaksana', 'pm'],
      when: (s) => active(s, R.divert) && prog(s, R.divert) > 0.25,
      text: () => 'Muka terowongan pengelak masuk ke zona batuan lunak dan berair. Atap terowongan mulai runtuh kecil (overbreak) setelah peledakan.',
      options: [
        { label: 'Ganti ke penyangga baja dan shotcrete rapat', effect: () => ({ cost: S(90), mods: [{ acts: [R.divert], factor: 0.75, weeks: 2 }] }),
          feedback: 'Langkah standar NATM untuk batuan lunak. Lebih lambat tetapi aman.', materi: 'k3' },
        { label: 'Pakai data bor tambahan, ubah pola peledakan', requires: { risk: 'r_tanah' }, effect: () => ({ cost: S(40), mods: [{ acts: [R.divert], factor: 0.9, weeks: 1 }] }),
          feedback: 'Data bor tambahan membuat zona lunak sudah diprediksi dan metode langsung disesuaikan.', materi: 'risiko' },
        { label: 'Teruskan peledakan dengan pola lama', effect: () => ({ incidents: 1, morale: -12, quality: -8 }),
          feedback: 'Atap terowongan runtuh dan seorang pekerja tertimpa batu. Batuan lunak tidak boleh diperlakukan seperti batuan keras.', materi: 'k3' },
      ],
    });
  }

  if (ty === 'earth' || ty === 'rockfill') {
    E.push({
      id: id('kepadatan'), title: 'Uji kepadatan timbunan inti gagal', from: 'Laboratorium tanah', to: ['pelaksana', 'pm'],
      when: (s) => anyActive(s, fill) && prog(s, fill[0]) > 0.25,
      text: () => 'Uji sand cone di tiga lapis terakhir menunjukkan kepadatan 92 persen, di bawah syarat 95 persen. Kadar air tanah dari borrow area terlalu tinggi setelah hujan.',
      options: [
        { label: 'Bongkar lapis gagal, keringkan, dan padatkan ulang', effect: () => ({ cost: S(80), quality: 4, mods: [{ acts: fill, factor: 0.8, weeks: 1 }] }),
          feedback: 'Prosedur yang benar. Lapis lemah di tubuh bendungan tidak boleh ditimbun.', materi: 'mutu' },
        { label: 'Ambil dari borrow area cadangan yang lebih kering', requires: { risk: 'r_material' }, effect: () => ({ cost: S(35) }),
          feedback: 'Borrow area cadangan yang sudah diuji membuat penimbunan tetap berjalan dengan mutu terjaga.', materi: 'risiko' },
        { label: 'Lanjut timbun, tambah lintasan pemadat', effect: () => ({ quality: -20, chain: { id: id('rembesan'), in: Math.round(fin * 0.35) } }),
          feedback: 'Tanah basah tidak bisa mencapai kepadatan dengan lintasan tambahan. Lapis lemah tertimbun di inti.', materi: 'mutu' },
      ],
    });
  }

  if (ty === 'rockfill' || ty === 'cfrd') {
    E.push({
      id: id('quarry'), title: 'Batu dari quarry lapuk dan banyak butiran halus', from: 'Quality control', to: ['gudang', 'pelaksana', 'pm'],
      when: (s) => anyActive(s, [R.extra, ...body]) && prog(s, body[0]) < 0.8,
      text: (s) => `Lapisan quarry yang sedang digali ternyata lapuk. Batu yang dihasilkan banyak butiran halus dan tidak memenuhi gradasi zona batu. ${cover(s, 'tubuh') >= 1 ? 'Stockpile batu yang memenuhi syarat cukup untuk 1 sampai 2 minggu.' : 'Tidak ada stockpile batu yang memenuhi syarat.'}`,
      options: [
        { label: 'Pakai quarry cadangan yang sudah diuji', requires: { risk: 'r_material' }, effect: () => ({ cost: S(45) }),
          feedback: 'Quarry cadangan dari risk register membuat pasokan batu tetap memenuhi gradasi.', materi: 'risiko' },
        { label: 'Pakai stockpile sambil membuka muka quarry baru', requires: { test: (s) => cover(s, 'tubuh') >= 1, reason: 'Butuh stok pengaman material timbunan' }, effect: (s) => ({ cost: S(60), mods: cover(s, 'tubuh') >= 2 ? [] : [{ acts: body, factor: 0.8, weeks: 1 }] }),
          feedback: 'Stockpile menahan penimbunan tetap berjalan selama muka quarry baru dibuka.', materi: 'material' },
        { label: 'Hentikan penimbunan, buka quarry baru', effect: () => ({ cost: S(90), stockout: 2, mods: [{ acts: body, factor: 0.3, weeks: 2 }], chain: { id: id('mandor'), in: 1 } }),
          feedback: 'Puluhan dump truck dan pemadat menganggur di jalur kritis.', materi: 'material' },
        { label: 'Pakai batu lapuk di zona luar', effect: () => ({ quality: -16, owner: -8 }),
          feedback: 'Batu lapuk menurunkan kuat geser dan drainase zona batu. Konsultan mencatat temuan berat.', materi: 'mutu' },
      ],
    });
  }

  if (ty === 'cfrd') {
    E.push({
      id: id('pelatmuka'), title: 'Retak memanjang di pelat muka beton', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'],
      when: (s) => active(s, 'W6') && prog(s, 'W6') > 0.2,
      text: () => 'Beberapa panel pelat muka yang baru dicor menunjukkan retak memanjang. Penurunan timbunan batu di bawahnya belum stabil dan curing kurang basah di siang hari.',
      options: [
        { label: 'Curing basah penuh dan tunda panel sampai penurunan stabil', requires: { risk: 'r_suhu' }, effect: () => ({ cost: S(40), mods: [{ acts: ['W6'], factor: 0.85, weeks: 1 }] }),
          feedback: 'Rencana pengendalian retak dari risk register dijalankan dan panel berikutnya bebas retak.', materi: 'mutu' },
        { label: 'Injeksi epoxy dan pasang lapisan kedap di atas retak', effect: () => ({ cost: S(110), quality: 2, mods: [{ acts: ['W6'], factor: 0.7, weeks: 1 }] }),
          feedback: 'Retak tertutup dengan biaya cukup besar.', materi: 'mutu' },
        { label: 'Abaikan retak rambut', effect: () => ({ quality: -18, chain: { id: id('rembesan'), in: 3 } }),
          feedback: 'Retak di pelat muka menjadi jalur bocor utama saat waduk mulai terisi.', materi: 'mutu' },
      ],
    });
  }

  if (ty === 'rcc') {
    E.push({
      id: id('suhu'), title: 'Suhu beton RCC 32°C, melebihi batas', from: 'Quality control', to: ['pelaksana', 'pm', 'gudang'],
      when: (s) => anyActive(s, body) && prog(s, body[0]) > 0.15,
      text: () => 'Di musim kemarau, suhu beton RCC saat dihampar mencapai 32°C, di atas batas 25°C. Retak termal bisa muncul di dalam tubuh bendungan.',
      options: [
        { label: 'Jalankan cooling plant, es serpih, dan cor malam', requires: { risk: 'r_suhu' }, effect: () => ({ cost: S(60), fatigue: 1 }),
          feedback: 'Rencana pengendalian suhu dari risk register menjaga suhu beton di bawah batas.', materi: 'mutu' },
        { label: 'Sewa chiller darurat dan batasi produksi siang', effect: () => ({ cost: S(150), mods: [{ acts: body, factor: 0.75, weeks: 2 }] }),
          feedback: 'Suhu terkendali, tetapi biaya mendadak besar dan produksi turun.', materi: 'jadwal' },
        { label: 'Tetap cor di siang hari', effect: () => ({ quality: -22, chain: { id: id('rembesan'), in: Math.round(fin * 0.3) } }),
          feedback: 'Retak termal terbentuk di dalam tubuh RCC dan akan menjadi jalur rembesan.', materi: 'mutu' },
      ],
    });
    E.push({
      id: id('turbin'), title: 'Getaran turbin unit 1 melebihi batas saat uji', from: 'Tim commissioning PLTA', to: ['pm', 'pelaksana'],
      when: (s) => active(s, R.close) && !s.flags.turbin,
      text: () => 'Saat uji putar tanpa beban, getaran bantalan turbin unit 1 dua kali batas pabrikan. PLN menunda penerimaan unit pembangkit.',
      options: [
        { label: 'Panggil ahli pabrikan, balancing dan alignment ulang', effect: () => ({ cost: S(70), owner: 5, flags: { turbin: true } }),
          feedback: 'Penyebab ditemukan (alignment poros) dan unit lolos uji. Commissioning tepat waktu.', materi: 'mutu' },
        { label: 'Lanjut uji unit 2 dulu, unit 1 menyusul', effect: () => ({ flags: { turbin: true }, mods: [{ acts: [R.close], factor: 0.6, weeks: 2 }] }),
          feedback: 'Tanpa biaya tambahan, tetapi serah terima PLTA mundur.', materi: 'jadwal' },
        { label: 'Operasikan dengan pembatasan beban', effect: () => ({ owner: -18, quality: -8, flags: { turbin: true } }),
          feedback: 'PLN menilai unit belum laik operasi. Kepuasan owner turun tajam.', materi: 'kontrak' },
      ],
    });
  }

  if (ty === 'weir') {
    E.push({
      id: id('saluran'), title: 'Trase saluran induk melewati sawah warga yang belum dibebaskan', from: 'Tim pengadaan tanah', to: ['pm'],
      when: (s) => active(s, R.extra) && prog(s, R.extra) > 0.2,
      text: () => 'Sekitar 1,2 km trase saluran induk melewati sawah yang belum selesai dibebaskan. Warga menutup akses alat ke lokasi.',
      options: [
        { label: 'Tim sosial bersama Pemda dan pendampingan warga', requires: { risk: 'r_sosial' }, effect: () => ({ cost: S(30), mods: [{ acts: [R.extra], factor: 0.85, weeks: 2 }] }),
          feedback: 'Tim sosial yang direncanakan bergerak cepat. Warga sepakat dan pekerjaan dilanjutkan bertahap.', materi: 'risiko' },
        { label: 'Kerjakan ruas lain dulu sambil negosiasi', effect: () => ({ cost: S(50), mods: [{ acts: [R.extra], factor: 0.7, weeks: 3 }] }),
          feedback: 'Pekerjaan tetap jalan di ruas lain, tetapi mobilisasi bolak-balik mahal.', materi: 'jadwal' },
        { label: 'Minta aparat membuka akses', effect: () => ({ owner: -15, morale: -8, mods: [{ acts: [R.extra], factor: 0.5, weeks: 2 }] }),
          feedback: 'Konflik memanas, media meliput, dan owner menegur kontraktor.', materi: 'kontrak' },
      ],
    });
  } else {
    E.push({
      id: id('sosial'), title: 'Warga di area genangan menolak relokasi', from: 'Pemda dan tim sosial', to: ['pm'],
      week: [at(0.4), at(0.7)], when: () => true,
      text: () => 'Sebagian warga di area genangan waduk belum menerima nilai ganti rugi dan menolak pindah. Pengisian awal tidak boleh dimulai sebelum area genangan kosong.',
      options: [
        { label: 'Tim sosial bersama Pemda dan pendampingan warga', requires: { risk: 'r_sosial' }, effect: () => ({ cost: S(30), owner: 4 }),
          feedback: 'Pendampingan yang direncanakan sejak awal membuat warga sepakat sebelum jadwal pengisian.', materi: 'risiko' },
        { label: 'Bantu fasilitasi dengan dana sosial kontraktor', effect: () => ({ cost: S(90), owner: 6 }),
          feedback: 'Masalah selesai, tetapi biaya ditanggung kontraktor.', materi: 'kontrak' },
        { label: 'Serahkan sepenuhnya ke owner', effect: () => ({ owner: -10, mods: [{ acts: [R.close], factor: 0.6, weeks: 2 }] }),
          feedback: 'Secara kontrak benar, tetapi pengisian awal tertunda dan owner menilai kontraktor tidak membantu.', materi: 'kontrak' },
      ],
    });
  }

  E.push({
    id: id('pintu'), title: ty === 'rcc' ? 'Pipa pesat dan katup utama telat dari pabrik' : 'Daun pintu dan hoist telat dari pabrik', from: 'Pemasok hidromekanikal', to: ['gudang', 'pm'],
    week: [at(0.4), at(0.75)], when: (s) => anyActive(s, ty === 'weir' ? ['W5', R.intake] : [R.intake, R.spill]),
    text: (s) => `Pabrik hidromekanikal terlambat 3 minggu karena antrean pengujian. ${cover(s, 'mekanikal') >= 2 ? 'Jadwal pengiriman bertahap sudah memberi cadangan waktu 2 minggu.' : cover(s, 'mekanikal') === 1 ? 'Cadangan waktu hanya 1 minggu.' : 'Tidak ada cadangan waktu.'}`,
    options: [
      { label: 'Inspeksi pabrik dan pengiriman bertahap', requires: { risk: 'r_mekanikal' }, effect: () => ({ cost: S(25) }),
        feedback: 'Inspeksi pabrik dari risk register mempercepat antrean uji dan komponen pertama tiba tepat waktu.', materi: 'risiko' },
      { label: 'Pasang bagian yang sudah tiba, atur ulang urutan', requires: { test: (s) => cover(s, 'mekanikal') >= 1, reason: 'Butuh stok pengaman hidromekanikal' },
        effect: (s) => { const sh = Math.max(0, 3 - cover(s, 'mekanikal') - 1); return { stockout: sh, mods: sh ? [{ acts: [R.intake], factor: 0.6, weeks: sh }] : [] }; },
        feedback: 'Cadangan waktu menahan pemasangan tetap berjalan sebagian.', materi: 'material' },
      { label: 'Tunggu pengiriman', effect: () => ({ stockout: 3, mods: [{ acts: [R.intake, ...(ty === 'weir' ? ['W5'] : [])], factor: 0.3, weeks: 3 }] }),
        feedback: 'Pemasangan hidromekanikal hampir berhenti tiga minggu dan bisa menahan pengisian awal.', materi: 'material' },
    ],
  });

  E.push({
    id: id('clash'), title: ty === 'rcc' ? 'Pipa pendingin RCC menabrak galeri inspeksi' : 'Pipa piezometer menabrak tulangan dan galeri', from: 'Engineering', to: ['pm', 'pelaksana'],
    when: (s) => anyActive(s, [...body, R.spill]) && prog(s, body[0]) > 0.1,
    text: () => 'Saat pemasangan, jalur pipa instrumentasi dan pendingin bertabrakan dengan galeri dan tulangan. Gambar sipil dan gambar instrumentasi tidak dikoordinasikan.',
    options: [
      { label: 'Selesaikan dari model BIM terkoordinasi', requires: { risk: 'r_bim', orBim: true }, effect: () => ({ cost: S(8) }),
        feedback: 'Clash sudah terdeteksi di model sehingga jalur alternatif siap dipakai.', materi: 'bim' },
      { label: 'Ajukan RFI dan ubah jalur pipa', effect: () => ({ cost: S(70), mods: [{ acts: body, factor: 0.75, weeks: 1 }] }),
        feedback: 'Prosedur benar lewat RFI, tetapi penimbunan atau pengecoran tertahan.', materi: 'bim' },
      { label: 'Putus pipa instrumen dan lanjutkan', effect: () => ({ quality: -22, owner: -10 }),
        feedback: 'Bendungan kehilangan sebagian instrumen pemantau. Komisi Keamanan Bendungan pasti mempertanyakannya.', materi: 'mutu' },
    ],
  });

  E.push({
    id: id('rembesan'), title: 'Rembesan keruh di kaki hilir saat pengisian awal', from: 'Komisi Keamanan Bendungan', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Saat muka air waduk naik, piezometer menunjukkan tekanan tinggi dan air keruh muncul di kaki hilir. Komisi Keamanan Bendungan menghentikan pengisian.',
    options: [
      { label: 'Turunkan muka air, grouting tambahan dan sumur relief', effect: () => ({ cost: S(280), quality: 6, mods: [{ acts: 'all', factor: 0.8, weeks: 2 }] }),
        feedback: 'Rembesan terkendali. Jauh lebih mahal daripada menangani penyebabnya saat konstruksi.', materi: 'mutu' },
      { label: 'Pasang filter di kaki hilir dan lanjutkan pengisian pelan', effect: () => ({ cost: S(60), quality: -20, owner: -20 }),
        feedback: 'Gejala ditutup tanpa menangani penyebab. Air keruh berarti material tubuh ikut terbawa (piping), dan itu bahaya.', materi: 'k3' },
    ],
  });

  E.push(...commonEvents(key, {
    S, at, id, L, main: [R.found, ...body, R.spill], mainLast: body[body.length - 1], finishIds: [body[body.length - 1], R.spill], contract: c.contract,
    rainTitle: ty === 'rcc' || ty === 'weir' ? 'Hujan deras 5 hari saat jadwal cor' : 'Hujan deras 5 hari saat jadwal penimbunan',
    rainText: ty === 'rcc' || ty === 'weir'
      ? 'Prakiraan cuaca menunjukkan hujan deras selama 5 hari. Pengecoran tubuh dan pelimpah sudah terjadwal dengan batching plant.'
      : 'Prakiraan cuaca menunjukkan hujan deras selama 5 hari. Tanah timbunan akan terlalu basah untuk dipadatkan dan pengecoran pelimpah sudah terjadwal.',
    rainBadFeedback: ty === 'rcc' || ty === 'weir' ? 'Jadwal aman, tetapi air hujan merusak permukaan lapis dan mutu sambungan.' : 'Jadwal aman, tetapi timbunan basah tidak mencapai kepadatan dan beton pelimpah berisiko di bawah mutu.',
    qualityTitle: ty === 'rcc' || ty === 'weir' ? 'Uji core beton di bawah mutu rencana' : 'Uji kepadatan lapis yang dikerjakan saat hujan gagal',
    qualityText: ty === 'rcc' || ty === 'weir' ? 'Core drill pada lapis yang dicor saat hujan menunjukkan kuat tekan dan ikatan antar lapis di bawah syarat.' : 'Uji sand cone pada lapis yang ditimbun saat hujan hanya mencapai 90 persen kepadatan.',
    qualityFix: ty === 'rcc' || ty === 'weir' ? 'Bongkar permukaan lapis dan cor ulang dengan mortar ikat' : 'Bongkar lapis lemah dan timbun ulang',
    changeTitle: ty === 'rcc' ? 'Owner minta tambahan unit pembangkit ketiga' : ty === 'weir' ? 'Owner minta tambahan bangunan sadap' : 'Owner minta tambahan pintu irigasi dan jalan inspeksi',
    changeText: ty === 'rcc' ? 'Owner dan PLN meminta disiapkan bay untuk unit pembangkit ketiga.' : 'Owner meminta tambahan bangunan untuk melayani daerah irigasi baru.',
    accidentTitle: 'Dump truck terguling di jalan hauling', accidentText: 'Sebuah dump truck terguling di tikungan jalan hauling setelah operator bekerja lembur beberapa minggu.',
  }));

  return E;
}

export const BRIDGE_EVENTS = Object.fromEntries(Object.entries(BRIDGES).map(([key, t]) => [key, bridgeEvents(key, t)]));
export const DAM_EVENTS = Object.fromEntries(Object.entries(DAMS).map(([key, t]) => [key, damEvents(key, t)]));
