// Halaman publik Wall of Fame BIMSim (tanpa login, diindeks mesin pencari). Lihat functions/_lib/famePage.js.
import { famePageHandler } from '../../_lib/famePage.js';

export const onRequestGet = famePageHandler('bim');
export const onRequestHead = onRequestGet;
