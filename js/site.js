// Tata Letak Site Facility untuk jalur Penataan Site Facility. Modul murni tanpa DOM: dipakai mesin, server (replay),
// dan antarmuka (editor denah). Tapak berupa grid sel persegi (ukuran sel dalam meter). Jalan umum selalu di sisi
// bawah denah, gerbang dipilih dari beberapa posisi di pagar depan. Semua angka disederhanakan untuk pembelajaran.
// Jarak dalam meter, biaya dalam juta rupiah (Rp jt).

/**
 * Katalog fasilitas. w × h dalam sel (bisa diputar). cost = biaya pengadaan dan pemasangan (sebelum skala level).
 * dry = harus di tanah yang tidak tergenang. hot = sumber panas atau percikan (las, potong besi).
 * people = tempat orang berkumpul (harus jauh dari BBM dan tidak dilintasi beban tower crane).
 * heavy = beban berat di permukaan (tidak boleh di tepi galian basement). under = boleh di bawah jalur SUTM.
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
  tc: { name: 'Tower crane', short: 'TC', w: 1, h: 1, cost: 0, color: '#E8B51E', ico: 'TC' },
};

/** Arus material harian: [dari, ke, bobot rit]. 'gate' = gerbang, 'gedung' = tepi bangunan terdekat. */
const FLOWS = [
  ['gate', 'gudang', 2], ['gudang', 'gedung', 3],
  ['gate', 'besi', 2], ['besi', 'gedung', 4],
  ['gate', 'tps', 1], ['tps', 'gedung', 1],
];

/** Pemeriksaan tata letak: kunci, judul singkat, dan materi. Urutan ini juga urutan tampilan. */
export const CHECKS = {
  lengkap: 'Semua fasilitas terpasang',
  gerbang: 'Posisi gerbang aman',
  pos: 'Pos satpam di gerbang',
  kantor: 'Kantor dekat gerbang',
  banjir: 'Bebas genangan',
  api: 'Jarak aman BBM',
  toilet: 'Toilet dekat area kerja',
  pindah: 'Tidak menghalangi pekerjaan berikutnya',
  galian: 'Tepi galian bebas beban',
  jangkau: 'Jangkauan tower crane',
  sutm: 'Jarak aman jalur SUTM',
  ayun: 'Beban tidak melintas di atas orang',
};

export const FIRE_GAP = 15; // jarak minimum (m) tangki BBM dari kantor, mess, dan fabrikasi besi
export const OFFICE_GAP = 15; // jarak maksimum (m) kantor dari gerbang
export const TOILET_GAP = 30; // jarak maksimum (m) toilet dari bangunan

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
  if (id !== 'tc' && overlap(r, spec.building)) return `di atas tapak ${spec.building.name}`;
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
  const has = (k) => (k === 'galian' ? !!B.basement : k === 'jangkau' || k === 'ayun' ? !!spec.tc : k === 'sutm' ? !!spec.tc && !!(spec.zones.sutm || []).length : true);
  const fail = (k, text) => { fails[k] = true; notes[k] = text; };

  if (missing.length) fail('lengkap', `Belum ditempatkan: ${missing.map((id) => FAC[id].short).join(', ')}`);
  if (gate.bad) fail('gerbang', `Gerbang ${gate.note}: ${gate.bad}`);
  if (R.pos && gapM(spec, R.pos, lane) > 0) fail('pos', `Pos satpam ${Math.round(gapM(spec, R.pos, lane))} m dari gerbang: truk dan material keluar masuk tanpa diperiksa`);
  if (R.kantor && gapM(spec, R.kantor, lane) > OFFICE_GAP) fail('kantor', `Kantor ${Math.round(gapM(spec, R.kantor, lane))} m dari gerbang (maks ${OFFICE_GAP} m): tamu dan pemasok masuk ke area kerja`);
  const wet = Object.keys(R).filter((id) => FAC[id].dry && (spec.zones.banjir || []).some((z) => overlap(R[id], z)));
  if (wet.length) fail('banjir', `${wet.map((id) => FAC[id].short).join(', ')} di area genangan`);
  if (R.bbm) {
    const near = ['kantor', 'mess', 'besi'].filter((id) => R[id] && gapM(spec, R.bbm, R[id]) < FIRE_GAP);
    if (near.length) fail('api', `Tangki BBM ${Math.round(Math.min(...near.map((id) => gapM(spec, R.bbm, R[id]))))} m dari ${near.map((id) => FAC[id].short.toLowerCase()).join(' dan ')} (min ${FIRE_GAP} m)`);
  }
  if (R.toilet && gapM(spec, R.toilet, B) > TOILET_GAP) fail('toilet', `Toilet ${Math.round(gapM(spec, R.toilet, B))} m dari bangunan (maks ${TOILET_GAP} m): pekerja hilang waktu`);
  const moved = [];
  for (const z of spec.zones.pindah || []) for (const id of Object.keys(R)) if (overlap(R[id], z)) moved.push({ id, zone: z });
  if (moved.length) fail('pindah', `${[...new Set(moved.map((m) => FAC[m.id].short))].join(', ')} di ${moved[0].zone.name}`);
  if (B.basement) {
    const edge = Object.keys(R).filter((id) => FAC[id].heavy && gapM(spec, R[id], B) < spec.cell);
    if (edge.length) fail('galian', `${edge.map((id) => FAC[id].short).join(', ')} menempel tepi galian basement (beban tambahan pada dinding penahan)`);
  }

  // tower crane: jangkauan ke semua sudut bangunan dan stockyard besi, SUTM, dan beban di atas orang
  let tc = null;
  if (spec.tc) {
    tc = { radius: spec.tc.radius, center: null, cover: 0, besi: false, sutmGap: null, over: [] };
    if (R.tc) {
      const c = centerM(spec, R.tc);
      tc.center = c;
      const cs = spec.cell;
      const corners = [[B.x, B.y], [B.x + B.w, B.y], [B.x, B.y + B.h], [B.x + B.w, B.y + B.h]].map(([x, y]) => [x * cs, y * cs]);
      const reach = (p) => Math.hypot(p[0] - c[0], p[1] - c[1]) <= spec.tc.radius;
      tc.cover = corners.filter(reach).length / 4;
      tc.besi = !!R.besi && reach(centerM(spec, R.besi));
      tc.sutmGap = (spec.zones.sutm || []).length ? Math.round(Math.min(...spec.zones.sutm.map((z) => distToRect(spec, c, z))) - spec.tc.radius) : null;
      for (const id of Object.keys(R)) if (FAC[id].people && distToRect(spec, c, R[id]) < spec.tc.radius) tc.over.push(FAC[id].short);
      for (const z of spec.zones.tetangga || []) if (distToRect(spec, c, z) < spec.tc.radius) tc.over.push(z.name);
      if (tc.cover < 1 || !tc.besi) fail('jangkau', tc.cover < 1 ? `Jib ${spec.tc.radius} m hanya menjangkau ${Math.round(tc.cover * 4)} dari 4 sudut bangunan` : 'Stockyard besi di luar jangkauan jib: besi harus dilangsir manual');
      if (tc.sutmGap !== null && tc.sutmGap < spec.tc.sutmClear) fail('sutm', `Ujung jib ${tc.sutmGap < 0 ? 'melewati' : `hanya ${tc.sutmGap} m dari`} jalur SUTM (min ${spec.tc.sutmClear} m)`);
      if (tc.over.length) fail('ayun', `Jib melintas di atas ${tc.over.join(' dan ')}`);
    } else {
      fail('jangkau', 'Tower crane belum ditempatkan');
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
  const facCost = Object.keys(R).reduce((s, id) => s + Math.round(FAC[id].cost * spec.costK), 0) + (R.tc ? spec.tc.cost : 0);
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
