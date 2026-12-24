// Halaman publik Wall of Fame Project Sim (tanpa login, diindeks mesin pencari). Lihat functions/_lib/famePage.js.
import { famePageHandler } from '../_lib/famePage.js';

export const onRequestGet = famePageHandler('ps');
export const onRequestHead = onRequestGet;
