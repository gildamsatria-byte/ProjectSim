// Berbagi skor akhir: gambar kartu skor (1080 x 1080), teks keterangan, dan tautan berbagi ke media sosial.
// Tidak ada data pribadi yang dikirim: hanya skor, skenario, dan peran.

export const PUBLIC_URL = 'https://octonaut.id/project-manajemen/';
const HASHTAGS = '#ManajemenProyek #Konstruksi #BIM #LeanConstruction #OctonautAcademy';

export function caption(info) {
  return `Saya menyelesaikan proyek "${info.title}" sebagai ${info.role} di Project Sim Octonaut Academy dengan skor ${info.total}/100 (grade ${info.grade}). ` +
    `Selesai minggu ${info.finish} dari batas ${info.deadline}${info.ppc !== null ? `, PPC ${info.ppc}%` : ''}. Coba tantangannya di ${PUBLIC_URL}`;
}
export const captionFull = (info) => `${caption(info)}\n\n${HASHTAGS}`;

const GRADE_COLOR = { A: '#1F8A4C', B: '#1F5FD1', C: '#B7791F', D: '#B23A2E' };

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y); y += lh; line = w; } else line = t;
  }
  if (line) ctx.fillText(line, x, y);
  return y + lh;
}

/** Menggambar kartu skor di kanvas 1080 x 1080. */
export function scoreCanvas(info) {
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1080;
  const x = c.getContext('2d');
  const bg = x.createLinearGradient(0, 0, 1080, 1080);
  bg.addColorStop(0, '#0F141C'); bg.addColorStop(1, '#16325F');
  x.fillStyle = bg; x.fillRect(0, 0, 1080, 1080);
  // garis kisi seperti gambar kerja
  x.strokeStyle = 'rgba(138,184,255,0.08)'; x.lineWidth = 1;
  for (let i = 0; i <= 1080; i += 54) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 1080); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(1080, i); x.stroke(); }
  const F = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  x.textBaseline = 'alphabetic';
  x.fillStyle = '#8AB8FF'; x.font = `700 30px ${F}`; x.fillText('OCTONAUT ACADEMY', 80, 120);
  x.fillStyle = '#FFFFFF'; x.font = `800 64px ${F}`; x.fillText('Project Sim', 80, 196);
  x.fillStyle = '#C9D4E3'; x.font = `500 34px ${F}`;
  let y = wrapText(x, info.title, 80, 262, 920, 44);
  x.fillStyle = '#8A93A3'; x.font = `500 28px ${F}`; x.fillText(`Peran: ${info.role}`, 80, y + 4);

  // lencana grade
  const gc = GRADE_COLOR[info.grade] || '#1F5FD1';
  x.fillStyle = gc; x.beginPath(); x.arc(250, 560, 150, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 8; x.beginPath(); x.arc(250, 560, 166, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#FFFFFF'; x.font = `800 190px ${F}`; x.textAlign = 'center'; x.fillText(info.grade, 250, 628); x.textAlign = 'left';
  x.fillStyle = '#FFFFFF'; x.font = `800 120px ${F}`; x.fillText(`${info.total}`, 470, 560);
  const tw = x.measureText(`${info.total}`).width;
  x.fillStyle = '#8A93A3'; x.font = `600 48px ${F}`; x.fillText('/100', 480 + tw, 560);
  x.fillStyle = '#FFFFFF'; x.font = `700 40px ${F}`; x.fillText(info.gradeText, 470, 625);

  // statistik
  const stats = [
    ['Selesai', `minggu ${info.finish} / ${info.deadline}`],
    ['Margin', info.margin],
    ['PPC (lean)', info.ppc === null ? '-' : `${info.ppc}%`],
    ['Insiden K3', `${info.incidents}`],
    ['BIM', info.bim],
  ];
  stats.forEach(([k, v], i) => {
    const sx = 80 + (i % 3) * 320, sy = 790 + Math.floor(i / 3) * 110;
    x.fillStyle = 'rgba(255,255,255,0.06)'; x.fillRect(sx, sy - 50, 300, 92);
    x.fillStyle = '#8A93A3'; x.font = `500 24px ${F}`; x.fillText(k, sx + 18, sy - 16);
    x.fillStyle = '#FFFFFF'; x.font = `700 30px ${F}`; x.fillText(v, sx + 18, sy + 24);
  });
  x.fillStyle = '#8AB8FF'; x.font = `600 30px ${F}`; x.fillText('Coba simulasinya: octonaut.id/project-manajemen', 80, 1030);
  return c;
}

export function shareLinks(info) {
  const text = caption(info);
  const u = encodeURIComponent(PUBLIC_URL);
  return {
    x: `https://x.com/intent/post?text=${encodeURIComponent(text.replace(PUBLIC_URL, '').trim())}&url=${u}&hashtags=ManajemenProyek,Konstruksi,BIM`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}&quote=${encodeURIComponent(text)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
  };
}

export function canvasBlob(canvas) {
  return new Promise((res) => canvas.toBlob((b) => res(b), 'image/png'));
}
