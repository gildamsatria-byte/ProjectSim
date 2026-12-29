// Membuat gambar 3D kartu level ArsitekSim (assets/ars3d/*.jpg) dari model yang sama dengan yang dimainkan.
// Jalankan dari akar repo bila model 3D berubah: node tools/render-arsitek.mjs   (butuh Playwright dan Chromium)
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const TYPE = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const srv = createServer(async (q, s) => {
  const p = normalize(decodeURIComponent(q.url.split('?')[0]));
  if (p === '/blank') { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><body><div id="slot" style="width:960px"></div>'); return; }
  try { const b = await readFile(join(process.cwd(), p)); s.setHeader('content-type', TYPE[extname(p)] || 'application/octet-stream'); s.end(b); } catch (e) { s.statusCode = 404; s.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
await page.goto(`http://127.0.0.1:${srv.address().port}/blank`);
await mkdir('assets/ars3d', { recursive: true });
const shots = await page.evaluate(async () => {
  const E = await import('/arsitek/js/engine.js'), V = await import('/arsitek/js/view3d.js'), out = {};
  // Kartu tidak boleh membocorkan jawaban: rancangannya sengaja bukan rancangan yang lulus, dan soal kebakaran kosong.
  const ramp = { slope: 8, width: 110, layout: 'balik', bordes: 1, bordesLen: 120, rail: true, door: 100 };
  const fasad = { wwrU: 35, wwrS: 35, wwrT: 35, wwrB: 35, glass: 'bening', wall: 'bata', color: 'putih', roof: 'genteng-gelap', shU: 0, shS: 0.25, shT: 0, shB: 0.25 };
  const CARD = {
    'ars-tapak1': { x: 1.5, y: 4, w: 9, d: 9, floors: 2, surface: 1 }, 'ars-tapak2': { x: 5, y: 6, w: 13, d: 11, floors: 4, surface: 7 }, 'ars-tapak3': { x: 11, y: 10, w: 18, d: 22, floors: 6, surface: 10 },
    'ars-akses1': { ...ramp, layout: 'lurus', bordes: 0 }, 'ars-akses2': ramp, 'ars-akses3': ramp,
    'ars-hijau1': { ...fasad, wwrT: 15 }, 'ars-hijau2': fasad, 'ars-hijau3': { ...fasad, green: 600 },
  };
  for (const k of E.ALL_SCNS) {
    V.show3d(document.getElementById('slot'), { scn: k, design: CARD[k] || {}, result: null, heat: null });
    out[k] = V.still3d(640, 360, 'p').toDataURL('image/jpeg', 0.82);
  }
  return out;
});
for (const [k, v] of Object.entries(shots)) await writeFile(`assets/ars3d/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64'));
console.log(`${Object.keys(shots).length} gambar dibuat di assets/ars3d`);
await browser.close(); srv.close();
