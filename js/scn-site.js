// Jalur Penataan Site Facility (gaya ArsitekSim): pemain menggeser fasilitas sementara di denah tapak lalu menekan
// Periksa. Tata letak dinilai per kriteria (js/site.js, siteScore), total 100, lulus 80. Setiap level berisi denah tapak
// (grid sel), bangunan yang akan dibangun, zona (genangan, area pekerjaan berikutnya, SUTM, tetangga), pilihan gerbang,
// dan fasilitas yang harus ditata. Paket pekerjaan dan nilai kontrak hanya dipakai untuk kartu level dan ringkasan.
import { costed, forward, buffer, rpMiliar, r10 } from './scn-util.js';
import { cleanSite, siteCalc } from './site.js';

/**
 * cols × rows sel berukuran cell meter. Jalan umum selalu di sisi bawah denah.
 * building: tapak bangunan (sel). zones: banjir, pindah (area pekerjaan berikutnya: act dan minggu dipakai),
 * tetangga (lahan sebelah), sutm (jalur kabel udara). gates: posisi gerbang di pagar depan (bad = alasan tidak aman).
 * haulRef: jarak angkut harian (m·rit) tata letak yang baik. haulActs: paket yang melambat bila material jauh.
 * ref: tata letak acuan (dipakai menyusun kontrak), default: tata letak bawaan NPC (lengkap tetapi bermasalah).
 */
const LEVELS = [
  {
    key: 'site1', level: 1, base: 9000, slack: 2,
    short: 'Sekolah 3 lantai, tapak 60 × 40 m', title: 'Gedung Sekolah 3 Lantai di Tapak 60 × 40 m',
    location: 'Kabupaten Bogor, Jawa Barat', owner: 'Dinas Pendidikan Kabupaten',
    focus: 'Tata 7 fasilitas di sekeliling gedung sekolah: gerbang, pos, kantor, gudang, stockyard besi, toilet, parkir, dan tangki BBM. Hindari cekungan yang tergenang saat hujan dan lokasi ground tank yang akan digali.',
    cols: 12, rows: 8, cell: 5,
    building: { x: 2, y: 1, w: 8, h: 3, name: 'gedung sekolah', floors: 3 },
    zones: {
      banjir: [{ x: 9, y: 5, w: 3, h: 3, name: 'cekungan tergenang saat hujan' }],
      pindah: [{ x: 0, y: 0, w: 2, h: 4, name: 'ground tank dan septic tank', act: 'S6' }],
      tetangga: [], sutm: [],
    },
    gates: [
      { x: 1, note: 'dekat simpang', bad: 'truk berbelok di mulut simpang, antre dan rawan tabrakan' },
      { x: 6, note: 'tengah muka tapak' },
      { x: 10, note: 'ujung timur' },
    ],
    facilities: ['kantor', 'pos', 'gudang', 'besi', 'toilet', 'parkir', 'bbm'],
    tc: null, toiletGap: 10, haulRef: 130, haulRate: 0.4, farM: 120, costK: 1,
    haulActs: ['S2', 'S3', 'S5'],
    ref: { gate: 6, fac: { kantor: [0, 5, 0], pos: [5, 7, 0], gudang: [3, 4, 0], besi: [6, 4, 0], toilet: [7, 6, 1], parkir: [10, 6, 1], bbm: [3, 0, 1] } },
    default: { gate: 1, fac: { kantor: [2, 5, 0], pos: [0, 7, 0], gudang: [9, 5, 0], besi: [5, 5, 0], toilet: [0, 0, 0], parkir: [10, 0, 0], bbm: [5, 7, 0] } },
  },
  {
    key: 'site2', level: 2, base: 45000, slack: 2,
    short: 'Apartemen 6 lantai + basement', title: 'Apartemen 6 Lantai dan 1 Basement di Kawasan Padat',
    location: 'Kota Depok, Jawa Barat', owner: 'Pengembang swasta',
    focus: 'Tapak 80 × 50 m diapit permukiman warga di barat dan sekolah di depan. Selain fasilitas level 1, ada mess pekerja dan TPS limbah. Galian basement membuat tepi gedung terlarang untuk gudang dan stockyard besi, dan jalur ramp di timur harus tetap kosong.',
    cols: 16, rows: 10, cell: 5,
    building: { x: 4, y: 1, w: 8, h: 5, name: 'gedung apartemen', floors: 6, basement: true },
    zones: {
      banjir: [{ x: 13, y: 7, w: 3, h: 3, name: 'titik rendah tergenang saat hujan' }],
      pindah: [{ x: 12, y: 2, w: 2, h: 3, name: 'jalur ramp basement', act: 'S4' }],
      tetangga: [{ x: 0, y: 0, w: 2, h: 6, name: 'permukiman warga' }],
      sutm: [],
    },
    gates: [
      { x: 2, note: 'depan gerbang sekolah', bad: 'truk melintas saat jam antar jemput siswa' },
      { x: 8, note: 'tengah muka tapak' },
      { x: 14, note: 'ujung timur' },
    ],
    facilities: ['kantor', 'pos', 'gudang', 'besi', 'toilet', 'parkir', 'bbm', 'mess', 'tps'],
    tc: null, haulRef: 180, haulRate: 1.5, farM: 160, costK: 1.8,
    haulActs: ['S4', 'S5', 'S7'],
    ref: { gate: 8, fac: { kantor: [5, 8, 0], pos: [9, 9, 0], gudang: [2, 7, 0], besi: [9, 7, 0], toilet: [12, 5, 0], parkir: [14, 8, 0], bbm: [3, 0, 0], mess: [14, 0, 1], tps: [8, 6, 0] } },
    default: { gate: 2, fac: { kantor: [13, 7, 0], pos: [0, 9, 0], gudang: [4, 6, 0], besi: [12, 2, 1], toilet: [15, 6, 0], parkir: [9, 6, 0], bbm: [14, 4, 0], mess: [14, 0, 1], tps: [7, 8, 0] } },
  },
  {
    key: 'site3', level: 3, base: 120000, slack: 2,
    short: 'Rumah sakit 8 lantai + basement', title: 'Rumah Sakit 8 Lantai dan 1 Basement di Samping RS Lama',
    location: 'Kota Semarang, Jawa Tengah', owner: 'Pemerintah Kota (RSUD)',
    focus: 'Tapak 100 × 70 m diapit SUTM 20 kV di barat dan RS lama yang tetap beroperasi di timur. Letakkan tower crane jib 35 m agar menjangkau seluruh gedung dan stockyard besi tanpa melintas di atas RS lama, mess pekerja, atau mendekati SUTM. Tepi galian basement harus bebas beban.',
    cols: 20, rows: 14, cell: 5,
    building: { x: 6, y: 2, w: 9, h: 6, name: 'gedung rumah sakit', floors: 8, basement: true },
    zones: {
      banjir: [{ x: 1, y: 10, w: 4, h: 4, name: 'area rendah tergenang saat hujan' }],
      pindah: [{ x: 15, y: 3, w: 3, h: 4, name: 'jalur ramp basement', act: 'S4' }],
      tetangga: [{ x: 18, y: 0, w: 2, h: 9, name: 'RS lama yang beroperasi' }],
      sutm: [{ x: 0, y: 0, w: 1, h: 14, name: 'jalur SUTM 20 kV' }],
    },
    gates: [
      { x: 3, note: 'dekat halte dan simpang', bad: 'truk berhenti di depan halte, antre sampai simpang' },
      { x: 10, note: 'tengah muka tapak' },
      { x: 17, note: 'depan pintu IGD RS lama', bad: 'truk memotong jalur ambulans IGD' },
    ],
    facilities: ['tc', 'kantor', 'pos', 'gudang', 'besi', 'toilet', 'parkir', 'bbm', 'mess', 'tps'],
    tc: { radius: 35, cost: 3600, sutmClear: 5 }, haulRef: 180, haulRate: 3, farM: 200, costK: 2.5,
    haulActs: ['S4', 'S5', 'S8'],
    ref: { gate: 10, fac: { tc: [9, 5, 1], kantor: [13, 12, 0], pos: [9, 11, 0], gudang: [8, 9, 0], besi: [11, 10, 1], toilet: [5, 11, 1], parkir: [0, 5, 0], bbm: [4, 1, 1], mess: [18, 11, 1], tps: [10, 8, 0] } },
    default: { gate: 3, fac: { tc: [12, 4, 0], kantor: [1, 8, 0], pos: [2, 12, 0], gudang: [6, 8, 0], besi: [10, 8, 0], toilet: [9, 10, 0], parkir: [0, 10, 0], bbm: [13, 10, 0], mess: [15, 4, 1], tps: [5, 12, 0] } },
  },
  {
    key: 'site4', level: 4, base: 260000, slack: 2,
    short: 'Kantor 15 lantai + 2 basement, tapak sempit', title: 'Gedung Kantor 15 Lantai dan 2 Basement di Tapak Sempit Perkotaan',
    location: 'Jakarta Selatan, DKI Jakarta', owner: 'Perusahaan swasta',
    focus: 'Tapak 70 × 50 m di jalan utama yang padat, menempel gedung perkantoran di timur, dengan halte bus dan putaran balik di depan. Pekerja tinggal di mess luar tapak. Baru di level ini: area cuci roda harus menempel jalur truk agar lumpur galian 2 basement tidak terbawa ke jalan umum. Tower crane jib 30 m tidak boleh melintas di atas gedung tetangga.',
    cols: 14, rows: 10, cell: 5,
    building: { x: 2, y: 1, w: 8, h: 5, name: 'gedung kantor', floors: 15, basement: true },
    zones: {
      banjir: [{ x: 0, y: 7, w: 2, h: 3, name: 'tepi saluran kota yang meluap saat hujan' }],
      pindah: [{ x: 10, y: 2, w: 2, h: 3, name: 'jalur ramp basement', act: 'S4' }],
      tetangga: [{ x: 12, y: 0, w: 2, h: 6, name: 'gedung perkantoran tetangga' }],
      sutm: [],
    },
    gates: [
      { x: 1, note: 'depan halte bus', bad: 'truk berhenti di depan halte dan menghalangi bus yang menaikkan penumpang' },
      { x: 6, note: 'tengah muka tapak' },
      { x: 9, note: 'sisi timur muka tapak' },
      { x: 12, note: 'dekat putaran balik', bad: 'truk berbelok di mulut putaran balik dan antre sampai lajur cepat' },
    ],
    facilities: ['tc', 'kantor', 'pos', 'cuci', 'gudang', 'besi', 'toilet', 'parkir', 'bbm', 'tps'],
    tc: { radius: 30, cost: 3200, sutmClear: 5 }, haulRef: 130, haulRate: 4, farM: 150, costK: 3,
    haulActs: ['S4', 'S5', 'S8'],
    acts: [
      ['S1', 'Mobilisasi, pagar, site facility, dan pondasi tower crane', 3, 3, []],
      ['S2', 'Bored pile dan king post', 6, 8, ['S1']],
      ['S3', 'Diaphragm wall, dewatering, dan galian 2 basement', 7, 10, ['S2']],
      ['S4', 'Struktur basement, raft, dan ramp', 7, 10, ['S3']],
      ['S5', 'Struktur atas 15 lantai', 20, 26, ['S4']],
      ['S6', 'Fasad dan curtain wall', 10, 10, ['S5']],
      ['S7', 'MEP, lift, dan sistem gedung pintar', 14, 16, ['S4']],
      ['S8', 'Arsitektur dan finishing interior', 12, 12, ['S5']],
      ['S9', 'Jalan masuk, drainase, dan lansekap', 2, 2, ['S6']],
      ['S10', 'Testing, commissioning, dan serah terima', 2, 3, ['S7', 'S8', 'S9']],
    ],
    use: { semen: ['S4', 'S5', 'S8'], besi: ['S2', 'S4', 'S5'], bbm: ['S1', 'S2', 'S3'] },
    clashActs: ['S7', 'S5'],
    ct: {
      S1: [{ type: 'izin', name: 'Izin operasi tower crane dan persetujuan pemilik gedung tetangga' }, { type: 'gambar', name: 'Denah site facility dan rencana lalu lintas disetujui' }],
      S3: [{ type: 'gambar', name: 'Desain diaphragm wall dan dewatering disetujui' }, { type: 'inspeksi', name: 'Survei kondisi gedung tetangga sebelum galian' }],
      S4: [{ type: 'area', name: 'Jalur ramp basement bebas fasilitas' }, { type: 'material', name: 'Besi raft dan waterstop tiba' }],
      S5: [{ type: 'alat', name: 'Tower crane lolos uji beban' }, { type: 'tenaga', name: 'Operator TC dan rigger bersertifikat' }],
      S6: [{ type: 'material', name: 'Panel curtain wall disetujui dan tiba' }],
      S9: [{ type: 'area', name: 'Halaman depan bebas fasilitas sementara' }],
    },
    ref: { gate: 6, fac: { tc: [5, 2, 0], kantor: [10, 7, 1], pos: [5, 9, 0], cuci: [7, 9, 1], gudang: [7, 7, 0], besi: [2, 7, 0], toilet: [1, 6, 1], parkir: [10, 5, 0], bbm: [1, 3, 0], tps: [6, 6, 0] } },
    default: { gate: 1, fac: { tc: [9, 3, 0], kantor: [2, 8, 0], pos: [9, 9, 0], cuci: [12, 8, 0], gudang: [3, 6, 0], besi: [10, 1, 1], toilet: [13, 9, 0], parkir: [6, 7, 0], bbm: [0, 8, 0], tps: [0, 7, 0] } },
  },
  {
    key: 'site5', level: 5, base: 650000, slack: 3,
    short: 'Superblok podium + 2 tower, dua tower crane', title: 'Superblok Podium Mal dan 2 Tower Apartemen 30 Lantai',
    location: 'Kota Surabaya, Jawa Timur', owner: 'Pengembang swasta',
    focus: 'Tapak 120 × 80 m dengan kampung kota di barat, JPO dan flyover di depan, serta titik rob di sudut tenggara. Podium 80 × 40 m terlalu besar untuk satu crane. Baru di level ini: dua tower crane jib 40 m yang bersama-sama harus menjangkau seluruh podium dan stockyard besi. Tiangnya minimal 45 m berjauhan agar jib satu crane tidak menghantam tiang crane lain, dan tidak ada jib yang melintas di atas kampung, kantor, atau mess.',
    cols: 24, rows: 16, cell: 5,
    building: { x: 4, y: 2, w: 16, h: 8, name: 'podium dan 2 tower apartemen', floors: 30, basement: true },
    zones: {
      banjir: [{ x: 19, y: 12, w: 4, h: 4, name: 'titik rendah tergenang rob dan hujan' }],
      pindah: [{ x: 20, y: 3, w: 2, h: 4, name: 'jalur ramp basement', act: 'S4' }],
      tetangga: [{ x: 0, y: 0, w: 2, h: 7, name: 'kampung kota' }],
      sutm: [],
    },
    gates: [
      { x: 2, note: 'kaki jembatan penyeberangan', bad: 'truk berhenti tepat di bawah JPO, pejalan kaki menyeberang di depan truk' },
      { x: 9, note: 'sisi barat muka tapak' },
      { x: 15, note: 'sisi timur muka tapak' },
      { x: 21, note: 'kaki flyover', bad: 'truk keluar tepat di kaki flyover, kendaraan turun dengan kecepatan tinggi' },
    ],
    facilities: ['tc', 'tc2', 'kantor', 'pos', 'cuci', 'gudang', 'besi', 'toilet', 'parkir', 'bbm', 'mess', 'tps'],
    tc: { radius: 40, cost: 4200, sutmClear: 5 }, haulRef: 170, haulRate: 6, farM: 240, costK: 4,
    haulActs: ['S4', 'S5', 'S6'],
    acts: [
      ['S1', 'Mobilisasi, site facility, dan pondasi 2 tower crane', 4, 3, []],
      ['S2', 'Bored pile dan pile cap', 8, 8, ['S1']],
      ['S3', 'Dinding penahan tanah dan galian basement', 8, 8, ['S2']],
      ['S4', 'Struktur basement, raft, dan ramp', 8, 10, ['S3']],
      ['S5', 'Struktur podium mal 5 lantai', 10, 12, ['S4']],
      ['S6', 'Struktur 2 tower apartemen 30 lantai', 26, 24, ['S5']],
      ['S7', 'MEP mal dan apartemen', 20, 16, ['S4']],
      ['S8', 'Fasad dan finishing unit', 18, 14, ['S6']],
      ['S9', 'Lansekap, plaza, dan jalan lingkungan', 3, 2, ['S8']],
      ['S10', 'Testing, commissioning, dan serah terima', 3, 3, ['S7', 'S9']],
    ],
    use: { semen: ['S4', 'S5', 'S6'], besi: ['S2', 'S4', 'S6'], bbm: ['S1', 'S2', 'S3'] },
    clashActs: ['S7', 'S6'],
    ct: {
      S1: [{ type: 'izin', name: 'Izin operasi 2 tower crane dan Andalalin disetujui' }, { type: 'gambar', name: 'Denah site facility dan zona putar 2 jib disetujui' }],
      S3: [{ type: 'gambar', name: 'Desain dinding penahan dan dewatering disetujui' }, { type: 'inspeksi', name: 'Survei rumah warga kampung sebelum galian' }],
      S4: [{ type: 'area', name: 'Jalur ramp basement bebas fasilitas' }, { type: 'material', name: 'Besi raft dan waterstop tiba' }],
      S5: [{ type: 'alat', name: 'Kedua tower crane lolos uji beban dan beda tinggi jib ditetapkan' }],
      S6: [{ type: 'tenaga', name: 'Operator TC, rigger, dan signalman untuk 2 crane' }, { type: 'alat', name: 'Sistem anti tabrakan jib terpasang' }],
      S8: [{ type: 'material', name: 'Panel fasad dan keramik unit disetujui' }],
    },
    ref: { gate: 15, fac: { tc: [19, 6, 1], tc2: [10, 5, 1], kantor: [12, 14, 0], pos: [14, 13, 1], cuci: [16, 14, 1], gudang: [12, 11, 0], besi: [15, 11, 0], toilet: [3, 3, 0], parkir: [19, 12, 0], bbm: [22, 0, 0], mess: [0, 13, 1], tps: [15, 13, 1] } },
    default: { gate: 21, fac: { tc: [6, 5, 0], tc2: [12, 5, 0], kantor: [19, 12, 0], pos: [12, 15, 0], cuci: [9, 14, 0], gudang: [8, 10, 0], besi: [13, 11, 0], toilet: [23, 0, 0], parkir: [20, 3, 0], bbm: [5, 11, 0], mess: [2, 11, 0], tps: [17, 12, 0] } },
  },
  {
    key: 'site6', level: 6, base: 210000, slack: 2,
    short: 'RSUD 5 lantai + batching plant, daerah terpencil', title: 'RSUD 5 Lantai dengan Batching Plant di Lokasi Proyek',
    location: 'Kabupaten Merauke, Papua Selatan', owner: 'Pemerintah Kabupaten (RSUD)',
    focus: 'Tapak 110 × 80 m di pinggir kota tanpa pemasok beton siap pakai, jadi beton dibuat sendiri. Baru di level ini: batching plant 20 × 15 m. Debu semen dan agregatnya harus minimal 20 m dari kantor, mess, dan permukiman warga, tetapi plant harus dekat gerbang dan gedung karena truk agregat dan truk mixer bolak-balik setiap hari. Pekerja didatangkan dari luar daerah dan tinggal di mess. Ada rawa di tenggara, SUTM di timur, dan lokasi IPAL di barat laut.',
    cols: 22, rows: 16, cell: 5,
    building: { x: 6, y: 2, w: 10, h: 5, name: 'gedung RSUD', floors: 5 },
    zones: {
      banjir: [{ x: 16, y: 10, w: 6, h: 6, name: 'rawa tergenang saat hujan dan pasang' }],
      pindah: [{ x: 1, y: 1, w: 4, h: 4, name: 'lokasi IPAL dan insinerator', act: 'S9' }],
      tetangga: [{ x: 0, y: 10, w: 3, h: 6, name: 'permukiman warga' }],
      sutm: [{ x: 21, y: 0, w: 1, h: 10, name: 'jalur SUTM 20 kV' }],
    },
    gates: [
      { x: 4, note: 'mulut jalan kampung', bad: 'truk agregat masuk lewat jalan kampung yang sempit dan ramai anak-anak' },
      { x: 10, note: 'tengah muka tapak' },
      { x: 14, note: 'sisi timur muka tapak' },
      { x: 19, note: 'di tikungan jalan', bad: 'truk keluar di tikungan tanpa jarak pandang' },
    ],
    facilities: ['tc', 'kantor', 'pos', 'gudang', 'besi', 'toilet', 'parkir', 'bbm', 'mess', 'tps', 'bp'],
    tc: { radius: 35, cost: 3800, sutmClear: 5 }, haulRef: 370, haulRate: 5, farM: 300, costK: 3.5,
    haulActs: ['S3', 'S4', 'S7'],
    acts: [
      ['S1', 'Mobilisasi, site facility, batching plant, dan pondasi tower crane', 4, 4, []],
      ['S2', 'Tiang pancang dan pile cap', 6, 8, ['S1']],
      ['S3', 'Struktur bawah dan pelat lantai dasar', 5, 8, ['S2']],
      ['S4', 'Struktur atas 5 lantai', 12, 22, ['S3']],
      ['S5', 'Rangka atap dan penutup', 4, 6, ['S4']],
      ['S6', 'MEP, gas medis, dan HVAC ruang operasi', 12, 18, ['S3']],
      ['S7', 'Dinding dan finishing antibakteri', 12, 16, ['S4']],
      ['S8', 'Interior dan pemasangan alat kesehatan', 6, 10, ['S7']],
      ['S9', 'IPAL, insinerator, dan jalan lingkungan', 4, 5, ['S7']],
      ['S10', 'Testing, commissioning, dan serah terima', 2, 3, ['S5', 'S6', 'S8', 'S9']],
    ],
    use: { semen: ['S3', 'S4', 'S7'], besi: ['S2', 'S3', 'S4'], bbm: ['S1', 'S2', 'S4'] },
    clashActs: ['S6', 'S4'],
    ct: {
      S1: [{ type: 'izin', name: 'Persetujuan lingkungan untuk batching plant dan sosialisasi warga' }, { type: 'gambar', name: 'Denah site facility dan batching plant disetujui' }],
      S2: [{ type: 'material', name: 'Tiang pancang tiba lewat kapal dan truk' }, { type: 'alat', name: 'Alat pancang siap di lokasi' }],
      S3: [{ type: 'material', name: 'Semen curah dan agregat untuk batching plant tiba' }, { type: 'inspeksi', name: 'Mix design dan uji trial mix disetujui' }],
      S4: [{ type: 'alat', name: 'Tower crane lolos uji beban' }, { type: 'tenaga', name: 'Operator TC dan operator batching plant bersertifikat' }],
      S6: [{ type: 'gambar', name: 'Shop drawing gas medis disetujui' }],
      S9: [{ type: 'area', name: 'Lokasi IPAL dan insinerator bebas fasilitas' }],
    },
    ref: { gate: 10, fac: { tc: [11, 5, 1], kantor: [6, 14, 0], pos: [11, 13, 0], gudang: [7, 7, 0], besi: [9, 10, 1], toilet: [8, 0, 0], parkir: [16, 11, 1], bbm: [17, 1, 1], mess: [0, 6, 1], tps: [11, 14, 1], bp: [10, 7, 0] } },
    default: { gate: 4, fac: { tc: [17, 4, 0], kantor: [5, 14, 0], pos: [9, 15, 0], gudang: [17, 11, 0], besi: [10, 8, 0], toilet: [19, 15, 0], parkir: [14, 12, 0], bbm: [8, 13, 0], mess: [1, 2, 0], tps: [12, 14, 0], bp: [3, 10, 0] } },
  },
  {
    key: 'site7', level: 7, base: 1200000, slack: 3,
    short: 'Kantor kementerian di IKN, semua tantangan', title: 'Gedung Kantor Kementerian 12 Lantai dan 1 Basement di Ibu Kota Nusantara',
    location: 'Kawasan Inti Pusat Pemerintahan, IKN, Kalimantan Timur', owner: 'Kementerian Pekerjaan Umum',
    focus: 'Level terakhir menggabungkan semua tantangan di tapak 160 × 100 m: dua tower crane jib 40 m, batching plant, cuci roda, dan mess pekerja. SUTM 20 kV membentang di barat, gedung kementerian yang sudah beroperasi berdiri di timur, ada cekungan air hujan di barat daya, jalur ramp basement, dan jalur terowongan utilitas (MUT) yang nanti digali di depan gedung.',
    cols: 32, rows: 20, cell: 5,
    building: { x: 6, y: 2, w: 16, h: 8, name: 'gedung kantor kementerian', floors: 12, basement: true },
    zones: {
      banjir: [{ x: 1, y: 15, w: 5, h: 5, name: 'cekungan aliran air hujan' }],
      pindah: [{ x: 22, y: 3, w: 2, h: 4, name: 'jalur ramp basement', act: 'S4' }, { x: 6, y: 11, w: 16, h: 1, name: 'jalur terowongan utilitas (MUT)', act: 'S9' }],
      tetangga: [{ x: 30, y: 0, w: 2, h: 12, name: 'gedung kementerian yang beroperasi' }],
      sutm: [{ x: 0, y: 0, w: 1, h: 20, name: 'jalur SUTM 20 kV' }],
    },
    gates: [
      { x: 3, note: 'dekat halte bus otonom', bad: 'truk memotong jalur bus dan pejalan kaki di halte' },
      { x: 11, note: 'sisi barat muka tapak' },
      { x: 17, note: 'tengah muka tapak' },
      { x: 24, note: 'sisi timur muka tapak' },
      { x: 29, note: 'depan lobi gedung kementerian', bad: 'truk melintas di depan lobi dan jalur tamu kementerian' },
    ],
    facilities: ['tc', 'tc2', 'kantor', 'pos', 'cuci', 'gudang', 'besi', 'toilet', 'parkir', 'bbm', 'mess', 'tps', 'bp'],
    tc: { radius: 40, cost: 4500, sutmClear: 5 }, haulRef: 440, haulRate: 8, farM: 320, costK: 5,
    haulActs: ['S4', 'S5', 'S8'],
    acts: [
      ['S1', 'Mobilisasi, base camp, batching plant, dan pondasi 2 tower crane', 4, 4, []],
      ['S2', 'Bored pile dan pile cap', 7, 8, ['S1']],
      ['S3', 'Dinding penahan tanah dan galian basement', 6, 7, ['S2']],
      ['S4', 'Struktur basement, raft, dan ramp', 7, 10, ['S3']],
      ['S5', 'Struktur atas 12 lantai', 18, 24, ['S4']],
      ['S6', 'Fasad hemat energi dan curtain wall', 10, 10, ['S5']],
      ['S7', 'MEP, panel surya, dan sistem gedung pintar', 16, 16, ['S4']],
      ['S8', 'Arsitektur dan finishing interior', 12, 12, ['S5']],
      ['S9', 'Terowongan utilitas (MUT), lansekap, dan jalan lingkungan', 5, 6, ['S6']],
      ['S10', 'Testing, commissioning, dan serah terima', 3, 3, ['S7', 'S8', 'S9']],
    ],
    use: { semen: ['S4', 'S5', 'S8'], besi: ['S2', 'S4', 'S5'], bbm: ['S1', 'S2', 'S3'] },
    clashActs: ['S7', 'S5'],
    ct: {
      S1: [{ type: 'izin', name: 'Izin operasi 2 tower crane, rekomendasi PLN, dan persetujuan lingkungan batching plant' }, { type: 'gambar', name: 'Denah site facility, zona putar 2 jib, dan batching plant disetujui' }],
      S3: [{ type: 'gambar', name: 'Desain dinding penahan dan dewatering disetujui' }, { type: 'inspeksi', name: 'Survei gedung kementerian tetangga sebelum galian' }],
      S4: [{ type: 'area', name: 'Jalur ramp basement bebas fasilitas' }, { type: 'material', name: 'Semen curah, agregat, dan besi raft tiba' }],
      S5: [{ type: 'alat', name: 'Kedua tower crane lolos uji beban dan sistem anti tabrakan terpasang' }, { type: 'tenaga', name: 'Operator TC, rigger, dan operator batching plant bersertifikat' }],
      S6: [{ type: 'material', name: 'Panel fasad hemat energi disetujui' }],
      S9: [{ type: 'area', name: 'Jalur terowongan utilitas bebas fasilitas sementara' }],
    },
    ref: { gate: 17, fac: { tc: [10, 7, 0], tc2: [20, 8, 1], kantor: [21, 18, 0], pos: [17, 17, 1], cuci: [15, 18, 1], gudang: [18, 12, 0], besi: [17, 15, 0], toilet: [24, 1, 1], parkir: [7, 12, 0], bbm: [26, 14, 0], mess: [6, 17, 0], tps: [15, 16, 0], bp: [14, 12, 0] } },
    default: { gate: 29, fac: { tc: [3, 5, 0], tc2: [24, 5, 0], kantor: [26, 16, 0], pos: [20, 19, 0], cuci: [27, 18, 0], gudang: [1, 16, 0], besi: [12, 10, 0], toilet: [31, 19, 0], parkir: [22, 3, 0], bbm: [25, 15, 0], mess: [8, 17, 0], tps: [16, 13, 0], bp: [8, 13, 0] } },
  },
];

function acts(c) {
  if (c.acts) return c.acts;
  if (c.key === 'site2') {
    return [
      ['S1', 'Mobilisasi, pagar, dan site facility', 2, 3, []],
      ['S2', 'Bored pile dan pile cap', 5, 9, ['S1']],
      ['S3', 'Dinding penahan tanah dan galian basement', 5, 8, ['S2']],
      ['S4', 'Struktur basement, raft, dan ramp', 5, 10, ['S3']],
      ['S5', 'Struktur atas 6 lantai', 12, 26, ['S4']],
      ['S6', 'MEP dan plumbing unit', 9, 16, ['S4']],
      ['S7', 'Dinding, fasad, dan finishing unit', 9, 20, ['S5']],
      ['S8', 'Lansekap, drainase, dan jalan lingkungan', 2, 4, ['S7']],
      ['S9', 'Testing, commissioning, dan serah terima', 1, 4, ['S6', 'S8']],
    ];
  }
  if (c.level === 1) {
    return [
      ['S1', 'Mobilisasi, pagar proyek, dan site facility', 2, 4, []],
      ['S2', 'Pondasi footplat dan sloof', 4, 12, ['S1']],
      ['S3', 'Struktur beton lantai 1 sampai 3', 8, 30, ['S2']],
      ['S4', 'Rangka atap baja ringan dan penutup', 3, 8, ['S3']],
      ['S5', 'Dinding bata dan plester', 6, 14, ['S3']],
      ['S6', 'MEP, ground tank, dan septic tank', 5, 12, ['S3']],
      ['S7', 'Finishing lantai, plafon, dan cat', 5, 14, ['S4', 'S5']],
      ['S8', 'Saluran, paving, dan sumur resapan', 3, 6, ['S6']],
      ['S9', 'Pembersihan, uji fungsi, dan serah terima', 1, 3, ['S7', 'S8']],
    ];
  }
  return [
    ['S1', 'Mobilisasi, pagar, site facility, dan pondasi tower crane', 3, 3, []],
    ['S2', 'Bored pile dan pile cap', 6, 9, ['S1']],
    ['S3', 'Dinding penahan tanah dan galian basement', 6, 8, ['S2']],
    ['S4', 'Struktur basement, raft, dan ramp', 6, 10, ['S3']],
    ['S5', 'Struktur atas 8 lantai', 16, 26, ['S4']],
    ['S6', 'Fasad dan curtain wall', 8, 10, ['S5']],
    ['S7', 'MEP, gas medis, dan HVAC ruang operasi', 12, 18, ['S4']],
    ['S8', 'Arsitektur dan finishing interior', 10, 12, ['S5']],
    ['S9', 'Lansekap, jalan lingkungan, dan drainase', 3, 2, ['S6']],
    ['S10', 'Testing, commissioning, dan serah terima', 2, 2, ['S7', 'S8', 'S9']],
  ];
}

export const SITE_ACT = 'S1';

function build(c) {
  const k = c.base / 9000;
  const S = (v) => Math.max(1, Math.round(v * k));
  const base = costed(acts(c).map(([id, name, dur, w, deps]) => ({ id, name, dur, w, deps })), c.base * 0.9);
  const site = {
    level: c.level, cols: c.cols, rows: c.rows, cell: c.cell, building: c.building, zones: c.zones, gates: c.gates,
    facilities: c.facilities, tc: c.tc, toiletGap: c.toiletGap, haulRef: c.haulRef, haulRate: c.haulRate, farM: c.farM, costK: c.costK,
    haulActs: c.haulActs, act: SITE_ACT, default: c.default, ref: c.ref,
  };
  // jadwal dan kontrak dari tata letak acuan, supaya kontrak cocok dengan rencana yang baik
  const refCalc = siteCalc(site, cleanSite(site, c.ref));
  const actsRef = base.map((a) => (c.haulActs.includes(a.id) ? { ...a, dur: Math.max(1, Math.round(a.dur * refCalc.durF)) } : a));
  const fw = forward(actsRef);
  const deadline = fw.finish + c.slack;
  const direct = base.reduce((s, a) => s + a.cost, 0) + refCalc.cost;
  const contract = r10(direct / 0.905 / 10) * 10;
  const m = c.cols * c.cell, n = c.rows * c.cell;

  const scenario = {
    site: true,
    id: c.key, key: c.key, level: c.level,
    short: c.short, tagline: c.focus, title: c.title, location: c.location, owner: c.owner,
    contract, deadline,
    penaltyPerWeek: Math.round(contract * 0.007),
    costScale: k,
    brief: [
      `${c.title}, ${c.location}. Nilai kontrak ${rpMiliar(contract)}.`,
      `Tapak ${m} × ${n} m, jalan umum di sisi depan. Geser ${c.facilities.length} fasilitas sementara ke posisi terbaik, pilih gerbang, lalu tekan Periksa.`,
      'Tata letak dinilai per kriteria (total 100): akses gerbang, kontrol keamanan, genangan, jarak aman BBM, sanitasi, urutan pekerjaan, dan efisiensi angkut material. Lulus dengan skor 80.',
      c.focus,
    ],
  };

  const materials = [
    { id: 'semen', name: 'Semen dan material kering di gudang', usedBy: c.use ? c.use.semen : c.level === 1 ? ['S2', 'S3', 'S5'] : ['S4', 'S5', c.key === 'site2' ? 'S7' : 'S8'], levels: buffer(S, 20, 45) },
    { id: 'besi', name: 'Besi beton di stockyard', usedBy: c.use ? c.use.besi : c.level === 1 ? ['S2', 'S3'] : ['S2', 'S4', 'S5'], levels: buffer(S, 25, 60) },
    { id: 'bbm', name: 'Solar genset dan alat berat', usedBy: c.use ? c.use.bbm : c.level === 1 ? ['S1', 'S2'] : ['S1', 'S2', 'S3'], levels: buffer(S, 8, 18) },
  ];

  const risks = [
    { id: 'r_banjir', name: 'Genangan dan banjir di dalam tapak', response: 'Pompa, karung pasir, dan saluran sementara di titik rendah' },
    { id: 'r_api', name: 'Kebakaran di gudang atau tangki BBM', response: 'APAR, dinding tahan api, dan izin kerja panas (hot work permit)' },
    { id: 'r_curi', name: 'Pencurian material', response: 'Satpam 24 jam, CCTV, dan kontrol surat jalan di gerbang' },
    { id: 'r_k3', name: 'Kecelakaan kerja', response: 'Safety induction, jalur pejalan kaki terpisah, dan pengawas K3' },
    { id: 'r_warga', name: 'Keluhan warga dan lalu lintas', response: 'Sosialisasi, flagman, dan jam bongkar muat di luar jam sibuk' },
    { id: 'r_cuaca', name: 'Hujan deras saat pengecoran', response: 'Terpal cor dan jadwal cor fleksibel' },
    { id: 'r_kas', name: 'Pembayaran termin terlambat', response: 'Fasilitas kredit modal kerja' },
    c.tc ? { id: 'r_tc', name: 'Gangguan tower crane (angin, listrik, tabrakan jib)', response: 'Pembatas putar jib, anemometer, dan koordinasi PLN' }
      : { id: 'r_alat', name: 'Kerusakan alat (molen, bar bender, genset)', response: 'Kontrak alat cadangan dan perawatan harian' },
  ];

  const defaultPlan = {
    modes: Object.fromEntries(base.map((a) => [a.id, 'normal'])),
    buffers: { semen: 'sedang', besi: 'sedang', bbm: 'sedang' },
    risks: [], contingencyPct: 5, bim: 'tanpa',
    site: cleanSite(site, c.default),
  };

  const CT = c.ct ? c.ct : c.key === 'site2' ? {
    S1: [{ type: 'izin', name: 'Izin lingkungan dan sosialisasi warga sekitar' }, { type: 'gambar', name: 'Denah site facility disetujui konsultan' }],
    S3: [{ type: 'gambar', name: 'Desain dinding penahan dan dewatering disetujui' }, { type: 'inspeksi', name: 'Survei rumah warga sebelum galian' }],
    S4: [{ type: 'area', name: 'Jalur ramp basement bebas fasilitas' }, { type: 'material', name: 'Besi raft dan waterstop tiba' }],
    S5: [{ type: 'alat', name: 'Mobile crane dan concrete pump siap' }],
    S7: [{ type: 'material', name: 'Material fasad dan keramik unit disetujui' }],
  } : c.level === 1 ? {
    S1: [{ type: 'izin', name: 'Izin pemakaian bahu jalan untuk gerbang proyek' }, { type: 'gambar', name: 'Denah site facility disetujui konsultan' }],
    S2: [{ type: 'gambar', name: 'Gambar pondasi revisi dari perencana' }, { type: 'alat', name: 'Molen dan vibrator siap' }],
    S3: [{ type: 'material', name: 'Besi beton tiba di stockyard' }, { type: 'inspeksi', name: 'Pemeriksaan bekisting dan tulangan kolom' }],
    S5: [{ type: 'material', name: 'Bata ringan dan mortar tiba' }],
    S6: [{ type: 'gambar', name: 'Shop drawing plumbing dan ground tank' }, { type: 'area', name: 'Area ground tank bebas fasilitas' }],
    S7: [{ type: 'material', name: 'Keramik dan cat disetujui owner' }],
    S8: [{ type: 'area', name: 'Halaman bebas material dan fasilitas' }],
  } : {
    S1: [{ type: 'izin', name: 'Izin operasi tower crane dan rekomendasi PLN' }, { type: 'gambar', name: 'Denah site facility dan zona putar jib disetujui' }],
    S2: [{ type: 'alat', name: 'Mesin bor dan crane servis siap' }, { type: 'gambar', name: 'Data penyelidikan tanah disetujui' }],
    S3: [{ type: 'gambar', name: 'Desain dinding penahan dan dewatering disetujui' }, { type: 'inspeksi', name: 'Survei bangunan RS lama sebelum galian' }],
    S4: [{ type: 'area', name: 'Jalur ramp basement bebas fasilitas' }, { type: 'material', name: 'Besi raft dan waterstop tiba' }],
    S5: [{ type: 'alat', name: 'Tower crane lolos uji beban' }, { type: 'tenaga', name: 'Operator TC dan rigger bersertifikat' }],
    S7: [{ type: 'gambar', name: 'Shop drawing gas medis disetujui' }],
    S8: [{ type: 'material', name: 'Material finishing antibakteri disetujui' }],
    S9: [{ type: 'area', name: 'Halaman bebas fasilitas sementara' }],
  };

  const cs = c.cell, B = c.building;
  const H = (c.building.floors || 3) * 4;
  const toW = (x, y) => [(x - c.cols / 2) * cs, 0, (y - c.rows / 2) * cs];
  const clashes = [
    { act: c.clashActs ? c.clashActs[0] : 'S6', name: 'Jalur pipa air bersih menabrak pondasi kolom tepi', pos: toW(B.x, B.y + B.h).map((v, i) => (i === 1 ? 1 : v)) },
    { act: c.clashActs ? c.clashActs[1] : c.level === 1 ? 'S3' : 'S5', name: 'Balok tepi menabrak bukaan tangga darurat', pos: toW(B.x + B.w / 2, B.y).map((v, i) => (i === 1 ? H * 0.6 : v)) },
  ];

  const siteGame = { ...c, site, deadline, schedule: fw, k, contract };
  return { scenario, activities: base, materials, risks, defaultPlan, constraints: CT, clashes, siteGame, site };
}

const LIVE = LEVELS.filter((c) => !c.draft);
export const SITE_LEVELS = LIVE.map((c) => c.key);
export const SITES = Object.fromEntries(LIVE.map((c) => [c.key, build(c)]));
/** Level yang sudah dirancang tetapi belum dibuka (dipakai uji dan pengembangan level berikutnya). */
export const SITE_DRAFTS = Object.fromEntries(LEVELS.filter((c) => c.draft).map((c) => [c.key, build(c)]));
