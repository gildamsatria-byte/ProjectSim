// Penampil model 3D BIMSim: penampil bersama (arsitek/js/viewer3d.js) dengan model dari scenes3d.js.
import { setup } from '../../arsitek/js/viewer3d.js';
import { SCENARIOS, levelInfo } from './engine.js';
import { build3d } from './scenes3d.js';

setup({
  build: ({ scn, design, result, focus }) => build3d(scn, design, result, focus),
  title: (scn) => SCENARIOS[scn].title,
  foot: (scn) => { const { path, level } = levelInfo(scn); return `BIMSim · ${path.name} Level ${level} · ${SCENARIOS[scn].title}`; },
  url: 'projectsim.octonaut.id/bim', file: 'bimsim',
});
export { show3d, play3d, still3d, focus3d } from '../../arsitek/js/viewer3d.js';
