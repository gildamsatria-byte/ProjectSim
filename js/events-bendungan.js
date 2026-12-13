// Kejadian skenario "Bendungan Irigasi". Struktur sama dengan kejadian gedung (lihat events.js).

const hasRisk = (s, id) => s.plan.risks.includes(id);
const active = (s, id) => { const a = s.acts.find((x) => x.id === id); return a && a.started && a.progress < 1; };
const cover = (s, mat) => ({ rendah: 0, sedang: 1, tinggi: 2 })[s.plan.buffers[mat]];
const bim = (s) => !!s.plan.bim && s.plan.bim !== 'tanpa';

export const BENDUNGAN_EVENTS = [
  {
    id: 'b_banjir', title: 'Debit sungai naik, air hampir melimpasi cofferdam', from: 'Pos pengamat hidrologi', to: ['pm', 'pelaksana'],
    week: [2, 6], when: (s) => active(s, 'D1') || active(s, 'D2'),
    text: () => 'Hujan di hulu menaikkan debit sungai tiga kali lipat. Muka air tinggal 40 cm di bawah puncak cofferdam, sementara terowongan pengelak belum selesai.',
    options: [
      { label: 'Jalankan rencana tanggap banjir yang disiapkan', requires: { risk: 'r_banjir' },
        effect: () => ({ cost: 25, mods: [{ acts: ['D2'], factor: 0.9, weeks: 1 }] }),
        feedback: 'Cofferdam dirancang dengan tinggi jagaan cukup dan tim siaga sudah dilatih. Banjir lewat tanpa kerusakan.', materi: 'risiko' },
      { label: 'Tinggikan cofferdam darurat dengan karung pasir', effect: () => ({ cost: 80, fatigue: 2, mods: [{ acts: ['D2'], factor: 0.75, weeks: 1 }] }),
        feedback: 'Cofferdam selamat, tetapi kerja darurat semalaman mahal dan melelahkan.', materi: 'risiko' },
      { label: 'Evakuasi alat dan biarkan air lewat', effect: () => ({ cost: 40, mods: [{ acts: ['D2'], factor: 0.4, weeks: 1 }] }),
        feedback: 'Pekerja dan alat aman. Galian terowongan terendam dan perlu dipompa sebelum dilanjutkan.', materi: 'k3' },
      { label: 'Tetap bekerja, banjir biasanya cepat surut',
        effect: () => ({ chain: { id: 'b_jebol', in: 1 } }),
        feedback: 'Tidak ada biaya sekarang, tetapi bertaruh dengan banjir di sungai adalah risiko besar.', materi: 'risiko' },
    ],
  },
  {
    id: 'b_jebol', title: 'Cofferdam jebol, lubang galian terendam', from: 'Supervisor', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Air melimpas lalu menggerus cofferdam. Portal terowongan pengelak dan lubang galian terendam lumpur. Satu excavator terjebak.',
    options: [
      { label: 'Bangun ulang cofferdam lebih tinggi dan pompa galian', effect: () => ({ cost: 380, morale: -5, mods: [{ acts: ['D2'], factor: 0.4, weeks: 2 }] }),
        feedback: 'Pemulihan yang benar, tetapi biayanya jauh di atas rencana tanggap banjir sejak awal.', materi: 'risiko' },
      { label: 'Tambal seadanya dan lanjutkan', effect: () => ({ cost: 90, quality: -15, mods: [{ acts: ['D2'], factor: 0.6, weeks: 2 }] }),
        feedback: 'Cofferdam yang lemah akan jadi masalah setiap banjir berikutnya. Konsultan mencatatnya.', materi: 'mutu' },
    ],
  },
  {
    id: 'b_petani', title: 'Petani hilir protes air irigasi berkurang', from: 'Kelompok tani hilir', to: ['pm', 'pelaksana'],
    week: [5, 10], when: () => true,
    text: () => 'Sejak sungai dialihkan, debit di saluran irigasi hilir berkurang. Petani yang sedang tanam padi mendatangi kantor proyek.',
    options: [
      { label: 'Jalankan jadwal pengaliran yang sudah disosialisasikan', requires: { risk: 'r_sosial' }, effect: () => ({ cost: 10, owner: 5 }),
        feedback: 'Jadwal pengaliran air untuk petani sudah disepakati sejak awal, jadi keluhan cepat diselesaikan.', materi: 'risiko' },
      { label: 'Pasang pompa dan pipa sementara ke saluran irigasi', effect: () => ({ cost: 70 }),
        feedback: 'Sawah tetap teraliri. Biayanya lebih besar karena dilakukan mendadak.', materi: 'kontrak' },
      { label: 'Atur bukaan pengelak bergantian siang dan malam', effect: () => ({ fatigue: 1, mods: [{ acts: ['D2', 'D3'], factor: 0.85, weeks: 2 }] }),
        feedback: 'Petani terlayani, tetapi pekerjaan di dasar sungai melambat karena air dialirkan bergantian.', materi: 'jadwal' },
      { label: 'Abaikan, itu urusan dinas pengairan', effect: () => ({ owner: -20, morale: -5, chain: { id: 'b_blokade', in: 2 } }),
        feedback: 'Owner proyek sumber daya air sangat peka pada petani. Konflik ini biasanya berbalik ke proyek.', materi: 'kontrak' },
    ],
  },
  {
    id: 'b_blokade', title: 'Petani memblokade jalan angkut material', from: 'Humas proyek', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Puluhan petani menutup jalan angkut dari borrow area. Dump truck tidak bisa keluar masuk.',
    options: [
      { label: 'Musyawarah dengan mediasi Balai dan Pemda', effect: () => ({ cost: 60, owner: -5, mods: [{ acts: 'all', factor: 0.8, weeks: 1 }] }),
        feedback: 'Konflik mereda lewat dialog, dengan biaya dan waktu yang semestinya bisa dihindari.', materi: 'kontrak' },
      { label: 'Minta aparat membuka jalan', effect: () => ({ owner: -15, morale: -5, mods: [{ acts: 'all', factor: 0.5, weeks: 1 }] }),
        feedback: 'Akses terbuka, tetapi konflik makin dalam dan nama baik owner tercoreng.', materi: 'kontrak' },
    ],
  },
  {
    id: 'b_geologi', title: 'Zona retakan dan rongga di dasar galian', from: 'Ahli geologi', to: ['pm', 'pelaksana'],
    week: [8, 12], when: (s) => active(s, 'D3'),
    text: () => 'Galian pondasi di tebing kiri membuka zona batuan retak dengan rongga pelarutan. Uji tekanan air (Lugeon) jauh di atas syarat.',
    options: [
      { label: 'Pakai volume grouting cadangan sesuai rencana', requires: { risk: 'r_geologi' },
        effect: () => ({ cost: 60, mods: [{ acts: ['D3'], factor: 0.9, weeks: 1 }] }),
        feedback: 'Penyelidikan tambahan di awal sudah memperkirakan zona ini, jadi semen dan metode grouting sudah siap.', materi: 'risiko' },
      { label: 'Ajukan RFI, tambah baris grouting dan uji ulang', effect: () => ({ cost: 180, mods: [{ acts: ['D3'], factor: 0.7, weeks: 2 }] }),
        feedback: 'Langkah teknis yang benar. Ada biaya dan waktu karena desain perbaikan dibuat saat pekerjaan berjalan.', materi: 'mutu' },
      { label: 'Grouting sesuai gambar awal saja', effect: () => ({ quality: -18, chain: { id: 'b_rembesan', in: 14 } }),
        feedback: 'Jadwal aman, tetapi jalur rembesan di bawah bendungan belum tertutup.', materi: 'mutu' },
    ],
  },
  {
    id: 'b_rembesan', title: 'Rembesan keruh di kaki hilir saat pengisian', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Saat muka waduk naik, muncul rembesan air keruh di kaki hilir tebing kiri. Air keruh menandakan butiran tanah ikut terbawa.',
    options: [
      { label: 'Turunkan muka waduk, grouting tambahan dari galeri', effect: () => ({ cost: 420, quality: 8, mods: [{ acts: ['D8'], factor: 0.4, weeks: 2 }] }),
        feedback: 'Keputusan keselamatan yang benar, tetapi jauh lebih mahal daripada grouting tambahan saat pondasi masih terbuka.', materi: 'mutu' },
      { label: 'Pasang filter terbalik dan pantau ketat', effect: () => ({ cost: 120, quality: -5, owner: -10, mods: [{ acts: ['D8'], factor: 0.7, weeks: 1 }] }),
        feedback: 'Butiran tertahan untuk sementara, tetapi akar masalah di pondasi tetap ada.', materi: 'mutu' },
      { label: 'Lanjutkan pengisian, rembesan wajar', effect: () => ({ quality: -25, owner: -25 }),
        feedback: 'Rembesan keruh adalah tanda awal erosi buluh (piping), penyebab utama kegagalan bendungan urugan.', materi: 'k3' },
    ],
  },
  {
    id: 'b_lereng', title: 'Tebing galian pelimpah longsor kecil', from: 'Kepala Lapangan', to: ['pelaksana', 'pm'],
    week: [5, 9], when: (s) => active(s, 'D5'),
    text: () => 'Setelah hujan, tebing galian saluran pelimpah setinggi 12 m longsor sebagian. Tidak ada korban, tetapi lantai kerja tertimbun.',
    options: [
      { label: 'Pangkas lereng dan pasang shotcrete serta angkur', effect: () => ({ cost: 110, mods: [{ acts: ['D5'], factor: 0.8, weeks: 1 }] }),
        feedback: 'Perkuatan lereng membuat pekerjaan pelimpah aman sampai selesai.', materi: 'k3' },
      { label: 'Bersihkan longsoran dan lanjutkan dengan pengawas lereng', requires: { risk: 'r_k3' }, effect: () => ({ cost: 30, mods: [{ acts: ['D5'], factor: 0.85, weeks: 1 }] }),
        feedback: 'Rencana K3 galian sudah mengatur pemantauan lereng dan jalur evakuasi, jadi pekerjaan cepat dilanjutkan dengan aman.', materi: 'k3' },
      { label: 'Bersihkan saja dan langsung lanjut', effect: () => ({ fatigue: 1, flags: { lereng: true }, chain: { id: 'b_longsor', in: 2 } }),
        feedback: 'Cepat, tetapi tebing yang sama masih labil.', materi: 'k3' },
    ],
  },
  {
    id: 'b_longsor', title: 'Longsor susulan mengenai pekerja', from: 'HSE Officer', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Tebing pelimpah longsor lagi. Seorang pekerja tertimbun sebatas pinggang dan dirawat di rumah sakit. Pengawas menghentikan pekerjaan.',
    options: [
      { label: 'Stop work, perkuat lereng, investigasi', effect: () => ({ cost: 180, incidents: 1, morale: -5, mods: [{ acts: ['D5'], factor: 0.3, weeks: 1 }] }),
        feedback: 'Langkah yang benar, tetapi kecelakaan ini bisa dicegah dengan perkuatan sejak longsor pertama.', materi: 'k3' },
      { label: 'Lanjutkan di sisi lain pelimpah', effect: () => ({ cost: 60, incidents: 1, morale: -12, owner: -10 }),
        feedback: 'Akar masalah tidak ditangani. Owner dan pengawas kehilangan kepercayaan pada budaya K3 proyek.', materi: 'k3' },
    ],
  },
  {
    id: 'b_hujan', title: 'Musim hujan datang lebih awal', from: 'BMKG dan Supervisor', to: ['pelaksana', 'pm', 'gudang'],
    week: [12, 16], when: (s) => s.acts.some((a) => a.started && a.progress < 1),
    text: () => 'Hujan turun hampir setiap sore. Lempung inti yang baru dihampar menjadi terlalu basah untuk dipadatkan.',
    options: [
      { label: 'Pakai terpal dan drainase timbunan yang disiapkan', requires: { risk: 'r_cuaca' }, effect: () => ({ cost: 20, mods: [{ acts: ['D4'], factor: 0.9, weeks: 1 }] }),
        feedback: 'Permukaan timbunan ditutup sebelum hujan dan air dialirkan keluar. Hanya sedikit waktu yang hilang.', materi: 'risiko' },
      { label: 'Kupas lapisan basah dan hampar ulang', effect: () => ({ cost: 90, mods: [{ acts: ['D4'], factor: 0.7, weeks: 1 }] }),
        feedback: 'Mutu inti terjaga, tetapi pekerjaan diulang dan materialnya terbuang.', materi: 'mutu' },
      { label: 'Kerjakan filter dan zona batu dulu, inti menunggu cerah', effect: () => ({ mods: [{ acts: ['D4'], factor: 0.6, weeks: 2 }] }),
        feedback: 'Tanpa biaya tambahan, tetapi pekerjaan di jalur kritis melambat.', materi: 'jadwal' },
      { label: 'Padatkan saja lempung basah', effect: () => ({ quality: -15, chain: { id: 'b_retak', in: 8 } }),
        feedback: 'Jadwal aman, tetapi lempung terlalu basah tidak mencapai kepadatan dan rawan retak saat mengering.', materi: 'mutu' },
    ],
  },
  {
    id: 'b_borrow', title: 'Lempung borrow area tidak memenuhi syarat', from: 'Laboratorium tanah', to: ['gudang', 'pelaksana', 'pm'],
    week: [13, 17], when: (s) => active(s, 'D4'),
    text: (s) => {
      const c = cover(s, 'timbunan');
      return 'Uji laboratorium menunjukkan lempung dari blok B borrow area terlalu banyak pasir untuk lapisan inti kedap air. ' +
        (c >= 2 ? 'Stok lempung yang sudah lolos uji di stockpile cukup untuk 2 minggu.' : c === 1 ? 'Stok lempung lolos uji di stockpile hanya cukup untuk 1 minggu.' : 'Tidak ada stok lempung lolos uji di stockpile.');
    },
    options: [
      { label: 'Pakai stockpile lolos uji sambil cari blok baru', requires: { test: (s) => cover(s, 'timbunan') >= 2, reason: 'Butuh stok pengaman timbunan tinggi' },
        effect: () => ({}),
        feedback: 'Stok pengaman timbunan menutup seluruh masa pencarian material baru. Penimbunan inti tetap jalan.', materi: 'material' },
      { label: 'Pindah ke borrow area cadangan yang sudah diuji', requires: { risk: 'r_borrow' },
        effect: () => ({ cost: 50 }),
        feedback: 'Borrow area cadangan sudah diuji sejak awal, jadi hanya jarak angkut yang bertambah.', materi: 'risiko' },
      { label: 'Beli lempung dari quarry luar', effect: () => ({ cost: 280 }),
        feedback: 'Penimbunan tidak berhenti, tetapi biaya material dan angkut jauh di atas rencana.', materi: 'material' },
      { label: 'Tunggu hasil uji blok lain',
        effect: (s) => { const short = Math.max(0, 2 - cover(s, 'timbunan')); return short ? { cost: 80 * short, stockout: short, mods: [{ acts: ['D4'], factor: 0, weeks: short }] } : {}; },
        feedback: 'Armada dump truck dan compactor menganggur di jalur kritis (biaya idle Rp80 jt per minggu).', materi: 'material' },
    ],
  },
  {
    id: 'b_retak', title: 'Retak memanjang di puncak timbunan', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Retak memanjang 30 m muncul di puncak timbunan setelah kemarau singkat. Lokasinya sesuai catatan pemadatan lempung basah.',
    options: [
      { label: 'Gali parit, ganti dan padatkan ulang lempung', effect: () => ({ cost: 300, quality: 8, mods: [{ acts: ['D7'], factor: 0.6, weeks: 2 }] }),
        feedback: 'Masalah ditangani dengan benar, tetapi jauh lebih mahal daripada menunggu cuaca cerah.', materi: 'mutu' },
      { label: 'Tutup retak dengan bubur lempung', effect: () => ({ cost: 20, quality: -20, owner: -15 }),
        feedback: 'Retak di inti kedap air bisa menjadi jalur rembesan. Owner menilainya cacat serius.', materi: 'mutu' },
    ],
  },
  {
    id: 'b_pintu_telat', title: 'Pintu radial gagal uji pabrik', from: 'Pabrikan hidromekanikal', to: ['gudang', 'pm', 'pelaksana'],
    week: [9, 12], when: (s) => active(s, 'D6') || active(s, 'D5'),
    text: (s) => {
      const c = cover(s, 'pintu');
      return 'Pintu radial bangunan pengambilan gagal uji kebocoran di pabrik dan harus diperbaiki. Pengiriman mundur 2 minggu. ' +
        (c >= 2 ? 'Komponen cadangan di gudang cukup untuk memasang rangka dan pintu darurat lebih dulu.' : c === 1 ? 'Komponen cadangan hanya cukup untuk 1 minggu pekerjaan.' : 'Tidak ada komponen cadangan di gudang.');
    },
    options: [
      { label: 'Pasang rangka dan pintu darurat dari stok gudang', requires: { test: (s) => cover(s, 'pintu') >= 2, reason: 'Butuh stok pengaman pintu air tinggi' },
        effect: () => ({}),
        feedback: 'Stok komponen hidromekanikal membuat pemasangan tetap jalan selama pintu utama diperbaiki.', materi: 'material' },
      { label: 'Tagih jadwal FAT ketat di kontrak pabrikan', requires: { risk: 'r_pintu' },
        effect: () => ({ cost: 30 }),
        feedback: 'Kontrak dengan jadwal FAT dan denda membuat pabrik memprioritaskan perbaikan. Pintu hanya telat beberapa hari.', materi: 'risiko' },
      { label: 'Kirim tim QC ke pabrik dan percepat dengan lembur pabrik', effect: () => ({ cost: 160 }),
        feedback: 'Pintu datang tepat waktu dengan biaya percepatan yang besar.', materi: 'material' },
      { label: 'Tunggu pintu diperbaiki',
        effect: (s) => { const short = Math.max(0, 2 - cover(s, 'pintu')); return short ? { cost: 50 * short, stockout: short, mods: [{ acts: ['D6'], factor: 0, weeks: short }] } : {}; },
        feedback: 'Regu pemasangan dan crane menganggur. Bangunan pengambilan punya sedikit float, tetapi float itu ikut habis.', materi: 'material' },
    ],
  },
  {
    id: 'b_clash', title: 'Ambang pelimpah tidak cocok dengan puncak timbunan', from: 'Surveyor', to: ['pm', 'pelaksana'],
    week: [6, 10], when: (s) => active(s, 'D5'),
    text: () => 'Pengukuran menunjukkan elevasi ambang pelimpah 15 cm lebih tinggi dari gambar tubuh bendungan. Tinggi jagaan banjir jadi kurang. Gambar pelimpah dan timbunan dibuat tim berbeda.',
    options: [
      { label: 'Sesuaikan dari model BIM terfederasi', requires: { test: bim, reason: 'Butuh model BIM pelimpah dan tubuh bendungan yang terkoordinasi' },
        effect: () => ({ cost: 10 }),
        feedback: 'Model BIM terfederasi sudah menyatukan pelimpah dan tubuh bendungan, jadi koreksi elevasi tinggal diterapkan.', materi: 'bim' },
      { label: 'Ajukan RFI dan hitung ulang tinggi jagaan', effect: () => ({ cost: 80, mods: [{ acts: ['D5'], factor: 0.7, weeks: 1 }] }),
        feedback: 'Prosedur benar, tetapi koordinasi manual antartim desain memakan waktu.', materi: 'bim' },
      { label: 'Bongkar ambang yang sudah dicor', effect: () => ({ cost: 200, mods: [{ acts: ['D5'], factor: 0.5, weeks: 1 }] }),
        feedback: 'Elevasi benar, tetapi membongkar beton adalah cara paling mahal.', materi: 'mutu' },
      { label: 'Biarkan, selisihnya kecil', effect: () => ({ quality: -15, owner: -10 }),
        feedback: 'Tinggi jagaan berkurang. Komisi Keamanan Bendungan pasti mempertanyakannya saat sertifikasi.', materi: 'mutu' },
    ],
  },
  {
    id: 'b_change_order', title: 'Balai minta tambahan pembangkit listrik mikrohidro', from: 'Owner', to: ['pm'],
    week: [14, 18], when: () => true,
    text: () => 'Balai meminta rumah pembangkit mikrohidro kecil di hilir bangunan pengambilan. Estimasi biaya tambahan Rp700 jt dan 2 minggu pekerjaan tambah.',
    options: [
      { label: 'Terima dengan addendum biaya dan waktu', requires: { role: 'pm' },
        effect: () => ({ cost: 700, contract: 790, deadline: 2, owner: -3, mods: [{ acts: ['D6', 'D8'], factor: 0.85, weeks: 3 }] }),
        feedback: 'Langkah kontrak yang benar: pekerjaan tambah dituangkan dalam addendum sebelum dikerjakan.', materi: 'kontrak' },
      { label: 'Terima tanpa addendum demi hubungan baik',
        effect: () => ({ cost: 700, owner: 15, mods: [{ acts: ['D6', 'D8'], factor: 0.85, weeks: 3 }] }),
        feedback: 'Owner senang, tetapi biaya dan tambahan waktu ditanggung kontraktor, termasuk risiko denda.', materi: 'kontrak' },
      { label: 'Eskalasi ke Project Manager', requires: { notRole: 'pm' },
        effect: () => ({ cost: 700, contract: 790, deadline: 2, owner: -3, morale: -3, mods: [{ acts: ['D6', 'D8'], factor: 0.85, weeks: 3 }] }),
        feedback: 'Keputusan kontrak memang wewenang PM. PM menyetujui dengan addendum.', materi: 'kontrak' },
      { label: 'Tolak permintaan owner', effect: () => ({ owner: -20 }),
        feedback: 'Lingkup terlindungi, tetapi owner kecewa. Change order sebaiknya dinegosiasikan.', materi: 'kontrak' },
    ],
  },
  {
    id: 'b_kecelakaan', title: 'Dump truck terguling di jalan angkut', from: 'HSE Officer', to: ['pelaksana', 'pm'],
    when: (s) => s.fatigue >= (hasRisk(s, 'r_k3') ? 5 : 3) && !s.flags.kecelakaan,
    text: () => 'Setelah beberapa minggu lembur, sopir dump truck mengantuk dan truknya terguling di tikungan jalan angkut. Sopir dirawat di rumah sakit.',
    options: [
      { label: 'Stop work, investigasi, atur ulang shift', effect: () => ({ cost: 50, incidents: 1, fatigue: -4, morale: 5, flags: { kecelakaan: true }, mods: [{ acts: 'all', factor: 0.5, weeks: 1 }] }),
        feedback: 'Langkah K3 yang benar. Progres hilang setengah minggu, tetapi akar masalah (kelelahan) ditangani.', materi: 'k3' },
      { label: 'Lanjutkan dengan safety briefing', effect: () => ({ cost: 50, incidents: 1, morale: -10, flags: { kecelakaan: true } }),
        feedback: 'Jadwal aman, tetapi akar masalah tidak ditangani dan risiko kecelakaan tetap tinggi.', materi: 'k3' },
    ],
  },
  {
    id: 'b_termin', title: 'Pembayaran termin 3 terlambat', from: 'Bagian keuangan', to: ['pm'],
    week: [17, 20], when: () => true,
    text: () => 'Pencairan termin 3 sebesar Rp6,9 miliar tertunda karena revisi DIPA. Kas proyek hanya cukup 2 minggu.',
    options: [
      { label: 'Cairkan fasilitas kredit modal kerja', requires: { risk: 'r_kas' }, effect: () => ({ cost: 45 }),
        feedback: 'Fasilitas kredit yang disiapkan sejak awal menutup kekurangan kas dengan bunga kecil.', materi: 'kas' },
      { label: 'Pinjaman jangka pendek mendadak', effect: () => ({ cost: 170 }),
        feedback: 'Proyek tetap jalan, tetapi bunga pinjaman mendadak tinggi.', materi: 'kas' },
      { label: 'Perlambat pekerjaan sampai termin cair', effect: () => ({ mods: [{ acts: 'all', factor: 0.6, weeks: 2 }], morale: -5 }),
        feedback: 'Kas aman, tetapi progres turun dan risiko denda naik.', materi: 'kas' },
    ],
  },
  {
    id: 'b_piezometer', title: 'Kabel piezometer putus tertimbun', from: 'Tim instrumentasi', to: ['pelaksana', 'pm'],
    when: (s) => active(s, 'D7') && !s.flags.piezo,
    text: () => 'Dua dari enam piezometer di inti tidak terbaca. Kabelnya putus tergilas compactor saat penimbunan lapisan terakhir.',
    options: [
      { label: 'Bor dan pasang piezometer pengganti', effect: () => ({ cost: 90, flags: { piezo: true }, mods: [{ acts: ['D7'], factor: 0.8, weeks: 1 }] }),
        feedback: 'Data tekanan air pori tetap lengkap untuk pengisian awal. Ada biaya pemboran.', materi: 'mutu' },
      { label: 'Ganti dengan pembacaan dari sumur pantau di hilir', effect: () => ({ cost: 25, quality: -5, flags: { piezo: true } }),
        feedback: 'Murah, tetapi data dari dalam inti hilang. Konsultan mencatat kekurangan instrumentasi.', materi: 'mutu' },
      { label: 'Lanjut dengan empat piezometer yang tersisa', effect: () => ({ quality: -10, owner: -5, flags: { piezo: true } }),
        feedback: 'Komisi Keamanan Bendungan mewajibkan instrumentasi lengkap sebelum pengisian. Ini akan dipertanyakan.', materi: 'mutu' },
    ],
  },
  {
    id: 'b_sertifikasi', title: 'Komisi Keamanan Bendungan minta data tambahan', from: 'Komisi Keamanan Bendungan', to: ['pm', 'pelaksana'],
    when: (s) => active(s, 'D9') && !s.flags.sertifikasi,
    text: (s) => 'Saat inspeksi sertifikasi, komisi meminta data pembacaan instrumentasi selama pengisian awal dan bukti uji fungsi pintu darurat.' + (s.quality < 70 ? ' Komisi juga menyoroti catatan mutu selama konstruksi.' : ''),
    options: [
      { label: 'Serahkan laporan lengkap dan uji ulang pintu', effect: (s) => ({ cost: 40, flags: { sertifikasi: true }, mods: [{ acts: ['D9'], factor: s.quality < 70 ? 0.4 : 0.75, weeks: 1 }] }),
        feedback: 'Langkah yang benar. Bila mutu dan dokumentasi baik sejak awal, sertifikasi biasanya lancar.', materi: 'mutu' },
      { label: 'Sewa konsultan independen untuk kajian keamanan', effect: () => ({ cost: 260, quality: 8, owner: 5, flags: { sertifikasi: true }, mods: [{ acts: ['D9'], factor: 0.6, weeks: 1 }] }),
        feedback: 'Komisi puas, tetapi biayanya besar dan mungkin berlebihan.', materi: 'mutu' },
      { label: 'Minta sertifikasi bersyarat, data menyusul', effect: () => ({ owner: -20, quality: -10, flags: { sertifikasi: true } }),
        feedback: 'Owner tidak bisa mengoperasikan waduk penuh sampai syarat dipenuhi. Kepercayaannya turun.', materi: 'kontrak' },
    ],
  },
];
