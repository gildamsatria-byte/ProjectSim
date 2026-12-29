// Membuat gambar 3D kartu level BIMSim (assets/bim3d/*.jpg) dari model yang sama dengan yang dimainkan.
// Jalankan dari akar repo bila model 3D berubah: node tools/render-bim.mjs   (butuh Playwright dan Chromium)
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
await mkdir('assets/bim3d', { recursive: true });
const shots = await page.evaluate(async () => {
  const V = await import('/bim/js/view3d.js'), { LEVEL_3D } = await import('/bim/js/level3d.js'), out = {};
  for (const k of LEVEL_3D) { // tanpa penanda dan tanpa hasil, jadi kartu tidak membocorkan jawaban
    V.show3d(document.getElementById('slot'), { scn: k, design: {}, result: null, focus: null });
    out[k] = V.still3d(640, 360, 'p').toDataURL('image/jpeg', 0.82);
  }
  return out;
});
for (const [k, v] of Object.entries(shots)) await writeFile(`assets/bim3d/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64'));
console.log(`${Object.keys(shots).length} gambar dibuat di assets/bim3d`);
await browser.close(); srv.close();
