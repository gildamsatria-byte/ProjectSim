// Penyimpanan progres pemain di Cloudflare D1 (binding "DB").
// Yang disimpan hanya data keadaan yang kecil: progres per level dan peran, satu slot simpan per level
// (rekaman rencana + tindakan, umumnya 1 sampai 5 KB), dan daftar pencapaian. Tidak ada riwayat tak terbatas.
// Tabel dibuat otomatis saat pertama dipakai (CREATE TABLE IF NOT EXISTS), jadi tidak perlu migrasi manual.

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS players (
    email TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    show_in_fame INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS level_progress (
    email TEXT NOT NULL,
    scn TEXT NOT NULL,
    role TEXT NOT NULL,
    best INTEGER NOT NULL,
    grade TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    best_at INTEGER NOT NULL,
    first_pass_at INTEGER,
    PRIMARY KEY (email, scn, role)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_progress_scn ON level_progress (scn, best DESC)',
  `CREATE TABLE IF NOT EXISTS saves (
    email TEXT NOT NULL,
    scn TEXT NOT NULL,
    role TEXT NOT NULL,
    week INTEGER NOT NULL,
    data TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (email, scn)
  )`,
  `CREATE TABLE IF NOT EXISTS achievements (
    email TEXT NOT NULL,
    id TEXT NOT NULL,
    scn TEXT,
    earned_at INTEGER NOT NULL,
    PRIMARY KEY (email, id)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_achievements_time ON achievements (earned_at DESC)',
];

export const PASS = 80;
const ready = new WeakSet();

export async function ensureSchema(db) {
  if (ready.has(db)) return;
  await db.batch(SCHEMA.map((q) => db.prepare(q)));
  ready.add(db);
}

const all = async (stmt) => (await stmt.all()).results || [];

/** Nama yang tampil di Wall of Fame: nama depan dan inisial nama belakang. Email tidak pernah ditampilkan. */
export function publicName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Pemain Octonaut';
  const first = parts[0].slice(0, 24);
  return parts.length > 1 ? `${first} ${parts[parts.length - 1][0].toUpperCase()}.` : first;
}

export async function upsertPlayer(db, { email, name }, now) {
  await db.prepare(
    `INSERT INTO players (email, name, show_in_fame, created_at, updated_at) VALUES (?1, ?2, 1, ?3, ?3)
     ON CONFLICT(email) DO UPDATE SET name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE players.name END, updated_at = excluded.updated_at`,
  ).bind(email, String(name || '').slice(0, 80), now).run();
}

export async function getPlayer(db, email) {
  return db.prepare('SELECT name, show_in_fame FROM players WHERE email = ?1').bind(email).first();
}

export async function setShowInFame(db, email, show) {
  await db.prepare('UPDATE players SET show_in_fame = ?2 WHERE email = ?1').bind(email, show ? 1 : 0).run();
}

export async function progressRows(db, email) {
  return all(db.prepare('SELECT scn, role, best, grade, attempts, best_at, first_pass_at FROM level_progress WHERE email = ?1').bind(email));
}

/** Mencatat satu permainan selesai: percobaan +1, skor terbaik hanya naik, waktu lulus pertama dicatat sekali. */
export async function recordResult(db, email, { scn, role, total, grade }, now) {
  await db.prepare(
    `INSERT INTO level_progress (email, scn, role, best, grade, attempts, best_at, first_pass_at)
     VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, CASE WHEN ?4 >= ${PASS} THEN ?6 ELSE NULL END)
     ON CONFLICT(email, scn, role) DO UPDATE SET
       attempts = level_progress.attempts + 1,
       grade = CASE WHEN excluded.best > level_progress.best THEN excluded.grade ELSE level_progress.grade END,
       best_at = CASE WHEN excluded.best > level_progress.best THEN excluded.best_at ELSE level_progress.best_at END,
       best = MAX(level_progress.best, excluded.best),
       first_pass_at = COALESCE(level_progress.first_pass_at, excluded.first_pass_at)`,
  ).bind(email, scn, role, total, grade, now).run();
}

export async function listSaves(db, email) {
  return all(db.prepare('SELECT scn, role, week, updated_at FROM saves WHERE email = ?1 ORDER BY updated_at DESC').bind(email));
}

export async function getSave(db, email, scn) {
  const r = await db.prepare('SELECT scn, role, week, data, updated_at FROM saves WHERE email = ?1 AND scn = ?2').bind(email, scn).first();
  if (!r) return null;
  let rec = null;
  try { rec = JSON.parse(r.data); } catch (e) { rec = null; }
  return rec ? { ...rec, week: r.week, updated_at: r.updated_at } : null;
}

export async function putSave(db, email, { scn, role, week, data }, now) {
  await db.prepare(
    `INSERT INTO saves (email, scn, role, week, data, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT(email, scn) DO UPDATE SET role = excluded.role, week = excluded.week, data = excluded.data, updated_at = excluded.updated_at`,
  ).bind(email, scn, role, week, data, now).run();
}

export async function deleteSave(db, email, scn) {
  await db.prepare('DELETE FROM saves WHERE email = ?1 AND scn = ?2').bind(email, scn).run();
}

export async function listAchievements(db, email) {
  return all(db.prepare('SELECT id, scn, earned_at FROM achievements WHERE email = ?1 ORDER BY earned_at').bind(email));
}

/** Menambah pencapaian; mengembalikan id yang benar-benar baru. */
export async function addAchievements(db, email, ids, scn, now) {
  if (!ids.length) return [];
  const have = new Set((await listAchievements(db, email)).map((a) => a.id));
  const fresh = ids.filter((id) => !have.has(id));
  if (fresh.length) await db.batch(fresh.map((id) => db.prepare('INSERT OR IGNORE INTO achievements (email, id, scn, earned_at) VALUES (?1, ?2, ?3, ?4)').bind(email, id, scn, now)));
  return fresh;
}

/** Data Wall of Fame. Hanya pemain yang tidak menyembunyikan diri; email diganti nama publik dan penanda "me". */
export async function fame(db, email, scns) {
  const players = await all(db.prepare(
    `SELECT p.email, p.name, COUNT(*) AS levels, SUM(CASE WHEN b.best >= ${PASS} THEN 1 ELSE 0 END) AS passed, SUM(b.best) AS points,
            MAX(b.last_at) AS last_at,
            (SELECT COUNT(*) FROM achievements a WHERE a.email = p.email) AS badges
       FROM players p
       JOIN (SELECT email, scn, MAX(best) AS best, MAX(best_at) AS last_at FROM level_progress GROUP BY email, scn) b ON b.email = p.email
      WHERE p.show_in_fame = 1
      GROUP BY p.email
      ORDER BY passed DESC, points DESC, last_at ASC
      LIMIT 25`,
  ));
  const top = await all(db.prepare(
    `SELECT * FROM (
        SELECT lp.email, lp.scn, lp.role, lp.best, lp.grade, lp.best_at, p.name,
               ROW_NUMBER() OVER (PARTITION BY lp.scn ORDER BY lp.best DESC, lp.best_at ASC) AS rn
          FROM level_progress lp JOIN players p ON p.email = lp.email
         WHERE p.show_in_fame = 1)
      WHERE rn <= 12`,
  ));
  const recent = await all(db.prepare(
    `SELECT a.email, a.id, a.scn, a.earned_at, p.name FROM achievements a JOIN players p ON p.email = a.email
      WHERE p.show_in_fame = 1 ORDER BY a.earned_at DESC LIMIT 15`,
  ));
  const levels = {};
  for (const scn of scns) levels[scn] = [];
  for (const r of top) {
    const list = levels[r.scn];
    if (!list || list.length >= 3 || list.some((x) => x._e === r.email)) continue;
    list.push({ _e: r.email, name: publicName(r.name), role: r.role, best: r.best, grade: r.grade, at: r.best_at, me: r.email === email });
  }
  for (const k of Object.keys(levels)) levels[k] = levels[k].map(({ _e, ...x }) => x);
  return {
    players: players.map((p, i) => ({ rank: i + 1, name: publicName(p.name), passed: p.passed, levels: p.levels, points: p.points, badges: p.badges, me: p.email === email })),
    levels,
    recent: recent.map((r) => ({ name: publicName(r.name), id: r.id, scn: r.scn, at: r.earned_at, me: r.email === email })),
  };
}
