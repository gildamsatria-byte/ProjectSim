// Mesin simulasi Project Sim. Fungsi murni tanpa DOM supaya bisa diuji dengan node --test.
import { SCENARIO, ROLES, ACTIVITIES, MODES, MATERIALS, RISKS, DEFAULT_PLAN, CONSTRAINTS, CONSTRAINT_TYPES, LEAN, CLASHES, BIM_LEVELS, LIFT, SITE } from './data.js';
import { liftCalc, cleanLift, liftChecks } from './lift.js';
import { siteCalc, cleanSite, siteChecks } from './site.js';
import { EVENTS, eventById } from './events.js';

export const MAX_WEEKS = 40;
/** Batas pengaman lama permainan: proyek dihentikan bila molor jauh melewati batas waktu. */
export const maxWeeks = (state) => Math.max(MAX_WEEKS, Math.ceil(state.deadline * 1.5));
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const DONE = 0.9999;

/* ---------------- perencanaan ---------------- */

/** Jadwal rencana dari mode tiap aktivitas: durasi, biaya, mulai, selesai (minggu, metode jalur maju). */
export function buildSchedule(plan) {
  const out = [];
  const lc = LIFT ? liftCalc(LIFT, cleanLift(LIFT, plan.lift)) : null;
  const sc = SITE ? siteCalc(SITE, cleanSite(SITE, plan.site)) : null;
  for (const a of ACTIVITIES) {
    const m = MODES[plan.modes[a.id]] || MODES.normal;
    const lifting = lc && a.id === LIFT.act;
    // tata letak site: paket mobilisasi menanggung biaya fasilitas dan ongkos angkut, paket struktur melambat bila material jauh
    const haulF = sc && SITE.haulActs.includes(a.id) ? sc.durF : 1;
    const siteCost = sc && a.id === SITE.act ? sc.cost : 0;
    // paket erection: durasi dari produktivitas Rencana Angkat, biaya ditambah sewa alat, alas, rigging, dan izin
    const dur = Math.max(1, Math.round((lifting ? lc.weeks : a.dur) * m.durF * haulF));
    const cost = Math.round(a.cost * m.costF * (bimLevel(plan).directF || 1)) + (lifting ? lc.cost : 0) + siteCost;
    const start = Math.max(0, ...a.deps.map((d) => out.find((x) => x.id === d).end));
    out.push({ id: a.id, name: a.name, deps: a.deps, dur, cost, start, end: start + dur });
  }
  // jalur kritis: aktivitas tanpa float (hitung mundur)
  const finish = Math.max(...out.map((x) => x.end));
  const lateEnd = {};
  for (const x of [...out].reverse()) {
    const succ = out.filter((y) => y.deps.includes(x.id));
    lateEnd[x.id] = succ.length ? Math.min(...succ.map((y) => lateEnd[y.id] - y.dur)) : finish;
    x.float = lateEnd[x.id] - x.end;
    x.critical = x.float === 0;
  }
  return out;
}

export function planSummary(plan) {
  const sched = buildSchedule(plan);
  const direct = sched.reduce((s, x) => s + x.cost, 0);
  const buffer = MATERIALS.reduce((s, m) => s + m.levels[plan.buffers[m.id]].cost, 0);
  const contingency = Math.round((direct * plan.contingencyPct) / 100);
  const bim = Math.round((direct * bimLevel(plan).costPct) / 100);
  const total = direct + buffer + contingency + bim;
  const finish = Math.max(...sched.map((x) => x.end));
  const float = SCENARIO.deadline - finish;
  const checks = [
    { ok: float >= 1, text: float >= 1 ? `Jadwal selesai minggu ${finish}, cadangan waktu ${float} minggu` : float === 0 ? `Jadwal selesai tepat minggu ${finish}, tanpa cadangan waktu` : `Jadwal selesai minggu ${finish}, melewati batas ${SCENARIO.deadline} minggu` },
    { ok: total <= SCENARIO.contract, text: total <= SCENARIO.contract ? `Rencana biaya Rp${fmt(total)} jt, di bawah kontrak` : `Rencana biaya Rp${fmt(total)} jt, melebihi kontrak Rp${fmt(SCENARIO.contract)} jt` },
    { ok: plan.contingencyPct >= 3 && plan.contingencyPct <= 8, text: `Kontingensi ${plan.contingencyPct} persen (wajar 3 sampai 8 persen)` },
    { ok: plan.risks.length >= 3, text: `${plan.risks.length} risiko di risk register` },
  ];
  const lift = LIFT ? liftCalc(LIFT, cleanLift(LIFT, plan.lift)) : null;
  if (lift) checks.push(...liftChecks(LIFT, lift));
  const site = SITE ? siteCalc(SITE, cleanSite(SITE, plan.site)) : null;
  if (site) checks.push(...siteChecks(site));
  const readiness = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  return { sched, direct, buffer, contingency, bim, total, finish, float, checks, readiness, lift, site, valid: total <= SCENARIO.contract };
}

export function fmt(n) {
  return Math.round(n).toLocaleString('id-ID');
}

/** Rencana dengan modul yang tidak dimiliki peran diganti nilai bawaan (diatur NPC). */
export function effectivePlan(role, plan) {
  const r = ROLES[role];
  const p = JSON.parse(JSON.stringify(DEFAULT_PLAN));
  if (r.plans.includes('jadwal')) p.modes = { ...p.modes, ...plan.modes };
  if (r.plans.includes('material')) p.buffers = { ...p.buffers, ...plan.buffers };
  if (r.plans.includes('kontingensi')) p.contingencyPct = plan.contingencyPct;
  if (r.plans.includes('bim') && BIM_LEVELS[plan.bim]) p.bim = plan.bim;
  if (!BIM_LEVELS[p.bim]) p.bim = 'tanpa';
  if (LIFT) p.lift = cleanLift(LIFT, r.plans.includes('angkat') ? plan.lift : p.lift); else delete p.lift;
  if (SITE) p.site = cleanSite(SITE, r.plans.includes('tata') ? plan.site : p.site); else delete p.site;
  p.risks = (plan.risks || []).slice(0, 4);
  return p;
}

export const bimLevel = (plan) => BIM_LEVELS[(plan && plan.bim) || 'tanpa'] || BIM_LEVELS.tanpa;
export const hasBim = (state) => !!state.plan.bim && state.plan.bim !== 'tanpa';

/* ---------------- permainan ---------------- */

export function newGame(role, rawPlan) {
  const plan = effectivePlan(role, rawPlan);
  const sum = planSummary(plan);
  const state = {
    v: 2, scn: SCENARIO.key, role, plan,
    week: 0, finished: false, finishWeek: null,
    contract: SCENARIO.contract, deadline: SCENARIO.deadline,
    bac: sum.direct, bufferCost: sum.buffer, bimCost: sum.bim, contingency: sum.contingency, planFinish: sum.finish, readiness: sum.readiness,
    acts: sum.sched.map((x) => ({ ...x, progress: 0, started: false, doneWeek: null })),
    ac: 0, eventCost: 0, quality: 85, owner: 70, morale: 70, incidents: 0, stockout: 0, fatigue: 0, peakFatigue: 0,
    overtime: false, otWeeks: 0,
    mods: [], flags: {}, chain: [], done: [], log: [],
    history: [{ week: 0, pv: 0, ev: 0, ac: 0 }],
    currentEvent: null,
    constraints: [
      ...Object.entries(CONSTRAINTS).flatMap(([act, list]) => list.map((c, i) => ({ id: `${act}-${i}`, act, ...c, cleared: false, how: null, week: null }))),
      ...CLASHES.map((c, i) => ({ id: `K${i + 1}`, act: c.act, type: 'clash', name: c.name, pos: c.pos, hidden: plan.bim === 'tanpa', cleared: false, how: null, week: null })),
    ],
    mrUsed: 0, commit: null, ppcHist: [],
    // rekaman semua tindakan pemain: cukup untuk memutar ulang permainan di server (validasi skor dan lanjut di perangkat lain)
    actions: [],
  };
  if (LIFT) {
    // rencana angkat yang berlaku di lapangan (bisa berubah karena kejadian); state.plan tetap rencana awal untuk putar ulang
    state.liftPlan = { ...plan.lift };
    state.lift = liftSnap(plan.lift);
    // kualitas rencana awal ikut dinilai, walaupun kesalahannya diperbaiki di tengah jalan
    const L0 = state.lift;
    state.liftLog = { planReject: L0.reject ? 1 : 0, planCritical: L0.critical ? 1 : 0, planGround: L0.groundOk ? 0 : 1, planRig: L0.rigOk ? 0 : 1, lmi: 0, windViolation: 0, groundFail: 0, slingFail: 0, collapse: 0, swap: 0 };
    // malam kerja di atas acuan menambah gangguan lalu lintas dan keluhan pengguna jalan
    state.owner = clamp(state.owner - 4 * Math.max(0, plan.lift.nights - LIFT.window.base));
    // LMI (load moment indicator) menolak beban di atas kapasitas: erection tidak bisa jalan sampai alat diganti
    if (state.lift.reject) state.mods.push({ acts: [LIFT.act], factor: 0, weeks: 999, src: 'lmi' });
  }
  if (SITE) {
    // tata letak yang berlaku di lapangan: masalah yang sudah dibereskan lewat kejadian dicatat di siteFixed
    const c = siteCalc(SITE, plan.site);
    state.site = siteSnap(c);
    state.siteLog = { plan: Object.keys(c.fails).length, fixed: 0, flood: 0, fire: 0, theft: 0, moved: 0, collapse: 0, ignored: 0 };
    // gerbang di lokasi yang salah langsung membuat warga dan pengguna jalan mengeluh
    if (c.fails.gerbang) state.owner = clamp(state.owner - 6);
  }
  state.currentEvent = pickEvent(state);
  return state;
}

/** Hasil hitungan Tata Letak yang disimpan di keadaan permainan (angka saja, aman untuk diputar ulang). */
function siteSnap(c) {
  return {
    fails: { ...c.fails }, haul: c.haul, durF: c.durF, cost: c.cost, gate: c.gate.x,
    tc: c.tc ? { radius: c.tc.radius, cover: c.tc.cover, besi: c.tc.besi, sutmGap: c.tc.sutmGap, over: [...c.tc.over] } : null,
  };
}

/** Hasil hitungan Rencana Angkat yang disimpan di keadaan permainan (angka saja, aman untuk diputar ulang). */
function liftSnap(lift) {
  const c = liftCalc(LIFT, lift);
  return {
    equip: lift.equip, method: lift.method, radius: c.radius, nights: lift.nights, name: c.eq.name, n: c.n,
    gross: c.gross, perCrane: c.perCrane, cap: c.cap, util: c.util, critical: c.critical, reject: c.reject,
    pressure: c.pressure, allow: c.allow, groundOk: c.groundOk, wind: c.wind, rigOk: c.rigOk, area: c.area, ratio: c.ratio,
  };
}
export const liftOf = (state) => state.lift || null;

export function pvAt(state, w) {
  return state.acts.reduce((s, a) => s + a.cost * clamp((w - a.start) / a.dur, 0, 1), 0);
}
export const evNow = (state) => state.acts.reduce((s, a) => s + a.cost * a.progress, 0);

export function indicators(state) {
  const pv = pvAt(state, state.week);
  const ev = evNow(state);
  const ac = state.ac;
  const spi = pv > 0 ? ev / pv : 1;
  const cpi = ac > 0 ? ev / ac : 1;
  const eac = cpi > 0 ? state.bac / cpi : state.bac;
  return { pv, ev, ac, spi, cpi, eac, progress: ev / state.bac };
}

function modFactor(state, actId) {
  return state.mods.reduce((f, m) => (m.acts === 'all' || m.acts.includes(actId) ? f * m.factor : f), 1);
}

/** Menjalankan satu minggu. Kejadian minggu ini harus sudah diputuskan. */
export function advanceWeek(state) {
  if (state.finished) return state;
  if (state.currentEvent) throw new Error('Putuskan kejadian minggu ini dulu.');
  if (state.actions) state.actions.push(['w', state.overtime ? 1 : 0, Array.isArray(state.commit) ? [...state.commit] : null]);
  const w = state.week + 1;
  const ot = !!state.overtime;
  const moraleF = 1 + (state.morale - 70) / 200;
  const doneBefore = new Set(state.acts.filter((a) => a.progress >= DONE).map((a) => a.id));
  const lean = Array.isArray(state.constraints);
  const workNow = lean ? workable(state).map((a) => a.id) : [];
  const commit = new Set(lean ? (state.commit || workNow).filter((id) => workNow.includes(id)) : []);
  const before = Object.fromEntries(state.acts.map((a) => [a.id, a.progress]));
  const blocked = new Set();
  const used = {}; // bagian minggu yang terpakai tiap aktivitas, agar penerus bisa mulai di sisa minggu yang sama
  for (const a of state.acts) {
    if (a.progress >= DONE) continue;
    let offset = 0;
    if (!a.deps.every((d) => doneBefore.has(d))) {
      if (!a.deps.every((d) => doneBefore.has(d) || used[d] !== undefined && state.acts.find((x) => x.id === d).progress >= DONE)) continue;
      offset = Math.max(...a.deps.map((d) => used[d] || 0));
      if (offset >= 0.999) continue;
    }
    a.started = true;
    let leanF = 1;
    if (lean) {
      if (openConstraints(state, a.id).length) { leanF *= LEAN.blockedF; blocked.add(a.id); }
      if (workNow.includes(a.id) && !commit.has(a.id)) leanF *= LEAN.unplannedF;
    }
    const rate = (modFactor(state, a.id) * moraleF * leanF * (ot ? 1.25 : 1)) / a.dur;
    const delta = Math.min(1 - a.progress, Math.max(0, rate * (1 - offset)));
    used[a.id] = rate > 0 ? offset + delta / rate : 1;
    a.progress += delta;
    state.ac += delta * a.cost * (ot ? 1.15 : 1);
    if (a.progress >= DONE) { a.progress = 1; a.doneWeek = w; }
  }
  if (lean) {
    // PPC: komitmen mingguan yang benar-benar tuntas
    const rec = { week: w, committed: commit.size, done: 0, fails: [] };
    for (const id of commit) {
      const a = state.acts.find((x) => x.id === id);
      const target = Math.min(1 - before[id], (ot ? 1.25 : 1) / a.dur);
      const got = a.progress - before[id];
      if (got >= target * LEAN.doneRatio - 1e-9) { rec.done += 1; continue; }
      const oc = openConstraints(state, id)[0];
      const mod = state.mods.find((m) => m.factor < 1 && (m.acts === 'all' || m.acts.includes(id)));
      const reason = oc ? CONSTRAINT_TYPES[oc.type] : mod ? 'Gangguan lapangan' : 'Produktivitas tim';
      const detail = oc ? oc.name : mod ? (eventById(mod.src) || {}).title || 'kejadian lapangan' : 'moral atau kelelahan tim';
      rec.fails.push({ act: id, reason, detail });
    }
    if (rec.committed) state.ppcHist.push(rec);
    // hambatan yang tidak dibereskan lebih awal akhirnya dikejar mendadak, satu per minggu
    for (const id of blocked) {
      const c = openConstraints(state, id)[0];
      if (c) {
        const k = c.type === 'clash' ? Math.round(state.contract * 0.004) : LEAN.reactiveCost;
        c.cleared = true; c.how = c.hidden ? 'rework' : 'mendadak'; c.week = w; c.found = true; state.ac += k; state.eventCost += k;
      }
    }
    state.mrUsed = 0;
    state.commit = null;
  }
  if (ot) { state.fatigue += 1; state.otWeeks += 1; } else state.fatigue = Math.max(0, state.fatigue - 1);
  state.peakFatigue = Math.max(state.peakFatigue, state.fatigue);
  state.mods = state.mods.map((m) => ({ ...m, weeks: m.weeks - 1 })).filter((m) => m.weeks > 0);
  state.week = w;
  state.history.push({ week: w, pv: pvAt(state, w), ev: evNow(state), ac: state.ac });
  if (state.acts.every((a) => a.progress >= DONE) || w >= maxWeeks(state)) {
    state.finished = true;
    state.finishWeek = w;
    state.overtime = false;
    return state;
  }
  state.currentEvent = pickEvent(state);
  return state;
}

/* ---------------- lean: Last Planner System ---------------- */

export const openConstraints = (state, actId) => (state.constraints || []).filter((c) => c.act === actId && !c.cleared);

/** Paket yang bisa dikerjakan minggu depan: belum selesai dan semua pendahulunya tuntas. */
export function workable(state) {
  const done = new Set(state.acts.filter((a) => a.progress >= DONE).map((a) => a.id));
  return state.acts.filter((a) => a.progress < DONE && a.deps.every((d) => done.has(d)));
}

/** Perkiraan minggu mulai tiap paket berdasarkan sisa pekerjaan saat ini (dipakai look-ahead). */
export function projectedStarts(state) {
  const fin = {}, st = {};
  for (const a of state.acts) {
    const s0 = a.progress > 0 ? state.week : Math.max(state.week, ...a.deps.map((d) => fin[d]));
    st[a.id] = a.progress >= DONE ? a.start : s0;
    fin[a.id] = a.progress >= DONE ? state.week : s0 + (1 - a.progress) * a.dur;
  }
  return st;
}

/** Look-ahead: paket yang diperkirakan mulai dalam N minggu ke depan beserta hambatannya. */
export function lookahead(state) {
  const st = projectedStarts(state);
  return state.acts
    .filter((a) => a.progress < DONE && st[a.id] < state.week + lookWeeks(state))
    .map((a) => ({ act: a, start: Math.floor(st[a.id]) + 1, constraints: (state.constraints || []).filter((c) => c.act === a.id && (!c.hidden || c.found)) }));
}

export const lookWeeks = (state) => LEAN.lookahead + (bimLevel(state.plan).lookahead || 0);
export const mrCapacity = (state) => LEAN.capacity + (bimLevel(state.plan).capacity || 0);

/** Daftar clash desain yang terlihat: semua bila memakai BIM, atau yang sudah ketahuan di lapangan. */
export function clashList(state) {
  return (state.constraints || []).filter((c) => c.type === 'clash' && (!c.hidden || c.found));
}

export function makeReady(state, cid) {
  const c = (state.constraints || []).find((x) => x.id === cid);
  if (!c || c.cleared || (c.hidden && !c.found)) throw new Error('Hambatan tidak ditemukan.');
  if (state.mrUsed >= mrCapacity(state)) throw new Error('Kapasitas make-ready minggu ini habis.');
  if (!lookahead(state).some((l) => l.act.id === c.act)) throw new Error('Hambatan belum masuk look-ahead.');
  c.cleared = true; c.how = c.type === 'clash' ? 'model BIM' : 'terencana'; c.week = state.week; state.mrUsed += 1;
  if (state.actions) state.actions.push(['m', cid]);
  return state;
}

export function ppc(state) {
  const h = state.ppcHist || [];
  const c = h.reduce((s, r) => s + r.committed, 0);
  return c ? h.reduce((s, r) => s + r.done, 0) / c : null;
}

export function pickEvent(state) {
  const next = state.week + 1;
  const ci = state.chain.findIndex((c) => c.due <= next && !state.done.includes(c.id));
  if (ci >= 0) {
    const id = state.chain[ci].id;
    state.chain.splice(ci, 1);
    return id;
  }
  for (const e of EVENTS) {
    if (e.chainOnly || state.done.includes(e.id)) continue;
    if (e.week && (next < e.week[0] || next > e.week[1])) continue;
    if (e.when && !e.when(state)) continue;
    return e.id;
  }
  return null;
}

/* ---------------- keputusan ---------------- */

export function optionStatus(state, opt) {
  const r = opt.requires;
  if (!r) return { ok: true };
  if (r.risk && !state.plan.risks.includes(r.risk) && !(r.orBim && hasBim(state))) {
    const risk = RISKS.find((x) => x.id === r.risk);
    return { ok: false, reason: `Terkunci: butuh risiko "${risk.name}" di risk register${r.orBim ? ' atau pemakaian BIM' : ''}` };
  }
  if (r.role && state.role !== r.role) return { ok: false, reason: `Terkunci: wewenang ${ROLES[r.role].name}` };
  if (r.notRole && state.role === r.notRole) return { ok: false, reason: 'Tidak berlaku untuk peran Anda' };
  if (r.test && !r.test(state)) return { ok: false, reason: `Terkunci: ${r.reason}` };
  return { ok: true };
}

/** Ukuran "seberapa merugikan" sebuah dampak, dipakai untuk mencari momen kunci saat debriefing. */
export function harm(eff, scale = SCENARIO.costScale || 1) {
  const slow = (eff.mods || []).reduce((s, m) => s + (1 - m.factor) * m.weeks * (m.acts === 'all' ? 1.5 : 1), 0);
  return (eff.cost || 0) / 10 / scale - Math.min(0, eff.quality || 0) - Math.min(0, eff.owner || 0) * 0.8
    - Math.min(0, eff.morale || 0) * 0.5 + (eff.incidents || 0) * 25 + (eff.stockout || 0) * 6
    + slow * 18 + (eff.chain ? 15 : 0) + Math.max(0, eff.fatigue || 0) * 6 - (eff.contract || 0) / 12 / scale;
}

export function decide(state, optIndex) {
  const ev = eventById(state.currentEvent);
  if (!ev) throw new Error('Tidak ada kejadian.');
  const opt = ev.options[optIndex];
  if (!opt || !optionStatus(state, opt).ok) throw new Error('Opsi tidak tersedia.');
  if (state.actions) state.actions.push(['d', optIndex]);
  const eff = opt.effect(state) || {};
  // alternatif terbaik yang tersedia saat itu, untuk debriefing
  let best = null;
  ev.options.forEach((o, i) => {
    if (i === optIndex || !optionStatus(state, o).ok) return;
    const h = harm(o.effect(state) || {});
    if (!best || h < best.h) best = { label: o.label, h };
  });
  const lockedHelp = ev.options.filter((o) => !optionStatus(state, o).ok && o.requires && (o.requires.risk || o.requires.test)).map((o) => o.label);

  state.ac += eff.cost || 0;
  state.eventCost += eff.cost || 0;
  state.quality = clamp(state.quality + (eff.quality || 0));
  state.owner = clamp(state.owner + (eff.owner || 0));
  state.morale = clamp(state.morale + (eff.morale || 0));
  state.incidents += eff.incidents || 0;
  state.stockout += eff.stockout || 0;
  state.fatigue = Math.max(0, state.fatigue + (eff.fatigue || 0));
  state.contract += eff.contract || 0;
  state.deadline += eff.deadline || 0;
  for (const m of eff.mods || []) state.mods.push({ ...m, src: ev.id });
  if (LIFT && state.lift) {
    if (eff.lift) { state.liftPlan = cleanLift(LIFT, { ...state.liftPlan, ...eff.lift }); state.lift = liftSnap(state.liftPlan); }
    if (eff.unblock) state.mods = state.mods.filter((m) => m.src !== 'lmi');
    for (const [k, v] of Object.entries(eff.liftLog || {})) state.liftLog[k] = (state.liftLog[k] || 0) + v;
  }
  if (SITE && state.site) {
    // masalah tata letak yang dibereskan di lapangan (fasilitas dipindah, gerbang dipindah, pembatas putar jib)
    for (const k of eff.siteFix || []) if (state.site.fails[k]) { delete state.site.fails[k]; state.siteLog.fixed += 1; }
    for (const [k, v] of Object.entries(eff.siteLog || {})) state.siteLog[k] = (state.siteLog[k] || 0) + v;
  }
  Object.assign(state.flags, eff.flags || {});
  if (eff.chain) state.chain.push({ id: eff.chain.id, due: state.week + 1 + eff.chain.in });
  state.done.push(ev.id);
  const h = harm(eff);
  state.log.push({
    week: state.week + 1, eventId: ev.id, title: ev.title, from: ev.from, choice: opt.label,
    feedback: opt.feedback, materi: opt.materi, harm: h, best: best && best.h < h - 2 ? best.label : null,
    locked: lockedHelp, impact: impactText(eff),
  });
  state.currentEvent = null;
  return state;
}

export function impactText(eff) {
  const p = [];
  if (eff.cost) p.push(`biaya +Rp${fmt(eff.cost)} jt`);
  if (eff.contract) p.push(`nilai kontrak +Rp${fmt(eff.contract)} jt`);
  if (eff.deadline) p.push(`batas waktu +${eff.deadline} minggu`);
  if (eff.quality) p.push(`mutu ${eff.quality > 0 ? '+' : ''}${eff.quality}`);
  if (eff.owner) p.push(`kepuasan owner ${eff.owner > 0 ? '+' : ''}${eff.owner}`);
  if (eff.morale) p.push(`moral tim ${eff.morale > 0 ? '+' : ''}${eff.morale}`);
  if (eff.incidents) p.push(`${eff.incidents} insiden K3`);
  if (eff.stockout) p.push(`kehabisan material ${eff.stockout} minggu`);
  if (eff.fatigue > 0) p.push(`kelelahan +${eff.fatigue}`);
  for (const m of eff.mods || []) p.push(`produktivitas ${m.acts === 'all' ? 'semua pekerjaan' : m.acts.join(', ')} ${Math.round(m.factor * 100)}% selama ${m.weeks} minggu`);
  if (eff.lift) p.push('rencana angkat diubah');
  if (eff.siteFix && eff.siteFix.length) p.push('tata letak site diperbaiki');
  if (eff.chain) p.push('memicu kejadian lanjutan');
  return p.length ? p.join(', ') : 'tanpa dampak tambahan';
}

/* ---------------- skor ---------------- */

export function score(state) {
  const finish = state.finishWeek || state.week;
  const delay = Math.max(0, finish - state.deadline);
  const penalty = Math.min(delay * SCENARIO.penaltyPerWeek, state.contract * 0.05);
  const totalCost = state.ac + state.bufferCost + (state.bimCost || 0) + penalty;
  const margin = state.contract - totalCost;
  const marginPct = (margin / state.contract) * 100;
  const ind = indicators(state);
  const parts = {
    waktu: delay > 0 ? clamp(85 - delay * 20) : clamp(85 + (state.deadline - finish) * 5),
    biaya: clamp(50 + marginPct * 8),
    mutu: clamp(state.quality),
    k3: clamp(100 - state.incidents * 40 - Math.max(0, state.peakFatigue - 2) * 5),
    logistik: clamp(100 - state.stockout * 15 - MATERIALS.filter((m) => state.plan.buffers[m.id] === 'tinggi').length * 5),
    stakeholder: clamp((state.owner + state.morale) / 2),
  };
  let w = ROLES[state.role].weights;
  const p = ppc(state);
  if (p !== null) {
    parts.lean = clamp(p * 100);
    w = Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Math.round(v * 0.9 * 10) / 10]));
    w.lean = 10;
  }
  const collapse = !!(state.liftLog && state.liftLog.collapse);
  if (state.lift) {
    const lg = state.liftLog;
    parts.angkat = collapse ? 0 : clamp(100 - lg.planReject * 45 - lg.planCritical * 20 - lg.planGround * 25 - lg.planRig * 10 - lg.windViolation * 25 - lg.groundFail * 10 - lg.slingFail * 5);
    w = Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Math.round(v * 0.85 * 10) / 10]));
    w.angkat = 15;
    if (collapse) parts.k3 = 0;
  }
  const siteDown = !!(state.siteLog && state.siteLog.collapse);
  if (state.site) {
    const lg = state.siteLog;
    // tata letak awal dinilai per masalah; kejadian yang dibiarkan menambah potongan, perbaikan di lapangan mengurangi separuhnya
    parts.tata = siteDown ? 0 : clamp(100 - lg.plan * 12 + lg.fixed * 4 - lg.flood * 10 - lg.fire * 25 - lg.theft * 8 - lg.ignored * 10);
    w = Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Math.round(v * 0.85 * 10) / 10]));
    w.tata = 15;
    if (siteDown) parts.k3 = 0;
  }
  let total = Math.round(Object.keys(w).reduce((s, k) => s + parts[k] * w[k], 0) / 100);
  // girder jatuh: pekerjaan dihentikan dan level dinyatakan gagal apa pun hasil lainnya
  if (collapse) total = Math.min(total, 60);
  // kecelakaan berat akibat tata letak (kebakaran BBM, longsor tepi galian, jib menyentuh SUTM): level gagal
  if (siteDown) total = Math.min(total, 60);
  const grade = total >= 85 ? 'A' : total >= 70 ? 'B' : total >= 55 ? 'C' : 'D';
  const gradeText = collapse ? 'Girder jatuh, pekerjaan dihentikan' : siteDown ? 'Kecelakaan berat akibat tata letak site, pekerjaan dihentikan' : { A: 'Proyek teladan', B: 'Proyek sehat', C: 'Selesai dengan catatan', D: 'Proyek bermasalah' }[grade];
  const key = state.log.length ? state.log.reduce((a, b) => (b.harm > a.harm ? b : a)) : null;
  const unfinished = state.acts.some((a) => a.progress < DONE);
  return { ppc: p, finish, delay, penalty, totalCost, margin, marginPct, cpi: ind.cpi, parts, weights: w, total, grade, gradeText, key, unfinished, collapse: collapse || siteDown };
}

export const COMPONENT_MATERI = { waktu: 'jadwal', biaya: 'evm', mutu: 'mutu', k3: 'k3', logistik: 'material', stakeholder: 'kontrak', lean: 'jadwal', angkat: 'angkat', tata: 'tata' };
export const COMPONENT_LABEL = { waktu: 'Waktu', biaya: 'Biaya', mutu: 'Mutu', k3: 'K3', logistik: 'Logistik', stakeholder: 'Stakeholder', lean: 'Keandalan rencana (PPC)', angkat: 'Keselamatan angkat', tata: 'Tata letak site' };
