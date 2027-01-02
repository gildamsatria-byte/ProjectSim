// Rancangan yang dipakai untuk gambar kartu level ArsitekSim (assets/ars3d/*.jpg), dipakai tools/render-arsitek.mjs.
// Kartu tidak boleh membocorkan jawaban: rancangannya sengaja bukan rancangan yang lulus, dan soal kebakaran kosong.
const ramp = { slope: 8, width: 110, layout: 'balik', bordes: 1, bordesLen: 120, rail: true, door: 100 };
const fasad = { wwrU: 35, wwrS: 35, wwrT: 35, wwrB: 35, glass: 'bening', wall: 'bata', color: 'putih', roof: 'genteng-gelap', shU: 0, shS: 0.25, shT: 0, shB: 0.25 };
export const CARD = {
  'ars-tapak1': { x: 1.5, y: 4, w: 9, d: 9, floors: 2, surface: 1 }, 'ars-tapak2': { x: 5, y: 6, w: 13, d: 11, floors: 4, surface: 7 }, 'ars-tapak3': { x: 11, y: 10, w: 18, d: 22, floors: 6, surface: 10 },
  'ars-tapak4': { x: 5, y: 5, w: 18, d: 24, floors: 6, surface: 6 }, 'ars-tapak5': { x: 10, y: 10, w: 24, d: 32, floors: 9, surface: 8 },
  'ars-tapak6': { x: 12, y: 10, w: 34, d: 34, floors: 5, surface: 20 }, 'ars-tapak7': { x: 12, y: 12, w: 26, d: 40, floors: 16, surface: 20 },
  'ars-akses1': { ...ramp, layout: 'lurus', bordes: 0 }, 'ars-akses2': ramp, 'ars-akses3': ramp,
  'ars-akses4': { ...ramp, bordes: 2 }, 'ars-akses5': ramp, 'ars-akses6': { ...ramp, bordes: 2 }, 'ars-akses7': { ...ramp, bordes: 3 },
  'ars-hijau1': { ...fasad, wwrT: 15 }, 'ars-hijau2': fasad, 'ars-hijau3': { ...fasad, green: 600 },
  'ars-hijau4': fasad, 'ars-hijau5': { ...fasad, wwrU: 50, wwrS: 50, wwrT: 50, wwrB: 50, shS: 0, shB: 0 }, 'ars-hijau6': { ...fasad, green: 600 }, 'ars-hijau7': { ...fasad, green: 800 },
};
