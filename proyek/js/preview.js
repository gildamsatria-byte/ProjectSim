// Model 3D template (js/view3d.js) sebagai ilustrasi: permainan contoh yang pekerjaannya berjalan sekitar separuh.
import { useScenario } from '/js/scenario.js';
import { DEFAULT_PLAN } from '/js/data.js';
import { newGame } from '/js/engine.js';

const games = {};
function contoh(scn) {
  if (games[scn]) return games[scn];
  useScenario(scn);
  const g = newGame('pm', JSON.parse(JSON.stringify(DEFAULT_PLAN)));
  const tengah = g.planFinish * 0.5;
  for (const a of g.acts) { a.progress = Math.max(0, Math.min(1, (tengah - a.start) / a.dur)); a.started = a.progress > 0; }
  g.week = Math.round(tengah);
  g.currentEvent = null;
  return (games[scn] = g);
}

export function preview3d(slot, scn) {
  const gagal = (e) => { slot.innerHTML = '<p class="muted small">Model 3D tidak dapat ditampilkan di perangkat ini.</p>'; console.warn(e); };
  import('/js/view3d.js').then((m) => { if (slot.isConnected) m.attach(slot, contoh(scn)); }).catch(gagal);
}
