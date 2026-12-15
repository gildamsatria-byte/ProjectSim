// Pembantu bersama untuk skenario yang dibangkitkan dari parameter (jalur Jalan & Jembatan dan Bendungan).
// Semua angka biaya dalam juta rupiah (Rp jt), waktu dalam minggu.

export const r10 = (v) => Math.max(10, Math.round(v / 10) * 10);

/** Urutkan paket pekerjaan supaya pendahulu selalu lebih dulu (dibutuhkan buildSchedule). */
export function topo(list) {
  const out = [];
  const left = [...list];
  while (left.length) {
    const i = left.findIndex((a) => a.deps.every((d) => out.some((o) => o.id === d)));
    if (i < 0) throw new Error('Ketergantungan melingkar: ' + left.map((a) => a.id).join(','));
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}

/** Jadwal mode normal (maju): mulai, selesai, dan total durasi. */
export function forward(acts) {
  const end = {};
  for (const a of acts) end[a.id] = Math.max(0, ...a.deps.map((d) => end[d])) + a.dur;
  const start = Object.fromEntries(acts.map((a) => [a.id, end[a.id] - a.dur]));
  return { start, end, finish: Math.max(...Object.values(end)) };
}

/** Ubah daftar paket berbobot menjadi paket dengan biaya (biaya langsung dibagi menurut bobot). */
export function costed(list, direct) {
  const out = topo(list);
  const total = out.reduce((s, a) => s + a.w, 0);
  return out.map((a) => ({ id: a.id, name: a.name, dur: a.dur, cost: r10((direct * a.w) / total), deps: a.deps }));
}

export const buffer = (S, a, b) => ({ rendah: { cost: 0, cover: 0 }, sedang: { cost: S(a), cover: 1 }, tinggi: { cost: S(b), cover: 2 } });

export const rpMiliar = (v) => `Rp${(v / 1000).toLocaleString('id-ID')} miliar`;
