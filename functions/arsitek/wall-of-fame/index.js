// Halaman publik Wall of Fame ArsitekSim (tanpa login, diindeks mesin pencari). Lihat functions/_lib/famePage.js.
import { famePageHandler } from '../../_lib/famePage.js';

export const onRequestGet = famePageHandler('ars');
export const onRequestHead = onRequestGet;
