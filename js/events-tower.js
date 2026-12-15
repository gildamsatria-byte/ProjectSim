// Kejadian bercabang untuk jalur Gedung Tinggi Level 2 sampai 7. Dibangkitkan per level dari data scn-tower.js:
// biaya diskalakan dengan nilai kontrak, paket pekerjaan mengikuti metode basement, dan kejadian khusus
// (anchor, D-wall, jump form, ventilasi galian, king post, sinkronisasi top-down) hanya muncul di level yang relevan.
// Id kejadian diawali kunci skenario (mis. gedung36_dewatering) agar unik di seluruh permainan.
import { TOWERS } from './scn-tower.js';

const hasRisk = (s, id) => s.plan.risks.includes(id);
const active = (s, id) => { const a = s.acts.find((x) => x.id === id); return !!a && a.started && a.progress < 1; };
const anyActive = (s, ids) => ids.some((id) => active(s, id));
const cover = (s, mat) => ({ rendah: 0, sedang: 1, tinggi: 2 })[s.plan.buffers[mat]];
const rp = (v) => (v >= 1000 ? `Rp${(v / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} miliar` : `Rp${v} jt`);

function makeEvents(key, t) {
  const c = t.tower;
  const R = c.role;
  const k = c.k;
  const S = (v) => Math.max(1, Math.round(v * k));
  const up = R.up;
  const struct = [R.base, ...up];
  const td = !!R.ground;
  const fin = c.schedule.finish;
  const at = (f) => Math.max(1, Math.round(fin * f));
  const id = (n) => `${key}_${n}`;
  const L = c.level;
  const E = [];

  E.push({
    id: id('tanah'), title: 'Lapisan lensa pasir lepas di titik bor', from: 'Supervisor geoteknik', to: ['pm', 'pelaksana'],
    when: (s) => active(s, R.pile),
    text: () => `Saat pengeboran, beberapa titik bored pile menembus lensa pasir lepas yang tidak ada di data penyelidikan tanah. Dinding lubang bor berisiko runtuh dan daya dukung tiang bisa kurang.`,
    options: [
      { label: 'Pakai data penyelidikan tambahan, revisi panjang tiang', requires: { risk: 'r_tanah' },
        effect: () => ({ cost: S(40), mods: [{ acts: [R.pile], factor: 0.9, weeks: 1 }] }),
        feedback: 'Karena risiko tanah sudah direncanakan, data tambahan tersedia dan revisi desain cepat.', materi: 'risiko' },
      { label: 'Pasang casing penuh dan perdalam tiang', effect: () => ({ cost: S(170), mods: [{ acts: [R.pile], factor: 0.75, weeks: 2 }] }),
        feedback: 'Aman secara teknis tetapi mahal karena dikerjakan tanpa data. Pondasi melambat.', materi: 'mutu' },
      { label: 'Lanjutkan sesuai desain awal', effect: () => ({ flags: { tiang_kurang: true }, chain: { id: id('penurunan'), in: Math.round(fin * 0.45) } }),
        feedback: 'Tidak ada biaya sekarang, tetapi tiang di area itu bisa kurang daya dukung dan muncul sebagai penurunan saat beban gedung naik.', materi: 'risiko' },
    ],
  });

  E.push({
    id: id('dewatering'), title: 'Muka air tanah naik, pompa dewatering kewalahan', from: 'Pelaksana galian', to: ['pelaksana', 'pm'],
    when: (s) => anyActive(s, [R.wall, R.base]),
    text: () => `Setelah hujan beberapa hari, muka air tanah naik ${L >= 6 ? '1,5 m' : '1 m'} dan dasar galian mulai tergenang. Debit rembesan dari ${td ? 'sambungan panel D-wall' : 'dinding galian'} melebihi kapasitas pompa.`,
    options: [
      { label: 'Aktifkan deep well cadangan dan genset', requires: { risk: 'r_dewater' }, effect: () => ({ cost: S(30), mods: [{ acts: [R.base], factor: 0.9, weeks: 1 }] }),
        feedback: 'Sistem dewatering cadangan yang direncanakan langsung bekerja. Galian hampir tidak terganggu.', materi: 'risiko' },
      { label: 'Sewa pompa tambahan dan buat sumur baru', effect: () => ({ cost: S(110), mods: [{ acts: [R.wall, R.base], factor: 0.7, weeks: 2 }] }),
        feedback: 'Masalah tertangani dengan sewa mendadak yang mahal dan galian melambat dua minggu.', materi: 'material' },
      { label: 'Teruskan galian sambil memompa seadanya', effect: () => ({ quality: -12, flags: { galian_basah: true }, chain: { id: id(td ? 'bocor' : 'longsor'), in: 2 } }),
        feedback: 'Jadwal aman sementara, tetapi tanah dasar galian melunak dan dinding penahan tanah menerima tekanan air lebih besar.', materi: 'mutu' },
    ],
  });

  if (c.method === 'open-cut') {
    E.push({
      id: id('longsor'), title: 'Lereng galian open cut longsor sebagian', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'], chainOnly: true,
      text: () => 'Lereng galian sisi timur longsor sekitar 12 m karena tanah jenuh air. Satu excavator sempat tertimbun sebagian, tidak ada korban.',
      options: [
        { label: 'Perkuat lereng dengan sheet pile darurat', effect: () => ({ cost: S(140), quality: 6, mods: [{ acts: [R.base], factor: 0.6, weeks: 2 }] }),
          feedback: 'Galian kembali aman. Biayanya besar, harga dari memaksakan galian saat air tanah tinggi.', materi: 'mutu' },
        { label: 'Landaikan lereng, buang tanah longsoran', effect: () => ({ cost: S(60), owner: -6, mods: [{ acts: [R.base], factor: 0.5, weeks: 3 }] }),
          feedback: 'Murah, tetapi lereng landai memakan lahan kerja dan galian tertunda tiga minggu.', materi: 'jadwal' },
      ],
    });
  } else if (!td) {
    E.push({
      id: id('longsor'), title: 'Defleksi dinding penahan melebihi batas', from: 'Konsultan geoteknik', to: ['pm', 'pelaksana'], chainOnly: true,
      text: () => `Inclinometer menunjukkan defleksi ${c.wall.startsWith('Diaphragm') ? 'diaphragm wall' : 'soldier pile'} 45 mm, di atas batas waspada 35 mm. Bangunan tetangga melaporkan retak rambut.`,
      options: [
        { label: c.wall.startsWith('Diaphragm') ? 'Tambah strutting baja dan preload' : 'Tambah satu baris ground anchor', effect: () => ({ cost: S(150), quality: 5, mods: [{ acts: [R.base], factor: 0.65, weeks: 2 }] }),
          feedback: 'Defleksi berhenti. Biaya besar, tetapi keselamatan galian dan tetangga terjaga.', materi: 'mutu' },
        { label: 'Lanjut galian, pantau harian', effect: () => ({ owner: -12, incidents: 0, quality: -10, flags: { tetangga_retak: true } }),
          feedback: 'Galian jalan terus, tetapi tetangga mengajukan keluhan resmi dan risiko keruntuhan tetap ada.', materi: 'k3' },
      ],
    });
  } else {
    E.push({
      id: id('bocor'), title: 'Kebocoran besar di sambungan panel D-wall', from: 'Pelaksana basement', to: ['pm', 'pelaksana'], chainOnly: true,
      text: () => 'Saat galian di bawah pelat B1, air bercampur pasir menyembur dari sambungan dua panel D-wall. Tanah di belakang dinding berisiko terbawa dan jalan di luar proyek bisa amblas.',
      options: [
        { label: 'Hentikan galian, jet grouting di belakang sambungan', effect: () => ({ cost: S(190), quality: 6, mods: [{ acts: [R.base], factor: 0.5, weeks: 2 }] }),
          feedback: 'Langkah yang benar untuk kebocoran berpasir. Mahal dan memakan waktu, tetapi mencegah amblesan di luar proyek.', materi: 'mutu' },
        { label: 'Injeksi PU dari dalam dan lanjut galian', effect: () => ({ cost: S(45), quality: -12, owner: -8, chain: { id: id('ambles'), in: 3 } }),
          feedback: 'Bocor mengecil, tetapi rongga di belakang dinding tidak tertangani.', materi: 'mutu' },
      ],
    });
    E.push({
      id: id('ambles'), title: 'Trotoar di luar proyek amblas', from: 'Dinas Bina Marga', to: ['pm'], chainOnly: true,
      text: () => 'Trotoar dan sebagian bahu jalan di depan proyek amblas 30 cm. Dinas Bina Marga menghentikan sementara keluar masuk truk proyek.',
      options: [
        { label: 'Perbaiki jalan dan grouting rongga, minta maaf resmi', effect: () => ({ cost: S(210), owner: -5, mods: [{ acts: 'all', factor: 0.85, weeks: 2 }] }),
          feedback: 'Masalah tuntas, tetapi biayanya jauh di atas jet grouting sejak awal.', materi: 'risiko' },
        { label: 'Tambal sementara, perbaikan menunggu proyek selesai', effect: () => ({ cost: S(40), owner: -20, mods: [{ acts: 'all', factor: 0.75, weeks: 2 }] }),
          feedback: 'Izin truk dibatasi lebih lama dan reputasi kontraktor di mata owner turun tajam.', materi: 'kontrak' },
      ],
    });
  }

  if (c.method === 'bottom-up' && !c.wall.startsWith('Diaphragm')) {
    E.push({
      id: id('anchor'), title: 'Uji tarik ground anchor gagal di 4 titik', from: 'Laboratorium uji', to: ['pm', 'pelaksana'],
      when: (s) => active(s, R.wall) && s.acts.find((a) => a.id === R.wall).progress > 0.3,
      text: () => 'Empat ground anchor baris kedua tidak mencapai beban uji 1,5 kali beban kerja. Kemungkinan panjang lekatan kurang di lapisan lempung.',
      options: [
        { label: 'Pasang anchor pengganti lebih panjang', effect: () => ({ cost: S(70), mods: [{ acts: [R.wall], factor: 0.75, weeks: 1 }] }),
          feedback: 'Solusi standar: anchor pengganti dengan panjang lekatan dihitung ulang. Biaya dan waktu terkendali.', materi: 'mutu' },
        { label: 'Pakai data tanah tambahan untuk desain ulang cepat', requires: { risk: 'r_tanah' }, effect: () => ({ cost: S(35) }),
          feedback: 'Data tanah yang direncanakan membuat desain ulang cepat dan tepat.', materi: 'risiko' },
        { label: 'Terima, turunkan beban kerja anchor', effect: () => ({ quality: -8, chain: { id: id('longsor'), in: 3 } }),
          feedback: 'Tidak ada biaya sekarang, tetapi dinding penahan tanah bekerja di luar desain.', materi: 'mutu' },
      ],
    });
  }

  if (td) {
    E.push({
      id: id('kingpost'), title: 'King post miring melebihi toleransi', from: 'Surveyor', to: ['pm', 'pelaksana'],
      when: (s) => active(s, R.ground) || (active(s, R.pile) && s.acts.find((a) => a.id === R.pile).progress > 0.6),
      text: () => `Pengukuran verticality menemukan 3 king post ${L >= 7 ? 'kolom baja' : ''} miring 1:250, di atas toleransi 1:400. King post ini akan memikul pelat lantai dasar dan beberapa lantai atas selama galian.`,
      options: [
        { label: 'Pasang bracket eksentrisitas sesuai hitungan struktur', effect: () => ({ cost: S(60), mods: [{ acts: [R.ground], factor: 0.8, weeks: 1 }] }),
          feedback: 'Perencana menghitung ulang dan menambah bracket. Biaya terkendali dan keamanan terjaga.', materi: 'mutu' },
        { label: 'Bor ulang dan pasang king post baru', effect: () => ({ cost: S(160), mods: [{ acts: [R.ground, ...up.slice(0, 1)], factor: 0.6, weeks: 2 }] }),
          feedback: 'Paling aman tetapi mahal dan menggeser jalur kritis top-down.', materi: 'jadwal' },
        { label: 'Abaikan, deviasi kecil', effect: () => ({ quality: -18, owner: -6, flags: { kingpost_miring: true } }),
          feedback: 'Beban eksentris pada king post saat galian berisiko menimbulkan tekuk lokal. Konsultan mencatat temuan ini.', materi: 'mutu' },
      ],
    });
    E.push({
      id: id('ventilasi'), title: 'Gas detector berbunyi di galian B2', from: 'HSE Officer', to: ['pelaksana', 'pm'],
      when: (s) => active(s, R.base) && s.acts.find((a) => a.id === R.base).progress > 0.25,
      text: () => 'Kadar CO di galian tertutup bawah pelat B1 naik karena excavator diesel bekerja tanpa sirkulasi udara memadai. Dua operator mengeluh pusing.',
      options: [
        { label: 'Jalankan ventilasi mekanis dan izin kerja ruang terbatas', requires: { risk: 'r_gas' }, effect: () => ({ cost: S(20), mods: [{ acts: [R.base], factor: 0.9, weeks: 1 }] }),
          feedback: 'Sistem ventilasi yang direncanakan langsung bekerja. Galian berlanjut dengan aman.', materi: 'k3' },
        { label: 'Stop galian, sewa blower dan ducting darurat', effect: () => ({ cost: S(75), mods: [{ acts: [R.base], factor: 0.5, weeks: 1 }] }),
          feedback: 'Keputusan K3 yang benar. Mahal karena mendadak dan galian berhenti setengah minggu.', materi: 'k3' },
        { label: 'Lanjut kerja, rotasi operator lebih sering', effect: () => ({ incidents: 1, morale: -12, flags: { keracunan: true } }),
          feedback: 'Seorang operator pingsan dan dirawat. Ruang terbatas tanpa ventilasi adalah bahaya fatal, bukan sekadar ketidaknyamanan.', materi: 'k3' },
      ],
    });
    E.push({
      id: id('bukaan'), title: 'Tanah buang tersendat di bukaan alat', from: 'Pelaksana basement', to: ['pelaksana', 'pm'],
      when: (s) => active(s, R.base) && s.acts.find((a) => a.id === R.base).progress > 0.4,
      text: () => 'Hanya ada dua bukaan alat di pelat lantai dasar. Clamshell dan truk antre, produksi galian turun 35 persen dari rencana.',
      options: [
        { label: 'Tambah bukaan sementara dengan perkuatan balok', effect: () => ({ cost: S(90), quality: -3, mods: [{ acts: [R.base], factor: 1.1, weeks: 3 }] }),
          feedback: 'Produksi galian naik, tetapi bukaan tambahan harus ditutup dan disambung kembali nanti.', materi: 'jadwal' },
        { label: 'Angkut tanah shift malam', effect: () => ({ cost: S(50), fatigue: 1, owner: -3, mods: [{ acts: [R.base], factor: 1.05, weeks: 3 }] }),
          feedback: 'Antrean berkurang, tetapi warga sekitar mengeluh kebisingan malam dan regu lebih lelah.', materi: 'sdm' },
        { label: 'Terima produksi rendah', effect: () => ({ mods: [{ acts: [R.base], factor: 0.65, weeks: 3 }] }),
          feedback: 'Tanpa biaya, tetapi galian basement menjadi jalur kritis baru.', materi: 'jadwal' },
      ],
    });
  }

  E.push({
    id: id('crane'), title: 'Slewing ring tower crane rusak', from: 'Operator tower crane', to: ['pelaksana', 'pm', 'gudang'],
    when: (s) => anyActive(s, up) && s.acts.find((a) => a.id === up[0]).progress > 0.4,
    text: () => 'Slewing ring tower crane utama aus dan crane dihentikan untuk inspeksi. Pengangkatan besi, bekisting, dan bucket cor tertahan.',
    options: [
      { label: 'Panggil servis 24 jam dengan suku cadang di lokasi', requires: { risk: 'r_crane' }, effect: () => ({ cost: S(25), mods: [{ acts: up, factor: 0.9, weeks: 1 }] }),
        feedback: 'Kontrak servis dan suku cadang kritis yang direncanakan membuat crane kembali bekerja dalam dua hari.', materi: 'risiko' },
      { label: 'Sewa mobile crane sementara', effect: () => ({ cost: S(95), mods: [{ acts: up, factor: 0.75, weeks: 2 }] }),
        feedback: 'Pekerjaan tetap jalan, tetapi mobile crane tidak menjangkau lantai atas dan sewanya mahal.', materi: 'material' },
      { label: 'Tunggu suku cadang dari pabrik', effect: () => ({ cost: S(35), mods: [{ acts: up, factor: 0.35, weeks: 2 }], chain: { id: id('mandor'), in: 1 } }),
        feedback: 'Struktur hampir berhenti dua minggu di jalur kritis dan regu dibayar menganggur.', materi: 'jadwal' },
    ],
  });

  E.push({
    id: id('besi'), title: 'Pengiriman besi D25 telat 2 minggu', from: 'Pemasok besi', to: ['gudang', 'pelaksana', 'pm'],
    week: [at(0.3), at(0.7)], when: (s) => anyActive(s, struct),
    text: (s) => 'Pabrik pemasok mengalami gangguan produksi dan besi ulir D25 untuk kolom dan balok datang 2 minggu lagi. ' +
      (cover(s, 'besi') >= 2 ? 'Stok pengaman cukup untuk 2 minggu kerja.' : cover(s, 'besi') === 1 ? 'Stok pengaman hanya cukup untuk 1 minggu kerja.' : 'Stok besi sudah di bawah minimum.'),
    options: [
      { label: 'Pakai stok pengaman dan tunggu pengiriman', requires: { test: (s) => cover(s, 'besi') >= 2, reason: 'Butuh stok pengaman besi tinggi' }, effect: () => ({}),
        feedback: 'Stok pengaman menutup seluruh keterlambatan tanpa biaya tambahan.', materi: 'material' },
      { label: 'Pesan ke pemasok cadangan', requires: { risk: 'r_besi' }, effect: () => ({ cost: S(18) }),
        feedback: 'Kontrak pemasok cadangan dari risk register membuat besi tiba tepat waktu dengan selisih harga kecil.', materi: 'risiko' },
      { label: 'Beli mendadak dari distributor', effect: () => ({ cost: S(95), quality: -5 }),
        feedback: 'Pekerjaan tidak berhenti, tetapi harga mendadak jauh lebih mahal dan sertifikat mutu harus diuji ulang.', materi: 'material' },
      { label: 'Tunggu pengiriman',
        effect: (s) => { const sh = Math.max(0, 2 - cover(s, 'besi')); return sh ? { cost: S(40) * sh, stockout: sh, mods: [{ acts: struct, factor: 0.2, weeks: sh }], chain: { id: id('mandor'), in: 1 } } : {}; },
        feedback: 'Regu menganggur dibayar tanpa hasil dan jalur kritis bergeser.', materi: 'material' },
    ],
  });

  E.push({
    id: id('mandor'), title: 'Mandor protes regunya menganggur', from: 'Mandor struktur', to: ['pelaksana', 'pm'], chainOnly: true,
    text: () => 'Mandor besi dan bekisting mengeluh regunya dibayar setengah upah selama menunggu. Beberapa tukang terampil mengancam pindah ke proyek tetangga.',
    options: [
      { label: 'Bayar uang tunggu penuh', effect: () => ({ cost: S(30), morale: 5 }),
        feedback: 'Moral regu terjaga. Hubungan dengan mandor menjadi modal untuk siklus lantai berikutnya.', materi: 'sdm' },
      { label: 'Pindahkan sementara ke pekerjaan bantu', effect: () => ({ morale: -5, mods: [{ acts: 'all', factor: 0.95, weeks: 2 }] }),
        feedback: 'Biaya tertahan, tetapi tukang terampil bekerja di luar keahliannya.', materi: 'sdm' },
      { label: 'Abaikan', effect: () => ({ morale: -20, mods: [{ acts: 'all', factor: 0.85, weeks: 3 }] }),
        feedback: 'Beberapa tukang terbaik pindah. Produktivitas turun selama regu baru beradaptasi.', materi: 'sdm' },
    ],
  });

  if (c.jump) {
    E.push({
      id: id('jumpform'), title: 'Siklus jump form core wall melambat', from: 'Engineer metode kerja', to: ['pelaksana', 'pm'],
      when: (s) => active(s, up[0]) && s.acts.find((a) => a.id === up[0]).progress > 0.15,
      text: () => 'Siklus core wall dengan jump form baru tercapai 10 hari per lantai, jauh dari target 7 hari. Regu belum terbiasa dan pengangkatan platform sering menunggu crane.',
      options: [
        { label: 'Datangkan supervisor dari vendor jump form', effect: () => ({ cost: S(45), mods: [{ acts: up, factor: 1.1, weeks: 4 }] }),
          feedback: 'Pendampingan vendor memperbaiki urutan kerja. Learning curve terpotong dan siklus mendekati target.', materi: 'jadwal' },
        { label: 'Pakai admixture kuat awal agar bekisting cepat dibongkar', effect: () => ({ cost: S(60), quality: -2, mods: [{ acts: up, factor: 1.08, weeks: 4 }] }),
          feedback: 'Siklus lebih cepat, tetapi biaya beton naik dan perawatan beton muda harus diawasi.', materi: 'mutu' },
        { label: 'Kejar dengan lembur regu core', effect: () => ({ fatigue: 2, mods: [{ acts: up, factor: 0.95, weeks: 2 }] }),
          feedback: 'Tanpa biaya langsung, tetapi kelelahan di ketinggian menaikkan risiko kecelakaan.', materi: 'k3' },
        { label: 'Terima siklus 10 hari', effect: () => ({ mods: [{ acts: up, factor: 0.8, weeks: 4 }] }),
          feedback: 'Struktur atas mundur dan fasad serta MEP yang mengikutinya ikut bergeser.', materi: 'jadwal' },
      ],
    });
    E.push({
      id: id('angin'), title: 'Angin kencang di atas lantai 15, crane berhenti', from: 'Operator tower crane', to: ['pelaksana', 'pm'],
      when: (s) => anyActive(s, up.slice(1)) && s.acts.find((a) => a.id === up[1]).progress > 0.3,
      text: () => 'Anemometer di puncak crane mencatat angin 20 m/s selama tiga hari. Pengangkatan panel bekisting dan curtain wall dilarang.',
      options: [
        { label: 'Geser jadwal angkat ke pagi hari, kerjakan pekerjaan dalam', requires: { risk: 'r_cuaca' }, effect: () => ({ mods: [{ acts: up, factor: 0.85, weeks: 1 }] }),
          feedback: 'Jadwal angkat fleksibel yang sudah direncanakan memanfaatkan jam angin tenang.', materi: 'risiko' },
        { label: 'Hentikan pengangkatan sampai angin reda', effect: () => ({ cost: S(30), mods: [{ acts: up, factor: 0.6, weeks: 1 }] }),
          feedback: 'Keputusan K3 yang benar. Progres struktur turun minggu ini.', materi: 'k3' },
        { label: 'Tetap angkat dengan tali kendali tambahan', effect: () => ({ incidents: 1, quality: -6, morale: -8, flags: { angin_insiden: true } }),
          feedback: 'Satu panel bekisting berayun dan menghantam perancah. Mengangkat di atas batas angin pabrikan tidak pernah sepadan.', materi: 'k3' },
      ],
    });
  }

  E.push({
    id: id('tukang'), title: 'Tukang mudik Lebaran, regu kekurangan 30 persen', from: 'Kepala Lapangan', to: ['pelaksana', 'pm'],
    week: [at(0.35), at(0.55)], when: (s) => s.acts.some((a) => a.started && a.progress < 1),
    text: () => 'Menjelang Lebaran, sekitar 30 persen tukang pulang kampung lebih awal. Proyek kekurangan orang selama 2 minggu.',
    options: [
      { label: 'Panggil subkon cadangan', requires: { test: (s) => s.plan.risks.length >= 4, reason: 'Butuh risk register lengkap (4 risiko)' }, effect: () => ({ cost: S(60) }),
        feedback: 'Daftar subkon cadangan dari perencanaan risiko yang lengkap menutup kekurangan dalam dua hari.', materi: 'sdm' },
      { label: 'Rekrut tukang harian lokal', effect: () => ({ cost: S(45), quality: -8, mods: [{ acts: 'all', factor: 0.9, weeks: 2 }] }),
        feedback: 'Tenaga tersedia, tetapi keterampilan belum teruji sehingga mutu perlu pengawasan ekstra.', materi: 'sdm' },
      { label: 'Kejar dengan lembur regu tersisa', effect: () => ({ fatigue: 2, mods: [{ acts: 'all', factor: 0.85, weeks: 2 }] }),
        feedback: 'Tanpa biaya rekrut, tetapi kelelahan menumpuk dan menaikkan peluang kecelakaan.', materi: 'k3' },
      { label: 'Terima perlambatan', effect: () => ({ mods: [{ acts: 'all', factor: 0.7, weeks: 2 }] }),
        feedback: 'Biaya tertahan, tetapi progres turun 30 persen selama 2 minggu.', materi: 'jadwal' },
    ],
  });

  E.push({
    id: id('hujan'), title: 'Hujan deras 5 hari saat jadwal cor pelat', from: 'BMKG dan Supervisor', to: ['pelaksana', 'pm', 'gudang'],
    week: [at(0.25), at(0.6)], when: (s) => anyActive(s, struct),
    text: () => 'Prakiraan cuaca menunjukkan hujan deras selama 5 hari. Pengecoran pelat lantai sudah terkunci dengan pemasok beton siap pakai.',
    options: [
      { label: 'Pasang tenda cor yang sudah disiapkan', requires: { risk: 'r_cuaca' }, effect: () => ({ cost: S(15), mods: [{ acts: 'all', factor: 0.9, weeks: 1 }] }),
        feedback: 'Perlengkapan cuaca tersedia sehingga pengecoran tetap jalan dengan mutu terjaga.', materi: 'risiko' },
      { label: 'Sewa tenda darurat', effect: () => ({ cost: S(55), mods: [{ acts: 'all', factor: 0.8, weeks: 1 }] }),
        feedback: 'Pengecoran terlindungi, tetapi sewa mendadak mahal.', materi: 'risiko' },
      { label: 'Tunda pengecoran', effect: () => ({ cost: S(10), mods: [{ acts: 'all', factor: 0.55, weeks: 1 }] }),
        feedback: 'Mutu aman, tetapi progres minggu ini turun hampir setengah.', materi: 'jadwal' },
      { label: 'Tetap cor saat hujan', effect: () => ({ quality: -15, chain: { id: id('beton'), in: 4 } }),
        feedback: 'Jadwal aman, tetapi air hujan menaikkan faktor air semen dan mutu beton berisiko tidak tercapai.', materi: 'mutu' },
    ],
  });

  E.push({
    id: id('beton'), title: 'Uji silinder beton pelat di bawah mutu rencana', from: 'Laboratorium uji', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Uji tekan umur 28 hari untuk pelat yang dicor saat hujan hanya mencapai 80 persen mutu rencana. Lantai di atasnya sudah mulai dikerjakan.',
    options: [
      { label: 'Core drill dan perkuatan FRP', effect: () => ({ cost: S(220), quality: 8, mods: [{ acts: up, factor: 0.8, weeks: 1 }] }),
        feedback: 'Kekuatan dipulihkan. Ini harga dari keputusan cor saat hujan.', materi: 'mutu' },
      { label: 'Terima dengan catatan', effect: () => ({ quality: -25, owner: -20 }),
        feedback: 'Konsultan dan owner kehilangan kepercayaan. Catatan ini muncul lagi saat SLF.', materi: 'mutu' },
    ],
  });

  E.push({
    id: id('penurunan'), title: 'Penurunan kolom di area tiang lensa pasir', from: 'Surveyor', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Monitoring menunjukkan penurunan diferensial 25 mm pada kolom di area tiang yang dulu menembus lensa pasir. Retak muncul di balok lantai dasar.',
    options: [
      { label: 'Tiang tambahan mini pile dan grouting', effect: () => ({ cost: S(260), quality: 5, mods: [{ acts: up, factor: 0.8, weeks: 2 }] }),
        feedback: 'Penurunan berhenti, tetapi jauh lebih mahal daripada revisi desain tiang di awal.', materi: 'risiko' },
      { label: 'Injeksi epoxy retak dan pantau', effect: () => ({ cost: S(20), quality: -20, owner: -15 }),
        feedback: 'Penyebab tidak ditangani. Owner menilainya cacat tersembunyi.', materi: 'mutu' },
    ],
  });

  E.push({
    id: id('fasad'), title: 'Panel fasad dari pabrik telat 3 minggu', from: 'Pemasok fasad', to: ['gudang', 'pm'],
    when: (s) => active(s, R.fas),
    text: (s) => `Pabrik fasad memprioritaskan proyek lain. Pengiriman batch panel berikutnya mundur 3 minggu. ${cover(s, 'fasad') >= 2 ? 'Stok panel di lokasi cukup untuk 2 minggu pemasangan.' : cover(s, 'fasad') === 1 ? 'Stok panel di lokasi hanya cukup 1 minggu.' : 'Tidak ada stok panel di lokasi.'}`,
    options: [
      { label: 'Aktifkan slot produksi cadangan', requires: { risk: 'r_fasad' }, effect: () => ({ cost: S(25) }),
        feedback: 'Slot produksi cadangan dan mock-up yang disetujui lebih awal membuat pasokan tetap mengalir.', materi: 'risiko' },
      { label: 'Pakai stok di lokasi, atur ulang urutan pasang', requires: { test: (s) => cover(s, 'fasad') >= 1, reason: 'Butuh stok pengaman panel fasad' },
        effect: (s) => { const sh = Math.max(0, 3 - cover(s, 'fasad') - 1); return { stockout: sh, mods: sh ? [{ acts: [R.fas], factor: 0.6, weeks: sh }] : [] }; },
        feedback: 'Stok di lokasi menahan pemasangan tetap berjalan sebagian.', materi: 'material' },
      { label: 'Tunggu pengiriman', effect: () => ({ stockout: 3, mods: [{ acts: [R.fas], factor: 0.25, weeks: 3 }], flags: { fasad_telat: true } }),
        feedback: 'Fasad hampir berhenti tiga minggu dan finishing di lantai terbuka tertunda karena belum kedap air.', materi: 'material' },
    ],
  });

  E.push({
    id: id('clash'), title: 'Ducting AC menabrak balok di lantai tipikal', from: 'Engineering', to: ['pm', 'pelaksana'],
    when: (s) => active(s, R.mep) && s.acts.find((a) => a.id === R.mep).progress > 0.15,
    text: () => 'Saat instalasi, ducting AC utama menabrak balok anak di semua lantai tipikal. Gambar MEP dan struktur tidak dikoordinasikan.',
    options: [
      { label: 'Selesaikan dari model BIM terkoordinasi', requires: { risk: 'r_bim', orBim: true }, effect: () => ({ cost: S(8) }),
        feedback: 'Clash sudah terdeteksi di model sehingga jalur alternatif siap dipakai.', materi: 'bim' },
      { label: 'Ajukan RFI dan reroute ducting', effect: () => ({ cost: S(80), mods: [{ acts: [R.mep], factor: 0.6, weeks: 2 }] }),
        feedback: 'Prosedur benar lewat RFI, tetapi reroute di puluhan lantai memakan waktu dan material.', materi: 'bim' },
      { label: 'Bobok balok untuk lewat ducting', effect: () => ({ quality: -25, owner: -10 }),
        feedback: 'Melubangi balok tanpa perhitungan membahayakan struktur di puluhan lantai.', materi: 'mutu' },
    ],
  });

  if (td) {
    E.push({
      id: id('sinkron'), title: 'Concrete pump dan crane diperebutkan atas dan bawah', from: 'Pelaksana basement', to: ['pm', 'pelaksana', 'gudang'],
      when: (s) => active(s, R.base) && anyActive(s, up),
      text: () => 'Pengecoran pelat basement dan pelat lantai atas dijadwalkan di hari yang sama. Hanya ada satu concrete pump statis dan satu tower crane. Kedua pekerjaan sama-sama di jalur kritis.',
      options: [
        { label: 'Sewa pump kedua dan susun jadwal cor bergantian per zona', effect: () => ({ cost: S(70), mods: [{ acts: [R.base, ...up], factor: 1.05, weeks: 3 }] }),
          feedback: 'Sinkronisasi jalur kritis atas dan bawah adalah inti top-down. Investasi alat kedua menjaga dua front kerja tetap berjalan.', materi: 'jadwal' },
        { label: 'Dahulukan struktur atas', effect: () => ({ mods: [{ acts: [R.base], factor: 0.6, weeks: 3 }] }),
          feedback: 'Struktur atas aman, tetapi basement dan MEP bawah tertinggal.', materi: 'jadwal' },
        { label: 'Dahulukan basement', effect: () => ({ mods: [{ acts: up, factor: 0.6, weeks: 3 }] }),
          feedback: 'Galian aman, tetapi struktur atas dan fasad yang mengikutinya mundur.', materi: 'jadwal' },
      ],
    });
  }

  E.push({
    id: id('change'), title: `Owner minta ${L >= 5 ? 'sky lounge di lantai teratas' : 'tambahan ruang rapat di atap'}`, from: 'Owner', to: ['pm'],
    week: [at(0.5), at(0.7)], when: () => true,
    text: () => `Owner meminta perubahan desain di lantai teratas. Estimasi biaya tambahan ${rp(S(400))} dan pekerjaan tambah sekitar 2 minggu.`,
    options: [
      { label: 'Terima dengan addendum biaya dan waktu', requires: { role: 'pm' },
        effect: () => ({ cost: S(400), contract: S(450), deadline: 2, owner: -3, mods: [{ acts: [up[2], R.fin], factor: 0.85, weeks: 3 }] }),
        feedback: 'Langkah kontrak yang benar: pekerjaan tambah dituangkan dalam addendum sebelum dikerjakan.', materi: 'kontrak' },
      { label: 'Terima tanpa addendum demi hubungan baik',
        effect: () => ({ cost: S(400), owner: 15, mods: [{ acts: [up[2], R.fin], factor: 0.85, weeks: 3 }] }),
        feedback: 'Owner senang, tetapi biaya dan waktu tambahan ditanggung kontraktor.', materi: 'kontrak' },
      { label: 'Eskalasi ke Project Manager', requires: { notRole: 'pm' },
        effect: () => ({ cost: S(400), contract: S(450), deadline: 2, owner: -3, morale: -3, mods: [{ acts: [up[2], R.fin], factor: 0.85, weeks: 3 }] }),
        feedback: 'Keputusan kontrak memang wewenang PM. PM menyetujui dengan addendum.', materi: 'kontrak' },
      { label: 'Tolak permintaan owner', effect: () => ({ owner: -20 }),
        feedback: 'Lingkup terlindungi, tetapi owner kecewa. Change order sebaiknya dinegosiasikan.', materi: 'kontrak' },
    ],
  });

  E.push({
    id: id('kecelakaan'), title: 'Pekerja terjatuh dari tepi pelat', from: 'HSE Officer', to: ['pelaksana', 'pm'],
    when: (s) => s.fatigue >= (hasRisk(s, 'r_k3') ? 5 : 3) && !s.flags.kecelakaan,
    text: () => 'Seorang pekerja terjatuh dari tepi pelat yang belum dipasang pengaman setelah beberapa minggu lembur. Korban dirawat di rumah sakit. Pengawas Disnaker akan datang.',
    options: [
      { label: 'Stop work, investigasi, pasang safety net dan railing', effect: () => ({ cost: S(35), incidents: 1, fatigue: -4, morale: 5, flags: { kecelakaan: true }, mods: [{ acts: 'all', factor: 0.5, weeks: 1 }] }),
        feedback: 'Langkah K3 yang benar. Progres hilang setengah minggu, tetapi akar masalah ditangani.', materi: 'k3' },
      { label: 'Lanjutkan kerja dengan safety briefing', effect: () => ({ cost: S(35), incidents: 1, morale: -10, flags: { kecelakaan: true } }),
        feedback: 'Akar masalah (kelelahan dan pengaman tepi) tidak ditangani.', materi: 'k3' },
    ],
  });

  E.push({
    id: id('termin'), title: 'Pembayaran termin terlambat sebulan', from: 'Bagian keuangan', to: ['pm'],
    week: [at(0.55), at(0.75)], when: () => true,
    text: () => `Owner menunda pembayaran termin sebesar ${rp(Math.round(c.contract * 0.15))} selama sebulan. Kas proyek hanya cukup untuk 2 minggu.`,
    options: [
      { label: 'Cairkan fasilitas kredit modal kerja', requires: { risk: 'r_kas' }, effect: () => ({ cost: S(15) }),
        feedback: 'Fasilitas kredit yang disiapkan sejak awal menutup kekurangan kas dengan bunga kecil.', materi: 'kas' },
      { label: 'Pinjaman jangka pendek mendadak', effect: () => ({ cost: S(55) }),
        feedback: 'Proyek tetap jalan dengan bunga lebih tinggi.', materi: 'kas' },
      { label: 'Perlambat pekerjaan sampai termin cair', effect: () => ({ morale: -5, mods: [{ acts: 'all', factor: 0.6, weeks: 2 }] }),
        feedback: 'Kas aman, tetapi progres turun dan risiko denda naik.', materi: 'kas' },
    ],
  });

  E.push({
    id: id('slf'), title: 'Uji fire system gagal saat commissioning', from: 'Konsultan MEP', to: ['pm', 'pelaksana'],
    when: (s) => active(s, R.test) && !s.flags.slf,
    text: (s) => `Saat uji terpadu, pressurized fan tangga darurat tidak menyala otomatis di ${L >= 5 ? '6' : '2'} lantai dan alarm tidak terhubung ke panel. Tim SLF menunda rekomendasi.${s.quality < 70 ? ' Catatan mutu sebelumnya ikut diperiksa.' : ''}`,
    options: [
      { label: 'Bentuk tim gabungan MEP dan uji ulang per zona', effect: () => ({ cost: S(45), owner: 6, quality: 5, flags: { slf: true } }),
        feedback: 'Masalah ditelusuri per zona dan diuji ulang. SLF terbit tepat waktu.', materi: 'mutu' },
      { label: 'Perbaiki oleh subkon MEP sambil jalan', effect: () => ({ flags: { slf: true }, mods: [{ acts: [R.test], factor: 0.5, weeks: 2 }] }),
        feedback: 'Tanpa biaya tambahan, tetapi serah terima mundur.', materi: 'jadwal' },
      { label: 'Minta owner terima dulu, SLF menyusul', effect: () => ({ owner: -18, flags: { slf: true } }),
        feedback: 'Gedung tanpa SLF tidak boleh dihuni. Owner merasa dipaksa dan kepuasan turun tajam.', materi: 'kontrak' },
    ],
  });

  return E;
}

export const TOWER_EVENTS = Object.fromEntries(Object.entries(TOWERS).map(([key, t]) => [key, makeEvents(key, t)]));
