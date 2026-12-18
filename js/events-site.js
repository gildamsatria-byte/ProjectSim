// Kejadian bercabang jalur Penataan Site Facility. Kejadian membaca masalah tata letak di keadaan permainan
// (state.site.fails): gerbang, pos satpam, kantor, genangan, jarak api BBM, toilet, area pekerjaan berikutnya, tepi
// galian, jangkauan tower crane, SUTM, dan beban di atas orang. Membiarkan masalah berbahaya memicu kejadian berantai
// sampai kecelakaan berat (siteLog.collapse) yang membuat level gagal.
import { SITES } from './scn-site.js';
import { commonEvents } from './events-infra.js';
import { FAC } from './site.js';

const hasRisk = (s, id) => s.plan.risks.includes(id);
const act = (s, id) => s.acts.find((x) => x.id === id);
const active = (s, id) => { const a = act(s, id); return !!a && a.started && a.progress < 1; };
const ready = (s, id) => { const a = act(s, id); return !!a && a.progress < 1 && a.deps.every((d) => act(s, d).progress >= 0.9999); };
const bad = (s, k) => !!(s.site && s.site.fails[k]);

function siteEvents(key, t) {
  const g = t.siteGame;
  const spec = t.site;
  const L = g.level;
  const k = g.contract / 9400; // skala biaya dari level 1
  const hard = 1 + 0.15 * (L - 1);
  const S = (v) => Math.max(1, Math.round(v * k * hard));
  const fin = g.schedule.finish;
  const at = (f) => Math.max(1, Math.round(fin * f));
  const id = (n) => `${key}_${n}`;
  const struct = spec.haulActs;
  const zone = (spec.zones.pindah || [])[0];
  const E = [];

  E.push({
    id: id('gerbang'), title: 'Antrean truk di depan gerbang proyek', from: 'Dinas Perhubungan', to: ['pm', 'pelaksana', 'gudang'],
    week: [1, 3], when: (s) => bad(s, 'gerbang'),
    text: (s) => `Truk material berhenti di jalan umum karena gerbang ${spec.gates.find((x) => x.x === s.site.gate).note}: ${spec.gates.find((x) => x.x === s.site.gate).bad}. Dishub meminta perbaikan dalam seminggu.`,
    options: [
      { label: 'Pindahkan gerbang ke tengah muka tapak', effect: () => ({ cost: S(25), owner: 4, siteFix: ['gerbang'], mods: [{ acts: 'all', factor: 0.9, weeks: 1 }] }),
        feedback: 'Gerbang yang benar sejak awal lebih murah. Pagar dibongkar, jalur truk dan pos ikut disesuaikan.', materi: 'tata' },
      { label: 'Flagman dan bongkar muat di luar jam sibuk', requires: { risk: 'r_warga' }, effect: () => ({ cost: S(12), owner: 2, siteFix: ['gerbang'] }),
        feedback: 'Rencana pengelolaan lalu lintas dari risk register meredam antrean tanpa membongkar pagar.', materi: 'tata' },
      { label: 'Biarkan, truk tetap antre di jalan', effect: () => ({ owner: -12, siteLog: { ignored: 1 }, chain: { id: id('tegur'), in: 2 } }),
        feedback: 'Antrean di jalan umum adalah masalah keselamatan pengguna jalan, bukan hanya kenyamanan.', materi: 'tata' },
    ],
  });
  E.push({
    id: id('tegur'), title: 'Teguran tertulis Dishub dan kepolisian', from: 'Dinas Perhubungan', to: ['pm', 'pelaksana', 'gudang'], chainOnly: true,
    text: () => 'Sebuah motor menyerempet truk ready-mix yang antre di depan gerbang. Dishub mengeluarkan teguran tertulis dan membatasi jam masuk truk.',
    options: [
      { label: 'Pindahkan gerbang sekarang', effect: () => ({ cost: S(35), siteFix: ['gerbang'], mods: [{ acts: 'all', factor: 0.8, weeks: 1 }] }),
        feedback: 'Terlambat, tetapi akar masalahnya akhirnya dibereskan.', materi: 'tata' },
      { label: 'Bayar sanksi dan terima pembatasan jam truk', effect: () => ({ cost: S(20), owner: -10, siteLog: { ignored: 1 }, mods: [{ acts: struct, factor: 0.85, weeks: 4 }] }),
        feedback: 'Jam truk dibatasi sehingga pasokan material tersendat berminggu-minggu.', materi: 'tata' },
    ],
  });

  E.push({
    id: id('api'), title: 'Percikan las di dekat tangki BBM', from: 'HSE Officer', to: ['pelaksana', 'pm', 'gudang'],
    week: [2, at(0.5)], when: (s) => bad(s, 'api') && struct.some((a) => active(s, a)),
    text: () => `Saat patroli, HSE melihat percikan gerinda dan las dari area besi beterbangan ke arah tangki solar dan genset yang jaraknya kurang dari 15 m. Tidak ada dinding pemisah.`,
    options: [
      { label: 'Pindahkan tangki BBM dan genset hari ini', effect: () => ({ cost: S(15), siteFix: ['api'], mods: [{ acts: struct, factor: 0.9, weeks: 1 }] }),
        feedback: 'Jarak aman adalah pengaman terbaik. Fasilitas mudah terbakar dipisahkan dari sumber api dan tempat orang berkumpul.', materi: 'k3' },
      { label: 'Dinding tahan api, APAR, dan izin kerja panas', requires: { risk: 'r_api' }, effect: () => ({ cost: S(10), siteFix: ['api'] }),
        feedback: 'Pengendalian teknis dari risk register menutup risiko tanpa memindahkan fasilitas.', materi: 'k3' },
      { label: 'Teguran lisan ke tukang las, kerja lanjut', effect: () => ({ siteLog: { ignored: 1 }, chain: { id: id('kebakaran'), in: 2 } }),
        feedback: 'Teguran tidak mengubah jarak. Sumber api dan bahan bakar tetap berdekatan.', materi: 'k3' },
    ],
  });
  E.push({
    id: id('kebakaran'), title: 'Kebakaran di tangki BBM dan genset', from: 'HSE Officer', to: ['pm', 'pelaksana', 'gudang'], chainOnly: true, collapse: true,
    text: () => `Percikan las menyambar ceceran solar. Api membakar tangki, genset, dan ${t.site.facilities.includes('mess') ? 'merembet ke mess pekerja' : 'merembet ke kantor lapangan'}. Satu pekerja luka bakar ringan. Pengawas ketenagakerjaan menghentikan pekerjaan untuk investigasi.`,
    options: [
      { label: 'Hentikan pekerjaan dan dukung investigasi', effect: () => ({ incidents: 1, cost: S(180), owner: -25, morale: -15, siteFix: ['api'], siteLog: { fire: 1, collapse: 1 }, mods: [{ acts: 'all', factor: 0.4, weeks: 2 }] }),
        feedback: 'Langkah yang benar setelah kecelakaan. Proyek kehilangan genset, BBM, waktu, dan level ini dinyatakan gagal.', materi: 'k3' },
      { label: 'Padamkan, bersihkan, dan lanjutkan secepatnya', effect: () => ({ incidents: 1, cost: S(150), owner: -40, morale: -25, quality: -10, siteFix: ['api'], siteLog: { fire: 1, collapse: 1 }, mods: [{ acts: 'all', factor: 0.5, weeks: 2 }] }),
        feedback: 'Menutup kecelakaan tanpa investigasi memperberat sanksi.', materi: 'k3' },
    ],
  });

  E.push({
    id: id('curi'), title: 'Besi beton hilang dari stockyard', from: 'Manajer Gudang', to: ['gudang', 'pm', 'pelaksana'],
    week: [at(0.15), at(0.5)], when: (s) => bad(s, 'pos') && struct.some((a) => active(s, a)),
    text: () => 'Stock opname menemukan 3 ton besi beton hilang. Pos satpam jauh dari gerbang, jadi truk keluar tanpa pemeriksaan surat jalan.',
    options: [
      { label: 'Pindahkan pos ke gerbang dan wajibkan surat jalan', effect: () => ({ cost: S(30), siteFix: ['pos'] }),
        feedback: 'Pos satpam di gerbang adalah titik kontrol material masuk dan keluar.', materi: 'material' },
      { label: 'Satpam 24 jam dan CCTV dari rencana risiko', requires: { risk: 'r_curi' }, effect: () => ({ cost: S(18), siteFix: ['pos'] }),
        feedback: 'Pengamanan dari risk register langsung aktif, kehilangan berhenti.', materi: 'material' },
      { label: 'Ganti besi yang hilang, lapor polisi', effect: () => ({ cost: S(30), stockout: 1, siteLog: { theft: 1, ignored: 1 } }),
        feedback: 'Kerugian diganti, tetapi titik kontrol tetap bocor.', materi: 'material' },
    ],
  });

  E.push({
    id: id('kantor'), title: 'Pemasok dan tamu masuk sampai area kerja', from: 'HSE Officer', to: ['pm', 'pelaksana'],
    week: [2, at(0.4)], when: (s) => bad(s, 'kantor'),
    text: () => 'Kantor lapangan jauh dari gerbang. Pemasok dan tamu owner berjalan melewati area kerja tanpa APD untuk mencari kantor.',
    options: [
      { label: 'Pindahkan kantor ke dekat gerbang', effect: () => ({ cost: S(30), siteFix: ['kantor'], mods: [{ acts: 'all', factor: 0.95, weeks: 1 }] }),
        feedback: 'Tamu cukup sampai kantor di dekat gerbang, area kerja tetap steril.', materi: 'tata' },
      { label: 'Wajib lapor di pos dan dikawal petugas', effect: () => ({ cost: S(8), morale: -3, siteFix: ['kantor'] }),
        feedback: 'Prosedur menutup risiko, tetapi satu petugas tersita setiap ada tamu.', materi: 'tata' },
      { label: 'Biarkan', effect: () => ({ owner: -6, siteLog: { ignored: 1 } }),
        feedback: 'Orang tanpa APD di area kerja adalah temuan audit SMKK.', materi: 'k3' },
    ],
  });

  E.push({
    id: id('banjir'), title: 'Hujan semalam, fasilitas terendam', from: 'Manajer Gudang', to: ['gudang', 'pelaksana', 'pm'],
    week: [at(0.15), at(0.6)], when: (s) => bad(s, 'banjir'),
    text: (s) => `Hujan deras semalam. Air menggenang setinggi 30 cm di ${spec.zones.banjir[0].name}, tempat fasilitas Anda berdiri. ${s.plan.buffers.semen !== 'rendah' ? 'Puluhan sak semen stok pengaman ikut basah.' : 'Semen yang baru datang ikut basah.'}`,
    options: [
      { label: 'Pompa dan karung pasir yang sudah disiapkan', requires: { risk: 'r_banjir' }, effect: () => ({ cost: S(12), siteFix: ['banjir'] }),
        feedback: 'Pompa dan saluran sementara dari risk register menurunkan genangan dalam beberapa jam.', materi: 'tata' },
      { label: 'Pindahkan fasilitas ke tanah yang lebih tinggi', effect: () => ({ cost: S(40), siteFix: ['banjir'], siteLog: { flood: 1, moved: 1 }, mods: [{ acts: 'all', factor: 0.85, weeks: 1 }] }),
        feedback: 'Fasilitas aman untuk sisa proyek, tetapi material yang basah dan pemindahan adalah harga dari denah yang tidak membaca kontur.', materi: 'tata' },
      { label: 'Keringkan dan pakai material yang masih bisa', effect: () => ({ quality: -15, stockout: 1, siteLog: { flood: 1, ignored: 1 } }),
        feedback: 'Semen yang pernah basah menggumpal dan menurunkan mutu beton. Genangan akan datang lagi.', materi: 'mutu' },
    ],
  });

  E.push({
    id: id('toilet'), title: 'Pekerja hilang waktu ke toilet yang jauh', from: 'Mandor', to: ['pelaksana', 'pm'],
    week: [at(0.25), at(0.6)], when: (s) => bad(s, 'toilet') && struct.some((a) => active(s, a)),
    text: () => 'Toilet pekerja ada di ujung tapak. Pekerja butuh hampir 20 menit pulang pergi, sebagian buang air sembarangan di lantai yang sedang dikerjakan.',
    options: [
      { label: 'Tambah toilet portabel di dekat gedung', effect: () => ({ cost: S(8), siteFix: ['toilet'] }),
        feedback: 'Toilet dekat area kerja menjaga produktivitas dan kebersihan.', materi: 'tata' },
      { label: 'Biarkan', effect: () => ({ morale: -8, siteLog: { ignored: 1 }, mods: [{ acts: struct, factor: 0.93, weeks: 4 }] }),
        feedback: 'Kehilangan beberapa persen jam kerja setiap hari menumpuk menjadi minggu.', materi: 'sdm' },
    ],
  });

  if (zone) {
    const za = zone.act;
    const zname = (t.activities.find((a) => a.id === za) || {}).name || 'pekerjaan berikutnya';
    E.push({
      id: id('pindah'), title: `Fasilitas berdiri di ${zone.name}`, from: 'Kepala Lapangan', to: ['pelaksana', 'pm', 'gudang'],
      when: (s) => bad(s, 'pindah') && ready(s, za),
      text: () => `Paket "${zname}" siap dimulai, tetapi area ${zone.name} masih ditempati fasilitas sementara. Fasilitas harus dibongkar dan dipindah dulu.`,
      options: [
        { label: 'Bongkar dan pindahkan fasilitas', effect: () => ({ cost: S(35), siteFix: ['pindah'], siteLog: { moved: 1 }, mods: [{ acts: [za], factor: 0.3, weeks: 1 }] }),
          feedback: 'Pekerjaan bisa jalan, tetapi bongkar pasang fasilitas adalah biaya yang tidak perlu bila denah membaca urutan pekerjaan.', materi: 'tata' },
        { label: 'Kerjakan bagian lain dulu, fasilitas tetap', effect: () => ({ siteLog: { ignored: 1 }, mods: [{ acts: [za], factor: 0.5, weeks: 3 }] }),
          feedback: 'Pekerjaan berjalan setengah kecepatan selama area tidak bebas.', materi: 'jadwal' },
      ],
    });
  }

  if (spec.building.basement) {
    E.push({
      id: id('galian'), title: 'Retak tanah di tepi galian basement', from: 'Ahli geoteknik', to: ['pelaksana', 'pm', 'gudang'],
      when: (s) => bad(s, 'galian') && active(s, 'S3'),
      text: () => 'Retak memanjang muncul di permukaan tanah dekat dinding penahan. Inclinometer menunjukkan dinding bergerak 18 mm, melewati batas waspada. Tumpukan material berat persis di tepi galian.',
      options: [
        { label: 'Pindahkan tumpukan menjauh dan tambah strut', effect: () => ({ cost: S(60), siteFix: ['galian'], siteLog: { moved: 1 }, mods: [{ acts: ['S3'], factor: 0.6, weeks: 1 }] }),
          feedback: 'Beban tambahan (surcharge) di tepi galian harus dihitung dalam desain dinding penahan. Menjauhkannya adalah langkah paling cepat.', materi: 'k3' },
        { label: 'Batasi tumpukan dan pantau inclinometer harian', requires: { risk: 'r_k3' }, effect: () => ({ cost: S(20), siteFix: ['galian'], mods: [{ acts: ['S3'], factor: 0.85, weeks: 2 }] }),
          feedback: 'Pengawasan K3 dari risk register menahan pergerakan dalam batas aman.', materi: 'k3' },
        { label: 'Lanjutkan galian sesuai jadwal', effect: () => ({ siteLog: { ignored: 1 }, chain: { id: id('longsor'), in: 1 } }),
          feedback: 'Dinding penahan sudah memberi tanda. Mengabaikannya mempertaruhkan pekerja di dasar galian.', materi: 'k3' },
      ],
    });
    E.push({
      id: id('longsor'), title: 'Tepi galian longsor', from: 'HSE Officer', to: ['pm', 'pelaksana', 'gudang'], chainOnly: true, collapse: true,
      text: () => 'Sebagian dinding penahan bergeser dan tanah di belakangnya longsor ke dasar galian, membawa tumpukan material. Dua pekerja sempat lari, satu terluka. Pekerjaan dihentikan pengawas ketenagakerjaan.',
      options: [
        { label: 'Hentikan pekerjaan, evakuasi, dan investigasi', effect: () => ({ incidents: 1, cost: S(400), owner: -30, morale: -20, siteFix: ['galian'], siteLog: { collapse: 1 }, mods: [{ acts: ['S3', 'S4'], factor: 0.3, weeks: 3 }] }),
          feedback: 'Langkah yang benar setelah kecelakaan. Perbaikan dinding, waktu yang hilang, dan level ini dinyatakan gagal.', materi: 'k3' },
      ],
    });
  }

  if (spec.tc) {
    E.push({
      id: id('sutm'), title: 'PLN menegur: ujung jib dekat kabel SUTM', from: 'PLN UP3', to: ['pm', 'pelaksana'],
      when: (s) => bad(s, 'sutm') && (active(s, 'S2') || active(s, 'S3')),
      text: (s) => `Petugas PLN mengukur ujung jib tower crane hanya ${Math.max(0, s.site.tc.sutmGap)} m dari kabel SUTM 20 kV. Batas aman minimal 5 m.`,
      options: [
        { label: 'Pasang pembatas putar jib (slewing limiter)', effect: () => ({ cost: S(25), siteFix: ['sutm'], mods: [{ acts: ['S5'], factor: 0.92, weeks: 6 }] }),
          feedback: 'Zona putar dibatasi secara elektronik sehingga jib tidak bisa mendekati kabel. Siklus angkat sedikit lebih lambat.', materi: 'k3' },
        { label: 'Koordinasi PLN dan anemometer dari rencana risiko', requires: { risk: 'r_tc' }, effect: () => ({ cost: S(15), siteFix: ['sutm'] }),
          feedback: 'Koordinasi yang disiapkan sejak awal memungkinkan pengamanan kabel tanpa memperlambat pekerjaan.', materi: 'k3' },
        { label: 'Operator diminta hati-hati', effect: () => ({ siteLog: { ignored: 1 }, chain: { id: id('setrum'), in: 3 } }),
          feedback: 'Angin dan ayunan beban tidak bisa dikendalikan dengan kehati-hatian saja.', materi: 'k3' },
      ],
    });
    E.push({
      id: id('setrum'), title: 'Sling tower crane tersambar listrik SUTM', from: 'HSE Officer', to: ['pm', 'pelaksana', 'gudang'], chainOnly: true, collapse: true,
      text: () => 'Angin kencang mengayunkan sling ke dekat kabel SUTM dan terjadi loncatan listrik. Rigger di bawah terlempar dan dirawat, listrik kawasan padam. Pekerjaan dihentikan untuk investigasi.',
      options: [
        { label: 'Hentikan pekerjaan dan investigasi', effect: () => ({ incidents: 1, cost: S(300), owner: -35, morale: -20, siteFix: ['sutm'], siteLog: { collapse: 1 }, mods: [{ acts: 'all', factor: 0.4, weeks: 2 }] }),
          feedback: 'Kecelakaan listrik tegangan menengah hampir selalu fatal. Level ini dinyatakan gagal.', materi: 'k3' },
      ],
    });
    E.push({
      id: id('jangkau'), title: 'Tower crane tidak menjangkau seluruh lantai kerja', from: 'Kepala Lapangan', to: ['pelaksana', 'pm', 'gudang'],
      when: (s) => bad(s, 'jangkau') && (active(s, 'S4') || active(s, 'S5')),
      text: (s) => `${s.site.tc.cover < 1 ? `Jib ${s.site.tc.radius} m hanya mencapai ${Math.round(s.site.tc.cover * 4)} dari 4 sudut gedung.` : 'Stockyard besi di luar jangkauan jib.'} Bekisting dan besi untuk bagian yang tidak terjangkau harus dilangsir manual.`,
      options: [
        { label: 'Sewa mobile crane bantu', effect: () => ({ cost: S(90), siteFix: ['jangkau'] }),
          feedback: 'Alat bantu menutup celah jangkauan, tetapi sewanya bisa dihindari dengan posisi TC yang tepat.', materi: 'tata' },
        { label: 'Langsir manual', effect: () => ({ fatigue: 1, siteLog: { ignored: 1 }, mods: [{ acts: ['S4', 'S5'], factor: 0.8, weeks: 5 }] }),
          feedback: 'Tanpa biaya alat, tetapi siklus lantai melambat dan pekerja kelelahan.', materi: 'tata' },
      ],
    });
    E.push({
      id: id('ayun'), title: 'Beban tower crane melintas di atas orang', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'],
      when: (s) => bad(s, 'ayun') && active(s, 'S5'),
      text: (s) => `Konsultan mencatat bundel besi melintas di atas ${s.site.tc.over.join(' dan ')}. ${s.site.tc.over.some((x) => /RS/.test(x)) ? 'Direktur RS lama mengirim surat keberatan.' : ''}`,
      options: [
        { label: 'Atur zona larangan putar di sistem TC', effect: () => ({ cost: S(25), siteFix: ['ayun'], mods: [{ acts: ['S5'], factor: 0.9, weeks: 6 }] }),
          feedback: 'Zona larangan membuat beban memutar lebih jauh, tetapi tidak ada lagi beban di atas orang.', materi: 'k3' },
        { label: 'Pindahkan mess dan tutup jalur pejalan kaki', requires: { test: (s) => s.site.tc.over.includes(FAC.mess.short), reason: 'Mess tidak di bawah jib' }, effect: () => ({ cost: S(60), siteFix: ['ayun'], siteLog: { moved: 1 } }),
          feedback: 'Tempat orang berkumpul tidak boleh ada di bawah radius jib.', materi: 'tata' },
        { label: 'Lanjutkan, operator diminta berhati-hati', effect: () => ({ owner: -20, siteLog: { ignored: 1 } }),
          feedback: 'Beban di atas orang adalah pelanggaran dasar K3 pesawat angkat.', materi: 'k3' },
      ],
    });
  }

  E.push(...commonEvents(key, {
    S, at, id, L, main: struct, mainLast: struct[struct.length - 1], finishIds: L === 1 ? ['S7', 'S9'] : ['S8', 'S10'], contract: g.contract,
    rainTitle: 'Hujan deras 5 hari saat jadwal cor',
    rainText: 'Prakiraan cuaca menunjukkan hujan deras selama 5 hari. Pengecoran sudah dijadwalkan dengan pemasok beton siap pakai.',
    rainBadFeedback: 'Jadwal aman, tetapi air hujan menaikkan faktor air semen dan mutu beton berisiko tidak tercapai.',
    qualityTitle: 'Uji silinder beton di bawah mutu rencana', qualityText: 'Uji tekan umur 28 hari untuk beton yang dicor saat hujan hanya mencapai 80 persen mutu rencana.',
    qualityFix: 'Core drill dan perkuatan',
    changeTitle: L === 1 ? 'Owner minta tambahan ruang guru' : 'Owner minta tambahan ruang isolasi bertekanan negatif',
    changeText: L === 1 ? 'Owner meminta tambahan satu ruang guru di lantai 3.' : 'Owner meminta dua ruang isolasi bertekanan negatif di lantai 5.',
    accidentTitle: 'Pekerja terjatuh dari perancah', accidentText: 'Seorang pekerja terjatuh dari perancah setelah beberapa minggu lembur.',
  }));
  void hasRisk;
  return E;
}

export const SITE_EVENTS = Object.fromEntries(Object.entries(SITES).map(([key, t]) => [key, siteEvents(key, t)]));
