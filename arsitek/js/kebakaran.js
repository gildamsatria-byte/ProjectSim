/* Mesin Simulasi Uji Keselamatan Kebakaran · ArsitekSim (jalur Keselamatan Kebakaran)
 * Dipindahkan dari octonaut.id/academy/arsitek/simulasi-kebakaran/ (engine.js) menjadi modul ES, supaya dipakai
 * bersama oleh browser dan server (penilaian ulang di /api/ars-result).
 * Berisi data skenario denah, perhitungan jarak tempuh (grid 0,25 m, 16 arah), dan penilaian rencana
 * terhadap Permen PU No. 26/PRT/M/2008 (berbasis NFPA 101), Permenaker No. 04/1980, dan NFPA 10.
 */
const KEBAKARAN = (function () {
  'use strict';

  var RES = 0.25; // ukuran sel grid, meter

  /* ---------- standar ---------- */
  // Faktor beban hunian (m² per orang), Permen PU 26/2008 tabel beban hunian (sama dengan NFPA 101)
  var FAKTOR = {
    bisnis: { f: 9.3, ket: 'Bisnis/kantor, luas kotor' },
    rakit_padat: { f: 0.65, ket: 'Pertemuan umum terkonsentrasi tanpa kursi tetap, luas bersih' },
    rakit_longgar: { f: 1.4, ket: 'Pertemuan umum kurang terkonsentrasi tanpa kursi tetap, luas bersih' },
    kelas: { f: 1.9, ket: 'Pendidikan, ruang kelas, luas bersih' },
    hotel: { f: 18.6, ket: 'Hotel dan asrama, luas kotor' },
    dagang: { f: 2.8, ket: 'Usaha dagang, lantai penjualan di permukaan jalan, luas kotor' },
    gudang: { f: 27.9, ket: 'Gudang dan ruang penyimpanan, luas kotor' },
    rawat_inap: { f: 11.1, ket: 'Perawatan kesehatan, area rawat inap, luas kotor' },
    industri: { f: 9.3, ket: 'Industri umum, luas kotor' }
  };
  // Jarak tempuh maksimum ke eksit (m): [tanpa sprinkler, dengan sprinkler]
  var JARAK = {
    bisnis: [61, 91],
    pertemuan: [61, 76],
    pendidikan: [45, 61],
    dagang: [46, 76],
    kesehatan: [46, 61],
    industri: [61, 76]
  };
  var JARAK_NAMA = { bisnis: 'Bisnis (kantor)', pertemuan: 'Pertemuan umum', pendidikan: 'Pendidikan', dagang: 'Usaha dagang', kesehatan: 'Perawatan kesehatan', industri: 'Industri umum' };
  var LEBAR_MIN = 91.5;       // cm, lebar bersih minimum sarana jalan ke luar (Permen PU 26/2008 3.10.3.3.1)
  var FAKTOR_KAPASITAS = 0.5; // cm per orang untuk komponen datar dan pintu (Permen PU 26/2008 tabel 3.10.3.1)
  var BUKA_LUAR_MIN = 50;     // orang; pintu yang melayani 50 orang atau lebih membuka ke arah jalan ke luar (3.7.1.2)
  var APAR_ANTAR = 15;        // m, jarak antar APAR (Permenaker 04/1980 pasal 4 ayat 5)
  var APAR_TEMPUH = 22.9;     // m, jarak tempuh maksimum ke APAR kelas A (NFPA 10)

  function eksitPerlu(n) { return n > 1000 ? 4 : n > 500 ? 3 : 2; }

  /* ---------- skenario ---------- */
  // Dinding dalam ditulis sebagai garis lurus dengan celah pintu: [x1, y1, x2, y2, [[awal, akhir], ...]]
  function dindingKelas(lebar, yDinding, yLuar, kelasX, pintuOffset) {
    var w = [];
    var celah = kelasX.map(function (x) { return [x + pintuOffset, x + pintuOffset + 1]; });
    w.push([0, yDinding, lebar, yDinding, celah]);
    kelasX.forEach(function (x) { if (x > 0) w.push([x, yDinding, x, yLuar, []]); });
    return w;
  }

  var SKENARIO = [
    {
      id: 'kantor',
      nama: 'Kantor sewa, lantai dasar',
      ringkas: 'Lantai kantor terbuka 64 × 24 m dengan inti bangunan di tengah, ruang rapat, ruang direktur, pantry, dan gudang arsip.',
      W: 64, H: 24,
      jenis: 'bisnis', jenisNama: 'Bisnis (kantor)', sprinkler: false,
      ruang: [{ nama: 'Seluruh lantai kantor, termasuk inti', luas: 64 * 24, faktor: 'bisnis', ket: 'Luas kotor 64 × 24 m' }],
      catatan: 'Lantai ini berada di permukaan tanah, jadi semua pintu eksit di dinding luar langsung menuju halaman. Bangunan belum memakai sprinkler.',
      dinding: [
        [0, 6, 16, 6, [[6, 7], [14, 15]]],
        [8, 0, 8, 6, []],
        [16, 0, 16, 6, []],
        [52, 0, 52, 8, []],
        [52, 8, 64, 8, [[53, 54]]],
        [0, 18, 10, 18, [[8, 9]]],
        [10, 18, 10, 24, []],
        [56, 18, 56, 24, []],
        [56, 18, 64, 18, [[57, 58]]]
      ],
      halangan: [{ x: 28, y: 8, w: 8, h: 8, label: 'Inti: lift, tangga, toilet' }],
      label: [
        { x: 4, y: 3, t: 'Rapat 1' }, { x: 12, y: 3, t: 'Rapat 2' }, { x: 58, y: 4, t: 'Direktur' },
        { x: 5, y: 21, t: 'Pantry' }, { x: 60, y: 21, t: 'Arsip' }, { x: 22, y: 12, t: 'Area kerja terbuka' }, { x: 46, y: 12, t: 'Area kerja terbuka' }
      ],
      contoh: {
        pintu: [{ sisi: 'W', pos: 12, lebar: 120, buka: 'luar' }, { sisi: 'E', pos: 13, lebar: 120, buka: 'luar' }],
        apar: [[8, 12], [20, 6], [20, 18], [32, 4], [32, 20], [44, 6], [44, 18], [56, 12]]
      }
    },
    {
      id: 'aula',
      nama: 'Aula serbaguna, kursi lepas',
      ringkas: 'Aula 30 × 24 m untuk seminar dan resepsi dengan kursi lepas yang disusun rapat. Panggung 4 m di sisi utara.',
      W: 30, H: 24,
      jenis: 'pertemuan', jenisNama: 'Pertemuan umum (aula)', sprinkler: false,
      ruang: [
        { nama: 'Area duduk aula', luas: 30 * 20, faktor: 'rakit_padat', ket: 'Luas bersih 30 × 20 m, kursi lepas disusun rapat' },
        { nama: 'Panggung', luas: 0, faktor: null, ket: '30 × 4 m, untuk latihan ini tidak dihitung sebagai beban hunian' }
      ],
      catatan: 'Aula satu lantai di permukaan tanah tanpa sprinkler. Pada acara terbesar kursi disusun rapat tanpa meja.',
      dinding: [[0, 4, 30, 4, [[1, 3], [27, 29]]]],
      halangan: [],
      label: [{ x: 15, y: 2, t: 'Panggung' }, { x: 15, y: 14, t: 'Area duduk (kursi lepas)' }],
      contoh: {
        pintu: [
          { sisi: 'S', pos: 15, lebar: 240, buka: 'luar' },
          { sisi: 'W', pos: 14, lebar: 180, buka: 'luar' },
          { sisi: 'E', pos: 14, lebar: 180, buka: 'luar' }
        ],
        apar: [[3, 8], [27, 8], [15, 6], [3, 20], [27, 20], [15, 22]]
      }
    },
    {
      id: 'sekolah',
      nama: 'Gedung sekolah, lantai dasar',
      ringkas: 'Gedung kelas 72 × 18 m: 16 ruang kelas 8 × 7,5 m di kiri dan kanan koridor 3 m, dengan lobi 16 m di sisi selatan.',
      W: 72, H: 18,
      jenis: 'pendidikan', jenisNama: 'Pendidikan (sekolah)', sprinkler: true,
      ruang: [
        { nama: '16 ruang kelas', luas: 16 * 60, faktor: 'kelas', ket: 'Masing-masing 8 × 7,5 m, luas bersih' },
        { nama: 'Koridor dan lobi', luas: 0, faktor: null, ket: 'Ruang sirkulasi, tidak menambah beban hunian' }
      ],
      catatan: 'Gedung sudah dilengkapi sprinkler otomatis di seluruh lantai. Pintu ruang kelas ke koridor lebarnya 1 m dan tidak termasuk tugas ini.',
      dinding: (function () {
        var w = [];
        var utara = [0, 8, 16, 24, 32, 40, 48, 56, 64];
        w = w.concat(dindingKelas(72, 7.5, 0, utara, 6.5));
        // sisi selatan: kelas 0-8, 8-16, 16-24, lobi 24-40, kelas 40-72
        w.push([0, 10.5, 24, 10.5, [[6.5, 7.5], [14.5, 15.5], [22.5, 23.5]]]);
        w.push([40, 10.5, 72, 10.5, [[46.5, 47.5], [54.5, 55.5], [62.5, 63.5], [70.5, 71.5]]]);
        [8, 16, 24, 40, 48, 56, 64].forEach(function (x) { w.push([x, 10.5, x, 18, []]); });
        return w;
      })(),
      halangan: [],
      label: (function () {
        var l = [];
        for (var i = 0; i < 9; i++) l.push({ x: i * 8 + 4, y: 3.75, t: 'Kelas' });
        [0, 8, 16, 40, 48, 56, 64].forEach(function (x) { l.push({ x: x + 4, y: 14.25, t: 'Kelas' }); });
        l.push({ x: 32, y: 14.25, t: 'Lobi' });
        l.push({ x: 36, y: 9, t: 'Koridor 3 m' });
        return l;
      })(),
      contoh: {
        pintu: [
          { sisi: 'W', pos: 9, lebar: 150, buka: 'luar' },
          { sisi: 'E', pos: 9, lebar: 150, buka: 'luar' },
          { sisi: 'S', pos: 32, lebar: 200, buka: 'luar' }
        ],
        apar: [[4, 9], [18, 9], [32, 9], [46, 9], [60, 9], [70, 9]]
      }
    },
    {
      id: 'swalayan',
      nama: 'Pasar swalayan dengan gudang belakang',
      ringkas: 'Pasar swalayan 56 × 32 m: area penjualan dengan rak gondola dan deretan kasir, gudang barang 8 m di sisi utara, dan kantor manajer di pojok gudang.',
      W: 56, H: 32,
      jenis: 'dagang', jenisNama: 'Usaha dagang (pasar swalayan)', sprinkler: false,
      ruang: [
        { nama: 'Area penjualan, rak, dan kasir', luas: 56 * 24, faktor: 'dagang', ket: 'Luas kotor 56 × 24 m' },
        { nama: 'Gudang barang dan kantor', luas: 56 * 8, faktor: 'gudang', ket: 'Luas kotor 56 × 8 m' }
      ],
      catatan: 'Bangunan satu lantai di permukaan tanah tanpa sprinkler. Tiap ruang memakai faktor beban hunian sesuai fungsinya, jadi gudang tidak dihitung seperti area penjualan. Rak gondola setinggi 2 m tidak bisa dilewati.',
      dinding: [
        [0, 8, 56, 8, [[10, 12], [40, 42]]],
        [46, 0, 46, 8, [[5, 6]]]
      ],
      halangan: (function () {
        var h = [];
        for (var x = 6; x <= 46; x += 4) h.push({ x: x, y: 11, w: 1.2, h: 12, label: '', jenis: 'rak' });
        [12, 18, 24, 30, 36, 42].forEach(function (x) { h.push({ x: x, y: 26, w: 2.4, h: 1.2, label: '', jenis: 'kasir' }); });
        return h;
      })(),
      label: [
        { x: 22, y: 4, t: 'Gudang barang' }, { x: 51, y: 3, t: 'Kantor' }, { x: 27, y: 10, t: 'Rak gondola' },
        { x: 27, y: 25, t: 'Kasir' }, { x: 27, y: 30, t: 'Area depan kasir' }, { x: 52, y: 17, t: 'Produk segar' }
      ],
      contoh: {
        pintu: [{ sisi: 'S', pos: 28, lebar: 200, buka: 'luar' }, { sisi: 'N', pos: 30, lebar: 120, buka: 'luar' }, { sisi: 'W', pos: 20, lebar: 120, buka: 'luar' }],
        apar: [[4, 4], [18, 4], [32, 4], [50, 6], [4, 17], [18, 24], [32, 24], [46, 24], [53, 14], [8, 30], [24, 30], [40, 30], [54, 29]]
      }
    },
    {
      id: 'rs',
      nama: 'Bangsal rawat inap rumah sakit',
      ringkas: 'Bangsal rawat inap 72 × 24 m di lantai dasar: 18 kamar pasien di kiri dan kanan koridor 3 m, nurse station di tengah, dan ruang tindakan di ujung timur.',
      W: 72, H: 24,
      jenis: 'kesehatan', jenisNama: 'Perawatan kesehatan (rumah sakit)', sprinkler: true,
      ruang: [{ nama: 'Seluruh bangsal rawat inap', luas: 72 * 24, faktor: 'rawat_inap', ket: 'Luas kotor 72 × 24 m, termasuk koridor dan nurse station' }],
      catatan: 'Bangsal di lantai dasar, bersprinkler otomatis. Pasien banyak yang tidak bisa berjalan sendiri dan harus didorong di tempat tidur, jadi eksit di ujung koridor sangat menentukan. Pintu kamar ke koridor lebarnya 1,2 m dan tidak termasuk tugas ini.',
      dinding: (function () {
        var w = [], u = [], sl = [];
        for (var x = 0; x < 64; x += 8) { u.push([x + 3, x + 4.2]); sl.push([x + 3, x + 4.2]); }
        w.push([0, 10.5, 72, 10.5, u.concat([[67, 68.2]])]);
        w.push([0, 13.5, 72, 13.5, sl.concat([[67, 68.2]])]);
        [8, 16, 24, 32, 40, 48, 56, 64].forEach(function (x) { w.push([x, 0, x, 10.5, []]); w.push([x, 13.5, x, 24, []]); });
        return w;
      })(),
      halangan: [{ x: 33, y: 11.4, w: 6, h: 1.2, label: 'Nurse station', jenis: 'meja' }],
      label: (function () {
        var l = [];
        for (var i = 0; i < 8; i++) { l.push({ x: i * 8 + 4, y: 5, t: 'Kamar' }); l.push({ x: i * 8 + 4, y: 19, t: 'Kamar' }); }
        l.push({ x: 68, y: 5, t: 'Tindakan' }, { x: 68, y: 19, t: 'Linen' }, { x: 20, y: 12, t: 'Koridor 3 m' });
        return l;
      })(),
      contoh: {
        pintu: [{ sisi: 'W', pos: 12, lebar: 180, buka: 'luar' }, { sisi: 'E', pos: 12, lebar: 180, buka: 'luar' }],
        apar: [[4, 12], [16, 12], [28, 12], [44, 12], [56, 12], [68, 12]]
      }
    },
    {
      id: 'pabrik',
      nama: 'Pabrik garmen, lantai produksi',
      ringkas: 'Lantai produksi pabrik garmen 64 × 30 m: deretan meja jahit, gudang bahan di barat laut, gudang barang jadi di timur laut, ruang genset dan panel di selatan.',
      W: 64, H: 30,
      jenis: 'industri', jenisNama: 'Industri umum (pabrik garmen)', sprinkler: false,
      ruang: [{ nama: 'Seluruh lantai pabrik', luas: 64 * 30, faktor: 'industri', ket: 'Luas kotor 64 × 30 m, termasuk gudang dan ruang genset' }],
      catatan: 'Pabrik satu lantai di permukaan tanah, belum bersprinkler. Bahan kain mudah terbakar, jadi APAR harus menjangkau setiap meja jahit dan setiap gudang. Deretan meja jahit tidak bisa dilewati; jalan hanya lewat lorong di antara dan di ujung deretan.',
      dinding: [
        [0, 8, 14, 8, [[11, 13]]],
        [14, 0, 14, 8, []],
        [50, 0, 50, 8, []],
        [50, 8, 64, 8, [[51, 53]]],
        [24, 24, 24, 30, []],
        [24, 24, 36, 24, [[33, 34.5]]],
        [36, 24, 36, 30, []]
      ],
      halangan: (function () {
        var h = [];
        for (var y = 11; y <= 20; y += 3) { h.push({ x: 4, y: y, w: 24, h: 1.2, label: '', jenis: 'jahit' }); h.push({ x: 32, y: y, w: 26, h: 1.2, label: '', jenis: 'jahit' }); }
        h.push({ x: 18, y: 2, w: 10, h: 3, label: '', jenis: 'potong' }, { x: 34, y: 2, w: 10, h: 3, label: '', jenis: 'potong' });
        return h;
      })(),
      label: [
        { x: 7, y: 4, t: 'Gudang bahan' }, { x: 57, y: 4, t: 'Gudang jadi' }, { x: 32, y: 6.5, t: 'Meja potong' },
        { x: 30, y: 17, t: 'Lini jahit' }, { x: 30, y: 27, t: 'Genset dan panel' }, { x: 12, y: 27, t: 'Lorong bongkar muat' }
      ],
      contoh: {
        pintu: [{ sisi: 'W', pos: 16, lebar: 120, buka: 'luar' }, { sisi: 'E', pos: 16, lebar: 120, buka: 'luar' }, { sisi: 'S', pos: 12, lebar: 120, buka: 'luar' }],
        apar: [[4, 4], [11, 7], [20, 7.5], [34, 7.5], [46, 4], [57, 6], [2, 16], [16, 10], [30, 10], [44, 10], [60, 16], [16, 22.5], [30, 22.5], [44, 22.5], [6, 27], [30, 27], [48, 27], [62, 27]]
      }
    },
    {
      id: 'mal',
      nama: 'Mal lingkungan, lantai dasar',
      ringkas: 'Lantai dasar mal 60 × 32 m: deretan toko di utara dan selatan, koridor atrium di tengah, food court di tenggara, dan ruang serbaguna untuk acara di timur laut.',
      W: 60, H: 32,
      jenis: 'dagang', jenisNama: 'Usaha dagang (mal) dengan ruang pertemuan', sprinkler: true,
      ruang: [
        { nama: 'Toko dan koridor atrium', luas: 60 * 32 - 240 - 320, faktor: 'dagang', ket: 'Luas kotor 1.360 m² (seluruh lantai dikurangi food court dan ruang serbaguna)' },
        { nama: 'Food court', luas: 240, faktor: 'rakit_longgar', ket: '24 × 10 m, meja dan kursi lepas' },
        { nama: 'Ruang serbaguna', luas: 320, faktor: 'rakit_padat', ket: '20 × 16 m, acara dengan kursi lepas disusun rapat' }
      ],
      catatan: 'Mal bersprinkler otomatis di seluruh lantai. Bila satu lantai punya beberapa fungsi, beban huniannya dihitung per ruang lalu dijumlahkan. Batas jarak tempuh mengikuti fungsi utama (usaha dagang). Semua eksit di dinding luar langsung menuju halaman.',
      dinding: [
        [0, 10, 40, 10, [[3, 5], [11, 13], [19, 21], [27, 29], [35, 37]]],
        [8, 0, 8, 10, []], [16, 0, 16, 10, []], [24, 0, 24, 10, []], [32, 0, 32, 10, []],
        [40, 0, 40, 16, []],
        [40, 16, 60, 16, [[43, 46], [54, 57]]],
        [0, 22, 36, 22, [[3.5, 5.5], [12.5, 14.5], [21.5, 23.5], [30.5, 32.5]]],
        [9, 22, 9, 32, []], [18, 22, 18, 32, []], [27, 22, 27, 32, []], [36, 22, 36, 32, []]
      ],
      halangan: [{ x: 16, y: 14, w: 8, h: 4, label: 'Void atrium dan eskalator', jenis: 'void' }],
      label: [
        { x: 4, y: 5, t: 'Toko' }, { x: 12, y: 5, t: 'Toko' }, { x: 20, y: 5, t: 'Toko' }, { x: 28, y: 5, t: 'Toko' }, { x: 36, y: 5, t: 'Toko' },
        { x: 4.5, y: 27, t: 'Toko' }, { x: 13.5, y: 27, t: 'Toko' }, { x: 22.5, y: 27, t: 'Toko' }, { x: 31.5, y: 27, t: 'Toko' },
        { x: 50, y: 8, t: 'Ruang serbaguna' }, { x: 48, y: 27, t: 'Food court' }, { x: 32, y: 19, t: 'Koridor atrium' }
      ],
      contoh: {
        pintu: [
          { sisi: 'W', pos: 16, lebar: 200, buka: 'luar' },
          { sisi: 'N', pos: 50, lebar: 180, buka: 'luar' },
          { sisi: 'E', pos: 8, lebar: 180, buka: 'luar' },
          { sisi: 'S', pos: 48, lebar: 200, buka: 'luar' }
        ],
        apar: [[4, 8], [12, 8], [20, 8], [28, 8], [36, 8], [44, 4], [56, 4], [44, 13], [56, 13], [4, 14], [28, 14], [40, 19], [54, 19], [12, 20], [4.5, 24], [13.5, 24], [22.5, 24], [31.5, 24], [42, 30], [54, 30]]
      }
    }
  ];

  /* ---------- geometri pintu ---------- */
  function panjangSisi(sc, sisi) { return sisi === 'N' || sisi === 'S' ? sc.W : sc.H; }
  // titik tengah pintu di keliling bangunan
  function titikPintu(sc, p) {
    if (p.sisi === 'N') return [p.pos, 0];
    if (p.sisi === 'S') return [p.pos, sc.H];
    if (p.sisi === 'W') return [0, p.pos];
    return [sc.W, p.pos];
  }
  function jepitPintu(sc, p) {
    var L = panjangSisi(sc, p.sisi), half = p.lebar / 200;
    var min = half + 0.25, max = L - half - 0.25;
    if (max < min) { p.pos = L / 2; return p; }
    p.pos = Math.round(Math.min(max, Math.max(min, p.pos)) / RES) * RES;
    if (p.pos < min) p.pos += RES;
    if (p.pos > max) p.pos -= RES;
    return p;
  }
  function pintuTumpang(sc, pintu, idx) {
    var a = pintu[idx];
    for (var i = 0; i < pintu.length; i++) {
      if (i === idx || pintu[i].sisi !== a.sisi) continue;
      var gap = Math.abs(pintu[i].pos - a.pos) - (pintu[i].lebar + a.lebar) / 200;
      if (gap < 0.3) return true;
    }
    return false;
  }

  /* ---------- grid ---------- */
  function buatGrid(sc) {
    var nx = Math.round(sc.W / RES), ny = Math.round(sc.H / RES);
    var blok = new Uint8Array(nx * ny);
    var tebal = RES * 0.55;
    sc.dinding.forEach(function (d) {
      var x1 = Math.min(d[0], d[2]), x2 = Math.max(d[0], d[2]);
      var y1 = Math.min(d[1], d[3]), y2 = Math.max(d[1], d[3]);
      var horizontal = y1 === y2;
      var celah = d[4] || [];
      var i0 = Math.max(0, Math.floor((x1 - tebal) / RES)), i1 = Math.min(nx - 1, Math.ceil((x2 + tebal) / RES));
      var j0 = Math.max(0, Math.floor((y1 - tebal) / RES)), j1 = Math.min(ny - 1, Math.ceil((y2 + tebal) / RES));
      for (var j = j0; j <= j1; j++) {
        for (var i = i0; i <= i1; i++) {
          var cx = (i + 0.5) * RES, cy = (j + 0.5) * RES;
          var along = horizontal ? cx : cy, across = horizontal ? Math.abs(cy - y1) : Math.abs(cx - x1);
          var a0 = horizontal ? x1 : y1, a1 = horizontal ? x2 : y2;
          if (across > tebal || along < a0 - tebal || along > a1 + tebal) continue;
          var diCelah = celah.some(function (c) { return along > c[0] && along < c[1]; });
          if (!diCelah) blok[j * nx + i] = 1;
        }
      }
    });
    (sc.halangan || []).forEach(function (h) {
      for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
        var cx = (i + 0.5) * RES, cy = (j + 0.5) * RES;
        if (cx > h.x && cx < h.x + h.w && cy > h.y && cy < h.y + h.h) blok[j * nx + i] = 1;
      }
    });
    return { nx: nx, ny: ny, blok: blok };
  }

  function selDari(g, x, y) {
    var i = Math.floor(x / RES), j = Math.floor(y / RES);
    if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return -1;
    return j * g.nx + i;
  }
  function selTerdekatBebas(g, x, y) {
    var c = selDari(g, Math.min(Math.max(x, 0.01), g.nx * RES - 0.01), Math.min(Math.max(y, 0.01), g.ny * RES - 0.01));
    if (c >= 0 && !g.blok[c]) return c;
    var ci = c % g.nx, cj = Math.floor(c / g.nx);
    for (var r = 1; r < 12; r++) {
      for (var dj = -r; dj <= r; dj++) for (var di = -r; di <= r; di++) {
        var i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) continue;
        if (!g.blok[j * g.nx + i]) return j * g.nx + i;
      }
    }
    return -1;
  }

  // sel di baris pertama sepanjang bukaan pintu
  function selPintu(g, sc, p) {
    var a = p.pos - p.lebar / 200, b = p.pos + p.lebar / 200, out = [];
    var n = p.sisi === 'N' || p.sisi === 'S' ? g.nx : g.ny;
    for (var k = 0; k < n; k++) {
      var c = (k + 0.5) * RES;
      if (c <= a || c >= b) continue;
      var idx;
      if (p.sisi === 'N') idx = k;
      else if (p.sisi === 'S') idx = (g.ny - 1) * g.nx + k;
      else if (p.sisi === 'W') idx = k * g.nx;
      else idx = k * g.nx + g.nx - 1;
      if (!g.blok[idx]) out.push(idx);
    }
    return out;
  }

  /* ---------- Dijkstra 16 arah ---------- */
  var ARAH = (function () {
    var a = [];
    [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
      [2, 1], [1, 2], [-2, 1], [-1, 2], [2, -1], [1, -2], [-2, -1], [-1, -2]].forEach(function (d) {
      a.push({ di: d[0], dj: d[1], w: Math.sqrt(d[0] * d[0] + d[1] * d[1]) * RES });
    });
    return a;
  })();

  function bebas(g, i, j) { return i >= 0 && j >= 0 && i < g.nx && j < g.ny && !g.blok[j * g.nx + i]; }
  function bolehLangkah(g, i, j, d) {
    var ni = i + d.di, nj = j + d.dj;
    if (!bebas(g, ni, nj)) return false;
    var adi = Math.abs(d.di), adj = Math.abs(d.dj);
    if (adi === 1 && adj === 1) return bebas(g, i + d.di, j) && bebas(g, i, j + d.dj);
    if (adi === 2) { var sx = d.di / 2; return bebas(g, i + sx, j) && bebas(g, i + sx, j + d.dj); }
    if (adj === 2) { var sy = d.dj / 2; return bebas(g, i, j + sy) && bebas(g, i + d.di, j + sy); }
    return true;
  }

  var ARAH_W = ARAH.map(function (d) { return d.w; });
  function ARAH_OFF(nx) { return ARAH.map(function (d) { return d.dj * nx + d.di; }); }
  // Bit a pada mask[sel] = langkah ke arah ARAH[a] dari sel itu boleh (tidak menembus dinding atau memotong sudut).
  // Dihitung sekali per grid lalu dipakai ulang oleh semua pencarian jalur.
  function langkah(g) {
    if (g.mask) return g.mask;
    var nx = g.nx, ny = g.ny, m = new Uint16Array(nx * ny);
    // grid berbingkai dua sel kosong supaya pemeriksaan batas tidak perlu di setiap langkah
    var px = nx + 4, f = new Uint8Array(px * (ny + 4));
    for (var y = 0; y < ny; y++) for (var x = 0; x < nx; x++) f[(y + 2) * px + x + 2] = g.blok[y * nx + x] ? 0 : 1;
    var D = ARAH.map(function (d) {
      var adi = Math.abs(d.di), adj = Math.abs(d.dj), c = [];
      if (adi === 1 && adj === 1) c = [[d.di, 0], [0, d.dj]];
      else if (adi === 2) c = [[d.di / 2, 0], [d.di / 2, d.dj]];
      else if (adj === 2) c = [[0, d.dj / 2], [d.di, d.dj / 2]];
      return [d.dj * px + d.di].concat(c.map(function (q) { return q[1] * px + q[0]; }));
    });
    for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
      var c0 = (j + 2) * px + i + 2;
      if (!f[c0]) continue;
      var b = 0;
      for (var a = 0; a < 16; a++) {
        var o = D[a];
        if (f[c0 + o[0]] && (o.length === 1 || (f[c0 + o[1]] && f[c0 + o[2]]))) b |= 1 << a;
      }
      m[j * nx + i] = b;
    }
    g.mask = m;
    return m;
  }

  // Dijkstra dengan heap biner berbasis typed array. Versi ini sekitar beberapa kali lebih cepat dari versi
  // halaman lama, karena penilaian juga dijalankan di server (Cloudflare) untuk setiap hasil yang dikirim.
  function dijkstra(g, sumber) {
    var nx = g.nx, ny = g.ny, N = nx * ny;
    var dist = new Float64Array(N).fill(Infinity);
    var prev = new Int32Array(N).fill(-1);
    var cap = N * 2, hid = new Int32Array(cap), hd = new Float64Array(cap), n = 0;
    function push(id, d) {
      if (n === cap) {
        cap *= 2;
        var a = new Int32Array(cap); a.set(hid); hid = a;
        var b = new Float64Array(cap); b.set(hd); hd = b;
      }
      var k = n++;
      while (k > 0) {
        var p = (k - 1) >> 1;
        if (hd[p] <= d) break;
        hid[k] = hid[p]; hd[k] = hd[p]; k = p;
      }
      hid[k] = id; hd[k] = d;
    }
    var mask = langkah(g), W = ARAH_W, OFF = ARAH_OFF(nx);
    sumber.forEach(function (s) { if (s >= 0 && dist[s] > RES / 2) { dist[s] = RES / 2; push(s, RES / 2); } });
    while (n > 0) {
      var u = hid[0], du = hd[0];
      n--;
      if (n > 0) {
        var lid = hid[n], ld = hd[n], k = 0;
        for (;;) {
          var l = 2 * k + 1;
          if (l >= n) break;
          var r = l + 1, m = r < n && hd[r] < hd[l] ? r : l;
          if (hd[m] >= ld) break;
          hid[k] = hid[m]; hd[k] = hd[m]; k = m;
        }
        hid[k] = lid; hd[k] = ld;
      }
      if (du > dist[u]) continue;
      var mk = mask[u];
      for (var a = 0; mk !== 0; a++, mk >>>= 1) {
        if ((mk & 1) === 0) continue;
        var v = u + OFF[a], nd = du + W[a];
        if (nd < dist[v]) { dist[v] = nd; prev[v] = u; push(v, nd); }
      }
    }
    return { dist: dist, prev: prev };
  }

  function jalurDari(g, hasil, sel) {
    var pts = [], c = sel, guard = 0;
    while (c >= 0 && guard++ < 100000) {
      var i = c % g.nx, j = (c - i) / g.nx;
      pts.push([(i + 0.5) * RES, (j + 0.5) * RES]);
      c = hasil.prev[c];
    }
    return pts;
  }

  /* ---------- perhitungan ---------- */
  function bebanHunian(sc) {
    var total = 0;
    sc.ruang.forEach(function (r) { if (r.faktor && r.luas) total += r.luas / FAKTOR[r.faktor].f; });
    return Math.ceil(total - 1e-9);
  }
  function batasJarak(sc) { return JARAK[sc.jenis][sc.sprinkler ? 1 : 0]; }
  function diagonal(sc) { return Math.sqrt(sc.W * sc.W + sc.H * sc.H); }
  function pisahPerlu(sc) { return diagonal(sc) / (sc.sprinkler ? 3 : 2); }

  function analisisEvakuasi(sc, g, pintu) {
    var src = [];
    pintu.forEach(function (p) { src = src.concat(selPintu(g, sc, p)); });
    var h = dijkstra(g, src);
    var maks = -1, selMaks = -1, terputus = 0;
    for (var k = 0; k < h.dist.length; k++) {
      if (g.blok[k]) continue;
      if (h.dist[k] === Infinity) { terputus++; continue; }
      if (h.dist[k] > maks) { maks = h.dist[k]; selMaks = k; }
    }
    return { hasil: h, maks: maks, selMaks: selMaks, terputus: terputus, adaSumber: src.length > 0 };
  }

  function bulat(x, n) { var f = Math.pow(10, n || 1); return Math.round(x * f) / f; }
  function fm(x, n) { return bulat(x, n === undefined ? 1 : n).toLocaleString('id-ID'); }

  /* ---------- penilaian ---------- */
  // rencana: { penghuni: number, pintu: [{sisi,pos,lebar,buka}], titik: [x,y]|null, jarakTitik: number, apar: [[x,y]] }
  function nilai(sc, rencana, g) {
    g = g || buatGrid(sc);
    var pintu = rencana.pintu || [];
    var N = bebanHunian(sc);
    var kriteria = [];
    function tambah(k) { kriteria.push(k); }

    // 1. beban hunian
    var pu = Number(rencana.penghuni);
    var selisih = isFinite(pu) && pu > 0 ? Math.abs(pu - N) / N : Infinity;
    var r = sc.ruang.filter(function (x) { return x.faktor; }).map(function (x) {
      return fm(x.luas, 0) + ' m² ÷ ' + fm(FAKTOR[x.faktor].f, 2) + ' m²/orang (' + FAKTOR[x.faktor].ket.toLowerCase() + ')';
    }).join(' + ');
    tambah({
      id: 'hunian', judul: 'Beban hunian', maks: 10,
      poin: selisih <= 0.05 ? 10 : selisih <= 0.15 ? 5 : 0,
      anda: isFinite(pu) && pu > 0 ? fm(pu, 0) + ' orang' : 'belum diisi',
      syarat: fm(N, 0) + ' orang',
      jelas: 'Beban hunian = luas lantai ÷ faktor beban hunian: ' + r + ' = ' + fm(N, 0) + ' orang (dibulatkan ke atas). Angka ini menentukan jumlah eksit, lebar total, dan arah bukaan pintu.',
      acuan: 'Permen PU 26/PRT/M/2008, tabel faktor beban hunian'
    });

    // 2. jumlah eksit
    var perlu = eksitPerlu(N);
    tambah({
      id: 'jumlah', judul: 'Jumlah eksit', maks: 10,
      poin: pintu.length >= perlu ? 10 : pintu.length === perlu - 1 && pintu.length > 0 ? 4 : 0,
      anda: pintu.length + ' pintu eksit',
      syarat: 'minimal ' + perlu + ' eksit',
      jelas: 'Dengan ' + fm(N, 0) + ' penghuni, lantai ini butuh minimal ' + perlu + ' eksit (2 eksit sampai 500 orang, 3 eksit untuk 501 sampai 1.000 orang, 4 eksit di atas 1.000 orang).',
      acuan: 'Permen PU 26/PRT/M/2008 bagian 3.12, jumlah sarana jalan ke luar'
    });

    // 3. lebar pintu dan kapasitas
    var total = pintu.reduce(function (s, p) { return s + Number(p.lebar || 0); }, 0);
    var perluLebar = N * FAKTOR_KAPASITAS;
    var sempit = pintu.filter(function (p) { return p.lebar < LEBAR_MIN; });
    var pMin = pintu.length && !sempit.length ? 5 : 0;
    var rasio = perluLebar > 0 ? total / perluLebar : 0;
    var pKap = !pintu.length ? 0 : rasio >= 1 ? 10 : Math.round(10 * rasio * 0.6);
    tambah({
      id: 'lebar', judul: 'Lebar pintu dan kapasitas', maks: 15, poin: pMin + pKap,
      anda: pintu.length ? 'total ' + fm(total, 0) + ' cm' + (sempit.length ? ', ' + sempit.length + ' pintu di bawah ' + fm(LEBAR_MIN, 1) + ' cm' : '') : 'belum ada pintu',
      syarat: 'tiap pintu ≥ ' + fm(LEBAR_MIN, 1) + ' cm, total ≥ ' + fm(Math.max(perluLebar, LEBAR_MIN), 0) + ' cm',
      jelas: 'Kapasitas pintu dan komponen datar adalah 5 mm per orang, jadi ' + fm(N, 0) + ' orang × 0,5 cm = ' + fm(perluLebar, 0) + ' cm lebar total. Setiap pintu eksit juga harus punya lebar bersih minimal 91,5 cm.',
      acuan: 'Permen PU 26/PRT/M/2008 tabel 3.10.3.1 dan butir 3.10.3.3.1'
    });

    // 4. arah bukaan
    var kedalam = pintu.filter(function (p) { return p.buka !== 'luar'; });
    var wajibLuar = N >= BUKA_LUAR_MIN;
    tambah({
      id: 'bukaan', judul: 'Arah bukaan pintu', maks: 10,
      poin: !pintu.length ? 0 : !wajibLuar || !kedalam.length ? 10 : kedalam.length < pintu.length ? 4 : 0,
      anda: !pintu.length ? 'belum ada pintu' : kedalam.length ? kedalam.length + ' pintu membuka ke dalam' : 'semua membuka ke luar',
      syarat: wajibLuar ? 'semua membuka ke arah evakuasi (ke luar)' : 'bebas (penghuni < 50)',
      jelas: 'Pintu yang melayani 50 orang atau lebih harus membuka ke arah jalur jalan ke luar, supaya tidak tertahan oleh desakan orang saat evakuasi.',
      acuan: 'Permen PU 26/PRT/M/2008 butir 3.7.1.2'
    });

    // 5. jarak tempuh
    var ev = analisisEvakuasi(sc, g, pintu);
    var batas = batasJarak(sc);
    var pJarak = 0, andaJarak;
    if (!pintu.length || !ev.adaSumber) { andaJarak = 'tidak ada pintu yang terhubung'; }
    else if (ev.terputus > 0) { andaJarak = 'ada area tanpa jalan ke eksit'; }
    else {
      andaJarak = fm(ev.maks, 1) + ' m';
      pJarak = ev.maks <= batas ? 20 : ev.maks <= batas * 1.15 ? 8 : 0;
    }
    tambah({
      id: 'jarak', judul: 'Jarak tempuh terjauh ke eksit', maks: 20, poin: pJarak,
      anda: andaJarak, syarat: '≤ ' + fm(batas, 0) + ' m',
      jelas: 'Jarak tempuh diukur dari titik terjauh di lantai, mengikuti jalur jalan kaki yang mengelilingi dinding dan inti bangunan, sampai ke pintu eksit terdekat. Batas untuk hunian ' + sc.jenisNama.toLowerCase() + ' ' + (sc.sprinkler ? 'bersprinkler' : 'tanpa sprinkler') + ' adalah ' + fm(batas, 0) + ' m.',
      acuan: 'Permen PU 26/PRT/M/2008 bagian 3.11, batas jarak tempuh per hunian'
    });

    // 6. pemisahan eksit
    var maxPisah = 0;
    for (var i = 0; i < pintu.length; i++) for (var j = i + 1; j < pintu.length; j++) {
      var a = titikPintu(sc, pintu[i]), b = titikPintu(sc, pintu[j]);
      maxPisah = Math.max(maxPisah, Math.hypot(a[0] - b[0], a[1] - b[1]));
    }
    var perluPisah = pisahPerlu(sc);
    tambah({
      id: 'pisah', judul: 'Pemisahan eksit', maks: 10,
      poin: pintu.length >= 2 && maxPisah >= perluPisah ? 10 : pintu.length >= 2 && maxPisah >= perluPisah * 0.7 ? 4 : 0,
      anda: pintu.length >= 2 ? fm(maxPisah, 1) + ' m' : 'kurang dari 2 pintu',
      syarat: '≥ ' + fm(perluPisah, 1) + ' m (' + (sc.sprinkler ? '⅓' : '½') + ' diagonal ' + fm(diagonal(sc), 1) + ' m)',
      jelas: 'Dua eksit harus cukup berjauhan supaya satu sumber api tidak menutup keduanya. Jarak antara dua eksit paling tidak setengah diagonal terpanjang lantai, atau sepertiga diagonal bila bangunan bersprinkler.',
      acuan: 'Permen PU 26/PRT/M/2008, susunan sarana jalan ke luar'
    });

    // 7. titik terjauh
    var pT = 0, andaT = 'belum ditentukan', jarakDiTitik = null;
    if (rencana.titik && ev.maks > 0) {
      var sc0 = selTerdekatBebas(g, rencana.titik[0], rencana.titik[1]);
      jarakDiTitik = sc0 >= 0 ? ev.hasil.dist[sc0] : Infinity;
      if (isFinite(jarakDiTitik)) {
        var mutu = jarakDiTitik / ev.maks;
        var pPos = mutu >= 0.9 ? 5 : mutu >= 0.75 ? 2 : 0;
        var tebak = Number(rencana.jarakTitik);
        var sel = isFinite(tebak) && tebak > 0 ? Math.abs(tebak - jarakDiTitik) / jarakDiTitik : Infinity;
        var pTebak = sel <= 0.1 ? 5 : sel <= 0.2 ? 2 : 0;
        pT = pPos + pTebak;
        andaT = 'titik Anda ' + fm(jarakDiTitik, 1) + ' m dari eksit, perkiraan Anda ' + (isFinite(tebak) && tebak > 0 ? fm(tebak, 1) + ' m' : 'kosong');
      } else andaT = 'titik Anda tidak terhubung ke eksit';
    }
    tambah({
      id: 'titik', judul: 'Menentukan titik terjauh', maks: 10, poin: pT,
      anda: andaT, syarat: ev.maks > 0 ? 'titik terjauh sebenarnya ' + fm(ev.maks, 1) + ' m, toleransi perkiraan ±10%' : 'perlu pintu eksit dulu',
      jelas: 'Pemeriksa rancangan selalu mulai dari titik paling jauh: biasanya sudut ruang tertutup yang jalurnya memutar. Titik Anda dinilai penuh bila jaraknya minimal 90% dari titik terjauh sebenarnya, dan perkiraan jaraknya meleset paling banyak 10%.',
      acuan: 'Cara ukur jarak tempuh, Permen PU 26/PRT/M/2008 bagian 3.11'
    });

    // 8. APAR
    var apar = rencana.apar || [];
    var pAntar = 0, pJangkau = 0, maxNN = 0, maksA = Infinity, hA = null;
    if (apar.length >= 2) {
      apar.forEach(function (p, ii) {
        var nn = Infinity;
        apar.forEach(function (q, jj) { if (ii !== jj) nn = Math.min(nn, Math.hypot(p[0] - q[0], p[1] - q[1])); });
        maxNN = Math.max(maxNN, nn);
      });
      pAntar = maxNN <= APAR_ANTAR ? 5 : maxNN <= APAR_ANTAR * 1.3 ? 2 : 0;
    }
    if (apar.length) {
      hA = dijkstra(g, apar.map(function (p) { return selTerdekatBebas(g, p[0], p[1]); }));
      maksA = 0;
      for (var k2 = 0; k2 < hA.dist.length; k2++) if (!g.blok[k2]) maksA = Math.max(maksA, hA.dist[k2]);
      pJangkau = maksA <= APAR_TEMPUH ? 10 : maksA <= APAR_TEMPUH * 1.25 ? 4 : 0;
    }
    tambah({
      id: 'apar', judul: 'Penempatan APAR', maks: 15, poin: pAntar + pJangkau,
      anda: apar.length ? apar.length + ' APAR, jarak antar terjauh ' + (apar.length >= 2 ? fm(maxNN, 1) + ' m' : '-') + ', jangkauan ' + (isFinite(maksA) ? fm(maksA, 1) + ' m' : 'ada area terputus') : 'belum ada APAR',
      syarat: 'jarak antar APAR ≤ ' + APAR_ANTAR + ' m, tiap titik ≤ ' + fm(APAR_TEMPUH, 1) + ' m jalan kaki ke APAR',
      jelas: 'APAR (alat pemadam api ringan) dipasang berjarak paling jauh 15 m satu sama lain, dan setiap titik lantai harus bisa mencapai APAR dalam jarak tempuh maksimum 22,9 m untuk bahaya kebakaran kelas A. Puncak tabung dipasang paling tinggi 1,2 m dari lantai.',
      acuan: 'Permenaker No. 04/MEN/1980 pasal 4 dan 8; NFPA 10 tabel jarak tempuh APAR kelas A'
    });

    var skor = kriteria.reduce(function (s, k) { return s + k.poin; }, 0);
    return {
      skor: skor, kriteria: kriteria, penghuni: N, batas: batas, evakuasi: ev,
      jalurTerjauh: ev.selMaks >= 0 ? jalurDari(g, ev.hasil, ev.selMaks) : null,
      titikTerjauh: ev.selMaks >= 0 ? [((ev.selMaks % g.nx) + 0.5) * RES, (Math.floor(ev.selMaks / g.nx) + 0.5) * RES] : null,
      jarakDiTitik: jarakDiTitik, apar: hA, aparMaks: maksA
    };
  }

  return {
    RES: RES, SKENARIO: SKENARIO, FAKTOR: FAKTOR, JARAK: JARAK, JARAK_NAMA: JARAK_NAMA, LEBAR_MIN: LEBAR_MIN,
    FAKTOR_KAPASITAS: FAKTOR_KAPASITAS, APAR_ANTAR: APAR_ANTAR, APAR_TEMPUH: APAR_TEMPUH,
    eksitPerlu: eksitPerlu, buatGrid: buatGrid, selDari: selDari, selTerdekatBebas: selTerdekatBebas,
    dijkstra: dijkstra, jalurDari: jalurDari, analisisEvakuasi: analisisEvakuasi,
    bebanHunian: bebanHunian, batasJarak: batasJarak, pisahPerlu: pisahPerlu, diagonal: diagonal,
    titikPintu: titikPintu, jepitPintu: jepitPintu, pintuTumpang: pintuTumpang, panjangSisi: panjangSisi,
    nilai: nilai, fm: fm
  };
})();

export default KEBAKARAN;
