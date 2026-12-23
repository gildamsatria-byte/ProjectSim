// Tata Letak Site Facility untuk jalur Penataan Site Facility. Modul murni tanpa DOM: dipakai mesin, server (replay),
// dan antarmuka (editor denah). Tapak berupa grid sel persegi (ukuran sel dalam meter). Jalan umum selalu di sisi
// bawah denah, gerbang dipilih dari beberapa posisi di pagar depan. Semua angka disederhanakan untuk pembelajaran.
// Jarak dalam meter, biaya dalam juta rupiah (Rp jt).

/**
 * Katalog fasilitas. w × h dalam sel (bisa diputar). cost = biaya pengadaan dan pemasangan (sebelum skala level).
 * dry = harus di tanah yang tidak tergenang. hot = sumber panas atau percikan (las, potong besi).
 * people = tempat orang berkumpul (harus jauh dari BBM dan tidak dilintasi beban tower crane).
 * heavy = beban berat di permukaan (tidak boleh di tepi galian basement). under = boleh di bawah jalur SUTM.
 * dust = sumber debu (harus jauh dari kantor, mess, dan bangunan tetangga). crane = tower crane (boleh di atas tapak gedung).
 */
export const FAC = {
  kantor: { name: 'Direksi keet dan kantor kontraktor', short: 'Kantor', w: 3, h: 2, cost: 120, dry: true, people: true, color: '#F2F2EE', ico: 'K' },
  pos: { name: 'Pos satpam dan kontrol surat jalan', short: 'Pos', w: 1, h: 1, cost: 10, color: '#6FA8DC', ico: 'P' },
  gudang: { name: 'Gudang tertutup (semen, cat, material MEP)', short: 'Gudang', w: 3, h: 2, cost: 90, dry: true, heavy: true, color: '#C9A66B', ico: 'G' },
  besi: { name: 'Stockyard dan fabrikasi besi (bar bender, las)', short: 'Besi', w: 4, h: 2, cost: 60, hot: true, heavy: true, color: '#8E9AAF', ico: 'B' },
  toilet: { name: 'Toilet dan tempat cuci pekerja', short: 'Toilet', w: 1, h: 1, cost: 25, color: '#9AD0C2', ico: 'T' },
  parkir: { name: 'Parkir motor pekerja dan tamu', short: 'Parkir', w: 2, h: 2, cost: 20, under: true, color: '#B7BCC6', ico: 'Pk' },
  bbm: { name: 'Tangki BBM solar dan genset', short: 'BBM', w: 1, h: 1, cost: 35, dry: true, color: '#E06C5A', ico: 'F' },
  mess: { name: 'Mess pekerja', short: 'Mess', w: 3, h: 2, cost: 150, dry: true, people: true, color: '#F3D59B', ico: 'M' },
  tps: { name: 'TPS limbah B3 dan puing', short: 'TPS', w: 1, h: 1, cost: 15, dry: true, color: '#7D8B6A', ico: 'L' },
  tc: { name: 'Tower crane', short: 'TC', w: 1, h: 1, cost: 0, crane: true, color: '#E8B51E', ico: 'TC' },
  tc2: { name: 'Tower crane kedua', short: 'TC2', w: 1, h: 1, cost: 0, crane: true, color: '#F0C75E', ico: 'T2' },
  cuci: { name: 'Area cuci roda truk (wheel wash)', short: 'Cuci', w: 1, h: 2, cost: 30, color: '#7FB3D5', ico: 'C' },
  bp: { name: 'Batching plant beton dan stok agregat', short: 'BP', w: 4, h: 3, cost: 450, dry: true, heavy: true, dust: true, color: '#A8A29E', ico: 'BP' },
};

/** Tower crane yang dipakai level (urutan: utama lalu kedua). */
export const cranesOf = (spec) => ['tc', 'tc2'].filter((id) => spec.facilities.includes(id));

/** Arus material harian: [dari, ke, bobot rit]. 'gate' = gerbang, 'gedung' = tepi bangunan terdekat. */
const FLOWS = [
  ['gate', 'gudang', 2], ['gudang', 'gedung', 3],
  ['gate', 'besi', 2], ['besi', 'gedung', 4],
  ['gate', 'tps', 1], ['tps', 'gedung', 1],
  ['gate', 'bp', 3], ['bp', 'gedung', 4],
];

/** Pemeriksaan tata letak: kunci, judul singkat, dan materi. Urutan ini juga urutan tampilan. */
export const CHECKS = {
  lengkap: 'Semua fasilitas terpasang',
  gerbang: 'Posisi gerbang aman',
  pos: 'Pos satpam di gerbang',
  cuci: 'Cuci roda di gerbang',
  kantor: 'Kantor dekat gerbang',
  banjir: 'Bebas genangan',
  api: 'Jarak aman BBM',
  debu: 'Debu batching plant jauh dari hunian',
  toilet: 'Toilet dekat area kerja',
  pindah: 'Tidak menghalangi pekerjaan berikutnya',
  galian: 'Tepi galian bebas beban',
  jangkau: 'Jangkauan tower crane',
  tabrak: 'Tiang TC aman dari jib TC lain',
  sutm: 'Jarak aman jalur SUTM',
  ayun: 'Beban tidak melintas di atas orang',
};

export const FIRE_GAP = 15; // jarak minimum (m) tangki BBM dari kantor, mess, dan fabrikasi besi
export const OFFICE_GAP = 15; // jarak maksimum (m) kantor dari gerbang
export const TOILET_GAP = 30; // jarak maksimum (m) toilet dari bangunan
export const DUST_GAP = 20; // jarak minimum (m) batching plant dari kantor, mess, dan bangunan tetangga
export const MAST_CLEAR = 5; // jarak bebas (m) ujung jib dari tiang tower crane lain

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Sel jalur truk di belakang gerbang (dua sel dari pagar depan) yang harus tetap kosong. */
export const gateLane = (spec, gate) => ({ x: gate, y: spec.rows - 2, w: 1, h: 2 });

/** Persegi fasilitas di grid dari posisi [x, y, putar]. */
export function rectOf(id, pos) {
  const f = FAC[id];
  const rot = pos[2] ? 1 : 0;
  return { x: pos[0], y: pos[1], w: rot ? f.h : f.w, h: rot ? f.w : f.h };
}

/** Alasan sebuah persegi tidak boleh ditempati fasilitas id (null bila boleh). */
export function blockedReason(spec, id, r, gate) {
  if (r.x < 0 || r.y < 0 || r.x + r.w > spec.cols || r.y + r.h > spec.rows) return 'di luar batas tapak';
  if (!FAC[id].crane && overlap(r, spec.building)) return `di atas tapak ${spec.building.name}`;
  if (overlap(r, gateLane(spec, gate))) return 'menutup jalur truk dari gerbang';
  for (const z of spec.zones.tetangga || []) if (overlap(r, z)) return `di lahan ${z.name}`;
  if (!FAC[id].under) for (const z of spec.zones.sutm || []) if (overlap(r, z)) return 'di bawah jalur SUTM (hanya parkir yang boleh)';
  return null;
}

/** Tata letak dibersihkan agar selalu sah untuk level ini: fasilitas yang bertabrakan atau di luar tapak dibuang. */
export function cleanSite(spec, raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const gate = spec.gates.some((g) => g.x === p.gate) ? p.gate : spec.default.gate;
  const fac = {};
  const taken = [];
  const src = p.fac && typeof p.fac === 'object' ? p.fac : {};
  for (const id of spec.facilities) {
    const v = src[id];
    if (!Array.isArray(v) || !Number.isInteger(v[0]) || !Number.isInteger(v[1])) continue;
    const pos = [v[0], v[1], v[2] ? 1 : 0];
    const r = rectOf(id, pos);
    if (blockedReason(spec, id, r, gate)) continue;
    if (taken.some((t) => overlap(t, r))) continue;
    taken.push(r);
    fac[id] = pos;
  }
  return { gate, fac };
}

/** Jarak tepi ke tepi dua persegi (m). */
export function gapM(spec, a, b) {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy) * spec.cell;
}
const centerM = (spec, r) => [(r.x + r.w / 2) * spec.cell, (r.y + r.h / 2) * spec.cell];
/** Jarak terdekat titik (m) ke persegi (sel). */
function distToRect(spec, [px, py], r) {
  const c = spec.cell;
  const dx = Math.max(r.x * c - px, 0, px - (r.x + r.w) * c);
  const dy = Math.max(r.y * c - py, 0, py - (r.y + r.h) * c);
  return Math.hypot(dx, dy);
}

/**
 * Hitungan lengkap tata letak: pemeriksaan, jarak angkut material, jangkauan tower crane, biaya, dan produktivitas.
 * spec = data tapak level. site = hasil cleanSite.
 */
export function siteCalc(spec, site) {
  const R = Object.fromEntries(Object.entries(site.fac).map(([id, pos]) => [id, rectOf(id, pos)]));
  const gate = spec.gates.find((g) => g.x === site.gate);
  const lane = gateLane(spec, site.gate);
  const B = spec.building;
  const missing = spec.facilities.filter((id) => !R[id]);
  const fails = {};
  const notes = {};
  const cranes = spec.tc ? cranesOf(spec) : [];
  const has = (k) => (k === 'galian' ? !!B.basement : k === 'jangkau' || k === 'ayun' ? !!spec.tc : k === 'sutm' ? !!spec.tc && !!(spec.zones.sutm || []).length
    : k === 'cuci' ? spec.facilities.includes('cuci') : k === 'debu' ? spec.facilities.includes('bp') : k === 'tabrak' ? cranes.length > 1 : true);
  const fail = (k, text) => { fails[k] = true; notes[k] = text; };

  if (missing.length) fail('lengkap', `Belum ditempatkan: ${missing.map((id) => FAC[id].short).join(', ')}`);
  if (gate.bad) fail('gerbang', `Gerbang ${gate.note}: ${gate.bad}`);
  if (R.pos && gapM(spec, R.pos, lane) > 0) fail('pos', `Pos satpam ${Math.round(gapM(spec, R.pos, lane))} m dari gerbang: truk dan material keluar masuk tanpa diperiksa`);
  if (R.cuci && gapM(spec, R.cuci, lane) > 0) fail('cuci', `Area cuci roda ${Math.round(gapM(spec, R.cuci, lane))} m dari gerbang: truk membawa lumpur ke jalan umum`);
  if (R.kantor && gapM(spec, R.kantor, lane) > OFFICE_GAP) fail('kantor', `Kantor ${Math.round(gapM(spec, R.kantor, lane))} m dari gerbang (maks ${OFFICE_GAP} m): tamu dan pemasok masuk ke area kerja`);
  const wet = Object.keys(R).filter((id) => FAC[id].dry && (spec.zones.banjir || []).some((z) => overlap(R[id], z)));
  if (wet.length) fail('banjir', `${wet.map((id) => FAC[id].short).join(', ')} di area genangan`);
  if (R.bbm) {
    const near = ['kantor', 'mess', 'besi'].filter((id) => R[id] && gapM(spec, R.bbm, R[id]) < FIRE_GAP);
    if (near.length) fail('api', `Tangki BBM ${Math.round(Math.min(...near.map((id) => gapM(spec, R.bbm, R[id]))))} m dari ${near.map((id) => FAC[id].short.toLowerCase()).join(' dan ')} (min ${FIRE_GAP} m)`);
  }
  if (R.bp) {
    const nearD = ['kantor', 'mess'].filter((id) => R[id] && gapM(spec, R.bp, R[id]) < DUST_GAP).map((id) => ({ name: FAC[id].short.toLowerCase(), d: gapM(spec, R.bp, R[id]) }));
    for (const z of spec.zones.tetangga || []) if (gapM(spec, R.bp, z) < DUST_GAP) nearD.push({ name: z.name, d: gapM(spec, R.bp, z) });
    if (nearD.length) fail('debu', `Batching plant ${Math.round(Math.min(...nearD.map((n) => n.d)))} m dari ${nearD.map((n) => n.name).join(' dan ')} (min ${DUST_GAP} m): debu semen dan agregat`);
  }
  const tg = spec.toiletGap || TOILET_GAP;
  if (R.toilet && gapM(spec, R.toilet, B) > tg) fail('toilet', `Toilet ${Math.round(gapM(spec, R.toilet, B))} m dari bangunan (maks ${tg} m): pekerja hilang waktu`);
  const moved = [];
  for (const z of spec.zones.pindah || []) for (const id of Object.keys(R)) if (overlap(R[id], z)) moved.push({ id, zone: z });
  if (moved.length) {
    const zs = [...new Set(moved.map((m) => m.zone))];
    fail('pindah', zs.map((z) => `${[...new Set(moved.filter((m) => m.zone === z).map((m) => FAC[m.id].short))].join(', ')} di ${z.name}`).join('; '));
  }
  if (B.basement) {
    const edge = Object.keys(R).filter((id) => FAC[id].heavy && gapM(spec, R[id], B) < spec.cell);
    if (edge.length) fail('galian', `${edge.map((id) => FAC[id].short).join(', ')} menempel tepi galian basement (beban tambahan pada dinding penahan)`);
  }

  // tower crane: jangkauan ke bangunan dan stockyard besi, SUTM, beban di atas orang, dan (dua TC) tiang aman dari jib lain.
  // Satu TC: keempat sudut bangunan harus terjangkau (lingkaran cembung, jadi seluruh bangunan terjangkau).
  // Dua TC: setiap titik grid bangunan (sudut sel) harus terjangkau salah satu TC.
  let tc = null;
  if (spec.tc) {
    const cs = spec.cell;
    const multi = cranes.length > 1;
    tc = { radius: spec.tc.radius, center: null, centers: [], cover: 0, multi, besi: false, sutmGap: null, over: [], mast: null };
    const placed = cranes.filter((id) => R[id]);
    if (placed.length) {
      const cs2 = placed.map((id) => centerM(spec, R[id]));
      tc.center = cs2[0];
      tc.centers = cs2;
      const pts = [];
      if (multi) { for (let x = B.x; x <= B.x + B.w; x++) for (let y = B.y; y <= B.y + B.h; y++) pts.push([x * cs, y * cs]); }
      else for (const [x, y] of [[B.x, B.y], [B.x + B.w, B.y], [B.x, B.y + B.h], [B.x + B.w, B.y + B.h]]) pts.push([x * cs, y * cs]);
      const reach = (p) => cs2.some((c) => Math.hypot(p[0] - c[0], p[1] - c[1]) <= spec.tc.radius);
      tc.cover = pts.filter(reach).length / pts.length;
      tc.besi = !!R.besi && reach(centerM(spec, R.besi));
      tc.sutmGap = (spec.zones.sutm || []).length ? Math.round(Math.min(...cs2.flatMap((c) => spec.zones.sutm.map((z) => distToRect(spec, c, z)))) - spec.tc.radius) : null;
      const over = new Set();
      for (const c of cs2) {
        for (const id of Object.keys(R)) if (FAC[id].people && distToRect(spec, c, R[id]) < spec.tc.radius) over.add(FAC[id].short);
        for (const z of spec.zones.tetangga || []) if (distToRect(spec, c, z) < spec.tc.radius) over.add(z.name);
      }
      tc.over = [...over];
      if (cs2.length > 1) tc.mast = Math.round(Math.hypot(cs2[0][0] - cs2[1][0], cs2[0][1] - cs2[1][1]));
      const coverTxt = multi ? `${Math.round(tc.cover * 100)} persen area bangunan` : `${Math.round(tc.cover * 4)} dari 4 sudut bangunan`;
      if (tc.cover < 1 || !tc.besi) fail('jangkau', tc.cover < 1 ? `Jib ${spec.tc.radius} m hanya menjangkau ${coverTxt}` : 'Stockyard besi di luar jangkauan jib: besi harus dilangsir manual');
      if (tc.sutmGap !== null && tc.sutmGap < spec.tc.sutmClear) fail('sutm', `Ujung jib ${tc.sutmGap < 0 ? 'melewati' : `hanya ${tc.sutmGap} m dari`} jalur SUTM (min ${spec.tc.sutmClear} m)`);
      if (tc.over.length) fail('ayun', `Jib melintas di atas ${tc.over.join(' dan ')}`);
      if (multi && tc.mast !== null && tc.mast < spec.tc.radius + MAST_CLEAR) fail('tabrak', `Tiang kedua TC hanya ${tc.mast} m (min ${spec.tc.radius + MAST_CLEAR} m): jib satu TC menghantam tiang TC lain`);
      if (multi && placed.length < cranes.length) fail('tabrak', 'Tower crane kedua belum ditempatkan');
    } else {
      fail('jangkau', 'Tower crane belum ditempatkan');
      if (multi) fail('tabrak', 'Tower crane belum ditempatkan');
    }
  }

  // jarak angkut material: rit harian × jarak (m). Fasilitas yang belum ada dianggap disewa di luar tapak.
  // titik: gerbang = tengah pagar di gerbang, fasilitas = titik tengahnya, gedung = tepi bangunan terdekat
  const gateP = [(site.gate + 0.5) * spec.cell, spec.rows * spec.cell];
  const pt = (k) => (k === 'gate' ? gateP : R[k] ? centerM(spec, R[k]) : null);
  let haul = 0;
  const legs = [];
  for (const [a, b, w] of FLOWS) {
    if (!spec.facilities.includes(a === 'gate' ? b : a)) continue;
    const pa = pt(a);
    let d = !pa ? spec.farM : b === 'gedung' ? distToRect(spec, pa, B) : pt(b) ? Math.hypot(pa[0] - pt(b)[0], pa[1] - pt(b)[1]) : spec.farM;
    // besi yang terjangkau tower crane diangkat langsung ke lantai kerja
    if (a === 'besi' && b === 'gedung' && tc && tc.besi) d *= 0.25;
    legs.push({ from: a, to: b, w, d: Math.round(d) });
    haul += w * d;
  }
  haul = Math.round(haul);
  // produktivitas pekerjaan struktur turun bila material bolak-balik terlalu jauh (maks 30 persen lebih lama)
  const over = Math.max(0, haul / spec.haulRef - 1);
  const durF = Math.round(Math.min(1.3, 1 + over * 0.3) * 100) / 100;
  const facCost = Object.keys(R).reduce((s, id) => s + Math.round(FAC[id].cost * spec.costK), 0) + (spec.tc ? cranes.filter((id) => R[id]).length * spec.tc.cost : 0);
  const haulCost = Math.round(haul * spec.haulRate);
  const checks = Object.keys(CHECKS).filter((k) => has(k)).map((k) => ({ key: k, ok: !fails[k], text: fails[k] ? notes[k] : CHECKS[k] }));
  return { R, gate, lane, missing, fails, checks, tc, haul, legs, durF, facCost, haulCost, cost: facCost + haulCost };
}

/** Pemeriksaan tata letak untuk nilai kesiapan. */
export function siteChecks(c) {
  return c.checks.map((x) => ({ ok: x.ok, text: x.ok ? `Tata letak: ${x.text.charAt(0).toLowerCase() + x.text.slice(1)}` : `Tata letak: ${x.text}` }));
}

/** Ringkasan satu baris tata letak. */
export function siteLine(c) {
  const bad = c.checks.filter((x) => !x.ok).length;
  return `${bad ? `${bad} masalah` : 'bersih'} · angkut ${fmtM(c.haul)} m·rit/hari${c.tc && c.tc.center ? ` · TC ${c.tc.radius} m` : ''}`;
}
const fmtM = (v) => Math.round(v).toLocaleString('id-ID');

/* ---------------- penilaian gaya ArsitekSim: kriteria berbobot, total 100, lulus 80 ---------------- */

/** Kriteria penilaian: bobot, syarat, penjelasan, dan acuan. Bobot dinormalkan ke 100 sesuai kriteria yang berlaku di level. */
export const CRITERIA = {
  lengkap: { w: 10, title: 'Semua fasilitas terpasang', req: 'Setiap fasilitas yang diminta ada di dalam tapak.',
    why: 'Fasilitas yang tidak disediakan di tapak harus disewa di luar, sehingga material dan pekerja bolak-balik jauh.', ref: 'Permen PUPR 10/2021 (SMKK): fasilitas sarana dan prasarana K3 di lapangan' },
  gerbang: { w: 10, title: 'Posisi gerbang aman', req: 'Gerbang tidak di mulut simpang, halte, atau jalur ambulans.',
    why: 'Truk yang berbelok atau antre di jalan umum mengganggu lalu lintas dan rawan tabrakan. Gerbang di tengah muka tapak memberi ruang manuver.', ref: 'Rencana manajemen lalu lintas proyek (Andalalin)' },
  pos: { w: 6, title: 'Pos satpam di gerbang', req: 'Pos satpam menempel jalur truk di gerbang.',
    why: 'Pos di gerbang adalah titik kontrol surat jalan, tamu, dan material keluar masuk. Pos yang jauh membuat pencurian sulit dicegah.', ref: 'Praktik pengamanan proyek' },
  cuci: { w: 6, title: 'Cuci roda di gerbang', req: 'Area cuci roda menempel jalur truk di gerbang.',
    why: 'Truk tanah dan mixer yang keluar tanpa dicuci membawa lumpur ke jalan umum: jalan licin, saluran tersumbat, dan proyek ditegur pemerintah daerah.', ref: 'Rencana pengelolaan lingkungan (RKL-RPL) proyek: kebersihan kendaraan keluar tapak' },
  kantor: { w: 8, title: 'Kantor dekat gerbang', req: `Kantor paling jauh ${OFFICE_GAP} m dari gerbang.`,
    why: 'Tamu, pemasok, dan konsultan cukup sampai kantor tanpa melewati area kerja dan tanpa APD.', ref: 'Permen PUPR 10/2021 (SMKK): pengendalian akses area kerja' },
  banjir: { w: 12, title: 'Bebas genangan', req: 'Kantor, gudang, mess, BBM, dan TPS tidak di area yang tergenang saat hujan.',
    why: 'Semen yang pernah basah menggumpal dan menurunkan mutu beton; tangki BBM dan limbah B3 yang terendam mencemari tanah.', ref: 'Baca kontur dan titik rendah tapak sebelum menata fasilitas' },
  api: { w: 15, title: 'Jarak aman tangki BBM', req: `Tangki BBM dan genset minimal ${FIRE_GAP} m dari kantor, mess, dan area las besi.`, critical: true,
    why: 'Percikan las dan gerinda bisa terbang beberapa meter. Bahan bakar harus jauh dari sumber api dan dari tempat orang berkumpul.', ref: 'Permenaker 04/1980 dan Permen PU 26/2008 (pengamanan kebakaran); angka 15 m contoh untuk pembelajaran' },
  debu: { w: 8, title: 'Debu batching plant jauh dari hunian', req: `Batching plant minimal ${DUST_GAP} m dari kantor, mess, dan bangunan tetangga.`,
    why: 'Bongkar agregat dan semen curah menebarkan debu halus. Kantor, mess, dan tetangga yang terlalu dekat menghirup debu setiap hari dan memicu keluhan.', ref: 'PP 22/2021 (baku mutu udara ambien) dan persetujuan lingkungan proyek; angka 20 m contoh untuk pembelajaran' },
  toilet: { w: 5, title: 'Toilet dekat area kerja', req: `Toilet paling jauh ${TOILET_GAP} m dari bangunan.`,
    why: 'Toilet yang jauh menghabiskan jam kerja dan mendorong pekerja buang air sembarangan.', ref: 'Permen PUPR 10/2021 (SMKK): fasilitas sanitasi pekerja' },
  pindah: { w: 10, title: 'Tidak menghalangi pekerjaan berikutnya', req: 'Tidak ada fasilitas di area yang nanti digali atau dibangun (ground tank, septic tank, ramp).',
    why: 'Fasilitas yang berdiri di lokasi pekerjaan berikutnya harus dibongkar dan dipindah di tengah proyek: biaya dobel dan pekerjaan tertunda.', ref: 'Rencana site facility mengikuti urutan pekerjaan (phasing)' },
  galian: { w: 10, title: 'Tepi galian bebas beban', req: 'Gudang dan stockyard besi tidak menempel tepi galian basement.', critical: true,
    why: 'Tumpukan material di tepi galian menambah tekanan tanah ke dinding penahan dan bisa memicu longsor.', ref: 'SNI 8460:2017 Persyaratan perancangan geoteknik (beban tambahan permukaan)' },
  jangkau: { w: 10, title: 'Jangkauan tower crane', req: 'Jib menjangkau seluruh bangunan (keempat sudutnya) dan stockyard besi.',
    why: 'Bagian yang tidak terjangkau harus dilayani crane tambahan atau dilangsir manual.', ref: 'Rencana pengangkatan (lifting plan)' },
  tabrak: { w: 12, title: 'Tiang TC aman dari jib TC lain', req: `Jarak antar tiang tower crane minimal panjang jib + ${MAST_CLEAR} m.`, critical: true,
    why: 'Jib dua tower crane boleh bersilangan bila tingginya dibedakan, tetapi jib tidak boleh mencapai tiang crane lain. Tabrakan jib dengan tiang bisa merobohkan kedua crane.', ref: 'Permenaker 8/2020 (K3 pesawat angkat): pengaturan beberapa crane di satu area; jarak bebas 5 m contoh untuk pembelajaran' },
  sutm: { w: 12, title: 'Jarak aman jalur SUTM', req: 'Ujung jib minimal 5 m dari kabel SUTM.', critical: true,
    why: 'Sling atau beban yang terayun angin ke dekat kabel tegangan menengah bisa memicu loncatan listrik yang fatal.', ref: 'Permenaker 8/2020 (K3 pesawat angkat); koordinasi PLN, jarak 5 m contoh untuk pembelajaran' },
  ayun: { w: 10, title: 'Beban tidak melintas di atas orang', req: 'Lingkaran jib tidak menaungi mess, kantor, atau bangunan tetangga.',
    why: 'Beban tidak boleh melintas di atas tempat orang berkumpul atau bangunan yang beroperasi.', ref: 'Permenaker 8/2020 (K3 pesawat angkat)' },
  angkut: { w: 14, title: 'Efisiensi angkut material', req: 'Jarak angkut harian (rit × jarak) tidak melebihi acuan level.',
    why: 'Gudang dan stockyard di antara gerbang dan gedung memperpendek setiap rit. Jarak dua kali acuan berarti nilai nol.', ref: 'Prinsip tata letak lapangan: minimalkan perpindahan material' },
};

/** Batas skor bila ada pelanggaran K3 berat (BBM dekat api, beban di tepi galian, jib dekat SUTM, jib menghantam tiang TC). */
export const CRITICAL_CAP = 70;

/** Peran yang dicatat untuk hasil penataan (Kepala Lapangan / Site Manager menyusun rencana site facility). */
export const SITE_ROLE = 'pelaksana';

/**
 * Nilai tata letak per kriteria. Mengembalikan { total, grade, passed, rows, capped, calc }.
 * rows: { key, title, w (bobot setelah dinormalkan), got, ok, value, req, why, ref }.
 */
export function siteScore(spec, site) {
  const c = siteCalc(spec, site);
  const keys = [...c.checks.map((x) => x.key), 'angkut'];
  const sumW = keys.reduce((s, k) => s + CRITERIA[k].w, 0);
  const rows = keys.map((k) => {
    const C = CRITERIA[k];
    const w = (C.w * 100) / sumW;
    let frac, value;
    if (k === 'angkut') {
      frac = Math.max(0, Math.min(1, 2 - c.haul / spec.haulRef));
      value = `${Math.round(c.haul).toLocaleString('id-ID')} m·rit per hari (acuan ${spec.haulRef.toLocaleString('id-ID')})`;
    } else if (k === 'lengkap') {
      frac = (spec.facilities.length - c.missing.length) / spec.facilities.length;
      value = c.missing.length ? `Belum ditempatkan: ${c.missing.map((id) => FAC[id].short).join(', ')}` : `${spec.facilities.length} fasilitas terpasang`;
    } else {
      frac = c.fails[k] ? 0 : 1;
      const chk = c.checks.find((x) => x.key === k);
      value = c.fails[k] ? chk.text : 'Memenuhi';
    }
    const req = k === 'toilet' ? `Toilet paling jauh ${spec.toiletGap || TOILET_GAP} m dari bangunan.`
      : k === 'jangkau' && c.tc && c.tc.multi ? 'Jib kedua tower crane bersama-sama menjangkau seluruh area bangunan dan stockyard besi.' : C.req;
    return { key: k, title: C.title, w: Math.round(w * 10) / 10, got: Math.round(w * frac * 10) / 10, ok: frac >= 0.999, value, req, why: C.why, ref: C.ref, critical: !!C.critical };
  });
  let total = Math.round(rows.reduce((s, r) => s + r.got, 0));
  // fasilitas yang belum lengkap tidak boleh lulus, dan pelanggaran K3 berat membatasi skor
  const capped = rows.some((r) => r.critical && !r.ok);
  if (capped) total = Math.min(total, CRITICAL_CAP);
  if (c.missing.length) total = Math.min(total, 60);
  const grade = total >= 85 ? 'A' : total >= 70 ? 'B' : total >= 55 ? 'C' : 'D';
  return { total, grade, passed: total >= 80, rows, capped, calc: c };
}
