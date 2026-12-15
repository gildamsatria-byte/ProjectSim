// Rencana Angkat (lifting plan) untuk jalur Erection Girder. Modul murni tanpa DOM: dipakai mesin, server (replay),
// dan antarmuka (kalkulator). Semua angka disederhanakan untuk pembelajaran, bukan data pabrikan.
// Berat dalam ton (t), jarak dalam meter, tekanan dalam kPa, angin dalam km/jam, biaya dalam juta rupiah (Rp jt).

/**
 * Katalog alat angkat. chart = tabel kapasitas [radius m, kapasitas t] konfigurasi boom utama (load chart disederhanakan).
 * kind: mobile (outrigger), crawler (track), launcher (launcher truss di atas pier), gantry (launching gantry).
 * crit = batas utilisasi angkatan normal (crane 75%, alat khusus yang dirancang untuk girder tertentu 90%).
 * vTab = batas angin tabel kapasitas (m/s). rate = girder terpasang per malam kerja. setup = minggu perakitan di lokasi.
 */
export const EQUIP = {
  mc60: { name: 'Mobile crane 60 t', kind: 'mobile', weight: 36, hook: 0.8, rent: 45, mob: 15, crit: 0.75, vTab: 9.8, rate: 3, setup: 0,
    chart: [[4, 60], [6, 42], [8, 31], [10, 24], [12, 19], [14, 15], [16, 12.5], [18, 10.5], [20, 9]] },
  mc120: { name: 'Mobile crane 120 t', kind: 'mobile', weight: 60, hook: 1.5, rent: 95, mob: 35, crit: 0.75, vTab: 9.8, rate: 2.5, setup: 0,
    chart: [[5, 120], [8, 74], [10, 58], [12, 47], [14, 39], [16, 33], [18, 28], [20, 24], [24, 18]] },
  cc250: { name: 'Crawler crane 250 t', kind: 'crawler', weight: 230, track: 21.6, hook: 3, rent: 260, mob: 300, crit: 0.75, vTab: 9.8, rate: 2, setup: 1,
    chart: [[6, 250], [8, 190], [10, 150], [12, 122], [14, 102], [16, 87], [18, 76], [20, 67], [24, 53], [28, 43]] },
  cc400: { name: 'Crawler crane 400 t', kind: 'crawler', weight: 380, track: 30, hook: 5, rent: 480, mob: 550, crit: 0.75, vTab: 9.8, rate: 2, setup: 1,
    chart: [[8, 400], [10, 325], [12, 270], [14, 228], [16, 196], [18, 171], [20, 151], [24, 121], [28, 99], [32, 83]] },
  lt200: { name: 'Launcher truss 200 t', kind: 'launcher', hook: 4, rent: 700, mob: 900, crit: 0.9, vTab: 13, rate: 1, setup: 2, cap: 200 },
  lg1000: { name: 'Launching gantry 1.000 t (sewa bekas)', kind: 'gantry', hook: 15, rent: 1400, mob: 4000, crit: 0.9, vTab: 15, rate: 1, setup: 2, cap: 1000 },
  lg1100: { name: 'Launching gantry 1.100 t', kind: 'gantry', hook: 15, rent: 1700, mob: 5000, crit: 0.9, vTab: 15, rate: 1, setup: 2, cap: 1100 },
};

export const METHODS = {
  single: { label: 'Crane tunggal', n: 1, rateF: 1 },
  tandem: { label: 'Tandem 2 crane', n: 2, rateF: 0.75 },
  launcher: { label: 'Launcher truss', n: 1, rateF: 1 },
  gantry: { label: 'Launching gantry', n: 1, rateF: 1 },
};

export const RIGS = {
  sling: { label: 'Sling 4 kaki langsung ke girder', weight: 1, cost: 2 },
  spreader: { label: 'Spreader beam + sling vertikal', weight: 3.5, cost: 12 },
  frame: { label: 'Lifting frame bawaan alat', weight: 10, cost: 0 },
};

/** Alas crane: faktor luas bidang tekan dan biaya per crane per minggu. */
export const MATS = {
  tanpa: { label: 'Tanpa alas (float pad bawaan)', pad: 0.8, trackF: 1, cost: 0 },
  kayu: { label: 'Crane mat kayu', pad: 2.25, trackF: 1.8, cost: 6 },
  baja: { label: 'Pelat baja lebar', pad: 6, trackF: 3, cost: 18 },
};

export const CW = 1.6; // koefisien bentuk angin girder (pendekatan)
export const KMH = 3.6;
const G = 9.81; // t/m2 ke kPa

/** Kapasitas alat di radius r (interpolasi linear, nol di luar jangkauan tabel). */
export function capacityAt(eq, r) {
  if (eq.cap) return eq.cap;
  const c = eq.chart;
  if (r < c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (r <= c[i][0]) { const [r0, c0] = c[i - 1], [r1, c1] = c[i]; return c0 + ((c1 - c0) * (r - r0)) / (r1 - r0); }
  }
  return 0;
}

const isCrane = (eq) => eq.kind === 'mobile' || eq.kind === 'crawler';

/** Rencana angkat dibersihkan agar selalu sah untuk level ini (dipakai mesin dan server). */
export function cleanLift(spec, raw) {
  const def = spec.default;
  const p = raw && typeof raw === 'object' ? raw : {};
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const equip = pick(p.equip, spec.equip, def.equip);
  const eq = EQUIP[equip];
  const methods = spec.methods.filter((m) => methodFits(m, eq));
  const method = pick(p.method, methods, methods.includes(def.method) ? def.method : methods[0]);
  const radius = Number.isInteger(p.radius) && spec.radii.some((x) => x.r === p.radius) ? p.radius : def.radius;
  return {
    method, equip, radius,
    mat: pick(p.mat, Object.keys(MATS), def.mat),
    rig: pick(p.rig, spec.rigs, def.rig),
    nights: pick(Number(p.nights), spec.window.opts, def.nights),
  };
}

/** Metode cocok dengan jenis alat: crane bisa tunggal atau tandem; launcher dan gantry hanya metodenya sendiri. */
export function methodFits(m, eq) {
  if (isCrane(eq)) return m === 'single' || m === 'tandem';
  return m === eq.kind;
}

/**
 * Hitungan lengkap rencana angkat: beban, kapasitas, utilisasi, tekanan tanah, batas angin, durasi, dan biaya.
 * spec = data lifting level (girder, radius, tanah, jendela kerja). lift = hasil cleanLift.
 */
export function liftCalc(spec, lift) {
  const eq = EQUIP[lift.equip];
  const m = METHODS[lift.method];
  const rig = RIGS[lift.rig];
  const gd = spec.girder;
  const n = m.n;
  const crane = isCrane(eq);
  const rad = crane ? lift.radius : null;
  const site = crane ? spec.radii.find((x) => x.r === lift.radius) : null;
  // beban: girder + rigging + hook block (tiap crane membawa hook block sendiri)
  const gross = gd.weight + rig.weight + eq.hook * n;
  // tandem: setengah beban + 10 persen untuk perpindahan beban saat gerak tidak sinkron
  const perCrane = n === 2 ? ((gd.weight + rig.weight) / 2) * 1.1 + eq.hook : gross;
  const cap = crane ? capacityAt(eq, rad) : eq.cap;
  const util = cap > 0 ? perCrane / cap : 9;
  const critical = util > eq.crit && util <= 1;
  const reject = util > 1;
  const oversized = util < 0.4;
  // tekanan tanah di bawah outrigger terberat atau separuh track (beban eksentris saat swing)
  let pressure = 0, allow = null, groundOk = true;
  if (crane) {
    const mat = MATS[lift.mat];
    const tf = eq.kind === 'mobile' ? (0.5 * (eq.weight + perCrane)) / mat.pad : (eq.weight + perCrane) / ((eq.track / 2) * mat.trackF);
    pressure = Math.round(tf * G);
    allow = site.soil;
    groundOk = pressure <= allow;
  }
  // angin: luas bidang angin girder dibanding beban; di atas 1,2 m2 per ton batas angin diturunkan
  const area = gd.length * gd.height * CW;
  const ratio = area / gross;
  let v = eq.vTab * Math.min(1, Math.sqrt(1.2 / ratio));
  if (critical) v *= 0.8;
  const wind = Math.round(v * KMH);
  // sling langsung pada girder panjang membuat sudut sling landai dan gaya tekan lateral pada girder
  const rigOk = !(lift.rig === 'sling' && gd.length > 25);
  // produktivitas: girder per minggu dari jumlah malam kerja dan metode
  const perWeek = eq.rate * m.rateF * (critical ? 0.85 : 1) * lift.nights;
  const weeks = eq.setup + Math.max(1, Math.ceil(gd.count / perWeek));
  const matCost = crane ? MATS[lift.mat].cost * n : 0;
  const weekly = eq.rent * n + matCost + spec.window.fee * lift.nights + rig.cost;
  const cost = eq.mob * n + weekly * weeks;
  return {
    eq, method: m, gross: r1(gross), perCrane: r1(perCrane), cap: r1(cap), util, critical, reject, oversized,
    radius: rad, site, pressure, allow, groundOk, area: Math.round(area), ratio: Math.round(ratio * 100) / 100, wind, rigOk,
    perWeek: Math.round(perWeek * 10) / 10, weeks, weekly, cost: Math.round(cost), n,
  };
}

const r1 = (v) => Math.round(v * 10) / 10;
export const pctU = (u) => `${Math.round(u * 100)}%`;

/** Pemeriksaan rencana angkat untuk nilai kesiapan. */
export function liftChecks(spec, c) {
  const out = [
    { ok: !c.reject && !c.critical, text: c.reject ? `Beban ${c.perCrane} t melebihi kapasitas ${c.cap} t (${pctU(c.util)}): LMI akan menolak angkatan`
      : c.critical ? `Utilisasi ${pctU(c.util)} di atas ${pctU(c.eq.crit)}: critical lift, batas angin dan kecepatan turun`
        : `Utilisasi crane ${pctU(c.util)} dari kapasitas (batas ${pctU(c.eq.crit)})` },
  ];
  if (c.allow !== null) out.push({ ok: c.groundOk, text: c.groundOk ? `Tekanan tanah ${c.pressure} kPa, di bawah daya dukung ${c.allow} kPa` : `Tekanan tanah ${c.pressure} kPa melebihi daya dukung ${c.allow} kPa` });
  out.push({ ok: c.wind >= spec.windRef, text: `Batas angin rencana ${c.wind} km/jam (angin malam biasa di lokasi sampai ${spec.windRef} km/jam)` });
  out.push({ ok: c.rigOk, text: c.rigOk ? 'Rigging sesuai panjang girder' : 'Sling langsung pada girder panjang: sudut sling terlalu landai, pakai spreader beam' });
  return out;
}

/** Ringkasan satu baris rencana angkat (dipakai di layar konfirmasi dan debriefing). */
export function liftLine(c) {
  return `${c.n === 2 ? '2 × ' : ''}${c.eq.name}${c.radius ? ` · radius ${c.radius} m` : ''} · utilisasi ${pctU(c.util)}`;
}
