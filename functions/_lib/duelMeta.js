// Pratinjau tautan tantangan (WhatsApp, LinkedIn, dll.): judul dan deskripsi Open Graph sesuai level dan skor target.
import { SCENARIOS, PATHS } from '../../js/data.js';
import * as ARS from '../../arsitek/js/engine.js';
import * as BIM from '../../bim/js/engine.js';
import { fmtDur } from '../../js/speed.js';
import { parseDuel, duelUrl, DUEL_PARAM } from '../../js/challenge.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const has = (o) => (k) => Object.prototype.hasOwnProperty.call(o, k);

const APPS = {
  '/': { app: 'ps', name: 'Project Sim', paths: PATHS, known: (k) => PATHS.some((p) => p.scns.includes(k)), title: (k) => SCENARIOS[k].scenario.title },
  '/arsitek/': { app: 'ars', name: 'ArsitekSim', paths: ARS.PATHS, known: has(ARS.SCENARIOS), title: (k) => ARS.SCENARIOS[k].title },
  '/bim/': { app: 'bim', name: 'BIMSim', paths: BIM.PATHS, known: has(BIM.SCENARIOS), title: (k) => BIM.SCENARIOS[k].title },
};

/** { title, description, url } untuk alamat tantangan yang sah, selain itu null. */
export function duelMeta(url) {
  if (!url.searchParams.has(DUEL_PARAM)) return null;
  const A = APPS[url.pathname];
  const d = A && parseDuel(url.search, { known: A.known, roles: ['pm', 'pelaksana', 'gudang'] });
  if (!d) return null;
  const path = A.paths.find((p) => p.scns.includes(d.scn));
  return {
    title: `${d.dari ? `${d.dari} menantang Anda: kalahkan` : 'Kalahkan'} skor ${d.skor}${d.waktu ? ` dalam ${fmtDur(d.waktu * 1000)}` : ''} di Level ${path.scns.indexOf(d.scn) + 1}`,
    description: `${path.name}: ${A.title(d.scn)}. Terima tantangannya di ${A.name} Octonaut, langsung main tanpa login.`,
    url: duelUrl(url.origin, A.app, d),
  };
}

/** Ganti judul dan tag Open Graph halaman HTML dengan milik tantangan. */
export function withDuelMeta(html, m) {
  const tags = `<title>${esc(m.title)}</title>
<meta name="description" content="${esc(m.description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(m.title)}">
<meta property="og:description" content="${esc(m.description)}">
<meta property="og:url" content="${esc(m.url)}">`;
  return html
    .replace(/<meta\s+(?:property|name)="(?:description|og:type|og:title|og:description|og:url|twitter:title|twitter:description)"[^>]*>\s*/gi, '')
    .replace(/<title>[^<]*<\/title>/i, () => tags);
}
