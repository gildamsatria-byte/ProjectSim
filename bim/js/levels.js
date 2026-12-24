// Data level BIMSim: tiga jalur peran × 7 level. Setiap level adalah tabel keputusan dengan kunci jawaban (ans),
// alasan per baris (why), dan kriteria penilaian (groups). Mesin penilaiannya ada di engine.js.
//
// Penyederhanaan untuk pembelajaran: kode penamaan, status, dan revisi mengikuti pola ISO 19650-2 dan Lampiran
// Nasional Inggris (UK NA) yang lazim dipakai di Indonesia; kode proyek, nama perusahaan, dan isi EIR adalah contoh.

const ACUAN = {
  iso2: 'ISO 19650-2:2018 (penyerahan informasi tahap pelaksanaan aset)',
  iso1: 'ISO 19650-1:2018 (konsep dan prinsip manajemen informasi)',
  na: 'ISO 19650-2 Lampiran Nasional UK (konvensi penamaan, kode status, dan revisi)',
  ifc: 'ISO 16739-1:2018 (IFC4) dan buildingSMART Property Set (Pset_*Common)',
  loin: 'ISO 7817-1:2024 / EN 17412-1 (Level of Information Need)',
  sec: 'ISO 19650-5:2020 (pendekatan keamanan informasi)',
  pupr: 'Permen PUPR No. 22/PRT/M/2018 (BIM untuk bangunan gedung negara)',
  bgh: 'Permen PUPR No. 21/2021 (Bangunan Gedung Hijau)',
};

/* ---------------- pilihan bersama ---------------- */

export const OPTS = {
  ifc: [
    ['IfcWall', 'IfcWall (dinding)'], ['IfcSlab', 'IfcSlab (pelat)'], ['IfcColumn', 'IfcColumn (kolom)'], ['IfcBeam', 'IfcBeam (balok)'],
    ['IfcFooting', 'IfcFooting (pondasi telapak/menerus)'], ['IfcDoor', 'IfcDoor (pintu)'], ['IfcWindow', 'IfcWindow (jendela)'], ['IfcRoof', 'IfcRoof (atap)'],
    ['IfcCovering', 'IfcCovering (plafon, lantai finishing)'], ['IfcSpace', 'IfcSpace (ruang)'], ['IfcStair', 'IfcStair (tangga)'],
    ['IfcDuctSegment', 'IfcDuctSegment (ducting)'], ['IfcAirTerminal', 'IfcAirTerminal (diffuser, grille)'], ['IfcDamper', 'IfcDamper (damper)'],
    ['IfcPipeSegment', 'IfcPipeSegment (pipa)'], ['IfcSanitaryTerminal', 'IfcSanitaryTerminal (kloset, wastafel)'],
    ['IfcFireSuppressionTerminal', 'IfcFireSuppressionTerminal (kepala sprinkler)'], ['IfcCableCarrierSegment', 'IfcCableCarrierSegment (kabel tray)'],
    ['IfcLightFixture', 'IfcLightFixture (lampu)'], ['IfcBuildingElementProxy', 'IfcBuildingElementProxy (proxy/generik)'],
  ],
  yn: [['ya', 'Ya (TRUE)'], ['tidak', 'Tidak (FALSE)']],
  fr: [['-', 'Tidak disyaratkan'], ['60', '60 menit'], ['120', '120 menit']],
  sys: [['SA', 'Udara pasok (supply air)'], ['RA', 'Udara balik (return air)'], ['CW', 'Air bersih (domestic water)'], ['SAN', 'Air kotor / sanitasi'], ['FP', 'Proteksi kebakaran (sprinkler)'], ['LGT', 'Pencahayaan'], ['PWR', 'Daya listrik']],
  temuan: [
    ['ok', 'Tidak ada masalah'], ['kelas', 'Kategori/kelas salah (proxy, generic)'], ['lantai', 'Level salah atau lintas lantai'],
    ['dobel', 'Elemen ganda/bertumpuk'], ['properti', 'Properti wajib kosong/salah'], ['nama', 'Nama tipe/ruang tidak sesuai standar'],
    ['geometri', 'Geometri/sambungan tidak benar'], ['acuan', 'Grid/titik acuan antar model tidak sama'],
  ],
  status: [['asli', 'Clash asli → buat issue'], ['toleransi', 'Dalam toleransi → abaikan'], ['duplikat', 'Duplikat clash lain'], ['sengaja', 'Sesuai desain (ada bukaan/sleeve)'], ['sementara', 'Objek sementara/placeholder']],
  tim: [['ars', 'Arsitektur'], ['str', 'Struktur'], ['mek', 'Mekanikal (HVAC)'], ['plb', 'Plumbing'], ['ele', 'Elektrikal'], ['fp', 'Proteksi kebakaran']],
  prio: [['tinggi', 'Tinggi'], ['sedang', 'Sedang'], ['rendah', 'Rendah']],
  qc: [['terima', 'Terima'], ['tolak', 'Tolak / kembalikan']],
  alasanQc: [['nama', 'Penamaan tidak sesuai'], ['status', 'Kode status salah'], ['revisi', 'Kode revisi salah'], ['format', 'Format file tidak sesuai EIR'], ['koordinat', 'Titik acuan/koordinat bergeser'], ['loin', 'Informasi (LOIN) belum lengkap']],
  vol: [['GA', 'GA · Gedung A'], ['GB', 'GB · Gedung B'], ['ST', 'ST · Tapak/luar gedung'], ['ZZ', 'ZZ · Lebih dari satu gedung'], ['XX', 'XX · Tidak berlaku']],
  lvl: [['00', '00 · Lantai dasar'], ['01', '01 · Lantai 1 (di atas dasar)'], ['02', '02 · Lantai 2'], ['RF', 'RF · Atap'], ['ZZ', 'ZZ · Lebih dari satu lantai'], ['XX', 'XX · Tidak berlaku']],
  tipe: [['M3', 'M3 · Model 3D'], ['DR', 'DR · Gambar'], ['SP', 'SP · Spesifikasi'], ['SH', 'SH · Jadwal (schedule)'], ['RP', 'RP · Laporan']],
  peran: [['A', 'A · Arsitek'], ['I', 'I · Interior'], ['L', 'L · Lanskap'], ['S', 'S · Struktur'], ['M', 'M · Mekanikal']],
  masuk: [['ya', 'Masuk jadwal'], ['tidak', 'Tidak masuk']],
  timMidp: [['srv', 'Survei'], ['ars', 'Arsitektur'], ['str', 'Struktur'], ['mek', 'MEP'], ['bim', 'Koordinasi BIM']],
};

const rowsSet = (...ids) => (row) => ids.includes(row.id);
const issueRows = (row) => row.ans.temuan !== 'ok';
const okRows = (row) => row.ans.temuan === 'ok';
const asliRows = (row) => row.ans.status === 'asli';
const bukanRows = (row) => row.ans.status !== 'asli';

/* ---------------- kolom per jenis level ---------------- */

const COL = {
  kelas: { f: 'kelas', label: 'Kelas IFC', opts: OPTS.ifc },
  ext: { f: 'ext', label: 'IsExternal', opts: OPTS.yn },
  lb: { f: 'lb', label: 'LoadBearing', opts: OPTS.yn },
  fr: { f: 'fr', label: 'FireRating', opts: OPTS.fr },
  sys: { f: 'sys', label: 'Sistem', opts: OPTS.sys },
  temuan: { f: 'temuan', label: 'Temuan', opts: OPTS.temuan },
  status: { f: 'status', label: 'Status clash', opts: OPTS.status },
  tim: { f: 'tim', label: 'Tim yang memperbaiki', opts: OPTS.tim, need: { f: 'status', v: 'asli' } },
  prio: { f: 'prio', label: 'Prioritas', opts: OPTS.prio, need: { f: 'status', v: 'asli' } },
  qc: { f: 'qc', label: 'Keputusan', opts: OPTS.qc },
  alasan: { f: 'alasan', label: 'Alasan', opts: OPTS.alasanQc, need: { f: 'qc', v: 'tolak' } },
  vol: { f: 'vol', label: 'Volume', opts: OPTS.vol },
  lvl: { f: 'lvl', label: 'Level', opts: OPTS.lvl },
  tipe: { f: 'tipe', label: 'Tipe', opts: OPTS.tipe },
  peran: { f: 'peran', label: 'Peran', opts: OPTS.peran },
  masuk: { f: 'masuk', label: 'Dalam jadwal?', opts: OPTS.masuk },
  timMidp: { f: 'tim', label: 'Tim penyusun', opts: OPTS.timMidp, need: { f: 'masuk', v: 'ya' } },
};
const msCol = (list) => ({ f: 'ms', label: 'Milestone', opts: list, need: { f: 'masuk', v: 'ya' } });
const pilih = (opts) => ({ f: 'pilih', label: 'Isi BEP', opts });

// kriteria baku untuk level review, QC, dan clash
const G_REVIEW = (maksIssue = 75) => [
  { id: 'temuan', judul: 'Masalah yang ditemukan', maks: maksIssue, f: ['temuan'], rows: issueRows, halfAny: ['ok'], unit: 'masalah', syarat: 'setiap masalah ditandai dengan jenis yang tepat',
    jelas: 'Masalah yang ditandai dengan jenis yang salah tetap mendapat setengah poin, karena modeller masih diarahkan ke elemen yang benar, tetapi perbaikannya bisa keliru.', acuan: `${ACUAN.iso2} butir 5.6.3 (pemeriksaan informasi sebelum dibagikan)` },
  { id: 'palsu', judul: 'Elemen yang sudah benar tidak ditandai', maks: 100 - maksIssue, f: ['temuan'], rows: okRows, unit: 'elemen', syarat: 'elemen yang benar ditandai "Tidak ada masalah"',
    jelas: 'Tanda palsu membuang waktu tim lain dan membuat daftar temuan tidak dipercaya.', acuan: ACUAN.iso2 },
];
const G_QC = (acuanX = ACUAN.na) => [
  { id: 'tolak', judul: 'Yang tidak sesuai ditolak', maks: 35, f: ['qc'], rows: (r) => r.ans.qc === 'tolak', unit: 'keputusan', syarat: 'setiap yang tidak sesuai ditolak',
    jelas: 'Yang lolos padahal salah akan dipakai pihak lain sebagai acuan.', acuan: `${ACUAN.iso2} butir 5.6.3 dan 5.7 (pemeriksaan dan persetujuan informasi); ${acuanX}` },
  { id: 'terima', judul: 'Yang sudah sesuai diterima', maks: 30, f: ['qc'], rows: (r) => r.ans.qc === 'terima', unit: 'keputusan', syarat: 'setiap yang sesuai diterima',
    jelas: 'Menolak yang sudah benar menghambat koordinasi dan membuat tim kehilangan kepercayaan pada pemeriksaan.', acuan: `${ACUAN.iso2} butir 5.6.3 dan 5.7` },
  { id: 'alasan', judul: 'Alasan penolakan', maks: 35, f: ['alasan'], rows: (r) => r.ans.alasan !== undefined, unit: 'alasan', syarat: 'alasan penolakan menunjuk masalah yang sebenarnya',
    jelas: 'Penolakan tanpa alasan yang tepat membuat tim pengirim memperbaiki hal yang salah dan mengirim ulang container yang masih bermasalah.', acuan: acuanX },
];

/* ---------------- denah sederhana untuk level review dan clash ---------------- */
// W × D dalam meter, rooms: [x, y, w, h, nama]. Baris memakai at: [x, y] sebagai penanda.

const PLAN_KLINIK = { W: 24, D: 14, rooms: [[0, 0, 8, 6, 'R. Periksa'], [8, 0, 8, 6, 'R. Tindakan'], [16, 0, 8, 6, 'R. Konsultasi'], [0, 6, 24, 2.4, 'Koridor'], [0, 8.4, 6, 5.6, 'Ruang tanpa nama'], [6, 8.4, 10, 5.6, 'R. Tunggu'], [16, 8.4, 8, 5.6, 'Farmasi']] };
const PLAN_KANTOR = { W: 32, D: 18, rooms: [[0, 0, 12, 18, 'Area kerja'], [12, 0, 8, 6, 'Shaft & toilet'], [12, 6, 8, 12, 'Core lift'], [20, 0, 12, 7, 'R. AHU'], [20, 7, 12, 11, 'Area kerja']] };
const PLAN_RUMAH = { W: 10, D: 12, rooms: [[0, 0, 6, 5, 'R. Tamu'], [6, 0, 4, 5, 'K. Tidur 1'], [0, 5, 4, 4, 'Tangga'], [4, 5, 6, 4, 'R. Keluarga'], [0, 9, 5, 3, 'Dapur'], [5, 9, 5, 3, 'K. Mandi']] };
const PLAN_RUKO = { W: 12, D: 20, rooms: [[0, 0, 12, 9, 'Toko'], [0, 9, 4, 5, 'Tangga'], [4, 9, 8, 5, 'Gudang'], [0, 14, 6, 6, 'Dapur'], [6, 14, 6, 6, 'K. Mandi']] };
const PLAN_TOWER = { W: 48, D: 30, rooms: [[0, 0, 18, 30, 'Lantai tipikal'], [18, 0, 12, 12, 'Core lift & shaft'], [18, 12, 12, 8, 'Tangga darurat'], [18, 20, 12, 10, 'R. AHU'], [30, 0, 18, 30, 'Lantai tipikal']] };

/* =====================================================================================
 * JALUR BIM MODELLER
 * ===================================================================================== */

const MOD = {
  'bim-mod1': {
    kind: 'ifc', icon: '🏠', title: 'Rumah tipe 36: kelas IFC', short: 'Kelas IFC tiap elemen',
    brief: 'Anda memodelkan rumah tipe 36 untuk program perumahan. Pemberi tugas meminta model diserahkan dalam IFC4 supaya bisa dibuka di software apa pun. Sebelum ekspor, tetapkan kelas IFC setiap elemen. Elemen yang jatuh ke proxy tidak bisa dihitung volumenya dan tidak bisa dicek otomatis.',
    info: [['EIR', 'Model diserahkan dalam IFC4. Tidak boleh ada IfcBuildingElementProxy.'], ['Tips', 'Kelas IFC menjelaskan apa elemen itu, bukan dari bahan apa atau di software mana elemen itu dibuat.']],
    cols: [COL.kelas],
    rows: [
      { id: 'e1', name: 'Dinding bata luar 15 cm', meta: 'Dimodel dengan alat dinding, tinggi 3,2 m', ans: { kelas: 'IfcWall' }, why: 'Dinding apa pun bahannya adalah IfcWall.' },
      { id: 'e2', name: 'Pondasi batu kali menerus', meta: 'Dimodel dengan alat balok karena bentuknya memanjang', ans: { kelas: 'IfcFooting' }, why: 'Fungsinya pondasi, jadi IfcFooting, walaupun dibuat dengan alat balok.' },
      { id: 'e3', name: 'Kolom praktis 15 × 15 cm', meta: 'Beton bertulang, tiap sudut dinding', ans: { kelas: 'IfcColumn' }, why: 'Kolom praktis tetap IfcColumn.' },
      { id: 'e4', name: 'Balok ring 15 × 20 cm', meta: 'Di atas dinding, menopang kuda-kuda', ans: { kelas: 'IfcBeam' }, why: 'Ring balok adalah IfcBeam.' },
      { id: 'e5', name: 'Pelat lantai teras', meta: 'Beton 12 cm di atas tanah', ans: { kelas: 'IfcSlab' }, why: 'Pelat lantai adalah IfcSlab.' },
      { id: 'e6', name: 'Pintu utama kayu', meta: 'Satu daun 90 × 210 cm', ans: { kelas: 'IfcDoor' }, why: 'Pintu adalah IfcDoor, bukan bagian dinding.' },
      { id: 'e7', name: 'Jendela nako dapur', meta: 'Kusen aluminium dengan kaca nako', ans: { kelas: 'IfcWindow' }, why: 'Jendela adalah IfcWindow.' },
      { id: 'e8', name: 'Penutup atap genteng + rangka baja ringan', meta: 'Dimodel sebagai satu objek atap', ans: { kelas: 'IfcRoof' }, why: 'Atap dimodel sebagai IfcRoof.' },
      { id: 'e9', name: 'Plafon gipsum', meta: 'Rangka hollow, tinggi 3,0 m', ans: { kelas: 'IfcCovering' }, why: 'Plafon adalah penutup (IfcCovering tipe CEILING), bukan pelat.' },
      { id: 'e10', name: 'Kamar Tidur 1', meta: 'Batas ruang (room) 3 × 3 m', ans: { kelas: 'IfcSpace' }, why: 'Ruang adalah IfcSpace, dipakai untuk luas dan daftar ruang.' },
    ],
    groups: [
      { id: 'struktur', judul: 'Elemen struktur', maks: 40, f: ['kelas'], rows: rowsSet('e2', 'e3', 'e4', 'e5'), unit: 'elemen', jelas: 'Elemen struktur dikenali dari fungsinya. Pondasi yang dibuat dengan alat balok tetap harus diekspor sebagai IfcFooting.', acuan: ACUAN.ifc },
      { id: 'arsitektur', judul: 'Elemen arsitektur', maks: 45, f: ['kelas'], rows: rowsSet('e1', 'e6', 'e7', 'e8', 'e9'), unit: 'elemen', jelas: 'Pintu dan jendela adalah elemen sendiri yang menempel di dinding. Plafon adalah IfcCovering, bukan IfcSlab.', acuan: ACUAN.ifc },
      { id: 'ruang', judul: 'Ruang', maks: 15, f: ['kelas'], rows: rowsSet('e10'), unit: 'ruang', jelas: 'Tanpa IfcSpace, luas ruang dan daftar ruang tidak bisa dibaca dari model.', acuan: ACUAN.ifc },
    ],
  },

  'bim-mod2': {
    kind: 'ifc', icon: '🏪', title: 'Ruko 2 lantai: properti wajib', short: 'IsExternal, LoadBearing, FireRating',
    brief: 'Model ruko dua lantai Anda akan dipakai untuk menghitung volume dan memeriksa keselamatan kebakaran. EIR meminta tiga properti dari Pset_*Common: IsExternal, LoadBearing, dan FireRating. Lengkapi kelas IFC dan properti yang diminta untuk setiap elemen.',
    info: [['EIR properti', 'Dinding: IsExternal, LoadBearing, FireRating. Kolom dan pelat: LoadBearing. Pintu: IsExternal, FireRating.'], ['Proteksi kebakaran', 'Dinding pemisah antarunit ruko dan dinding tangga: tahan api 120 menit. Pintu ke tangga: 60 menit. Elemen lain tidak disyaratkan.'], ['Struktur', 'Rangka beton bertulang. Dinding bata hanya pengisi, tidak memikul beban.']],
    cols: [COL.kelas, COL.ext, COL.lb, COL.fr],
    capMsg: 'Rating api dinding kompartemen atau dinding tangga salah, jadi skor dibatasi 70. Pemeriksaan keselamatan kebakaran membaca FireRating langsung dari model.',
    rows: [
      { id: 'w1', name: 'Dinding fasad depan', meta: 'Bata 15 cm, di antara kolom', ans: { kelas: 'IfcWall', ext: 'ya', lb: 'tidak', fr: '-' }, why: 'Dinding luar, pengisi rangka beton, tidak disyaratkan tahan api.' },
      { id: 'w2', name: 'Dinding pemisah antarunit', meta: 'Bata 1 batu (23 cm) di as kolom', ans: { kelas: 'IfcWall', ext: 'tidak', lb: 'tidak', fr: '120' }, why: 'Dinding kompartemen antarunit wajib 120 menit.', kritis: 'fr' },
      { id: 'w3', name: 'Partisi kamar mandi', meta: 'Gipsum rangka metal', ans: { kelas: 'IfcWall', ext: 'tidak', lb: 'tidak', fr: '-' }, why: 'Partisi dalam biasa.' },
      { id: 'w4', name: 'Dinding beton tangga', meta: 'Shear wall 20 cm mengelilingi tangga', ans: { kelas: 'IfcWall', ext: 'tidak', lb: 'ya', fr: '120' }, why: 'Dinding beton struktural (shear wall) dan dinding tangga 120 menit.', kritis: 'fr' },
      { id: 'c1', name: 'Kolom K1 40 × 40', meta: 'Beton bertulang lantai 1', ans: { kelas: 'IfcColumn', lb: 'ya' }, why: 'Kolom struktur memikul beban.' },
      { id: 's1', name: 'Pelat lantai 2', meta: 'Beton 12 cm', ans: { kelas: 'IfcSlab', lb: 'ya' }, why: 'Pelat struktur memikul beban.' },
      { id: 'd1', name: 'Pintu besi ke tangga', meta: 'Pintu tahan api dengan door closer', ans: { kelas: 'IfcDoor', ext: 'tidak', fr: '60' }, why: 'Pintu ke tangga 60 menit sesuai EIR.' },
      { id: 'd2', name: 'Rolling door depan', meta: 'Lebar 4 m', ans: { kelas: 'IfcDoor', ext: 'ya', fr: '-' }, why: 'Pintu luar, tidak disyaratkan tahan api.' },
    ],
    groups: [
      { id: 'kelas', judul: 'Kelas IFC', maks: 20, f: ['kelas'], unit: 'elemen', jelas: 'Rolling door tetap IfcDoor dan shear wall tetap IfcWall.', acuan: ACUAN.ifc },
      { id: 'ext', judul: 'IsExternal', maks: 20, f: ['ext'], unit: 'properti', jelas: 'IsExternal = TRUE untuk elemen yang berbatasan dengan udara luar. Dipakai untuk hitungan selubung dan energi.', acuan: `${ACUAN.ifc} (Pset_WallCommon, Pset_DoorCommon)` },
      { id: 'lb', judul: 'LoadBearing', maks: 25, f: ['lb'], unit: 'properti', jelas: 'Dinding bata pengisi pada rangka beton tidak memikul beban. Shear wall, kolom, dan pelat memikul beban.', acuan: `${ACUAN.ifc} (Pset_WallCommon, Pset_ColumnCommon, Pset_SlabCommon)` },
      { id: 'fr', judul: 'FireRating', maks: 35, f: ['fr'], unit: 'properti', jelas: 'FireRating diisi sesuai syarat proteksi kebakaran di EIR. Dinding kompartemen dan tangga adalah pemisah api utama.', acuan: `${ACUAN.ifc}; Permen PU No. 26/PRT/M/2008 (proteksi pasif)` },
    ],
  },

  'bim-mod3': {
    kind: 'review', icon: '🏥', title: 'Klinik pratama: cek model sendiri', short: 'Review model arsitektur sebelum dibagikan',
    brief: 'Model arsitektur klinik pratama Anda akan dibagikan ke tim struktur dan MEP besok. Periksa sepuluh elemen yang ditandai alat pemeriksa model, lalu tentukan apakah tiap elemen bermasalah dan apa jenis masalahnya. Elemen yang benar cukup ditandai "Tidak ada masalah".',
    info: [['Standar tipe', 'Nama tipe diawali kode disiplin, mis. ARS_DND_Bata150, ARS_JDL_Nako60.'], ['Properti', 'Pintu ke koridor evakuasi wajib FireRating 60. Semua ruang wajib nama dan nomor.'], ['Level', 'Lt1 ±0,00, Lt2 +4,00.']],
    plan: PLAN_KLINIK,
    cols: [COL.temuan],
    rows: [
      { id: 'r1', name: 'W-101 Dinding luar utara', meta: 'Tipe ARS_DND_Bata150 · Level Lt1 · IsExternal TRUE', at: [4, 0], ans: { temuan: 'ok' }, why: 'Kategori, tipe, level, dan properti sudah benar.' },
      { id: 'r2', name: 'W-102 Dinding luar timur', meta: 'Kategori Generic Model · Tipe "Generic - 200mm"', at: [24, 3], ans: { temuan: 'kelas' }, why: 'Generic Model diekspor sebagai proxy, jadi tidak terbaca sebagai dinding.' },
      { id: 'r3', name: 'D-103 Pintu R. Periksa', meta: 'Level Lt2 dengan offset −4,00 m', at: [4, 6], ans: { temuan: 'lantai' }, why: 'Pintu di lantai 1 harus berinduk ke Lt1, bukan Lt2 dengan offset negatif.' },
      { id: 'r4', name: 'W-104b Dinding koridor', meta: 'Tepat di posisi W-104, tipe sama, panjang sama', at: [12, 8.4], ans: { temuan: 'dobel' }, why: 'Dua dinding bertumpuk menggandakan volume dan memicu clash palsu.' },
      { id: 'r5', name: 'R-105 Ruang', meta: 'Nama "Room", tanpa nomor, luas 33,6 m²', at: [3, 11], ans: { temuan: 'nama' }, why: 'Ruang wajib nama dan nomor sesuai daftar ruang.' },
      { id: 'r6', name: 'D-106 Pintu R. Tindakan', meta: 'Membuka ke koridor evakuasi · FireRating kosong', at: [12, 6], ans: { temuan: 'properti' }, why: 'Pintu ke koridor evakuasi wajib FireRating 60.' },
      { id: 'r7', name: 'S-107 Pelat lantai Lt1', meta: 'Tipe ARS_LNT_Keramik · Level Lt1', at: [12, 4], ans: { temuan: 'ok' }, why: 'Lantai finishing sudah benar.' },
      { id: 'r8', name: 'WN-108 Jendela R. Konsultasi', meta: 'Tipe "Window 1" · Level Lt1', at: [20, 0], ans: { temuan: 'nama' }, why: 'Nama tipe tidak mengikuti standar ARS_JDL_….' },
      { id: 'r9', name: 'W-109 Partisi R. Konsultasi', meta: 'Berhenti 30 cm di bawah pelat atas · syarat kedap suara', at: [16, 3], ans: { temuan: 'geometri' }, why: 'Partisi kedap suara harus menerus sampai pelat. Celah 30 cm meloloskan suara.' },
      { id: 'r10', name: 'C-110 Kolom dekoratif lobi', meta: 'Kategori Column (arsitektur) · Level Lt1', at: [10, 12], ans: { temuan: 'ok' }, why: 'Kolom arsitektur dekoratif boleh, kategori dan level benar.' },
    ],
    groups: G_REVIEW(),
  },

  'bim-mod4': {
    kind: 'naming', icon: '🏫', title: 'Sekolah 2 gedung: nama container', short: 'Konvensi penamaan sebelum unggah',
    brief: 'Anda modeller di PT Rancang Cipta (kode RCG), konsultan arsitektur, interior, dan lanskap untuk sekolah dengan Gedung A dan Gedung B. Sebelum mengunggah ke CDE, setiap file harus diberi nama sesuai konvensi proyek. Lengkapi volume, level, tipe, dan peran untuk tujuh file berikut.',
    info: [['Pola', 'Proyek-Pembuat-Volume-Level-Tipe-Peran-Nomor, mis. SKL-RCG-GA-01-DR-A-0001'], ['Volume', 'GA Gedung A, GB Gedung B, ST tapak/luar gedung, ZZ lebih dari satu gedung, XX tidak berlaku.'], ['Level', '00 dasar, 01, 02, RF atap, ZZ lebih dari satu lantai, XX tidak berlaku (dokumen yang tidak terikat lantai).'], ['Tipe', 'M3 model 3D, DR gambar, SP spesifikasi, SH jadwal, RP laporan.']],
    naming: { proyek: 'SKL', pembuat: 'RCG' },
    cols: [COL.vol, COL.lvl, COL.tipe, COL.peran],
    rows: [
      { id: 'f1', name: 'Model arsitektur Gedung A, semua lantai', meta: 'File .rvt dan .ifc', ans: { vol: 'GA', lvl: 'ZZ', tipe: 'M3', peran: 'A' }, why: 'SKL-RCG-GA-ZZ-M3-A: satu gedung, banyak lantai, model 3D, arsitek.' },
      { id: 'f2', name: 'Denah lantai 1 Gedung B', meta: 'PDF gambar kerja', ans: { vol: 'GB', lvl: '01', tipe: 'DR', peran: 'A' }, why: 'SKL-RCG-GB-01-DR-A.' },
      { id: 'f3', name: 'Model lanskap halaman sekolah', meta: 'Taman, perkerasan, dan pagar di luar gedung', ans: { vol: 'ST', lvl: '00', tipe: 'M3', peran: 'L' }, why: 'SKL-RCG-ST-00-M3-L: di luar gedung (tapak), di permukaan tanah, peran lanskap.' },
      { id: 'f4', name: 'Spesifikasi teknis finishing kedua gedung', meta: 'Dokumen spesifikasi', ans: { vol: 'ZZ', lvl: 'XX', tipe: 'SP', peran: 'A' }, why: 'SKL-RCG-ZZ-XX-SP-A: dua gedung, tidak terikat lantai.' },
      { id: 'f5', name: 'Jadwal pintu dan jendela Gedung A', meta: 'Tabel dari model', ans: { vol: 'GA', lvl: 'ZZ', tipe: 'SH', peran: 'A' }, why: 'SKL-RCG-GA-ZZ-SH-A: jadwal untuk semua lantai Gedung A.' },
      { id: 'f6', name: 'Model interior ruang kelas lantai 2 Gedung A', meta: 'Meja, papan tulis, finishing dinding', ans: { vol: 'GA', lvl: '02', tipe: 'M3', peran: 'I' }, why: 'SKL-RCG-GA-02-M3-I: peran interior.' },
      { id: 'f7', name: 'Denah atap Gedung B', meta: 'PDF gambar kerja', ans: { vol: 'GB', lvl: 'RF', tipe: 'DR', peran: 'A' }, why: 'SKL-RCG-GB-RF-DR-A.' },
    ],
    groups: [
      { id: 'vol', judul: 'Kode volume', maks: 25, f: ['vol'], unit: 'kode', jelas: 'Volume menunjukkan bagian aset yang dicakup file. Dokumen untuk dua gedung memakai ZZ, area luar gedung memakai ST.', acuan: ACUAN.na },
      { id: 'lvl', judul: 'Kode level', maks: 25, f: ['lvl'], unit: 'kode', jelas: 'Model satu gedung yang mencakup semua lantai memakai ZZ. Dokumen yang tidak terikat lantai, seperti spesifikasi, memakai XX.', acuan: ACUAN.na },
      { id: 'tipe', judul: 'Kode tipe', maks: 25, f: ['tipe'], unit: 'kode', jelas: 'Jadwal dari model memakai SH, bukan DR, walaupun dicetak.', acuan: ACUAN.na },
      { id: 'peran', judul: 'Kode peran', maks: 25, f: ['peran'], unit: 'kode', jelas: 'Satu perusahaan bisa memegang beberapa peran. Kode peran mengikuti disiplin isi file.', acuan: ACUAN.na },
    ],
  },

  'bim-mod5': {
    kind: 'review', icon: '🏢', title: 'Kantor 5 lantai: model MEP sebelum Shared', short: 'Review model MEP sendiri',
    brief: 'Anda modeller MEP. Model lantai 3 kantor akan naik dari WIP ke Shared untuk koordinasi minggu depan. Periksa sepuluh elemen yang ditandai, lalu tentukan masalahnya.',
    info: [['Standar tipe', 'Nama family diawali kode sistem, mis. MEP_LMP_Downlight12W.'], ['Properti', 'Semua pipa dan duct wajib System Type dan System Name.'], ['Aturan desain', 'Pipa air kotor gravitasi miring minimal 1%. Sistem duct harus tersambung sampai terminal.']],
    plan: PLAN_KANTOR,
    cols: [COL.temuan],
    rows: [
      { id: 'm1', name: 'Duct pasok SA-L3-01', meta: 'IfcDuctSegment · System SA-Lt3 · tersambung', at: [6, 3], ans: { temuan: 'ok' }, why: 'Kelas, sistem, dan sambungan benar.' },
      { id: 'm2', name: 'Pipa sprinkler cabang', meta: 'Kategori Generic Model', at: [6, 12], ans: { temuan: 'kelas' }, why: 'Pipa harus dimodel dengan kategori pipa supaya terbaca sebagai IfcPipeSegment.' },
      { id: 'm3', name: 'Kabel tray lantai 4', meta: 'Level Lt3, offset +4,20 m', at: [16, 9], ans: { temuan: 'lantai' }, why: 'Elemen lantai 4 harus berinduk ke Lt4, bukan Lt3 dengan offset besar.' },
      { id: 'm4', name: 'AHU-02', meta: 'Dua objek identik di titik yang sama', at: [26, 3], ans: { temuan: 'dobel' }, why: 'AHU ganda menggandakan daya listrik dan biaya di hitungan volume.' },
      { id: 'm5', name: 'Pipa air bersih riser', meta: 'System Type kosong · System Name kosong', at: [14, 2], ans: { temuan: 'properti' }, why: 'System Type dan System Name wajib untuk semua pipa.' },
      { id: 'm6', name: 'FCU-Lt3-07', meta: 'Family MEP_FCU_1200 · System CHW', at: [26, 12], ans: { temuan: 'ok' }, why: 'Benar.' },
      { id: 'm7', name: 'Duct ke diffuser ruang rapat', meta: 'Ujung duct berhenti 300 mm sebelum diffuser', at: [24, 15], ans: { temuan: 'geometri' }, why: 'Sistem terbuka: duct tidak tersambung ke terminal, jadi perhitungan aliran udara gagal.' },
      { id: 'm8', name: 'Lampu downlight', meta: 'Family "Family1"', at: [4, 15], ans: { temuan: 'nama' }, why: 'Nama family harus mengikuti standar MEP_LMP_….' },
      { id: 'm9', name: 'Pipa air kotor toilet', meta: 'Kemiringan 0%', at: [16, 4], ans: { temuan: 'geometri' }, why: 'Pipa gravitasi datar tidak mengalir. Minimal 1%.' },
      { id: 'm10', name: 'Panel listrik LP-3', meta: 'IfcElectricDistributionBoard · Level Lt3', at: [18, 14], ans: { temuan: 'ok' }, why: 'Benar.' },
    ],
    groups: G_REVIEW(),
  },

  'bim-mod6': {
    kind: 'ifc', icon: '🏨', title: 'Rumah sakit: pemetaan ekspor IFC MEP', short: 'Kelas IFC dan sistem MEP',
    brief: 'Ruang operasi rumah sakit tipe C akan diperiksa otomatis: jumlah pertukaran udara, jangkauan sprinkler, dan beban listrik. Pemeriksaan itu membaca kelas IFC dan sistem setiap elemen. Tetapkan keduanya untuk sepuluh elemen di ruang operasi.',
    info: [['EIR', 'IFC4 Reference View. Tidak boleh ada proxy. Setiap elemen MEP wajib terhubung ke sistemnya.'], ['Sistem', 'SA pasok, RA balik, CW air bersih, SAN air kotor, FP sprinkler, LGT pencahayaan, PWR daya.']],
    cols: [COL.kelas, COL.sys],
    capMsg: 'Elemen proteksi kebakaran atau udara ruang operasi salah kelas atau sistem, jadi skor dibatasi 70. Pemeriksaan otomatis ruang operasi tidak bisa membacanya.',
    rows: [
      { id: 'h1', name: 'Duct pasok ruang operasi', meta: 'Duct baja galvanis 600 × 400', ans: { kelas: 'IfcDuctSegment', sys: 'SA' }, why: 'Duct pasok, sistem SA.', kritis: ['kelas', 'sys'] },
      { id: 'h2', name: 'Diffuser laminar flow', meta: 'Di atas meja operasi', ans: { kelas: 'IfcAirTerminal', sys: 'SA' }, why: 'Terminal udara pasok.' },
      { id: 'h3', name: 'Grille udara balik', meta: 'Di dinding bawah, 4 sudut', ans: { kelas: 'IfcAirTerminal', sys: 'RA' }, why: 'Terminal udara balik.' },
      { id: 'h4', name: 'Fire damper', meta: 'Di duct yang menembus dinding kompartemen', ans: { kelas: 'IfcDamper', sys: 'SA' }, why: 'Damper adalah IfcDamper, bagian sistem duct pasok.' },
      { id: 'h5', name: 'Pipa air bersih wastafel bedah', meta: 'PPR Ø25', ans: { kelas: 'IfcPipeSegment', sys: 'CW' }, why: 'Pipa air bersih.' },
      { id: 'h6', name: 'Wastafel scrub bedah', meta: 'Tiga kran sensor', ans: { kelas: 'IfcSanitaryTerminal', sys: 'SAN' }, why: 'Peralatan sanitasi, dibuang ke sistem air kotor.' },
      { id: 'h7', name: 'Kepala sprinkler', meta: 'Pendent, 68 °C', ans: { kelas: 'IfcFireSuppressionTerminal', sys: 'FP' }, why: 'Terminal proteksi kebakaran.', kritis: ['kelas', 'sys'] },
      { id: 'h8', name: 'Pipa sprinkler', meta: 'Baja hitam Ø32', ans: { kelas: 'IfcPipeSegment', sys: 'FP' }, why: 'Pipa sistem sprinkler.', kritis: ['sys'] },
      { id: 'h9', name: 'Lampu operasi', meta: 'Lampu LED di atas meja', ans: { kelas: 'IfcLightFixture', sys: 'LGT' }, why: 'Armatur lampu.' },
      { id: 'h10', name: 'Kabel tray', meta: 'Di atas plafon koridor bedah', ans: { kelas: 'IfcCableCarrierSegment', sys: 'PWR' }, why: 'Pembawa kabel daya.' },
    ],
    groups: [
      { id: 'kelas', judul: 'Kelas IFC', maks: 55, f: ['kelas'], unit: 'elemen', jelas: 'Terminal (diffuser, sprinkler, wastafel, lampu) punya kelas sendiri, terpisah dari pipa dan duct yang melayaninya.', acuan: ACUAN.ifc },
      { id: 'sys', judul: 'Sistem', maks: 45, f: ['sys'], unit: 'elemen', jelas: 'Sistem menghubungkan elemen ke jaringannya. Fire damper ikut sistem duct tempatnya terpasang.', acuan: `${ACUAN.ifc} (IfcDistributionSystem)` },
    ],
  },

  'bim-mod7': {
    kind: 'qc', icon: '🏛️', title: 'Gedung negara: siap dibagikan (S1)?', short: 'Putuskan container mana yang naik ke Shared',
    brief: 'Anda modeller arsitektur untuk bangunan gedung negara 6 lantai (kode proyek BGN). Delapan container Anda menunggu naik dari WIP ke Shared dengan status S1 untuk koordinasi. Putuskan mana yang dibagikan dan mana yang ditahan, lalu beri alasan untuk yang ditahan.',
    info: [['Penamaan', 'BGN-RCG-Volume-Level-Tipe-Peran-Nomor. Level basement B1.'], ['Status', 'Modeller hanya mengusulkan S1 (untuk koordinasi). S2 sampai S4 dan A1 ke atas ditentukan pemeriksa dan pemberi tugas.'], ['EIR', 'IFC4 dan file asli. Titik acuan: titik survei bersama BGN-SP01. Dinding kompartemen wajib FireRating.']],
    cols: [{ ...COL.qc, label: 'Keputusan', opts: [['terima', 'Bagikan sebagai S1'], ['tolak', 'Tahan di WIP']] }, COL.alasan],
    capMsg: 'Model dengan titik acuan bergeser ikut dibagikan, jadi skor dibatasi 70. Semua model yang difederasikan dengannya akan meleset.',
    rows: [
      { id: 'q1', name: 'BGN-RCG-ZZ-ZZ-M3-A-0001', meta: 'Model lantai tipikal · cek properti 100% · titik acuan BGN-SP01 · IFC4 + .rvt', ans: { qc: 'terima' }, why: 'Semua syarat terpenuhi.' },
      { id: 'q2', name: 'BGN-RCG-ZZ-B1-M3-A-0002', meta: 'Model basement · 14 dinding kompartemen tanpa FireRating', ans: { qc: 'tolak', alasan: 'loin' }, why: 'Properti wajib belum lengkap.' },
      { id: 'q3', name: 'Denah Lt1 final revisi2.pdf', meta: 'Gambar denah lantai 1', ans: { qc: 'tolak', alasan: 'nama' }, why: 'Nama tidak mengikuti konvensi. Seharusnya BGN-RCG-ZZ-01-DR-A-….' },
      { id: 'q4', name: 'BGN-RCG-ZZ-ZZ-M3-A-0003', meta: 'Model fasad · titik acuan bergeser 2,5 m dari BGN-SP01', ans: { qc: 'tolak', alasan: 'koordinat' }, why: 'Model yang bergeser membuat federasi meleset.', kritis: 'qc' },
      { id: 'q5', name: 'BGN-RCG-ZZ-ZZ-M3-I-0001', meta: 'Model interior · hanya diekspor .skp', ans: { qc: 'tolak', alasan: 'format' }, why: 'EIR meminta IFC4 dan file asli.' },
      { id: 'q6', name: 'BGN-RCG-ZZ-ZZ-SH-A-0001', meta: 'Jadwal pintu · lolos semua cek', ans: { qc: 'terima' }, why: 'Siap dibagikan.' },
      { id: 'q7', name: 'BGN-RCG-ZZ-RF-M3-A-0004', meta: 'Model atap · metadata status diisi S4', ans: { qc: 'tolak', alasan: 'status' }, why: 'Modeller hanya mengusulkan S1. S4 (persetujuan tahap) bukan wewenang modeller.' },
      { id: 'q8', name: 'BGN-RCG-ST-00-M3-L-0001', meta: 'Model lanskap · lolos semua cek · IFC4 + .rvt', ans: { qc: 'terima' }, why: 'Siap dibagikan.' },
    ],
    groups: G_QC(),
  },
};

/* =====================================================================================
 * JALUR BIM COORDINATOR
 * ===================================================================================== */

const G_ASLI = (maks) => ({ id: 'asli', judul: 'Clash asli tertangkap', maks, f: ['status'], rows: asliRows, unit: 'clash asli', syarat: 'setiap clash asli dijadikan issue', jelas: 'Clash asli yang lolos akan ketahuan di lapangan sebagai bongkar pasang.', acuan: `${ACUAN.iso2} butir 5.6.3 (koordinasi informasi antar tim)` });
const G_BUKAN = (maks) => ({ id: 'bukan', judul: 'Clash bukan masalah dipilah tepat', maks, f: ['status'], rows: bukanRows, unit: 'clash', syarat: 'clash palsu dipilah menurut sebabnya', jelas: 'Clash dalam toleransi, bukaan yang direncanakan, duplikat, dan objek sementara tidak dijadikan issue, supaya rapat tidak tenggelam oleh issue palsu.', acuan: `${ACUAN.iso2} butir 5.6.3` });
const G_CLASH2 = [
  G_ASLI(30), G_BUKAN(30),
  { id: 'tim', judul: 'Tim yang memperbaiki', maks: 40, f: ['tim'], unit: 'clash asli', jelas: 'Aturan umum: elemen yang lebih mudah dipindah yang mengalah. Struktur paling jarang berpindah, pipa gravitasi didahulukan dari pipa bertekanan, duct besar didahulukan dari kabel tray.', acuan: 'Praktik koordinasi MEP; BEP proyek (matriks tanggung jawab)' },
];
const G_CLASH3 = [
  G_ASLI(20), G_BUKAN(30),
  { id: 'tim', judul: 'Tim yang memperbaiki', maks: 25, f: ['tim'], unit: 'clash asli', jelas: 'Elemen yang lebih mudah dipindah yang mengalah. Struktur dan jalur evakuasi dilindungi.', acuan: 'BEP proyek (matriks tanggung jawab)' },
  { id: 'prio', judul: 'Prioritas', maks: 25, f: ['prio'], unit: 'clash asli', jelas: 'Tinggi: menyangkut struktur, jalur evakuasi, ruang bebas yang diatur peraturan, atau dipasang dalam 2 minggu. Sedang: MEP lawan MEP yang dipasang lebih lama dari itu. Rendah: estetika dan finishing.', acuan: 'BEP proyek (aturan prioritas issue)' },
];
const CLASH_INFO = [['Toleransi', 'Hard clash di bawah 25 mm diabaikan.'], ['Bukaan', 'Penembusan yang sudah punya sleeve atau bukaan di model struktur bukan masalah.']];

const KOR = {
  'bim-kor1': {
    kind: 'clash', icon: '🏡', title: 'Rumah 2 lantai: pilah clash pertama', short: 'Mana clash asli, mana bukan',
    brief: 'Anda baru menjalankan clash detection pertama untuk rumah dua lantai. Hasilnya tujuh clash. Sebelum dibawa ke rapat, pilah mana yang asli dan mana yang tidak perlu dijadikan issue.',
    info: [...CLASH_INFO, ['Ruang bebas tangga', 'Minimal 2,0 m dari anak tangga ke elemen di atasnya.']],
    plan: PLAN_RUMAH,
    cols: [COL.status],
    capMsg: 'Ruang bebas tangga yang kurang dianggap bukan masalah, jadi skor dibatasi 70. Penghuni bisa terbentur balok setiap hari.',
    rows: [
      { id: 'k1', name: 'Balok B1 × pipa air kotor Ø100', meta: 'Pipa menembus balok di tengah bentang, tanpa sleeve', at: [3, 2.5], ans: { status: 'asli' }, why: 'Melubangi tengah bentang balok tanpa perencanaan melemahkan struktur.' },
      { id: 'k2', name: 'Dinding bata × kolom K2', meta: 'Tumpang 10 mm', at: [6, 5], ans: { status: 'toleransi' }, why: 'Di bawah toleransi 25 mm.' },
      { id: 'k3', name: 'Pipa air bersih Ø20 × dinding dapur', meta: 'Ada bukaan di model', at: [2, 9], ans: { status: 'sengaja' }, why: 'Penembusan sudah direncanakan.' },
      { id: 'k4', name: 'Balok B1 × pipa air kotor Ø100', meta: 'Tes "Struktur vs Plumbing (semua)", elemen sama dengan clash 1', at: [3.2, 2.7], ans: { status: 'duplikat' }, why: 'Elemen yang sama, terdeteksi dua tes berbeda.' },
      { id: 'k5', name: 'Tangga × balok lantai 2', meta: 'Ruang bebas kepala 1,7 m', at: [2, 7], ans: { status: 'asli' }, why: 'Kurang dari 2,0 m. Penghuni terbentur balok.', kritis: 'status' },
      { id: 'k6', name: 'Tandon "massa sementara" × pelat atap', meta: 'Kotak placeholder dari tim MEP', at: [8, 10], ans: { status: 'sementara' }, why: 'Objek sementara. Dicek ulang setelah tandon definitif dimodel.' },
      { id: 'k7', name: 'Downlight × plafon gipsum', meta: 'Lampu tertanam di plafon', at: [7, 7], ans: { status: 'sengaja' }, why: 'Lampu memang terpasang menembus plafon.' },
    ],
    groups: [G_ASLI(50), G_BUKAN(50)],
  },

  'bim-kor2': {
    kind: 'clash', icon: '🏬', title: 'Ruko 3 lantai: siapa yang memperbaiki', short: 'Status clash dan tim penanggung jawab',
    brief: 'Delapan clash muncul di model ruko tiga lantai. Pilah statusnya, lalu tugaskan setiap clash asli ke tim yang seharusnya memperbaiki.',
    info: [...CLASH_INFO, ['Aturan mengalah', 'Struktur paling jarang dipindah. Pipa gravitasi didahulukan dari pipa bertekanan. Duct besar didahulukan dari kabel tray.']],
    plan: PLAN_RUKO,
    cols: [COL.status, COL.tim],
    rows: [
      { id: 'k1', name: 'Duct AC 400 × 250 × balok induk 40/70', meta: 'Duct memotong badan balok', at: [6, 5], ans: { status: 'asli', tim: 'mek' }, why: 'Balok induk tidak dilubangi besar. Duct diturunkan di bawah balok.' },
      { id: 'k2', name: 'Pipa air kotor gravitasi × pipa air bersih', meta: 'Keduanya di plafon dapur', at: [3, 16], ans: { status: 'asli', tim: 'plb' }, why: 'Pipa air bersih bertekanan yang mengalah, keduanya tim plumbing.' },
      { id: 'k3', name: 'Kabel tray × duct AC', meta: 'Di atas plafon toko', at: [9, 4], ans: { status: 'asli', tim: 'ele' }, why: 'Kabel tray lebih fleksibel dari duct.' },
      { id: 'k4', name: 'Daun pintu darurat × kolom', meta: 'Daun pintu menabrak kolom saat dibuka 90°', at: [2, 13], ans: { status: 'asli', tim: 'ars' }, why: 'Arsitek menggeser pintu atau mengubah arah bukaan.' },
      { id: 'k5', name: 'Pipa sprinkler × balok anak', meta: 'Sleeve sudah ada di model struktur', at: [8, 11], ans: { status: 'sengaja' }, why: 'Penembusan sudah direncanakan.' },
      { id: 'k6', name: 'Dinding bata × pelat lantai 2', meta: 'Tumpang 5 mm', at: [4, 9], ans: { status: 'toleransi' }, why: 'Di bawah toleransi.' },
      { id: 'k7', name: 'Kolom K2 lantai 3 × kolom K2 lantai 2', meta: 'Kolom atas bergeser 150 mm, tidak bertumpu penuh', at: [12, 9], ans: { status: 'asli', tim: 'str' }, why: 'Kesalahan model struktur, kolom harus segaris.' },
      { id: 'k8', name: 'Duct AC × balok induk 40/70', meta: 'Elemen sama dengan clash 1, tes berbeda', at: [6.3, 5.3], ans: { status: 'duplikat' }, why: 'Duplikat clash 1.' },
    ],
    groups: G_CLASH2,
  },

  'bim-kor3': {
    kind: 'qc', icon: '🏫', title: 'Sekolah: QC container masuk Shared', short: 'Terima atau tolak kiriman tim',
    brief: 'Anda BIM Coordinator sekolah dua gedung. Sembilan container dari tim arsitektur (RCG), struktur (KST), dan MEP (MEP) masuk ke area Shared. Periksa setiap container terhadap konvensi proyek dan EIR, lalu terima atau tolak dengan alasan.',
    info: [['Penamaan', 'SKL-Pembuat-Volume-Level-Tipe-Peran-Nomor.'], ['Status', 'S0 WIP, S1 koordinasi, S2 informasi, S3 review dan komentar, S4 persetujuan tahap. Area Shared hanya menerima S1 sampai S4.'], ['Revisi', 'WIP memakai P01.01, P01.02, …. Shared memakai P01, P02, … tanpa angka di belakang titik.'], ['EIR', 'Model: IFC4 dan file asli. Dokumen: PDF. Titik acuan: titik survei SKL-SP01.']],
    cols: [COL.qc, COL.alasan],
    capMsg: 'Model dengan titik acuan bergeser diterima, jadi skor dibatasi 70. Semua clash dari model itu menjadi palsu.',
    rows: [
      { id: 'c1', name: 'SKL-KST-GA-ZZ-M3-S-0001', meta: 'S1 · P02 · IFC4 + .rvt · titik SKL-SP01', ans: { qc: 'terima' }, why: 'Semua sesuai.' },
      { id: 'c2', name: 'SKL-MEP-GA-ZZ-M3-M-0001', meta: 'S1 · P01.03 · IFC4 + .rvt', ans: { qc: 'tolak', alasan: 'revisi' }, why: 'P01.03 adalah kode revisi WIP. Di Shared seharusnya P01.' },
      { id: 'c3', name: 'SKL-RCG-GA-ZZ-M3-A-0001', meta: 'S1 · P03 · hanya IFC2x3', ans: { qc: 'tolak', alasan: 'format' }, why: 'EIR meminta IFC4 dan file asli.' },
      { id: 'c4', name: 'Model_MEP_GedungB_final.rvt', meta: 'S1 · P01', ans: { qc: 'tolak', alasan: 'nama' }, why: 'Nama tidak mengikuti konvensi.' },
      { id: 'c5', name: 'SKL-KST-GB-ZZ-M3-S-0001', meta: 'S1 · P01 · IFC4 + .rvt · titik SKL-SP01', ans: { qc: 'terima' }, why: 'Semua sesuai.' },
      { id: 'c6', name: 'SKL-MEP-GB-ZZ-M3-E-0001', meta: 'S0 · P01 · diunggah ke area Shared', ans: { qc: 'tolak', alasan: 'status' }, why: 'S0 adalah status WIP, tidak boleh ada di area Shared.' },
      { id: 'c7', name: 'SKL-RCG-GB-ZZ-M3-A-0001', meta: 'S1 · P02 · titik acuan bergeser 1,2 m', ans: { qc: 'tolak', alasan: 'koordinat' }, why: 'Model meleset dari model lain.', kritis: 'qc' },
      { id: 'c8', name: 'SKL-MEP-GA-ZZ-M3-P-0001', meta: 'S1 · P02 · 40% pipa tanpa diameter dan sistem', ans: { qc: 'tolak', alasan: 'loin' }, why: 'Informasi wajib belum lengkap.' },
      { id: 'c9', name: 'SKL-RCG-ZZ-XX-SP-A-0001', meta: 'S2 · P01 · PDF spesifikasi', ans: { qc: 'terima' }, why: 'Dokumen untuk informasi, format PDF sesuai EIR.' },
    ],
    groups: G_QC(),
  },

  'bim-kor4': {
    kind: 'review', icon: '🩺', title: 'Klinik: review model terfederasi', short: 'Masalah antar disiplin',
    brief: 'Model arsitektur, struktur, dan MEP klinik sudah difederasikan. Sebelum rapat koordinasi, periksa sepuluh temuan alat pemeriksa model. Sebagian adalah masalah koordinasi antar disiplin, sebagian lagi bukan masalah.',
    info: [['Acuan', 'Semua model memakai titik survei KLN-SP01 dan grid A–D / 1–4 yang sama.'], ['Elevasi', 'Arsitektur memakai elevasi lantai jadi (FFL), struktur memakai elevasi pelat struktur (SSL). Selisih tebal finishing 50 mm adalah wajar.'], ['Tanggung jawab', 'Pelat lantai dimodel tim struktur. Finishing lantai dimodel arsitektur sebagai IfcCovering.']],
    plan: PLAN_KLINIK,
    cols: [COL.temuan],
    rows: [
      { id: 'r1', name: 'Kolom struktur K-B3 × kolom arsitektur', meta: 'Bergeser 300 mm. Grid C di model struktur tidak sama dengan arsitektur', at: [16, 6], ans: { temuan: 'acuan' }, why: 'Grid yang berbeda membuat semua elemen di jalur itu meleset.' },
      { id: 'r2', name: 'Level Lt2', meta: 'Arsitektur +4,00 · struktur +3,95', at: [2, 2], ans: { temuan: 'ok' }, why: 'FFL dan SSL memang berbeda setebal finishing.' },
      { id: 'r3', name: 'Seluruh model MEP', meta: 'Bergeser 12 m ke timur dari titik KLN-SP01', at: [22, 12], ans: { temuan: 'acuan' }, why: 'Model MEP memakai titik acuan sendiri.' },
      { id: 'r4', name: 'Pintu darurat koridor', meta: 'FireRating kosong', at: [0, 7], ans: { temuan: 'properti' }, why: 'Pintu darurat wajib FireRating.' },
      { id: 'r5', name: 'Pelat lantai Lt2', meta: 'Dimodel di model arsitektur dan struktur', at: [12, 3], ans: { temuan: 'dobel' }, why: 'Pelat cukup di model struktur. Arsitektur memodelkan finishing saja.' },
      { id: 'r6', name: 'Bukaan shaft di pelat', meta: 'Ada di model struktur dan arsitektur, posisi sama', at: [20, 4], ans: { temuan: 'ok' }, why: 'Bukaan memang harus ada di kedua model dan posisinya sama.' },
      { id: 'r7', name: 'Dinding arsitektur tangga', meta: 'Satu dinding setinggi 8 m dari Lt1 sampai atap', at: [4, 10], ans: { temuan: 'lantai' }, why: 'Dinding dimodel per lantai supaya volume dan jadwal per lantai benar.' },
      { id: 'r8', name: 'Ruang farmasi', meta: 'Nomor ruang tidak ada di daftar ruang', at: [20, 11], ans: { temuan: 'nama' }, why: 'Nomor ruang harus mengikuti daftar ruang.' },
      { id: 'r9', name: 'Balok B-2', meta: 'Kategori Generic Model di model struktur', at: [8, 6], ans: { temuan: 'kelas' }, why: 'Balok harus IfcBeam supaya terbaca di tes clash dan volume.' },
      { id: 'r10', name: 'Kepala sprinkler R. Tunggu', meta: 'IfcFireSuppressionTerminal · properti lengkap', at: [11, 11], ans: { temuan: 'ok' }, why: 'Benar.' },
    ],
    groups: G_REVIEW(70),
  },

  'bim-kor5': {
    kind: 'clash', icon: '🏢', title: 'Kantor 8 lantai: rapat koordinasi mingguan', short: 'Status, tim, dan prioritas',
    brief: 'Rapat koordinasi besok pagi. Sembilan clash perlu dipilah, ditugaskan, dan diberi prioritas supaya yang mendesak diselesaikan lebih dulu.',
    info: [...CLASH_INFO, ['Prioritas', 'Tinggi: struktur, jalur evakuasi, atau dipasang dalam 2 minggu. Sedang: MEP lawan MEP yang dipasang lebih lama. Rendah: estetika dan finishing.'], ['Jadwal', 'Lt2 dipasang minggu depan, Lt3 tiga minggu lagi, Lt6 dua bulan lagi.']],
    plan: PLAN_KANTOR,
    cols: [COL.status, COL.tim, COL.prio],
    capMsg: 'Clash di tangga darurat tidak dijadikan issue prioritas tinggi, jadi skor dibatasi 70. Jalur evakuasi tidak boleh tertunda.',
    rows: [
      { id: 'k1', name: 'Duct 1200 × 500 × balok transfer Lt2', meta: 'Dipasang minggu depan', at: [4, 4], ans: { status: 'asli', tim: 'mek', prio: 'tinggi' }, why: 'Balok transfer tidak boleh dilubangi. Duct dibelokkan, dan pemasangannya minggu depan.' },
      { id: 'k2', name: 'Pipa sprinkler × kabel tray Lt6', meta: 'Dipasang dua bulan lagi', at: [6, 14], ans: { status: 'asli', tim: 'ele', prio: 'sedang' }, why: 'Kabel tray yang mengalah. MEP lawan MEP yang masih lama.' },
      { id: 'k3', name: 'Pipa air kotor gravitasi × duct Lt3', meta: 'Dipasang tiga minggu lagi', at: [16, 3], ans: { status: 'asli', tim: 'mek', prio: 'sedang' }, why: 'Pipa gravitasi didahulukan. Masih tiga minggu.' },
      { id: 'k4', name: 'Lampu × diffuser plafon lobi', meta: 'Di titik grid plafon yang sama', at: [26, 12], ans: { status: 'asli', tim: 'ars', prio: 'rendah' }, why: 'Tata letak plafon (RCP) diatur arsitek. Estetika.' },
      { id: 'k5', name: 'Tangga darurat × duct exhaust', meta: 'Ruang bebas kepala 1,9 m', at: [16, 10], ans: { status: 'asli', tim: 'mek', prio: 'tinggi' }, why: 'Jalur evakuasi dan ruang bebas minimal 2,0 m.', kritis: ['status', 'prio'] },
      { id: 'k6', name: 'Pipa hydrant × dinding core', meta: 'Sleeve ada di model struktur', at: [12, 8], ans: { status: 'sengaja' }, why: 'Penembusan direncanakan.' },
      { id: 'k7', name: 'Kabel tray × pipa chilled water', meta: 'Tumpang 15 mm', at: [24, 4], ans: { status: 'toleransi' }, why: 'Di bawah 25 mm.' },
      { id: 'k8', name: 'Duct 1200 × 500 × balok transfer Lt2', meta: 'Elemen sama dengan clash 1, tes "Semua vs Semua"', at: [4.4, 4.4], ans: { status: 'duplikat' }, why: 'Duplikat clash 1.' },
      { id: 'k9', name: 'Railing void × kolom', meta: 'Railing menembus kolom 80 mm', at: [10, 16], ans: { status: 'asli', tim: 'ars', prio: 'rendah' }, why: 'Railing dipotong di muka kolom. Finishing.' },
    ],
    groups: G_CLASH3,
  },

  'bim-kor6': {
    kind: 'qc', icon: '🏥', title: 'Rumah sakit: cek LOIN tahap DED', short: 'Apakah informasi sesuai kebutuhan',
    brief: 'Delapan model rumah sakit tipe B dikirim untuk tahap DED. Periksa terhadap tabel LOIN di EIR. Ingat, LOIN membatasi dua arah: informasi yang kurang ditolak, informasi yang jauh berlebihan juga ditolak karena memberatkan model tanpa manfaat.',
    info: [['LOIN DED', 'Geometri: ukuran dan posisi sebenarnya, belum detail pabrikasi. Ruang radiologi: pintu dan dinding wajib properti lapisan timbal. Ruang isolasi: tekanan ruang dan pertukaran udara. Fasad: U-value kaca.'], ['Batas berkas', 'Maksimal 500 MB per model.'], ['Gas medis', 'Pipa oksigen dan vakum dimodel 3D dengan diameter.']],
    cols: [COL.qc, { ...COL.alasan, opts: [['loin', 'Informasi wajib belum lengkap'], ['geometri', 'Geometri di bawah LOIN'], ['berlebih', 'Informasi berlebih di atas LOIN']] }],
    capMsg: 'Model gas medis yang hanya berupa garis 2D diterima, jadi skor dibatasi 70. Jalur oksigen tidak bisa dikoordinasikan.',
    rows: [
      { id: 'l1', name: 'Model struktur', meta: 'Kolom dan balok ukuran sebenarnya · Pset struktur lengkap · 220 MB', ans: { qc: 'terima' }, why: 'Sesuai LOIN DED.' },
      { id: 'l2', name: 'Model arsitektur radiologi', meta: 'Pintu dan dinding tanpa properti lapisan timbal', ans: { qc: 'tolak', alasan: 'loin' }, why: 'Properti wajib ruang radiologi belum ada.' },
      { id: 'l3', name: 'Model gas medis', meta: 'Pipa oksigen hanya garis 2D di denah', ans: { qc: 'tolak', alasan: 'geometri' }, why: 'Gas medis wajib 3D dengan diameter.', kritis: 'qc' },
      { id: 'l4', name: 'Model ruang (IfcSpace)', meta: 'Semua ruang bernama dan bernomor sesuai daftar', ans: { qc: 'terima' }, why: 'Sesuai.' },
      { id: 'l5', name: 'Model HVAC ruang isolasi', meta: 'Duct lengkap · tekanan ruang dan pertukaran udara kosong', ans: { qc: 'tolak', alasan: 'loin' }, why: 'Ruang isolasi wajib tekanan ruang dan pertukaran udara.' },
      { id: 'l6', name: 'Model elektrikal', meta: 'Setiap baut dan klem kabel tray dimodel · 1,8 GB', ans: { qc: 'tolak', alasan: 'berlebih' }, why: 'Detail pabrikasi di atas LOIN DED dan melewati batas 500 MB.' },
      { id: 'l7', name: 'Model plumbing', meta: 'Pipa 3D, diameter, sistem, kemiringan lengkap · 310 MB', ans: { qc: 'terima' }, why: 'Sesuai.' },
      { id: 'l8', name: 'Model fasad', meta: 'Geometri lengkap · U-value kaca kosong', ans: { qc: 'tolak', alasan: 'loin' }, why: 'U-value wajib untuk hitungan energi.' },
    ],
    groups: G_QC(ACUAN.loin),
  },

  'bim-kor7': {
    kind: 'clash', icon: '🌆', title: 'Gedung 30 lantai: sesi koordinasi besar', short: 'Clash keras, ruang servis, dan ruang bebas',
    brief: 'Model federasi gedung kantor 30 lantai menghasilkan dua belas kelompok clash, termasuk tes ruang servis (clearance) dan ruang bebas yang diatur peraturan. Pilah, tugaskan, dan beri prioritas.',
    info: [...CLASH_INFO, ['Ruang bebas', 'Ramp parkir minimal 2,10 m termasuk sprinkler. Koridor evakuasi minimal 1,20 m. Tangga 2,0 m.'], ['Ruang servis', 'Panel AHU butuh ruang bebas 800 mm untuk dibuka.'], ['Prioritas', 'Tinggi: struktur, evakuasi, ruang bebas peraturan, lift. Sedang: MEP lawan MEP dan ruang servis. Rendah: finishing.']],
    plan: PLAN_TOWER,
    cols: [COL.status, COL.tim, COL.prio],
    capMsg: 'Clash ruang bebas ramp atau koridor evakuasi tidak dijadikan issue prioritas tinggi, jadi skor dibatasi 70.',
    rows: [
      { id: 'k1', name: 'Duct utama × balok outrigger Lt15', meta: 'Duct memotong balok outrigger', at: [9, 6], ans: { status: 'asli', tim: 'mek', prio: 'tinggi' }, why: 'Outrigger adalah struktur utama penahan lateral.' },
      { id: 'k2', name: 'Ruang servis AHU-15 × pipa air bersih', meta: 'Pipa melintas di zona bebas 800 mm depan panel', at: [24, 26], ans: { status: 'asli', tim: 'plb', prio: 'sedang' }, why: 'Pipa dipindah supaya panel AHU bisa dibuka untuk perawatan.' },
      { id: 'k3', name: 'Pipa sprinkler × lampu', meta: 'Tumpang 10 mm', at: [6, 20], ans: { status: 'toleransi' }, why: 'Di bawah 25 mm.' },
      { id: 'k4', name: 'Rel pemandu lift × balok perangkai shaft', meta: 'Balok masuk ke ruang luncur lift 120 mm', at: [22, 4], ans: { status: 'asli', tim: 'str', prio: 'tinggi' }, why: 'Ruang luncur lift ditetapkan vendor. Balok perangkai yang dipindah.' },
      { id: 'k5', name: '48 clash pipa sprinkler × balok Lt5–20', meta: 'Semua punya sleeve di model struktur', at: [40, 8], ans: { status: 'sengaja' }, why: 'Sleeve sudah direncanakan.' },
      { id: 'k6', name: 'Pipa air kotor gravitasi × kabel tray', meta: 'Lt9', at: [36, 18], ans: { status: 'asli', tim: 'ele', prio: 'sedang' }, why: 'Kabel tray mengalah ke pipa gravitasi.' },
      { id: 'k7', name: 'Fasad "massa sementara" × pelat lantai', meta: 'Placeholder fasad dari arsitek', at: [47, 15], ans: { status: 'sementara' }, why: 'Dicek ulang setelah model fasad definitif.' },
      { id: 'k8', name: 'Duct utama × balok outrigger Lt15', meta: 'Elemen sama dengan clash 1, tes "Lt15 semua"', at: [9.5, 6.5], ans: { status: 'duplikat' }, why: 'Duplikat clash 1.' },
      { id: 'k9', name: 'Ramp parkir B2 × pipa sprinkler', meta: 'Tinggi bebas 2,05 m', at: [6, 28], ans: { status: 'asli', tim: 'fp', prio: 'tinggi' }, why: 'Kurang dari 2,10 m. Pipa sprinkler dinaikkan atau dibelokkan.', kritis: ['status', 'prio'] },
      { id: 'k10', name: 'Panel listrik × koridor evakuasi Lt12', meta: 'Lebar koridor tinggal 1,00 m', at: [30, 14], ans: { status: 'asli', tim: 'ele', prio: 'tinggi' }, why: 'Koridor evakuasi minimal 1,20 m. Panel dipindah.', kritis: ['status', 'prio'] },
      { id: 'k11', name: 'Duct exhaust toilet × duct pasok', meta: 'Lt7', at: [20, 2], ans: { status: 'asli', tim: 'mek', prio: 'sedang' }, why: 'Dua sistem HVAC, diselesaikan tim mekanikal.' },
      { id: 'k12', name: 'Plafon gantung × balok', meta: 'Tumpang 20 mm', at: [14, 24], ans: { status: 'toleransi' }, why: 'Di bawah 25 mm.' },
    ],
    groups: G_CLASH3,
  },
};

/* =====================================================================================
 * JALUR BIM MANAGER
 * ===================================================================================== */

const MAN = {
  'bim-man1': {
    kind: 'bep', icon: '🏘️', title: 'Rumah dinas: BEP pra-kontrak', short: 'Menjawab EIR sederhana',
    brief: 'Pemberi tugas menerbitkan EIR untuk 20 unit rumah dinas. Sebagai calon BIM Manager konsultan, susun BEP pra-kontrak yang menjawab setiap permintaan EIR. Pilih isi yang paling sesuai untuk setiap butir.',
    info: [['EIR 1', 'Model diserahkan dalam IFC4 dan file asli.'], ['EIR 2', 'Semua pertukaran informasi lewat CDE dengan status WIP, Shared, dan Published.'], ['EIR 3', 'Penamaan mengikuti ISO 19650.'], ['EIR 4', 'Satu titik acuan proyek untuk semua model.'], ['EIR 5', 'Koordinasi model mingguan.'], ['EIR 6', 'Peran manajemen informasi ditunjuk dengan nama.']],
    cols: [pilih([])],
    rows: [
      { id: 'b1', name: 'Format pertukaran model', opts: [['native', 'File asli software kami saja'], ['ifc', 'IFC4 dan file asli'], ['pdf', 'PDF gambar dari model']], ans: { pilih: 'ifc' }, why: 'EIR 1 meminta IFC4 dan file asli.' },
      { id: 'b2', name: 'Lingkungan data bersama (CDE)', opts: [['email', 'Email dan flashdisk per tim'], ['cde', 'CDE dengan status WIP, Shared, Published'], ['drive', 'Folder bersama tanpa aturan status']], ans: { pilih: 'cde' }, why: 'EIR 2.' },
      { id: 'b3', name: 'Konvensi penamaan', opts: [['bebas', 'Diatur masing-masing tim'], ['iso', 'Konvensi proyek sesuai ISO 19650'], ['tanggal', 'Nama file + tanggal unggah']], ans: { pilih: 'iso' }, why: 'EIR 3.' },
      { id: 'b4', name: 'Titik acuan model', opts: [['sendiri', 'Tiap tim memakai titik asal software'], ['bersama', 'Satu titik survei dan grid bersama'], ['nol', 'Semua model di koordinat 0,0,0 masing-masing']], ans: { pilih: 'bersama' }, why: 'EIR 4.' },
      { id: 'b5', name: 'Frekuensi koordinasi', opts: [['akhir', 'Sekali di akhir tahap desain'], ['mingguan', 'Mingguan dengan federasi sebelum rapat'], ['harian', 'Rapat harian semua tim']], ans: { pilih: 'mingguan' }, why: 'EIR 5. Rapat harian melebihi kebutuhan dan memboroskan waktu tim.' },
      { id: 'b6', name: 'Peran manajemen informasi', opts: [['tidak', 'Ditentukan setelah kontrak'], ['nama', 'BIM Manager dan koordinator tiap tim ditunjuk dengan nama'], ['vendor', 'Diserahkan ke vendor software']], ans: { pilih: 'nama' }, why: 'EIR 6.' },
    ],
    groups: [
      { id: 'teknis', judul: 'Teknis pertukaran', maks: 35, f: ['pilih'], rows: rowsSet('b1', 'b4'), unit: 'butir', jelas: 'Format dan titik acuan menentukan apakah model tim lain bisa dibuka dan ditumpuk.', acuan: `${ACUAN.iso2} butir 5.3.2 (BEP pra-kontrak)` },
      { id: 'cde', judul: 'CDE dan penamaan', maks: 35, f: ['pilih'], rows: rowsSet('b2', 'b3'), unit: 'butir', jelas: 'CDE dengan status dan konvensi penamaan membuat setiap orang tahu versi mana yang boleh dipakai.', acuan: `${ACUAN.iso1} butir 12 (CDE)` },
      { id: 'proses', judul: 'Proses dan peran', maks: 30, f: ['pilih'], rows: rowsSet('b5', 'b6'), unit: 'butir', jelas: 'BEP harus menjawab EIR secukupnya: tidak kurang, tidak berlebihan.', acuan: ACUAN.iso2 },
    ],
  },

  'bim-man2': {
    kind: 'bep', icon: '🏫', title: 'Sekolah 2 gedung: BEP pasca-kontrak', short: 'BEP lengkap sesuai EIR',
    brief: 'Kontrak sudah ditandatangani. Susun BEP pasca-kontrak untuk sekolah dua gedung. Setiap butir harus sesuai EIR dan bisa dijalankan semua tim.',
    info: [['EIR', 'IFC4 Reference View untuk koordinasi. Model dipecah per disiplin dan per gedung. LOIN mengikuti tabel per elemen dan tahap. Tes clash memakai matriks dan toleransi. Shared → Published hanya setelah persetujuan pemberi tugas. Software bebas asal ekspor IFC diuji. Akses CDE per peran. Serah terima: data aset untuk pemeliharaan.']],
    cols: [pilih([])],
    rows: [
      { id: 'b1', name: 'Versi IFC untuk koordinasi', opts: [['2x3', 'IFC2x3 Coordination View 2.0'], ['4rv', 'IFC4 Reference View'], ['4dtv', 'IFC4 Design Transfer View']], ans: { pilih: '4rv' }, why: 'EIR meminta IFC4 Reference View, yang memang dibuat untuk koordinasi dan pemeriksaan.' },
      { id: 'b2', name: 'Strategi federasi', opts: [['satu', 'Satu model gabungan dikerjakan semua tim'], ['disiplin', 'Model per disiplin per gedung, lalu difederasikan'], ['orang', 'Satu model per orang per lantai']], ans: { pilih: 'disiplin' }, why: 'Sesuai EIR dan jelas siapa pemilik setiap model.' },
      { id: 'b3', name: 'LOIN tahap DED', opts: [['500', 'LOD 500 untuk semua elemen'], ['tabel', 'Mengikuti tabel LOIN EIR per elemen dan tahap'], ['100', 'LOD 100 cukup']], ans: { pilih: 'tabel' }, why: 'LOIN ditentukan per elemen dan tujuan, bukan satu angka LOD untuk semua.' },
      { id: 'b4', name: 'Tes clash', opts: [['semua', 'Semua lawan semua, tanpa toleransi'], ['matriks', 'Matriks tes antar disiplin dengan toleransi 25 mm dan tes ruang bebas'], ['visual', 'Cek visual saat rapat']], ans: { pilih: 'matriks' }, why: 'Semua lawan semua tanpa toleransi menghasilkan ribuan clash palsu.' },
      { id: 'b5', name: 'Alur persetujuan', opts: [['langsung', 'Tim langsung menerbitkan ke Published'], ['dua', 'WIP → Shared setelah cek internal tim; Shared → Published setelah persetujuan pemberi tugas'], ['bim', 'BIM Manager menerbitkan semua tanpa review']], ans: { pilih: 'dua' }, why: 'Sesuai EIR dan ISO 19650.' },
      { id: 'b6', name: 'Software', opts: [['sama', 'Semua tim wajib memakai software yang sama'], ['bebas', 'Bebas, asal ekspor IFC lolos uji pertukaran'], ['tanpa', 'Bebas tanpa uji']], ans: { pilih: 'bebas' }, why: 'EIR membebaskan software, dengan syarat ekspor IFC diuji lebih dulu.' },
      { id: 'b7', name: 'Hak akses CDE', opts: [['semua', 'Semua orang bisa mengedit semua folder'], ['peran', 'Akses per peran: tim mengedit WIP sendiri, membaca Shared'], ['pemberi', 'Hanya pemberi tugas yang punya akses']], ans: { pilih: 'peran' }, why: 'Akses per peran mencegah tim menimpa model tim lain.' },
      { id: 'b8', name: 'Serah terima aset', opts: [['model', 'Model DED saja'], ['aset', 'Model as-built dan data aset (COBie atau tabel aset) untuk pemeliharaan'], ['pdf', 'Gambar as-built PDF']], ans: { pilih: 'aset' }, why: 'EIR meminta data aset untuk pemeliharaan.' },
    ],
    groups: [
      { id: 'teknis', judul: 'Teknis model', maks: 35, f: ['pilih'], rows: rowsSet('b1', 'b2', 'b6'), unit: 'butir', jelas: 'Versi IFC, cara memecah model, dan software menentukan apakah federasi berjalan lancar.', acuan: `${ACUAN.iso2} butir 5.4.1 (BEP pasca-kontrak)` },
      { id: 'informasi', judul: 'Kebutuhan informasi', maks: 30, f: ['pilih'], rows: rowsSet('b3', 'b8'), unit: 'butir', jelas: 'LOIN dan data serah terima harus sesuai tujuan pemakaian informasi.', acuan: ACUAN.loin },
      { id: 'proses', judul: 'Proses dan CDE', maks: 35, f: ['pilih'], rows: rowsSet('b4', 'b5', 'b7'), unit: 'butir', jelas: 'Tes clash, alur persetujuan, dan hak akses adalah inti proses koordinasi.', acuan: `${ACUAN.iso1} butir 12 (CDE)` },
    ],
  },

  'bim-man3': {
    kind: 'midp', icon: '🏭', title: 'Gudang logistik: TIDP tim struktur', short: 'Deliverable dan milestone satu tim',
    brief: 'Tim struktur gudang logistik meminta Anda menyusun TIDP (rencana penyerahan informasi tim). Pilih deliverable yang memang tanggung jawab tim struktur, jadwalkan di milestone yang tepat, dan pastikan urutannya masuk akal.',
    info: [['Milestone', 'M1 Pra-rancangan (minggu 4), M2 Pengembangan (minggu 10), M3 DED (minggu 16), M4 Dokumen tender (minggu 18).'], ['Catatan', 'Laporan penyelidikan tanah disediakan pemberi tugas. Shop drawing dibuat kontraktor saat konstruksi. Render fasad tugas arsitek.']],
    cols: [COL.masuk, msCol([['M1', 'M1 · Pra-rancangan'], ['M2', 'M2 · Pengembangan'], ['M3', 'M3 · DED'], ['M4', 'M4 · Tender']])],
    rows: [
      { id: 'd1', name: 'Laporan penyelidikan tanah', meta: 'Sondir dan bor', ans: { masuk: 'tidak' }, why: 'Disediakan pemberi tugas sebagai masukan, bukan deliverable tim struktur.' },
      { id: 'd2', name: 'Konsep sistem struktur dan grid', meta: 'Bentang, jenis rangka', ans: { masuk: 'ya', ms: 'M1' }, why: 'Dasar semua pekerjaan berikutnya.' },
      { id: 'd3', name: 'Model struktur pra-desain', meta: 'Dimensi awal elemen', ans: { masuk: 'ya', ms: 'M2' }, why: 'Tahap pengembangan.' },
      { id: 'd4', name: 'Laporan perhitungan struktur', meta: 'Analisis lengkap', ans: { masuk: 'ya', ms: 'M3' }, why: 'Diserahkan bersama DED.' },
      { id: 'd5', name: 'Model struktur DED', meta: 'Sesuai LOIN DED', ans: { masuk: 'ya', ms: 'M3' }, why: 'Milestone DED.' },
      { id: 'd6', name: 'Gambar kerja struktur', meta: 'Dari model DED', ans: { masuk: 'ya', ms: ['M3', 'M4'] }, why: 'Diturunkan dari model DED.' },
      { id: 'd7', name: 'Shop drawing rangka baja', meta: 'Detail fabrikasi', ans: { masuk: 'tidak' }, why: 'Dibuat kontraktor saat konstruksi.' },
      { id: 'd8', name: 'Volume pekerjaan (BoQ) struktur', meta: 'Diambil dari model', ans: { masuk: 'ya', ms: 'M4' }, why: 'Untuk dokumen tender, setelah model DED final.' },
      { id: 'd9', name: 'Render fotorealistis fasad', meta: 'Untuk presentasi', ans: { masuk: 'tidak' }, why: 'Tugas arsitek, bukan tim struktur.' },
    ],
    deps: [['d2', 'd3'], ['d3', 'd4'], ['d3', 'd5'], ['d5', 'd6'], ['d5', 'd8']],
    groups: [
      { id: 'wajib', judul: 'Deliverable wajib masuk', maks: 15, f: ['masuk'], rows: (r) => r.ans.masuk === 'ya', unit: 'deliverable', jelas: 'Setiap informasi yang menjadi tanggung jawab tim harus terjadwal.', acuan: `${ACUAN.iso2} butir 5.4.4 (TIDP)` },
      { id: 'luar', judul: 'Di luar lingkup tidak dimasukkan', maks: 25, f: ['masuk'], rows: (r) => r.ans.masuk === 'tidak', unit: 'deliverable', jelas: 'Memasukkan pekerjaan pihak lain atau di luar EIR membuat tim menanggung lingkup yang tidak dibayar dan mengaburkan tanggung jawab.', acuan: `${ACUAN.iso2} butir 5.4.4 (TIDP)` },
      { id: 'ms', judul: 'Milestone', maks: 35, f: ['ms'], unit: 'deliverable', jelas: 'Setiap deliverable dijadwalkan di milestone saat informasinya dibutuhkan.', acuan: `${ACUAN.iso2} butir 5.4.4` },
      { id: 'urutan', type: 'urutan', judul: 'Urutan ketergantungan', maks: 25, f: [], unit: 'ketergantungan', jelas: 'Deliverable yang memakai informasi lain tidak boleh dijadwalkan lebih awal dari sumbernya.', acuan: `${ACUAN.iso2} butir 5.4.4` },
    ],
  },

  'bim-man4': {
    kind: 'midp', icon: '🏢', title: 'Kantor 8 lantai: MIDP dari semua tim', short: 'Gabungkan TIDP menjadi MIDP',
    brief: 'Semua tim sudah mengirim TIDP. Gabungkan menjadi MIDP (rencana induk penyerahan informasi): pilih deliverable tahap desain, tunjuk tim penyusunnya, jadwalkan, dan periksa ketergantungan antar tim.',
    info: [['Milestone', 'M1 Konsep, M2 Pengembangan (DD), M3 DED, M4 Tender.'], ['Lingkup MIDP', 'Hanya tahap desain sampai tender. Data aset serah terima masuk MIDP tahap konstruksi.'], ['Koordinasi', 'Laporan clash dan model federasi disusun tim koordinasi BIM.']],
    cols: [COL.masuk, COL.timMidp, msCol([['M1', 'M1 · Konsep'], ['M2', 'M2 · Pengembangan'], ['M3', 'M3 · DED'], ['M4', 'M4 · Tender']])],
    rows: [
      { id: 'd1', name: 'Model massa dan grid', meta: 'Konsep bentuk dan grid kolom', ans: { masuk: 'ya', tim: 'ars', ms: 'M1' }, why: 'Grid arsitektur jadi acuan semua tim.' },
      { id: 'd2', name: 'Model struktur pengembangan', meta: 'Dimensi awal', ans: { masuk: 'ya', tim: 'str', ms: 'M2' }, why: 'Butuh grid dari model massa.' },
      { id: 'd3', name: 'Model MEP pengembangan', meta: 'Shaft dan ruang mesin', ans: { masuk: 'ya', tim: 'mek', ms: 'M2' }, why: 'Butuh grid dari model massa.' },
      { id: 'd4', name: 'Laporan clash tahap pengembangan', meta: 'Struktur lawan MEP', ans: { masuk: 'ya', tim: 'bim', ms: 'M2' }, why: 'Disusun koordinasi BIM setelah model struktur dan MEP ada.' },
      { id: 'd5', name: 'Model arsitektur DED', meta: '', ans: { masuk: 'ya', tim: 'ars', ms: 'M3' }, why: 'Memakai hasil laporan clash pengembangan.' },
      { id: 'd6', name: 'Model struktur DED', meta: '', ans: { masuk: 'ya', tim: 'str', ms: 'M3' }, why: 'Memakai hasil laporan clash pengembangan.' },
      { id: 'd7', name: 'Model MEP DED', meta: '', ans: { masuk: 'ya', tim: 'mek', ms: 'M3' }, why: 'Memakai hasil laporan clash pengembangan.' },
      { id: 'd8', name: 'Laporan clash DED', meta: 'Tanpa clash kritis', ans: { masuk: 'ya', tim: 'bim', ms: 'M3' }, why: 'Setelah ketiga model DED.' },
      { id: 'd9', name: 'Model federasi dan volume tender', meta: 'BoQ dari model', ans: { masuk: 'ya', tim: 'bim', ms: 'M4' }, why: 'Setelah laporan clash DED bersih.' },
      { id: 'd10', name: 'Data aset COBie', meta: 'Untuk pemeliharaan', ans: { masuk: 'tidak' }, why: 'Diserahkan saat serah terima konstruksi, di luar MIDP tahap desain.' },
      { id: 'd11', name: 'Video animasi pemasaran', meta: 'Permintaan tim marketing pemilik', ans: { masuk: 'tidak' }, why: 'Bukan persyaratan informasi di EIR.' },
    ],
    deps: [['d1', 'd2'], ['d1', 'd3'], ['d2', 'd4'], ['d3', 'd4'], ['d4', 'd5'], ['d4', 'd6'], ['d4', 'd7'], ['d5', 'd8'], ['d6', 'd8'], ['d7', 'd8'], ['d8', 'd9']],
    groups: [
      { id: 'wajib', judul: 'Deliverable wajib masuk', maks: 10, f: ['masuk'], rows: (r) => r.ans.masuk === 'ya', unit: 'deliverable', jelas: 'Setiap informasi yang menjadi tanggung jawab tim harus terjadwal.', acuan: `${ACUAN.iso2} butir 5.4.5 (MIDP)` },
      { id: 'luar', judul: 'Di luar lingkup tidak dimasukkan', maks: 25, f: ['masuk'], rows: (r) => r.ans.masuk === 'tidak', unit: 'deliverable', jelas: 'Memasukkan pekerjaan pihak lain atau di luar EIR membuat tim menanggung lingkup yang tidak dibayar dan mengaburkan tanggung jawab.', acuan: `${ACUAN.iso2} butir 5.4.5 (MIDP)` },
      { id: 'tim', judul: 'Tim penyusun', maks: 25, f: ['tim'], unit: 'deliverable', jelas: 'Setiap deliverable punya satu tim penyusun yang jelas.', acuan: `${ACUAN.iso2} butir 5.4.5` },
      { id: 'ms', judul: 'Milestone', maks: 20, f: ['ms'], unit: 'deliverable', jelas: 'Milestone mengikuti tahap desain.', acuan: `${ACUAN.iso2} butir 5.4.5` },
      { id: 'urutan', type: 'urutan', judul: 'Urutan antar tim', maks: 20, f: [], unit: 'ketergantungan', jelas: 'Ketergantungan antar tim adalah alasan utama MIDP dibuat: tim MEP tidak bisa mulai sebelum grid ada.', acuan: `${ACUAN.iso2} butir 5.4.5` },
    ],
  },

  'bim-man5': {
    kind: 'cde', icon: '🏥', title: 'Rumah sakit: alur persetujuan di CDE', short: 'Setujui atau tolak permintaan status',
    brief: 'Delapan permintaan menunggu persetujuan Anda di CDE rumah sakit. Setujui yang sesuai alur, tolak yang melanggar, dan beri alasannya.',
    info: [['Alur', 'WIP (S0) → Shared (S1–S3) setelah cek dan persetujuan internal tim. Shared → Published (revisi C01, C02, …) hanya setelah review dan otorisasi PPK sebagai pemberi tugas.'], ['Revisi', 'WIP P01.01, Shared P01, Published C01. Perubahan pada informasi yang sudah terbit menaikkan revisi, tidak menimpa.'], ['Akses', 'Pihak luar hanya membaca area Shared atau Published sesuai izin.']],
    cols: [{ ...COL.qc, label: 'Keputusan', opts: [['terima', 'Setujui'], ['tolak', 'Tolak']] }, { ...COL.alasan, opts: [['review', 'Belum melalui Shared dan review'], ['otorisasi', 'Belum ada otorisasi pemberi tugas'], ['revisi', 'Kode revisi tidak naik atau salah'], ['akses', 'Hak akses tidak sesuai peran']] }],
    capMsg: 'Informasi tanpa review atau tanpa otorisasi PPK ikut terbit, jadi skor dibatasi 70. Kontraktor bisa membangun dari informasi yang belum disetujui.',
    rows: [
      { id: 'p1', name: 'Tim struktur: P02.04 (WIP) → S1 P02', meta: 'Sudah dicek internal dan disetujui manajer tim', ans: { qc: 'terima' }, why: 'Sesuai alur WIP ke Shared.' },
      { id: 'p2', name: 'Tim MEP: WIP → Published langsung', meta: 'Tanpa melalui Shared', ans: { qc: 'tolak', alasan: 'review' }, why: 'Harus melalui Shared dan review lebih dulu.', kritis: 'qc' },
      { id: 'p3', name: 'Tim arsitektur: paket DED → Published C01', meta: 'Sudah direview semua tim, otorisasi PPK ada', ans: { qc: 'terima' }, why: 'Sesuai alur.' },
      { id: 'p4', name: 'Tim arsitektur: perubahan pintu → Published C01', meta: 'C01 sudah terbit minggu lalu', ans: { qc: 'tolak', alasan: 'revisi' }, why: 'Perubahan terbit sebagai C02.' },
      { id: 'p5', name: 'Kontraktor: minta akses edit WIP tim struktur', meta: 'Untuk mempercepat shop drawing', ans: { qc: 'tolak', alasan: 'akses' }, why: 'WIP adalah area kerja tim struktur.' },
      { id: 'p6', name: 'Tim MEP: Shared → Published C01', meta: 'Review semua tim selesai, otorisasi PPK belum ada', ans: { qc: 'tolak', alasan: 'otorisasi' }, why: 'Published butuh otorisasi pemberi tugas.', kritis: 'qc' },
      { id: 'p7', name: 'Tim elektrikal: dokumen S2 untuk vendor genset', meta: 'Sudah dicek, hanya untuk informasi', ans: { qc: 'terima' }, why: 'S2 memang untuk informasi.' },
      { id: 'p8', name: 'Tim struktur: timpa file Shared P02', meta: 'Isi baru, kode revisi tetap P02', ans: { qc: 'tolak', alasan: 'revisi' }, why: 'Harus menjadi P03 supaya jejak perubahan terjaga.' },
    ],
    groups: G_QC(`${ACUAN.iso1} butir 12 (CDE); ${ACUAN.na}`),
  },

  'bim-man6': {
    kind: 'bep', icon: '🏥', title: 'Rumah sakit: BEP dengan EIR yang menuntut', short: 'Klasifikasi, keamanan, vendor medis',
    brief: 'Rumah sakit rujukan regional dengan ruang operasi, radiologi, dan isolasi. EIR-nya menuntut: klasifikasi elemen, data aset medis, keamanan informasi, dan koordinasi dengan vendor alat medis. Susun BEP yang menjawabnya.',
    info: [['EIR', 'Klasifikasi Uniclass 2015. Data aset MEP dan alat medis untuk pemeliharaan dalam COBie. LOIN ruang khusus mencakup tekanan ruang dan lapisan timbal. Tes ruang servis peralatan. Lokasi ruang server dan gas medis diperlakukan sebagai informasi sensitif. Vendor MRI dan CT terlibat sejak DED. Model per gedung per disiplin maksimal 500 MB. Information manager dari pihak pemberi tugas.']],
    cols: [pilih([])],
    rows: [
      { id: 'b1', name: 'Klasifikasi elemen', opts: [['omni', 'OmniClass'], ['uni', 'Uniclass 2015'], ['tanpa', 'Tanpa klasifikasi, cukup nama tipe']], ans: { pilih: 'uni' }, why: 'EIR menetapkan Uniclass 2015.' },
      { id: 'b2', name: 'Data aset serah terima', opts: [['cobie', 'COBie untuk aset MEP dan alat medis'], ['pdf', 'Manual PDF dari vendor'], ['model', 'Model as-built tanpa data aset']], ans: { pilih: 'cobie' }, why: 'EIR meminta COBie.' },
      { id: 'b3', name: 'LOIN ruang khusus', opts: [['umum', 'Sama dengan ruang biasa'], ['khusus', 'Tambahan properti tekanan ruang, pertukaran udara, dan lapisan timbal'], ['vendor', 'Diserahkan ke vendor alat medis']], ans: { pilih: 'khusus' }, why: 'Ruang operasi, isolasi, dan radiologi punya syarat tambahan.' },
      { id: 'b4', name: 'Tes ruang servis', opts: [['tidak', 'Tidak perlu, cukup hard clash'], ['ya', 'Zona bebas peralatan (600–800 mm) dimodel dan dites'], ['lapangan', 'Dicek di lapangan saat pemasangan']], ans: { pilih: 'ya' }, why: 'Ruang servis yang terhalang baru ketahuan saat perawatan.' },
      { id: 'b5', name: 'Keamanan informasi', opts: [['terbuka', 'Semua model terbuka untuk semua pihak'], ['batasi', 'Informasi sensitif dipisah dan aksesnya dibatasi sesuai penilaian keamanan'], ['offline', 'Seluruh proyek tanpa CDE, kirim lewat flashdisk']], ans: { pilih: 'batasi' }, why: 'Pendekatan sesuai ISO 19650-5: batasi yang sensitif, tanpa mematikan kolaborasi.' },
      { id: 'b6', name: 'Koordinasi vendor alat medis', opts: [['akhir', 'Vendor masuk setelah bangunan selesai'], ['tim', 'Vendor menjadi task team dengan model sendiri yang ikut federasi sejak DED'], ['email', 'Data vendor dikirim lewat email ke arsitek']], ans: { pilih: 'tim' }, why: 'Pelindung radiasi MRI dan beban lantai CT harus terkoordinasi sejak DED.' },
      { id: 'b7', name: 'Pemecahan model', opts: [['satu', 'Satu model besar semua gedung'], ['pecah', 'Per gedung per disiplin, maksimal 500 MB'], ['lantai', 'Satu model per ruangan']], ans: { pilih: 'pecah' }, why: 'Sesuai batas berkas di EIR.' },
      { id: 'b8', name: 'Peran information manager', opts: [['pemberi', 'Dari pihak pemberi tugas, BIM Manager konsultan sebagai pemimpin tim penyedia'], ['kontraktor', 'Dipegang kontraktor'], ['kosong', 'Tidak diperlukan']], ans: { pilih: 'pemberi' }, why: 'Sesuai EIR.' },
    ],
    groups: [
      { id: 'data', judul: 'Data dan klasifikasi', maks: 30, f: ['pilih'], rows: rowsSet('b1', 'b2', 'b3'), unit: 'butir', jelas: 'Klasifikasi dan data aset adalah alasan pemilik rumah sakit memakai BIM: pemeliharaan selama puluhan tahun.', acuan: `${ACUAN.loin}; ${ACUAN.iso2}` },
      { id: 'koordinasi', judul: 'Koordinasi', maks: 30, f: ['pilih'], rows: rowsSet('b4', 'b6', 'b7'), unit: 'butir', jelas: 'Ruang servis, vendor alat medis, dan ukuran model menentukan kualitas koordinasi.', acuan: ACUAN.iso2 },
      { id: 'keamanan', judul: 'Keamanan dan peran', maks: 40, f: ['pilih'], rows: rowsSet('b5', 'b8'), unit: 'butir', jelas: 'Informasi sensitif fasilitas kesehatan butuh pendekatan keamanan. Peran information manager menentukan siapa yang memeriksa dan menyetujui.', acuan: ACUAN.sec },
    ],
  },

  'bim-man7': {
    kind: 'midp', icon: '🏛️', title: 'Gedung negara: MIDP dengan gerbang tahap', short: 'MIDP lengkap lima milestone',
    brief: 'Bangunan gedung negara 8 lantai wajib BIM. Susun MIDP dari tahap konsep sampai dokumen tender: deliverable, tim, milestone, dan urutan antar tim, termasuk simulasi energi untuk Bangunan Gedung Hijau dan volume 5D untuk tender.',
    info: [['Milestone', 'M1 Konsep, M2 Pra-rancangan, M3 Pengembangan, M4 DED, M5 Dokumen tender.'], ['Syarat', 'Survei kondisi eksisting sebelum massa. Simulasi energi BGH di tahap pengembangan. Volume 5D untuk tender dari model federasi yang bebas clash kritis.'], ['Di luar lingkup', 'Data aset serah terima (tahap konstruksi) dan materi promosi.']],
    cols: [COL.masuk, COL.timMidp, msCol([['M1', 'M1 · Konsep'], ['M2', 'M2 · Pra-rancangan'], ['M3', 'M3 · Pengembangan'], ['M4', 'M4 · DED'], ['M5', 'M5 · Tender']])],
    rows: [
      { id: 'd1', name: 'Survei titik acuan dan kondisi eksisting', meta: 'Point cloud tapak', ans: { masuk: 'ya', tim: 'srv', ms: 'M1' }, why: 'Titik acuan bersama dibutuhkan sebelum model apa pun.' },
      { id: 'd2', name: 'Model tapak dan massa', meta: '', ans: { masuk: 'ya', tim: 'ars', ms: 'M1' }, why: 'Konsep.' },
      { id: 'd3', name: 'Model struktur pra-rancangan', meta: '', ans: { masuk: 'ya', tim: 'str', ms: 'M2' }, why: 'Butuh massa.' },
      { id: 'd4', name: 'Model MEP pra-rancangan', meta: '', ans: { masuk: 'ya', tim: 'mek', ms: 'M2' }, why: 'Butuh massa.' },
      { id: 'd5', name: 'Model arsitektur pengembangan', meta: '', ans: { masuk: 'ya', tim: 'ars', ms: 'M3' }, why: 'Tahap pengembangan.' },
      { id: 'd6', name: 'Laporan simulasi energi BGH', meta: 'OTTV dan konsumsi energi', ans: { masuk: 'ya', tim: 'ars', ms: 'M3' }, why: 'Diminta di tahap pengembangan dan butuh model arsitektur pengembangan.' },
      { id: 'd7', name: 'Laporan clash pengembangan', meta: '', ans: { masuk: 'ya', tim: 'bim', ms: 'M3' }, why: 'Setelah model struktur, MEP, dan arsitektur pengembangan.' },
      { id: 'd8', name: 'Model arsitektur DED', meta: '', ans: { masuk: 'ya', tim: 'ars', ms: 'M4' }, why: 'DED.' },
      { id: 'd9', name: 'Model struktur DED', meta: '', ans: { masuk: 'ya', tim: 'str', ms: 'M4' }, why: 'DED.' },
      { id: 'd10', name: 'Model MEP DED', meta: '', ans: { masuk: 'ya', tim: 'mek', ms: 'M4' }, why: 'DED.' },
      { id: 'd11', name: 'Laporan clash DED', meta: 'Tanpa clash kritis', ans: { masuk: 'ya', tim: 'bim', ms: 'M4' }, why: 'Setelah ketiga model DED.' },
      { id: 'd12', name: 'Jadwal 4D dan volume 5D', meta: 'Untuk dokumen tender', ans: { masuk: 'ya', tim: 'bim', ms: 'M5' }, why: 'Dari model federasi yang sudah bersih.' },
      { id: 'd13', name: 'Data aset COBie', meta: '', ans: { masuk: 'tidak' }, why: 'Tahap konstruksi.' },
      { id: 'd14', name: 'Animasi promosi gedung', meta: '', ans: { masuk: 'tidak' }, why: 'Bukan persyaratan informasi.' },
    ],
    deps: [['d1', 'd2'], ['d2', 'd3'], ['d2', 'd4'], ['d2', 'd5'], ['d5', 'd6'], ['d3', 'd7'], ['d4', 'd7'], ['d5', 'd7'], ['d7', 'd8'], ['d7', 'd9'], ['d7', 'd10'], ['d8', 'd11'], ['d9', 'd11'], ['d10', 'd11'], ['d11', 'd12']],
    groups: [
      { id: 'wajib', judul: 'Deliverable wajib masuk', maks: 10, f: ['masuk'], rows: (r) => r.ans.masuk === 'ya', unit: 'deliverable', jelas: 'Setiap informasi yang menjadi tanggung jawab tim harus terjadwal.', acuan: `${ACUAN.iso2} butir 5.4.5; ${ACUAN.pupr}; ${ACUAN.bgh}` },
      { id: 'luar', judul: 'Di luar lingkup tidak dimasukkan', maks: 25, f: ['masuk'], rows: (r) => r.ans.masuk === 'tidak', unit: 'deliverable', jelas: 'Memasukkan pekerjaan pihak lain atau di luar EIR membuat tim menanggung lingkup yang tidak dibayar dan mengaburkan tanggung jawab.', acuan: `${ACUAN.iso2} butir 5.4.5; ${ACUAN.pupr}; ${ACUAN.bgh}` },
      { id: 'tim', judul: 'Tim penyusun', maks: 20, f: ['tim'], unit: 'deliverable', jelas: 'Survei, desain, dan koordinasi punya penanggung jawab berbeda.', acuan: `${ACUAN.iso2} butir 5.4.5` },
      { id: 'ms', judul: 'Milestone', maks: 25, f: ['ms'], unit: 'deliverable', jelas: 'Setiap gerbang tahap punya deliverable yang harus siap.', acuan: `${ACUAN.iso2} butir 5.4.5; ${ACUAN.pupr}` },
      { id: 'urutan', type: 'urutan', judul: 'Urutan antar tim', maks: 20, f: [], unit: 'ketergantungan', jelas: 'Rantai survei → massa → disiplin → clash → DED → 5D tidak boleh terbalik.', acuan: `${ACUAN.iso2} butir 5.4.5` },
    ],
  },
};

// BEP: setiap butir punya pilihan sendiri, disimpan di baris (opts) dan dipakai kolom "pilih".
for (const sc of Object.values(MAN)) {
  if (sc.kind !== 'bep') continue;
  sc.cols = [{ ...sc.cols[0], opts: sc.rows.flatMap((r) => r.opts.map(([v, t]) => [`${r.id}:${v}`, t])) }];
  for (const r of sc.rows) {
    r.opts = r.opts.map(([v, t]) => [`${r.id}:${v}`, t]);
    r.ans = { pilih: `${r.id}:${r.ans.pilih}` };
  }
}

export const LEVELS = { ...MOD, ...KOR, ...MAN };

export const PATHS = [
  { id: 'modeller', name: 'BIM Modeller', icon: '🧱', desc: 'Memodelkan sesuai standar: kelas dan properti IFC, cek model sendiri, penamaan container, dan memutuskan model mana yang siap dibagikan.', scns: Object.keys(MOD) },
  { id: 'coordinator', name: 'BIM Coordinator', icon: '🧭', desc: 'Memilah clash, menunjuk tim yang memperbaiki, QC container yang masuk CDE, review model terfederasi, dan cek LOIN.', scns: Object.keys(KOR) },
  { id: 'manager', name: 'BIM Manager', icon: '📋', desc: 'Menyusun BEP yang menjawab EIR, TIDP dan MIDP dengan urutan antar tim, serta menjaga alur persetujuan di CDE.', scns: Object.keys(MAN) },
];
