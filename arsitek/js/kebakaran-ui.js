// Editor denah jalur Keselamatan Kebakaran ArsitekSim. Dipindahkan dari simulasi kebakaran octonaut.id (sim.js):
// pengguna memasang pintu eksit di dinding luar, mengatur lebar dan arah bukaan, menentukan titik terjauh dan jarak
// tempuhnya, lalu meletakkan APAR. Rencana disimpan oleh ArsitekSim (draf per level); penilaian dan tampilan hasil
// memakai alur ArsitekSim yang sama dengan jalur lain (skor dinilai ulang di server).
import K from './kebakaran.js';

const SISI = { N: 'utara', S: 'selatan', W: 'barat', E: 'timur' };
const MODE = {
  pintu: 'Klik dinding luar untuk menambah pintu eksit. Seret pintu untuk menggeser, klik untuk memilih.',
  titik: 'Klik titik yang menurut Anda paling jauh dari eksit terdekat.',
  ukur: 'Klik berurutan di sepanjang jalur jalan kaki. Panjang jalur dijumlahkan otomatis.',
  apar: 'Klik di lantai untuk menaruh APAR. Klik APAR yang sudah ada untuk menghapusnya.',
};

let root = null, opts = null, st = null, grid = null, svg = null;

/** Pasang editor ke elemen root untuk skenario idx. opts: { plan, onChange(), onTest(), onReset() }. */
export function mountKebakaran(el, idx, o) {
  root = el; opts = o;
  st = { idx, mode: 'pintu', pilih: -1, ukur: [], hasil: null, peta: true, seret: null };
  kerangka();
  mulaiSkenario();
}

/** Tampilkan hasil penilaian di denah (peta jarak tempuh, jalur terjauh). null untuk menghapus. */
export function showResult(h) { if (!st) return; st.hasil = h; st.peta = true; gambar(); }

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', function (e) {
    if (!st || !root || !root.isConnected) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && st.pilih >= 0 && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) {
      hapusPintu(st.pilih); e.preventDefault();
    }
  });
}

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function sc() { return K.SKENARIO[st.idx]; }
  function rencana() {
    var r = opts.plan;
    if (!Array.isArray(r.pintu)) r.pintu = [];
    if (!Array.isArray(r.apar)) r.apar = [];
    if (r.penghuni == null) r.penghuni = '';
    if (r.jarakTitik == null) r.jarakTitik = '';
    if (r.titik === undefined) r.titik = null;
    return r;
  }
  function f(x, n) { return K.fm(x, n); }
  function berubah() {
    st.hasil = null;
    gambar();
    opts.onChange();
  }

  /* ---------- kerangka ---------- */
  function kerangka() {
    root.innerHTML =
      '<div class="ks-main"><div class="ks-left">' +
        '<div class="ks-plan card">' +
          '<div class="ks-tools" role="toolbar" aria-label="Alat gambar">' +
            '<button type="button" data-mode="pintu">Pintu eksit</button>' +
            '<button type="button" data-mode="titik">Titik terjauh</button>' +
            '<button type="button" data-mode="ukur">Ukur jalur</button>' +
            '<button type="button" data-mode="apar">APAR</button>' +
          '</div>' +
          '<p class="ks-hint" id="ks-hint"></p>' +
          '<div class="ks-svg" id="ks-svg"></div>' +
          '<div class="ks-legend" id="ks-legend"></div>' +
        '</div>' + (opts.extra || '') + '</div>' +
        '<aside class="ks-side" id="ks-side"></aside>' +
      '</div>';
    root.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () { aturMode(b.getAttribute('data-mode')); });
    });
  }

  function aturMode(m) {
    st.mode = m;
    root.querySelectorAll('[data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === m;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.getElementById('ks-hint').textContent = MODE[m];
    gambar();
  }

  function mulaiSkenario() {
    grid = K.buatGrid(sc());
    st.pilih = -1; st.ukur = []; st.hasil = null;
    panel();
    aturMode(st.mode);
  }

  /* ---------- panel kanan ---------- */
  function panel() {
    var s = sc(), r = rencana();
    var side = root.querySelector('#ks-side');
    var ruang = s.ruang.map(function (x) {
      return '<tr><td>' + esc(x.nama) + '</td><td>' + esc(x.ket) + '</td></tr>';
    }).join('');
    side.innerHTML =
      '<div class="ks-brief card">' +
        '<span class="ks-no">Brief rancangan</span><p>' + esc(s.ringkas) + '</p>' +
        '<dl><dt>Fungsi</dt><dd>' + esc(s.jenisNama) + '</dd><dt>Ukuran</dt><dd>' + s.W + ' × ' + s.H + ' m</dd>' +
        '<dt>Sprinkler</dt><dd>' + (s.sprinkler ? 'Ya, seluruh lantai' : 'Tidak ada') + '</dd></dl>' +
        '<table class="ks-tbl"><thead><tr><th>Ruang</th><th>Keterangan</th></tr></thead><tbody>' + ruang + '</tbody></table>' +
        '<p class="ks-small">' + esc(s.catatan) + '</p>' +
      '</div>' +
      '<ol class="ks-steps">' +
        '<li><b>Hitung beban hunian</b><span>Pakai faktor beban hunian yang sesuai fungsi ruang.</span>' +
          '<label class="ks-in"><input type="number" min="0" step="1" inputmode="numeric" id="ks-penghuni" value="' + esc(r.penghuni) + '"> orang</label></li>' +
        '<li><b>Pasang pintu eksit</b><span>Tentukan jumlah, posisi, lebar bersih, dan arah bukaan. Pilih alat <i>Pintu eksit</i>, lalu klik dinding luar.</span>' +
          '<div id="ks-pintu"></div></li>' +
        '<li><b>Tentukan titik terjauh</b><span>Pilih alat <i>Titik terjauh</i> dan klik di denah, lalu isi jarak tempuhnya ke eksit terdekat. Alat <i>Ukur jalur</i> membantu mengukur.</span>' +
          '<label class="ks-in"><input type="number" min="0" step="0.1" inputmode="decimal" id="ks-jarak" value="' + esc(r.jarakTitik) + '"> m</label>' +
          '<div class="ks-ukur" id="ks-ukur"></div></li>' +
        '<li><b>Letakkan APAR</b><span>Pilih alat <i>APAR</i> lalu klik di lantai.</span><div id="ks-apar"></div></li>' +
      '</ol>' +
      '<div class="ks-act"><button type="button" class="btn big" id="ks-uji">Uji rancangan</button>' +
        '<button type="button" class="btn ghost" id="ks-reset">Kosongkan</button></div>' +
      '<details class="ks-ref"><summary>Contekan standar</summary>' + contekan() + '</details>';

    side.querySelector('#ks-penghuni').addEventListener('input', function (e) { r.penghuni = e.target.value; berubah(); });
    side.querySelector('#ks-jarak').addEventListener('input', function (e) { r.jarakTitik = e.target.value; berubah(); });
    side.querySelector('#ks-uji').addEventListener('click', function () { opts.onTest(); });
    side.querySelector('#ks-reset').addEventListener('click', function () {
      var r = rencana();
      r.penghuni = ''; r.pintu = []; r.titik = null; r.jarakTitik = ''; r.apar = [];
      st.ukur = []; st.pilih = -1;
      panel(); opts.onReset(); berubah();
    });
    daftarPintu(); infoUkur(); infoApar();
  }

  function contekan() {
    var fk = Object.keys(K.FAKTOR).map(function (k) { return '<tr><td>' + esc(K.FAKTOR[k].ket) + '</td><td class="n">' + f(K.FAKTOR[k].f, 2) + '</td></tr>'; }).join('');
    return '<p>Ringkasan angka yang dipakai penilaian. Coba kerjakan dulu tanpa membuka bagian ini.</p>' +
      '<table class="ks-tbl"><thead><tr><th>Faktor beban hunian</th><th class="n">m²/orang</th></tr></thead><tbody>' + fk + '</tbody></table>' +
      '<table class="ks-tbl"><thead><tr><th>Jarak tempuh maksimum</th><th class="n">Tanpa / dengan sprinkler</th></tr></thead><tbody>' +
      Object.keys(K.JARAK).map(function (k) { return '<tr><td>' + esc(K.JARAK_NAMA[k] || k) + '</td><td class="n">' + K.JARAK[k][0] + ' / ' + K.JARAK[k][1] + ' m</td></tr>'; }).join('') + '</tbody></table>' +
      '<ul><li>Jumlah eksit: 2 sampai 500 orang, 3 untuk 501 sampai 1.000 orang, 4 di atas 1.000 orang.</li>' +
      '<li>Lebar bersih tiap eksit minimal 91,5 cm. Kapasitas pintu 0,5 cm per orang.</li>' +
      '<li>Pintu yang melayani 50 orang atau lebih membuka ke arah evakuasi.</li>' +
      '<li>Dua eksit berjarak minimal ½ diagonal lantai, atau ⅓ diagonal bila bersprinkler.</li>' +
      '<li>APAR berjarak paling jauh 15 m satu sama lain; tiap titik maksimal 22,9 m jalan kaki ke APAR.</li></ul>';
  }

  function daftarPintu() {
    var r = rencana(), el = document.getElementById('ks-pintu');
    if (!el) return;
    if (!r.pintu.length) { el.innerHTML = '<p class="ks-empty">Belum ada pintu eksit.</p>'; return; }
    el.innerHTML = '<div class="ks-doors">' + r.pintu.map(function (p, i) {
      return '<div class="ks-door' + (i === st.pilih ? ' on' : '') + '" data-i="' + i + '">' +
        '<button type="button" class="ks-dname" data-sel="' + i + '">E' + (i + 1) + ' <span>sisi ' + SISI[p.sisi] + ', ' + f(p.pos, 2) + ' m</span></button>' +
        '<label>Lebar <input type="number" min="60" max="400" step="5" value="' + p.lebar + '" data-lebar="' + i + '"> cm</label>' +
        '<label>Buka <select data-buka="' + i + '"><option value="luar"' + (p.buka === 'luar' ? ' selected' : '') + '>ke luar</option><option value="dalam"' + (p.buka !== 'luar' ? ' selected' : '') + '>ke dalam</option></select></label>' +
        '<button type="button" class="ks-x" data-hapus="' + i + '" aria-label="Hapus pintu E' + (i + 1) + '">×</button></div>';
    }).join('') + '</div><p class="ks-small">Total lebar ' + f(r.pintu.reduce(function (s, p) { return s + Number(p.lebar); }, 0), 0) + ' cm</p>';
    el.querySelectorAll('[data-sel]').forEach(function (b) { b.addEventListener('click', function () { st.pilih = Number(b.getAttribute('data-sel')); daftarPintu(); gambar(); }); });
    el.querySelectorAll('[data-hapus]').forEach(function (b) { b.addEventListener('click', function () { hapusPintu(Number(b.getAttribute('data-hapus'))); }); });
    el.querySelectorAll('[data-buka]').forEach(function (s) { s.addEventListener('change', function () { r.pintu[Number(s.getAttribute('data-buka'))].buka = s.value; berubah(); }); });
    el.querySelectorAll('[data-lebar]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var i = Number(inp.getAttribute('data-lebar')), p = r.pintu[i], lama = p.lebar;
        var v = Math.round(Number(inp.value));
        if (!isFinite(v) || v < 60) v = 60;
        if (v > 400) v = 400;
        p.lebar = v; K.jepitPintu(sc(), p);
        if (K.pintuTumpang(sc(), r.pintu, i)) { p.lebar = lama; K.jepitPintu(sc(), p); }
        daftarPintu(); berubah();
      });
    });
  }
  function hapusPintu(i) {
    var r = rencana();
    if (i < 0 || i >= r.pintu.length) return;
    r.pintu.splice(i, 1); st.pilih = -1; daftarPintu(); berubah();
  }

  function panjangUkur() {
    var L = 0;
    for (var i = 1; i < st.ukur.length; i++) L += Math.hypot(st.ukur[i][0] - st.ukur[i - 1][0], st.ukur[i][1] - st.ukur[i - 1][1]);
    return L;
  }
  function infoUkur() {
    var el = document.getElementById('ks-ukur');
    if (!el) return;
    if (st.ukur.length < 2) { el.innerHTML = st.mode === 'ukur' ? '<span class="ks-small">Klik titik awal di denah.</span>' : ''; return; }
    el.innerHTML = '<span>Hasil ukur <b>' + f(panjangUkur(), 2) + ' m</b> (' + (st.ukur.length - 1) + ' segmen)</span>' +
      '<button type="button" class="ks-link" id="ks-pakai">Pakai sebagai jarak tempuh</button>' +
      '<button type="button" class="ks-link" id="ks-urungkan">Hapus titik terakhir</button>' +
      '<button type="button" class="ks-link" id="ks-hapusukur">Hapus ukuran</button>';
    el.querySelector('#ks-pakai').addEventListener('click', function () {
      var r = rencana(); r.jarakTitik = String(Math.round(panjangUkur() * 10) / 10);
      document.getElementById('ks-jarak').value = r.jarakTitik;
      if (!r.titik) r.titik = st.ukur[0].slice();
      berubah();
    });
    el.querySelector('#ks-urungkan').addEventListener('click', function () { st.ukur.pop(); infoUkur(); gambar(); });
    el.querySelector('#ks-hapusukur').addEventListener('click', function () { st.ukur = []; infoUkur(); gambar(); });
  }
  function infoApar() {
    var r = rencana(), el = document.getElementById('ks-apar');
    if (!el) return;
    el.innerHTML = '<span class="ks-small">' + r.apar.length + ' APAR terpasang</span>' +
      (r.apar.length ? ' <button type="button" class="ks-link" id="ks-hapusapar">Hapus semua APAR</button>' : '');
    var b = el.querySelector('#ks-hapusapar');
    if (b) b.addEventListener('click', function () { r.apar = []; infoApar(); berubah(); });
  }

  /* ---------- gambar denah (SVG, satuan meter) ---------- */
  function warna(d, batas) {
    var t = d / batas;
    var stops = [[0, [34, 160, 90]], [0.6, [242, 200, 75]], [1, [232, 118, 42]], [1.0001, [190, 30, 30]], [9, [150, 10, 10]]];
    for (var i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        var a = stops[i - 1], b = stops[i], u = (t - a[0]) / (b[0] - a[0]);
        return [0, 1, 2].map(function (k) { return Math.round(a[1][k] + (b[1][k] - a[1][k]) * u); });
      }
    }
    return [150, 10, 10];
  }
  /** Peta jarak tempuh hasil uji sebagai kanvas, untuk lantai model 3D. */
export function petaKanvas(h) { return petaGambar(h.evakuasi.hasil.dist, h.batas); }
  function petaGambar(dist, batas) {
    var c = document.createElement('canvas');
    c.width = grid.nx; c.height = grid.ny;
    var ctx = c.getContext('2d'), img = ctx.createImageData(grid.nx, grid.ny);
    for (var k = 0; k < dist.length; k++) {
      if (grid.blok[k]) continue;
      var col = isFinite(dist[k]) ? warna(dist[k], batas) : [120, 120, 120];
      img.data[k * 4] = col[0]; img.data[k * 4 + 1] = col[1]; img.data[k * 4 + 2] = col[2]; img.data[k * 4 + 3] = 150;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function garisPintu(s, p, k) {
    var L = p.lebar / 100, a = p.pos - L / 2, b = p.pos + L / 2;
    var out = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[p.sisi];
    if (p.buka !== 'luar') out = [-out[0], -out[1]];
    function pt(t) { return p.sisi === 'N' ? [t, 0] : p.sisi === 'S' ? [t, s.H] : p.sisi === 'W' ? [0, t] : [s.W, t]; }
    var pa = pt(a), pb = pt(b), h = '';
    function daun(engsel, ujung, w) {
      var buka = [engsel[0] + out[0] * w, engsel[1] + out[1] * w];
      // arah sapuan: dari ujung (tertutup) ke posisi terbuka
      var cross = (ujung[0] - engsel[0]) * (buka[1] - engsel[1]) - (ujung[1] - engsel[1]) * (buka[0] - engsel[0]);
      h += '<line x1="' + engsel[0] + '" y1="' + engsel[1] + '" x2="' + buka[0] + '" y2="' + buka[1] + '" class="ks-leaf" stroke-width="' + 0.12 * k + '"/>';
      h += '<path d="M' + ujung[0] + ' ' + ujung[1] + ' A' + w + ' ' + w + ' 0 0 ' + (cross > 0 ? 1 : 0) + ' ' + buka[0] + ' ' + buka[1] + '" class="ks-arc" stroke-width="' + 0.06 * k + '"/>';
    }
    if (L <= 1.2) daun(pa, pb, L);
    else { var m = pt(p.pos); daun(pa, m, L / 2); daun(pb, m, L / 2); }
    return h;
  }

  function sisiTanpaPintu(s, pintu, sisi) {
    var Lsisi = K.panjangSisi(s, sisi), cuts = [];
    pintu.forEach(function (p) { if (p.sisi === sisi) cuts.push([p.pos - p.lebar / 200, p.pos + p.lebar / 200]); });
    cuts.sort(function (a, b) { return a[0] - b[0]; });
    var segs = [], t = -0.15;
    cuts.forEach(function (c) { if (c[0] > t) segs.push([t, c[0]]); t = Math.max(t, c[1]); });
    if (t < Lsisi + 0.15) segs.push([t, Lsisi + 0.15]);
    return segs.map(function (g) {
      if (sisi === 'N') return [g[0], 0, g[1], 0];
      if (sisi === 'S') return [g[0], s.H, g[1], s.H];
      if (sisi === 'W') return [0, g[0], 0, g[1]];
      return [s.W, g[0], s.W, g[1]];
    });
  }

  function gambar() {
    var s = sc(), r = rencana(), box = document.getElementById('ks-svg');
    if (!box) return;
    var m = 5, k = (s.W + 2 * m) / 74; // skala huruf dan garis
    var vb = [-m, -m, s.W + 2 * m, s.H + 2 * m];
    var h = '<svg viewBox="' + vb.join(' ') + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Denah ' + esc(s.nama) + '" class="ks-mode-' + st.mode + '">';
    h += '<defs><pattern id="ks-hatch" width="' + 0.6 * k + '" height="' + 0.6 * k + '" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="' + 0.6 * k + '" stroke="#9AA3AF" stroke-width="' + 0.08 * k + '"/></pattern></defs>';
    h += '<rect x="0" y="0" width="' + s.W + '" height="' + s.H + '" class="ks-floor"/>';
    // grid as 4 m
    for (var gx = 4; gx < s.W; gx += 4) h += '<line x1="' + gx + '" y1="0" x2="' + gx + '" y2="' + s.H + '" class="ks-gl" stroke-width="' + 0.03 * k + '"/>';
    for (var gy = 4; gy < s.H; gy += 4) h += '<line x1="0" y1="' + gy + '" x2="' + s.W + '" y2="' + gy + '" class="ks-gl" stroke-width="' + 0.03 * k + '"/>';
    // peta jarak tempuh
    if (st.hasil && st.peta && st.hasil.evakuasi.adaSumber) {
      h += '<image href="' + petaGambar(st.hasil.evakuasi.hasil.dist, st.hasil.batas).toDataURL() + '" x="0" y="0" width="' + s.W + '" height="' + s.H + '" preserveAspectRatio="none" style="image-rendering:pixelated"/>';
    }
    // halangan
    (s.halangan || []).forEach(function (o) {
      h += '<rect x="' + o.x + '" y="' + o.y + '" width="' + o.w + '" height="' + o.h + '" fill="url(#ks-hatch)" class="ks-obs" stroke-width="' + 0.1 * k + '"/>';
      if (o.label) h += '<text x="' + (o.x + o.w / 2) + '" y="' + (o.y + o.h / 2) + '" class="ks-olab" font-size="' + 0.95 * k + '">' + esc(o.label.split(':')[0]) + '</text>';
    });
    // dinding dalam
    s.dinding.forEach(function (d) {
      var horiz = d[1] === d[3], a0 = horiz ? d[0] : d[1], a1 = horiz ? d[2] : d[3];
      var t = a0, cel = (d[4] || []).slice().sort(function (x, y) { return x[0] - y[0]; }), segs = [];
      cel.forEach(function (c) { segs.push([t, c[0]]); t = c[1]; });
      segs.push([t, a1]);
      segs.forEach(function (g) {
        if (g[1] - g[0] <= 0) return;
        h += horiz ? '<line x1="' + g[0] + '" y1="' + d[1] + '" x2="' + g[1] + '" y2="' + d[1] + '" class="ks-iw" stroke-width="' + 0.18 + '"/>'
          : '<line x1="' + d[0] + '" y1="' + g[0] + '" x2="' + d[0] + '" y2="' + g[1] + '" class="ks-iw" stroke-width="' + 0.18 + '"/>';
      });
    });
    // label ruang
    s.label.forEach(function (l) { h += '<text x="' + l.x + '" y="' + l.y + '" class="ks-rlab" font-size="' + 0.95 * k + '">' + esc(l.t) + '</text>'; });
    // dinding luar dengan celah pintu
    ['N', 'S', 'W', 'E'].forEach(function (sisi) {
      sisiTanpaPintu(s, r.pintu, sisi).forEach(function (g) {
        h += '<line x1="' + g[0] + '" y1="' + g[1] + '" x2="' + g[2] + '" y2="' + g[3] + '" class="ks-ew" stroke-width="0.3"/>';
      });
    });
    // pintu
    r.pintu.forEach(function (p, i) {
      var c = K.titikPintu(s, p), off = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[p.sisi];
      h += '<g class="ks-door-g' + (i === st.pilih ? ' sel' : '') + '">' + garisPintu(s, p, k);
      var lx = c[0] - off[0] * (p.sisi === 'W' || p.sisi === 'E' ? 3 : 1.4) * k, ly = c[1] - off[1] * 1.4 * k;
      h += '<text x="' + lx + '" y="' + ly + '" class="ks-dlab" font-size="' + 1 * k + '">E' + (i + 1) + ' · ' + p.lebar + '</text></g>';
    });
    // ukuran
    h += dimensi(s, k);
    // APAR
    r.apar.forEach(function (a) {
      h += '<g class="ks-apar"><circle cx="' + a[0] + '" cy="' + a[1] + '" r="' + 0.55 * k + '" stroke-width="' + 0.1 * k + '"/>' +
        '<text x="' + a[0] + '" y="' + a[1] + '" font-size="' + 0.6 * k + '">A</text></g>';
    });
    // jalur terjauh hasil uji
    if (st.hasil && st.hasil.jalurTerjauh) {
      var pts = st.hasil.jalurTerjauh.map(function (q) { return q[0] + ',' + q[1]; }).join(' ');
      h += '<polyline points="' + pts + '" class="ks-path" stroke-width="' + 0.22 * k + '" stroke-dasharray="' + 0.6 * k + ' ' + 0.35 * k + '"/>';
      var tt = st.hasil.titikTerjauh;
      h += '<g class="ks-far"><circle cx="' + tt[0] + '" cy="' + tt[1] + '" r="' + 0.6 * k + '" stroke-width="' + 0.12 * k + '"/>' +
        '<text x="' + tt[0] + '" y="' + (tt[1] + 1.6 * k) + '" font-size="' + 0.95 * k + '">Terjauh ' + f(st.hasil.evakuasi.maks, 1) + ' m</text></g>';
    }
    // titik pengguna
    if (r.titik) {
      var tx = r.titik[0], ty = r.titik[1], z = 0.6 * k;
      h += '<g class="ks-me"><line x1="' + (tx - z) + '" y1="' + (ty - z) + '" x2="' + (tx + z) + '" y2="' + (ty + z) + '" stroke-width="' + 0.16 * k + '"/>' +
        '<line x1="' + (tx - z) + '" y1="' + (ty + z) + '" x2="' + (tx + z) + '" y2="' + (ty - z) + '" stroke-width="' + 0.16 * k + '"/>' +
        '<text x="' + tx + '" y="' + (ty - 1.1 * k) + '" font-size="' + 0.9 * k + '">Titik Anda</text></g>';
    }
    // ukur
    if (st.ukur.length) {
      h += '<polyline points="' + st.ukur.map(function (q) { return q[0] + ',' + q[1]; }).join(' ') + '" class="ks-meas" stroke-width="' + 0.14 * k + '"/>';
      st.ukur.forEach(function (q) { h += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + 0.22 * k + '" class="ks-measp"/>'; });
      if (st.ukur.length > 1) {
        var lq = st.ukur[st.ukur.length - 1];
        h += '<text x="' + lq[0] + '" y="' + (lq[1] - 0.8 * k) + '" class="ks-meast" font-size="' + 0.95 * k + '">' + f(panjangUkur(), 2) + ' m</text>';
      }
    }
    // arah utara dan skala
    var nx0 = s.W + m - 1.6 * k, ny0 = -m + 1.4 * k;
    h += '<g class="ks-north"><path d="M' + nx0 + ' ' + (ny0 - 0.9 * k) + ' L' + (nx0 + 0.5 * k) + ' ' + (ny0 + 0.6 * k) + ' L' + nx0 + ' ' + (ny0 + 0.25 * k) + ' L' + (nx0 - 0.5 * k) + ' ' + (ny0 + 0.6 * k) + 'Z"/>' +
      '<text x="' + nx0 + '" y="' + (ny0 + 1.6 * k) + '" font-size="' + 0.7 * k + '">U</text></g>';
    var sx = -m + 1, sy = s.H + m - 1;
    h += '<g class="ks-scale"><rect x="' + sx + '" y="' + (sy - 0.3 * k) + '" width="5" height="' + 0.3 * k + '" fill="#141922"/><rect x="' + (sx + 5) + '" y="' + (sy - 0.3 * k) + '" width="5" height="' + 0.3 * k + '" fill="#fff" stroke="#141922" stroke-width="' + 0.05 * k + '"/>' +
      '<text x="' + sx + '" y="' + (sy - 0.6 * k) + '" font-size="' + 0.6 * k + '" text-anchor="start">0</text><text x="' + (sx + 10) + '" y="' + (sy - 0.6 * k) + '" font-size="' + 0.6 * k + '">10 m</text></g>';
    h += '</svg>';
    box.innerHTML = h;
    svg = box.firstChild;
    pasangPointer();
    legenda();
  }

  function dimensi(s, k) {
    var h = '', o = 2.6 * k, fs = 0.95 * k, sw = 0.05 * k, tk = 0.4 * k;
    // atas
    h += '<g class="ks-dim" stroke-width="' + sw + '"><line x1="0" y1="' + -o + '" x2="' + s.W + '" y2="' + -o + '"/>' +
      '<line x1="0" y1="' + (-o - tk) + '" x2="0" y2="' + (-o + tk) + '"/><line x1="' + s.W + '" y1="' + (-o - tk) + '" x2="' + s.W + '" y2="' + (-o + tk) + '"/>' +
      '<text x="' + s.W / 2 + '" y="' + (-o - 0.4 * k) + '" font-size="' + fs + '">' + f(s.W, 2) + ' m</text>';
    // kiri
    h += '<line x1="' + -o + '" y1="0" x2="' + -o + '" y2="' + s.H + '"/>' +
      '<line x1="' + (-o - tk) + '" y1="0" x2="' + (-o + tk) + '" y2="0"/><line x1="' + (-o - tk) + '" y1="' + s.H + '" x2="' + (-o + tk) + '" y2="' + s.H + '"/>' +
      '<text x="' + (-o - 0.4 * k) + '" y="' + s.H / 2 + '" font-size="' + fs + '" transform="rotate(-90 ' + (-o - 0.4 * k) + ' ' + s.H / 2 + ')">' + f(s.H, 2) + ' m</text>';
    // label as grid 4 m di bawah
    for (var x = 0; x <= s.W; x += 8) h += '<text x="' + x + '" y="' + (s.H + 1.2 * k) + '" font-size="' + 0.7 * k + '" class="ks-tick">' + x + '</text>';
    for (var y = 0; y <= s.H; y += 4) h += '<text x="' + (s.W + 0.6 * k) + '" y="' + (y + 0.2 * k) + '" font-size="' + 0.7 * k + '" class="ks-tick" text-anchor="start">' + y + '</text>';
    return h + '</g>';
  }

  function legenda() {
    var el = document.getElementById('ks-legend');
    if (!st.hasil) { el.innerHTML = '<span class="ks-small">Garis tipis berjarak 4 m. Angka di tepi denah adalah koordinat dalam meter.</span>'; return; }
    el.innerHTML = '<label class="ks-chk"><input type="checkbox" id="ks-peta"' + (st.peta ? ' checked' : '') + '> Peta jarak tempuh</label>' +
      '<span class="ks-grad"></span><span class="ks-small">0 m</span><span class="ks-small">batas ' + f(st.hasil.batas, 0) + ' m</span><span class="ks-sw red"></span><span class="ks-small">melebihi batas</span>' +
      '<span class="ks-small">· garis putus-putus: jalur dari titik terjauh ke eksit</span>';
    el.querySelector('#ks-peta').addEventListener('change', function (e) { st.peta = e.target.checked; gambar(); });
  }

  /* ---------- interaksi denah ---------- */
  function keMeter(e) {
    var pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    var q = pt.matrixTransform(svg.getScreenCTM().inverse());
    return [q.x, q.y];
  }
  function snap(v) { return Math.round(v / K.RES) * K.RES; }
  function sisiTerdekat(s, x, y) {
    var c = [['N', Math.abs(y), x], ['S', Math.abs(y - s.H), x], ['W', Math.abs(x), y], ['E', Math.abs(x - s.W), y]];
    c.sort(function (a, b) { return a[1] - b[1]; });
    return { sisi: c[0][0], jarak: c[0][1], pos: c[0][2] };
  }
  function pintuDi(s, r, x, y) {
    for (var i = r.pintu.length - 1; i >= 0; i--) {
      var p = r.pintu[i], c = K.titikPintu(s, p);
      var along = p.sisi === 'N' || p.sisi === 'S' ? Math.abs(x - c[0]) : Math.abs(y - c[1]);
      var across = p.sisi === 'N' || p.sisi === 'S' ? Math.abs(y - c[1]) : Math.abs(x - c[0]);
      if (along <= p.lebar / 200 + 0.4 && across <= p.lebar / 100 + 0.6) return i;
    }
    return -1;
  }
  function diDalam(s, x, y) { return x > 0 && y > 0 && x < s.W && y < s.H; }

  function pasangPointer() {
    svg.addEventListener('pointerdown', function (e) {
      var s = sc(), r = rencana(), q = keMeter(e), x = q[0], y = q[1];
      if (st.mode === 'pintu') {
        var hit = pintuDi(s, r, x, y);
        if (hit >= 0) {
          st.pilih = hit; st.seret = { i: hit, awal: r.pintu[hit].pos, gerak: false };
          svg.setPointerCapture(e.pointerId); daftarPintu(); gambar(); return;
        }
        var sd = sisiTerdekat(s, x, y);
        if (sd.jarak > 1.6 || x < -1.6 || y < -1.6 || x > s.W + 1.6 || y > s.H + 1.6) return;
        var p = K.jepitPintu(s, { sisi: sd.sisi, pos: snap(sd.pos), lebar: 100, buka: 'luar' });
        r.pintu.push(p);
        if (K.pintuTumpang(s, r.pintu, r.pintu.length - 1)) { r.pintu.pop(); return; }
        st.pilih = r.pintu.length - 1; daftarPintu(); berubah();
      } else if (st.mode === 'apar') {
        for (var i = r.apar.length - 1; i >= 0; i--) {
          if (Math.hypot(r.apar[i][0] - x, r.apar[i][1] - y) < 0.9) { r.apar.splice(i, 1); infoApar(); berubah(); return; }
        }
        if (!diDalam(s, x, y)) return;
        var c = K.selDari(grid, x, y);
        if (c < 0 || grid.blok[c]) return;
        r.apar.push([snap(x), snap(y)]); infoApar(); berubah();
      } else if (st.mode === 'titik') {
        if (!diDalam(s, x, y)) return;
        r.titik = [snap(x), snap(y)]; berubah();
      } else if (st.mode === 'ukur') {
        if (x < -1 || y < -1 || x > s.W + 1 || y > s.H + 1) return;
        st.ukur.push([snap(Math.min(Math.max(x, 0), s.W)), snap(Math.min(Math.max(y, 0), s.H))]);
        infoUkur(); gambar();
      }
    });
    svg.addEventListener('pointermove', function (e) {
      if (!st.seret) return;
      var s = sc(), r = rencana(), p = r.pintu[st.seret.i], q = keMeter(e);
      var lama = p.pos;
      p.pos = snap(p.sisi === 'N' || p.sisi === 'S' ? q[0] : q[1]);
      K.jepitPintu(s, p);
      if (K.pintuTumpang(s, r.pintu, st.seret.i)) p.pos = lama;
      if (p.pos !== lama) { st.seret.gerak = true; gambar(); }
    });
    function selesai() {
      if (!st.seret) return;
      var gerak = st.seret.gerak; st.seret = null;
      daftarPintu();
      if (gerak) berubah();
    }
    svg.addEventListener('pointerup', selesai);
    svg.addEventListener('pointercancel', selesai);
  }
