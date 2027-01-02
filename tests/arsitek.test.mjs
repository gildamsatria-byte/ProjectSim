// Uji ArsitekSim: mesin penilaian (tapak dan regulasi, aksesibilitas), keseimbangan level, dan API (skor dihitung
// server, level terkunci, papan peringkat terpisah dari Project Sim). Database memakai node:sqlite seperti D1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as A from '../arsitek/js/engine.js';
import { handle } from '../functions/api/[[path]].js';
import { signSession, COOKIE } from '../functions/_lib/auth.js';
import { resetRateLimit } from '../functions/_lib/ratelimit.js';
import { gate } from '../functions/_middleware.js';

/** Rancangan ahli: contoh di data skenario, ditambah jawaban hitungan KRK untuk jalur tapak. */
function expert(scn) {
  const sc = A.SCENARIOS[scn];
  if (sc.kind === 'kebakaran') {
    const K = A.KEBAKARAN, s = K.SKENARIO[sc.idx];
    const g = K.buatGrid(s), ev = K.analisisEvakuasi(s, g, s.contoh.pintu);
    const titik = [((ev.selMaks % g.nx) + 0.5) * K.RES, (Math.floor(ev.selMaks / g.nx) + 0.5) * K.RES];
    return { penghuni: K.bebanHunian(s), pintu: s.contoh.pintu, titik, jarakTitik: Math.round(ev.maks * 10) / 10, apar: s.contoh.apar };
  }
  const d = { ...sc.example };
  if (sc.kind === 'tapak') { d.kdbArea = sc.kdb * sc.W * sc.D; d.klbArea = sc.klb * sc.W * sc.D; }
  return d;
}

test('empat jalur, masing-masing 7 level, semua kode level berawalan ars-', () => {
  assert.deepEqual(A.PATHS.map((p) => p.id), ['tapak', 'akses', 'api', 'hijau']);
  assert.deepEqual(A.PATHS.map((p) => p.scns.length), [7, 7, 7, 7]);
  for (const k of A.ALL_SCNS) assert.ok(k.startsWith('ars-'), k);
  for (const a of A.ACHIEVEMENTS) assert.ok(a.id.startsWith('ars-'), a.id);
});

test('rancangan ahli lulus di setiap level, rancangan kosong tidak', () => {
  for (const k of A.ALL_SCNS) {
    const good = A.score(k, expert(k));
    assert.ok(good.total >= A.PASS_SCORE, `${k}: ${good.total}`);
    assert.equal(good.kriteria.reduce((s, c) => s + c.maks, 0), 100, `${k}: bobot total 100`);
    const empty = A.score(k, {});
    assert.ok(empty.total < A.PASS_SCORE, `${k} kosong: ${empty.total}`);
  }
});

test('tapak: pelanggaran KDB, KLB, KDH, sempadan, dan tinggi terdeteksi', () => {
  const k = 'ars-tapak1';
  const base = expert(k);
  const crit = (d, id) => A.score(k, d).kriteria.find((c) => c.id === id);
  assert.equal(crit({ ...base, d: 14 }, 'kdb').poin, 0);            // 12 × 14 = 168 > 144
  assert.equal(crit({ ...base, floors: 3 }, 'klb').poin, 0);        // 432 > 288
  assert.equal(crit({ ...base, floors: 3 }, 'tinggi').poin, 0);
  assert.equal(crit({ ...base, y: 6 }, 'gsb').poin, 0);             // menembus GSB depan 4 m
  // massa kecil taat aturan tetapi tidak memenuhi kebutuhan klien: skor dibatasi 60
  const small = A.score(k, { ...base, w: 6, d: 8 });
  assert.ok(small.capped && small.total <= 60);
  // tapak2: 3 lantai butuh tapak besar sehingga parkir + bangunan menghabiskan daerah hijau
  const t2 = A.score('ars-tapak2', { ...expert('ars-tapak2'), w: 19, d: 18, floors: 3, surface: 11 });
  assert.equal(t2.kriteria.find((c) => c.id === 'kdh').poin, 0);
});

test('tapak 3: jarak bebas bertambah dengan tinggi, basement berlebih mengurangi skor parkir', () => {
  const sc = A.SCENARIOS['ars-tapak3'];
  assert.equal(A.sideClear(sc, 4).side, 4);
  assert.equal(A.sideClear(sc, 10).side, 7);
  const d = expert('ars-tapak3');
  const ok = A.score('ars-tapak3', d).kriteria.find((c) => c.id === 'parkir');
  const over = A.score('ars-tapak3', { ...d, basement: 3 }).kriteria.find((c) => c.id === 'parkir');
  assert.equal(ok.poin, ok.maks);
  assert.ok(over.poin < ok.poin);
  // massa yang sah untuk 8 lantai melanggar jarak bebas bila dinaikkan ke 12 lantai
  assert.ok(A.score('ars-tapak3', { ...d, floors: 12 }).kriteria.find((c) => c.id === 'gsb').poin < 15);
});

test('aksesibilitas: tabel parkir disabilitas, kemiringan, bordes, dan ram berbalik', () => {
  assert.deepEqual([1, 25, 26, 50, 51, 75, 76, 100, 180, 500, 800, 1200].map(A.disabledStalls), [1, 1, 2, 2, 3, 3, 4, 4, 6, 9, 16, 22]);
  const k = 'ars-akses2';
  const d = expert(k);
  const crit = (x, id) => A.score(k, x).kriteria.find((c) => c.id === id);
  assert.equal(crit({ ...d, slope: 8 }, 'slope').poin, 0);              // 1:8 terlalu curam di luar bangunan
  assert.equal(crit({ ...d, bordes: 0, layout: 'lurus' }, 'bordes').poin, 0); // lintasan 1.080 cm ≥ 900 cm
  assert.equal(crit({ ...d, bordes: 1, layout: 'lurus' }, 'fit').poin, 0);    // lurus tidak muat di 9 m
  assert.equal(crit({ ...d, bordes: 0, layout: 'balik' }, 'fit').poin, 0);    // berbalik butuh bordes
  assert.equal(crit({ ...d, wcCount: 1 }, 'toilet').poin < crit(d, 'toilet').poin, true);
  assert.equal(crit({ ...d, parkAt: 'ujung' }, 'park').poin < crit(d, 'park').poin, true);
});

test('kebakaran: penilaian sama dengan simulasi lama, input dari browser dibersihkan', () => {
  const K = A.KEBAKARAN;
  for (const k of A.PATHS.find((p) => p.id === 'api').scns) {
    const r = A.score(k, expert(k));
    assert.equal(r.total, 100, k);
    assert.equal(r.kriteria.length, 8);
  }
  // rencana aula dengan pintu sempit dan membuka ke dalam
  const s = K.SKENARIO[1];
  const bad = { penghuni: K.bebanHunian(s), pintu: [{ sisi: 'S', pos: 15, lebar: 80, buka: 'dalam' }, { sisi: 'N', pos: 15, lebar: 80, buka: 'dalam' }], apar: [] };
  const r = A.score('ars-api2', bad);
  assert.equal(r.kriteria.find((c) => c.id === 'bukaan').poin, 0);
  assert.equal(r.kriteria.find((c) => c.id === 'jumlah').poin < 10, true); // 924 orang butuh 3 eksit
  // sampah: sisi tak dikenal, pintu bertumpuk, APAR di luar denah, terlalu banyak titik
  const c = A.cleanKebakaran(A.SCENARIOS['ars-api2'], {
    pintu: [{ sisi: 'X', pos: 3, lebar: 100 }, { sisi: 'S', pos: 10, lebar: 9999, buka: 'luar' }, { sisi: 'S', pos: 10.5, lebar: 100, buka: 'luar' }],
    apar: [[-50, 900], ...Array.from({ length: 200 }, () => [5, 5])], titik: 'x',
  });
  assert.equal(c.pintu.length, 1);
  assert.equal(c.pintu[0].lebar, 400);
  assert.equal(c.apar.length, 80);
  assert.deepEqual(c.apar[0], [0, 24]);
  assert.equal(c.titik, null);
  assert.equal(A.score('ars-api2', null).total, 0);
});

test('sustainability: OTTV sesuai SNI 6389:2020, jalan pintas tidak lulus', () => {
  // OTTV fasad dihitung manual: α·Uw·(1−WWR)·TDEk + WWR·Uf·ΔT + WWR·SC·SF
  const sc = A.SCENARIOS['ars-hijau2'];
  const n = A.hijauNumbers(sc, A.cleanHijau(sc, sc.example));
  const hand = 0.3 * 1.3 * (1 - 0.3) * 15 + 0.3 * 5.8 * 5 + 0.3 * 0.7 * 0.72 * 148;
  assert.ok(Math.abs(n.F.U.ottv - hand) < 1e-9);
  assert.ok(n.ottv <= A.OTTV_MAX);
  const k = 'ars-hijau2';
  const crit = (d, id) => A.score(k, { ...expert(k), ...d }).kriteria.find((c) => c.id === id);
  // kaca bening tanpa peneduh: OTTV lewat batas
  assert.equal(crit({ glass: 'bening', shU: 0, shS: 0, shT: 0, shB: 0 }, 'ottv').poin, 0);
  // semua material termahal: OTTV kecil tetapi anggaran jebol, tidak lulus
  const mahal = A.score(k, { ...expert(k), glass: 'lowe', wall: 'panel', color: 'putih', shU: 1, shS: 1, shT: 1, shB: 1 });
  assert.equal(mahal.kriteria.find((c) => c.id === 'budget').poin, 0);
  assert.ok(!mahal.passed);
  // tanpa jendela: skor dibatasi 60
  const buta = A.score(k, { ...expert(k), wwrU: 0, wwrS: 0, wwrT: 0, wwrB: 0 });
  assert.ok(buta.capped && buta.total <= 60);
  // BGH: material termahal di level 3 juga tidak lulus
  const k3 = 'ars-hijau3';
  assert.ok(!A.score(k3, { ...expert(k3), glass: 'lowe', fixture: 'super', shU: 1, shS: 1, shT: 1, shB: 1 }).passed);
  // taman mengurangi air hujan yang harus dikelola
  const s3 = A.SCENARIOS[k3];
  assert.ok(A.hijauNumbers(s3, A.cleanHijau(s3, { ...s3.example, green: 0 })).rainNeed > A.hijauNumbers(s3, A.cleanHijau(s3, s3.example)).rainNeed);
});

test('sustainability rumah: ventilasi, sumur resapan, dan orientasi', () => {
  const k = 'ars-hijau1';
  const d = expert(k);
  const crit = (x, id) => A.score(k, { ...d, ...x }).kriteria.find((c) => c.id === id);
  assert.equal(crit({}, 'hitung').poin, crit({}, 'hitung').maks);              // (96 + 24) × 0,05 = 6 m³
  assert.equal(crit({ wells: 3 }, 'rain').poin < crit({}, 'rain').poin, true);  // 3 × 1,57 < 6 m³
  assert.equal(crit({ wells: 9 }, 'rain').poin < crit({}, 'rain').poin, true);  // berlebihan
  assert.equal(crit({ vent: 50 }, 'vent').poin, 8);                             // bukaan lebih luas dari jendela
  assert.equal(crit({ cross: false }, 'vent').poin, 12);
  assert.equal(crit({ orient: 'tb' }, 'orient').poin, 0);
  assert.equal(crit({ wwrB: 30 }, 'barat').poin, 0);
  // sampah dari browser dibersihkan
  const c = A.cleanHijau(A.SCENARIOS[k], { orient: 'x', wwrU: 500, shU: 0.3, glass: 'emas', wells: -4 });
  assert.equal(c.orient, 'us'); assert.equal(c.wwrU, 90); assert.equal(c.shU, 0); assert.equal(c.glass, 'bening'); assert.equal(c.wells, 0);
  const r = A.score('ars-hijau2', expert('ars-hijau2'));
  assert.ok(A.achievementsFor('ars-hijau2', r, {}).includes('ars-ottv'));
});

test('level 4 sampai 7: rancangan level sebelumnya tidak cukup, dan tiap level punya tantangan baru', () => {
  // menyalin jawaban level sebelumnya di jalur yang sama tidak lulus
  for (const p of A.PATHS) for (let i = 3; i < 7; i++) {
    const k = p.scns[i], prev = p.scns[i - 1];
    if (A.SCENARIOS[k].kind === 'kebakaran') continue; // denah berbeda, pintu lama tidak bisa dipakai ulang
    const copy = expert(prev);
    if (A.SCENARIOS[k].kind === 'tapak') { copy.kdbArea = expert(k).kdbArea; copy.klbArea = expert(k).klbArea; }
    assert.ok(!A.score(k, copy).passed, `${k} lulus dengan rancangan ${prev}: ${A.score(k, copy).total}`);
  }
  // tapak 4: 7 lantai tidak cukup luas di dalam amplop yang menyempit
  const t4 = A.SCENARIOS['ars-tapak4'], e7 = A.envelope(t4, 7);
  assert.ok((e7.x1 - e7.x0) * (e7.y1 - e7.y0) * 7 < t4.gfaMin);
  // tapak 6: KKOP membatasi 6 lantai, basement hanya satu lapis sehingga parkir permukaan wajib
  assert.equal(A.score('ars-tapak6', { ...expert('ars-tapak6'), floors: 7 }).kriteria.find((c) => c.id === 'tinggi').poin, 0);
  assert.equal(A.cleanTapak(A.SCENARIOS['ars-tapak6'], { basement: 3 }).basement, 1);
  assert.ok(A.score('ars-tapak6', { ...expert('ars-tapak6'), surface: 0 }).kriteria.find((c) => c.id === 'parkir').poin < 10);
  // tapak 7: parkir 4 basement saja tidak cukup untuk menara penuh
  assert.ok(A.score('ars-tapak7', { ...expert('ars-tapak7'), surface: 0 }).kriteria.find((c) => c.id === 'parkir').poin < 10);
  // akses 4: ram di dalam bangunan boleh 1:10, lurus tidak muat di concourse 7 m
  assert.equal(A.score('ars-akses4', expert('ars-akses4')).kriteria.find((c) => c.id === 'slope').poin, 10);
  assert.equal(A.score('ars-akses4', { ...expert('ars-akses4'), layout: 'lurus' }).kriteria.find((c) => c.id === 'fit').poin, 0);
  // akses 5: koridor rumah sakit harus muat brankar (240 cm), 190 cm tidak cukup
  assert.ok(A.score('ars-akses5', { ...expert('ars-akses5'), corridor: 190 }).kriteria.find((c) => c.id === 'corridor').poin < 15);
  // akses 6 dan 7: tabel parkir disabilitas di atas 1.000 mobil
  assert.equal(A.disabledStalls(A.SCENARIOS['ars-akses6'].totalParking), 22);
  assert.equal(A.disabledStalls(A.SCENARIOS['ars-akses7'].totalParking), 35);
  // kebakaran: beban hunian gabungan dan batas jarak per fungsi
  const K = A.KEBAKARAN, S = (id) => K.SKENARIO.find((x) => x.id === id);
  assert.equal(K.bebanHunian(S('swalayan')), 497);              // 1.344/2,8 + 448/27,9, tepat di bawah batas 3 eksit
  assert.equal(K.eksitPerlu(K.bebanHunian(S('mal'))), 4);       // toko + food court + serbaguna > 1.000 orang
  assert.equal(K.batasJarak(S('swalayan')), 46);
  assert.equal(K.batasJarak(S('rs')), 61);
  const mal3 = A.score('ars-api7', { ...expert('ars-api7'), pintu: S('mal').contoh.pintu.slice(0, 3) });
  assert.ok(mal3.kriteria.find((c) => c.id === 'jumlah').poin < 10);
  // sustainability 4: arah massa terkunci timur-barat, kamar butuh jendela di fasad panjang
  assert.equal(A.cleanHijau(A.SCENARIOS['ars-hijau4'], { orient: 'us' }).orient, 'tb');
  assert.equal(A.score('ars-hijau4', { ...expert('ars-hijau4'), wwrT: 10, wwrB: 10 }).kriteria.find((c) => c.id === 'daylight').poin, 0);
  // sustainability 5: dinding lama dipertahankan dan tidak masuk biaya
  const h5 = A.SCENARIOS['ars-hijau5'], n5 = A.hijauNumbers(h5, A.cleanHijau(h5, { ...h5.example, wall: 'panel' }));
  assert.equal(n5.wall.id, 'bata'); assert.equal(n5.costWall, 0); assert.ok(n5.costFix > 0);
  // sustainability 6 dan 7: hitungan air hujan mengikuti hujan rencana dan taman
  for (const k of ['ars-hijau6', 'ars-hijau7']) {
    const sc = A.SCENARIOS[k], n = A.hijauNumbers(sc, A.cleanHijau(sc, sc.example));
    assert.ok(Math.abs(n.rainNeed - (sc.site.W * sc.site.D - sc.example.green) * sc.rainDepth) < 1e-9, k);
  }
  // material termahal di semua fasad tetap tidak lulus karena anggaran
  for (const k of ['ars-hijau4', 'ars-hijau6', 'ars-hijau7']) assert.ok(!A.score(k, { ...expert(k), glass: 'lowe', shU: 1, shS: 1, shT: 1, shB: 1, wall: 'panel' }).passed, k);
});

test('level baru tetap cepat dinilai di server', () => {
  for (const k of A.ALL_SCNS) { const t = performance.now(); A.score(k, expert(k)); assert.ok(performance.now() - t < 400, k); }
});

/* ---------------- API ---------------- */

function d1() {
  const sql = new DatabaseSync(':memory:');
  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a),
    first: async () => { const r = sql.prepare(q).get(...args); return r ? { ...r } : null; },
    all: async () => ({ results: sql.prepare(q).all(...args).map((r) => ({ ...r })) }),
    run: async () => { const r = sql.prepare(q).run(...args); return { meta: { changes: r.changes } }; },
  });
  return { prepare: (q) => stmt(q), batch: async (list) => Promise.all(list.map((s) => s.run())) };
}
const SECRET = 'rahasia-uji-yang-cukup-panjang-1234567890';
let clock = Date.UTC(2026, 11, 16, 1, 0, 0);
async function session(email, name) { return `${COOKIE}=${encodeURIComponent(await signSession({ email, name }, { SESSION_SECRET: SECRET }, clock))}`; }
async function api(env, cookie, route, body) {
  const m = body !== undefined ? 'POST' : 'GET';
  const h = { cookie, 'cf-connecting-ip': '9.9.9.9' };
  const init = { method: m, headers: h };
  if (m === 'POST') { h['content-type'] = 'application/json'; h['x-requested-with'] = 'projectsim'; init.body = JSON.stringify(body); }
  clock += 1000;
  const res = await handle(new Request('https://projectsim.test/api/' + route, init), env, { now: clock });
  const t = await res.text();
  return { status: res.status, json: t ? JSON.parse(t) : null };
}

test('API ArsitekSim: skor dari server, level terkunci, pencapaian, dan papan peringkat terpisah', async () => {
  resetRateLimit();
  const env = { SESSION_SECRET: SECRET, LOGIN_LOG_ENDPOINT: 'off', DB: d1() };
  const rina = await session('rina@example.com', 'Rina Arsita');

  let r = await api(env, rina, 'ars-progress');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.levels, {});

  r = await api(env, rina, 'ars-result', { scn: 'ars-tapak2', design: expert('ars-tapak2') });
  assert.equal(r.status, 403);
  r = await api(env, rina, 'ars-result', { scn: 'gedung', design: {} });
  assert.equal(r.status, 400);

  // skor kiriman browser diabaikan
  r = await api(env, rina, 'ars-result', { scn: 'ars-tapak1', design: {}, total: 100 });
  assert.equal(r.status, 200);
  assert.equal(r.json.passed, false);
  assert.equal(r.json.unlocked, null);

  r = await api(env, rina, 'ars-result', { scn: 'ars-tapak1', design: expert('ars-tapak1') });
  assert.equal(r.json.total, 100);
  assert.equal(r.json.unlocked, 'ars-tapak2');
  assert.ok(r.json.newAchievements.includes('ars-lulus:ars-tapak1'));
  assert.ok(r.json.newAchievements.includes('ars-taat-krk'));
  assert.equal(r.json.levels['ars-tapak1'].attempts, 2);

  r = await api(env, rina, 'ars-result', { scn: 'ars-tapak2', design: expert('ars-tapak2') });
  assert.equal(r.status, 200);

  // Project Sim tidak melihat progres maupun lencana ArsitekSim
  r = await api(env, rina, 'progress');
  assert.deepEqual(r.json.levels, {});
  assert.deepEqual(r.json.achievements, []);
  r = await api(env, rina, 'fame');
  assert.equal(r.json.players.length, 0);
  assert.equal(r.json.recent.length, 0);

  // Wall of Fame ArsitekSim
  r = await api(env, rina, 'ars-fame');
  assert.equal(r.status, 200);
  assert.equal(r.json.players.length, 1);
  assert.equal(r.json.players[0].name, 'Rina A.');
  assert.equal(r.json.players[0].passed, 2);
  assert.equal(r.json.levels['ars-tapak1'][0].best, 100);
  assert.ok(r.json.recent.every((a) => a.id.startsWith('ars-')));

  // jalur Keselamatan Kebakaran: dinilai ulang di server, lencana Jalur Evakuasi Aman
  r = await api(env, rina, 'ars-result', { scn: 'ars-api2', design: expert('ars-api2') });
  assert.equal(r.status, 403);
  r = await api(env, rina, 'ars-result', { scn: 'ars-api1', design: expert('ars-api1') });
  assert.equal(r.json.total, 100);
  assert.equal(r.json.unlocked, 'ars-api2');
  assert.ok(r.json.newAchievements.includes('ars-evakuasi'));
});

test('halaman masuk untuk /arsitek/ bermerek ArsitekSim, subdomain arsiteksim diarahkan ke /arsitek/', async () => {
  const env = { SESSION_SECRET: SECRET };
  const nav = (url) => gate(new Request(url, { headers: { 'sec-fetch-dest': 'document' } }), env, async () => new Response('app'));
  let res = await nav('https://projectsim.octonaut.id/masuk?next=%2Farsitek%2F');
  let html = await res.text();
  assert.ok(html.includes('<h1>ArsitekSim</h1>'));
  assert.ok(html.includes('data-home="/arsitek/"'));
  res = await nav('https://projectsim.octonaut.id/masuk?next=%2F');
  assert.ok((await res.text()).includes('<h1>Project Sim</h1>'));
  // GUEST_PLAY=off: halaman /arsitek/ sendiri yang menampilkan login bermerek ArsitekSim
  res = await gate(new Request('https://projectsim.octonaut.id/arsitek/', { headers: { 'sec-fetch-dest': 'document' } }), { ...env, GUEST_PLAY: 'off' }, async () => new Response('app'));
  assert.ok((await res.text()).includes('<h1>ArsitekSim</h1>'));
  res = await nav('https://arsiteksim.octonaut.id/');
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/arsitek/');
});
