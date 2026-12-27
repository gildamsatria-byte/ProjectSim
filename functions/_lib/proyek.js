// API proyek buatan pemain (/proyek/). Pembuat harus sudah lulus Level CREATOR_LEVEL di jalur Project Sim mana pun;
// pemain yang diundang cukup punya kodenya, juga tanpa login. Kunci jawaban tidak pernah dikirim ke pemain, dan skor
// selalu dihitung di sini. Skor hanya dicatat untuk pemain yang masuk, di papan milik proyek itu sendiri.
import { readSession, isOwner } from './auth.js';
import { allow } from './ratelimit.js';
import * as store from './store.js';
import { summarizeLevels } from '../../js/progress.js';
import { cleanProject, cleanCode, newCode, problems, publicProject, score, canCreate, CREATOR_LEVEL, MAX_PROJECTS, PASS_SCORE } from '../../proyek/js/engine.js';

export const PROYEK_GETS = ['proyek', 'proyek-saya'];
export const PROYEK_POSTS = ['proyek-buat', 'proyek-nilai', 'proyek-ubah', 'proyek-hapus'];
const GUEST_OK = ['proyek', 'proyek-nilai'];
const LOCKED = `Untuk membuat proyek, raih skor ${PASS_SCORE} di Level ${CREATOR_LEVEL} salah satu jalur Project Sim lebih dulu.`;

const rows = async (stmt) => (await stmt.all()).results || [];
const getRow = (db, code) => db.prepare('SELECT c.*, p.name FROM custom_projects c LEFT JOIN players p ON p.email = c.email WHERE c.code = ?1').bind(code).first();

/** Papan skor proyek: pemain yang memilih tampil, tanpa email. Jumlah percobaan hanya untuk pembuat (semua = true) dan pemainnya sendiri. */
async function board(db, code, email, semua) {
  const r = await rows(db.prepare(
    `SELECT r.email, r.best, r.passed, r.attempts, p.name FROM custom_results r JOIN players p ON p.email = r.email
      WHERE r.code = ?1 AND p.show_in_fame = 1 ORDER BY r.passed DESC, r.best DESC, r.best_at ASC LIMIT 20`,
  ).bind(code));
  return r.map((x) => ({ name: store.publicName(x.name), best: x.best, passed: x.passed === 1, me: x.email === email, ...(semua || x.email === email ? { attempts: x.attempts } : {}) }));
}

const mine = (db, code, email) => (email ? db.prepare('SELECT best, passed, attempts FROM custom_results WHERE code = ?1 AND email = ?2').bind(code, email).first() : null);

export async function proyek(route, request, env, url, body, { fail, ok, now }) {
  const who = await readSession(request, env, now);
  const guestPlay = String((env && env.GUEST_PLAY) || '').toLowerCase() !== 'off';
  if (!who && !(guestPlay && GUEST_OK.includes(route))) return fail(401, 'Belum masuk.');
  const db = env && env.DB;
  if (!db || typeof db.prepare !== 'function') return fail(503, 'Proyek buatan pemain butuh penyimpanan cloud, yang belum diaktifkan.', { 'x-cloud': 'off' });
  const id = who ? who.email : 'tamu|' + (request.headers.get('cf-connecting-ip') || 'anon');
  if (!allow('proyek|' + id, { limit: who ? 120 : 60, windowMs: 60 * 1000, now })) return fail(429, 'Terlalu banyak permintaan. Coba lagi sebentar lagi.', { 'retry-after': '60' });
  const t = now === undefined ? Date.now() : now;
  const email = who ? who.email : null;
  const owner = !!email && isOwner(email, env);
  try {
    await store.ensureSchema(db);

    if (route === 'proyek-saya') {
      await store.upsertPlayer(db, who, t);
      const levels = summarizeLevels((await store.progressRows(db, email)).filter((r) => !store.isSub(r.scn)));
      const list = await rows(db.prepare(
        `SELECT c.code, c.tpl, c.data, c.is_open, c.created_at, COUNT(r.email) AS pemain, COALESCE(SUM(r.passed), 0) AS lulus
           FROM custom_projects c LEFT JOIN custom_results r ON r.code = c.code WHERE c.email = ?1 GROUP BY c.code ORDER BY c.created_at DESC`,
      ).bind(email));
      return ok({ canCreate: canCreate(levels, owner), max: MAX_PROJECTS, projects: list.map((c) => ({ kode: c.code, tpl: c.tpl, nama: JSON.parse(c.data).data.nama, open: c.is_open === 1, created_at: c.created_at, pemain: c.pemain, lulus: c.lulus })) });
    }

    if (route === 'proyek-buat') {
      const levels = summarizeLevels((await store.progressRows(db, email)).filter((r) => !store.isSub(r.scn)));
      if (!canCreate(levels, owner)) return fail(403, LOCKED);
      const P = cleanProject(body.project);
      if (!P) return fail(400, 'Template proyek tidak dikenal.');
      const kurang = problems(P);
      if (kurang.length) return fail(400, kurang[0]);
      const s = body.solusi && typeof body.solusi === 'object' ? body.solusi : {};
      if (!score(P, s.plan, s.answers).passed) return fail(400, `Belum ada rencana yang bisa lulus dengan skor ${PASS_SCORE}. Longgarkan durasi, anggaran, atau beban.`);
      const n = await db.prepare('SELECT COUNT(*) AS n FROM custom_projects WHERE email = ?1').bind(email).first();
      if (n.n >= MAX_PROJECTS) return fail(409, `Maksimal ${MAX_PROJECTS} proyek per pembuat. Hapus proyek lama lebih dulu.`);
      await store.upsertPlayer(db, who, t);
      for (let i = 0; i < 5; i++) {
        const kode = newCode();
        const r = await db.prepare('INSERT OR IGNORE INTO custom_projects (code, email, tpl, data, is_open, created_at) VALUES (?1, ?2, ?3, ?4, 1, ?5)').bind(kode, email, P.tpl, JSON.stringify(P), t).run();
        if (r.meta.changes) return ok({ ok: true, kode });
      }
      return fail(500, 'Kode undangan gagal dibuat. Coba lagi.');
    }

    // selebihnya memakai kode
    const kode = cleanCode(route === 'proyek' ? url.searchParams.get('kode') : body.kode);
    const row = kode ? await getRow(db, kode) : null;
    if (!row) return fail(404, 'Kode tidak ditemukan. Periksa lagi kode dari pembuat proyek.');
    const author = row.email === email;

    if (route === 'proyek-ubah') {
      if (!author && !owner) return fail(403, 'Hanya pembuat yang bisa mengubah undangan proyek ini.');
      if (typeof body.open !== 'boolean') return fail(400, 'Format permintaan tidak valid.');
      await db.prepare('UPDATE custom_projects SET is_open = ?2 WHERE code = ?1').bind(kode, body.open ? 1 : 0).run();
      return ok({ ok: true, open: body.open });
    }

    if (route === 'proyek-hapus') {
      if (!author && !owner) return fail(403, 'Hanya pembuat yang bisa menghapus proyek ini.');
      await db.batch([db.prepare('DELETE FROM custom_results WHERE code = ?1').bind(kode), db.prepare('DELETE FROM custom_projects WHERE code = ?1').bind(kode)]);
      return ok({ ok: true });
    }

    if (row.is_open !== 1 && !author && !owner) return fail(410, 'Undangan proyek ini sudah ditutup oleh pembuatnya.');
    const P = cleanProject(JSON.parse(row.data));

    if (route === 'proyek') {
      if (url.searchParams.get('penuh') === '1') {
        if (!author && !owner) return fail(403, 'Hanya pembuat yang bisa menyalin proyek ini.');
        return ok({ kode, project: P });
      }
      const [papan, saya] = await Promise.all([board(db, kode, email, author || owner), mine(db, kode, email)]);
      return ok({ kode, project: publicProject(P), pembuat: store.publicName(row.name), open: row.is_open === 1, author, admin: owner, masuk: !!who, papan, saya: saya || null });
    }

    // proyek-nilai
    const hasil = score(P, body.plan, body.answers);
    // pembuat tahu kuncinya, jadi percobaannya tidak masuk papan
    const dicatat = !!who && !author;
    if (dicatat) {
      await store.upsertPlayer(db, who, t);
      await db.prepare(
        `INSERT INTO custom_results (code, email, best, passed, attempts, best_at) VALUES (?1, ?2, ?3, ?4, 1, ?5)
         ON CONFLICT(code, email) DO UPDATE SET attempts = attempts + 1, passed = MAX(passed, excluded.passed),
           best_at = CASE WHEN excluded.best > best THEN excluded.best_at ELSE best_at END, best = MAX(best, excluded.best)`,
      ).bind(kode, email, hasil.total, hasil.passed ? 1 : 0, t).run();
    }
    return ok({ hasil, dicatat, author, papan: await board(db, kode, email, author || owner), saya: await mine(db, kode, email) });
  } catch (e) {
    console.error('projectsim proyek', route, e && e.message);
    return fail(500, 'Penyimpanan cloud sedang bermasalah. Coba lagi sebentar lagi.');
  }
}
