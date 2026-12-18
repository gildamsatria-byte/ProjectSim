// Memutar ulang permainan dari rekaman tindakan. Dipakai di browser (lanjut dari perangkat lain) dan di server
// (memvalidasi skor sebelum dicatat). Mesin simulasi deterministik, jadi rekaman yang sama selalu menghasilkan
// keadaan dan skor yang sama, dan skor tidak bisa dipalsukan dengan mengedit data di browser.
import { useScenario } from './scenario.js';
import { newGame, advanceWeek, decide, makeReady, planSummary, maxWeeks } from './engine.js';
import { SCENARIOS, ROLES, MODES, BIM_LEVELS, MAX_RISKS } from './data.js';
import { cleanLift } from './lift.js';
import { cleanSite } from './site.js';

export const MAX_ACTIONS = 3000;

/** Rencana dari luar (browser atau berkas simpan) dibersihkan ke bentuk yang dikenal skenario. */
export function cleanPlan(scn, plan) {
  const sc = SCENARIOS[scn];
  const p = plan && typeof plan === 'object' ? plan : {};
  const def = sc.defaultPlan;
  const modes = {}, buffers = {};
  for (const k of Object.keys(def.modes)) modes[k] = p.modes && Object.prototype.hasOwnProperty.call(MODES, p.modes[k]) ? p.modes[k] : def.modes[k];
  for (const m of sc.materials) buffers[m.id] = p.buffers && ['rendah', 'sedang', 'tinggi'].includes(p.buffers[m.id]) ? p.buffers[m.id] : def.buffers[m.id];
  const ids = new Set(sc.risks.map((r) => r.id));
  const risks = [...new Set(Array.isArray(p.risks) ? p.risks.filter((r) => typeof r === 'string' && ids.has(r)) : [])].slice(0, MAX_RISKS);
  const c = Number(p.contingencyPct);
  const contingencyPct = Number.isInteger(c) && c >= 0 && c <= 10 ? c : def.contingencyPct;
  const bim = typeof p.bim === 'string' && Object.prototype.hasOwnProperty.call(BIM_LEVELS, p.bim) ? p.bim : 'tanpa';
  const out = { modes, buffers, risks, contingencyPct, bim };
  if (sc.lift) out.lift = cleanLift(sc.lift, p.lift);
  if (sc.site) out.site = cleanSite(sc.site, p.site);
  return out;
}

/**
 * rec = { scn, role, plan, actions }. Mengembalikan keadaan permainan hasil pemutaran ulang.
 * Melempar Error bila rekaman tidak sah (skenario atau peran tidak dikenal, tindakan tidak mungkin dilakukan).
 */
export function replay(rec) {
  if (!rec || typeof rec !== 'object') throw new Error('Rekaman tidak valid.');
  const { scn, role } = rec;
  if (typeof scn !== 'string' || !Object.prototype.hasOwnProperty.call(SCENARIOS, scn)) throw new Error('Skenario tidak dikenal.');
  if (typeof role !== 'string' || !Object.prototype.hasOwnProperty.call(ROLES, role)) throw new Error('Peran tidak dikenal.');
  const actions = rec.actions;
  if (!Array.isArray(actions) || actions.length > MAX_ACTIONS) throw new Error('Rekaman tindakan tidak valid.');
  useScenario(scn);
  const plan = cleanPlan(scn, rec.plan);
  const s = newGame(role, plan);
  if (!planSummary(s.plan).valid) throw new Error('Rencana melebihi nilai kontrak.');
  for (const a of actions) {
    if (!Array.isArray(a)) throw new Error('Tindakan tidak valid.');
    if (s.finished) throw new Error('Ada tindakan setelah proyek selesai.');
    if (a[0] === 'd') {
      if (!Number.isInteger(a[1])) throw new Error('Keputusan tidak valid.');
      decide(s, a[1]);
    } else if (a[0] === 'm') {
      if (typeof a[1] !== 'string') throw new Error('Make-ready tidak valid.');
      makeReady(s, a[1]);
    } else if (a[0] === 'w') {
      s.overtime = a[1] === 1;
      s.commit = Array.isArray(a[2]) ? a[2].filter((x) => typeof x === 'string').slice(0, 40) : null;
      advanceWeek(s);
    } else throw new Error('Tindakan tidak dikenal.');
    if (s.week > maxWeeks(s)) throw new Error('Permainan melewati batas minggu.');
  }
  return s;
}

/** Rekaman ringkas sebuah permainan untuk disimpan atau dikirim ke server. */
export const recordOf = (g) => ({ scn: g.scn, role: g.role, plan: g.plan, actions: g.actions || [] });
