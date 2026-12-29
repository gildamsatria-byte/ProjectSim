// Penampil model 3D ArsitekSim: penampil bersama (viewer3d.js) dengan model dari scenes3d.js.
import { setup } from './viewer3d.js';
import { SCENARIOS, levelInfo } from './engine.js';
import { SCENES } from './scenes3d.js';

setup({
  build: ({ scn, design, result, heat }) => SCENES[SCENARIOS[scn].kind](SCENARIOS[scn], design, result, heat),
  title: (scn) => SCENARIOS[scn].title || '',
  foot: (scn) => { const { path, level } = levelInfo(scn); return `ArsitekSim · ${path.name} Level ${level} · ${SCENARIOS[scn].title || ''}`; },
  url: 'projectsim.octonaut.id/arsitek', file: 'arsiteksim',
});
export { show3d, play3d, still3d, focus3d } from './viewer3d.js';
