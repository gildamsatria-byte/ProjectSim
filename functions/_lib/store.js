// Penyimpanan progres pemain di Cloudflare D1 (binding "DB").
// Yang disimpan hanya data keadaan yang kecil: progres per level dan peran, satu slot simpan per level
// (rekaman rencana + tindakan, umumnya 1 sampai 5 KB), dan daftar pencapaian. Tidak ada riwayat tak terbatas.
// Tabel dibuat otomatis saat pertama dipakai (CREATE TABLE IF NOT EXISTS), jadi tidak perlu migrasi manual.

import { speedBonus } from '../../js/speed.js';
import { avatarUrl } from '../../js/avatars.js';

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
    pass_attempts INTEGER,
    after_pass INTEGER NOT NULL DEFAULT 0,
    best_ms INTEGER,
    fast_ms INTEGER,
    bonus INTEGER NOT NULL DEFAULT 0,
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
  // Profil publik Wall of Fame: foto kecil (JPEG 160 px, maks. ~48 KB) dan nama pengguna media sosial.
  // pid adalah id publik acak untuk URL foto, supaya email tidak pernah muncul di URL.
  // Moderasi: foto baru masuk ke pending dan baru tampil (photo) setelah disetujui pemilik.
  // photo_status: 'pending' | 'rejected' | NULL (tidak ada yang menunggu).
  // avatar: id avatar bawaan (js/avatars.js), tampil selama belum ada foto yang disetujui; NULL = inisial nama.
  `CREATE TABLE IF NOT EXISTS profiles (
    email TEXT PRIMARY KEY,
    pid TEXT NOT NULL UNIQUE,
    photo TEXT,
    photo_v INTEGER,
    pending TEXT,
    pending_at INTEGER,
    photo_status TEXT,
    ig TEXT, fb TEXT, x TEXT, li TEXT,
    avatar TEXT,
    updated_at INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_profiles_pending ON profiles (pending_at) WHERE pending IS NOT NULL',
  // Proyek buatan pemain (functions/_lib/proyek.js): data = JSON hasil cleanProject, termasuk kunci jawaban.
  // Skornya di tabel sendiri, jadi tidak pernah masuk progres level atau Wall of Fame.
  `CREATE TABLE IF NOT EXISTS custom_projects (
    code TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    tpl TEXT NOT NULL,
    data TEXT NOT NULL,
    is_open INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_custom_email ON custom_projects (email, created_at DESC)',
  `CREATE TABLE IF NOT EXISTS custom_results (
    code TEXT NOT NULL,
    email TEXT NOT NULL,
    best INTEGER NOT NULL,
    passed INTEGER NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 1,
    best_at INTEGER NOT NULL,
    PRIMARY KEY (code, email)
  )`,
];

// Kolom yang ditambahkan setelah tabelnya sudah dipakai di produksi (CREATE IF NOT EXISTS tidak menambah kolom).
// level_progress:
//   pass_attempts  percobaan ke berapa di level itu (semua peran) saat peran ini pertama kali lulus; NULL = belum lulus,
//                  atau lulus sebelum kolom ini ada
//   after_pass     jumlah percobaan peran ini yang dikirim setelah levelnya sudah lulus
//   best_ms        waktu bermain (ms) saat skor terbaik diraih; NULL = sebelum waktu dicatat
//   fast_ms        waktu lulus tercepat (ms)
//   bonus          bonus kecepatan terbaik (0, 5, atau 10); terpisah dari skor, lihat js/speed.js
// profiles:
//   avatar         id avatar bawaan, lihat js/avatars.js
const ADDED_COLUMNS = [
  ['level_progress', 'pass_attempts', 'INTEGER'],
  ['level_progress', 'after_pass', 'INTEGER NOT NULL DEFAULT 0'],
  ['level_progress', 'best_ms', 'INTEGER'],
  ['level_progress', 'fast_ms', 'INTEGER'],
  ['level_progress', 'bonus', 'INTEGER NOT NULL DEFAULT 0'],
  ['profiles', 'avatar', 'TEXT'],
];

export const PASS = 80;
const ready = new WeakSet();

export async function ensureSchema(db) {
  if (ready.has(db)) return;
  await db.batch(SCHEMA.map((q) => db.prepare(q)));
  const columns = async (table) => new Set((await all(db.prepare(`PRAGMA table_info(${table})`))).map((c) => c.name));
  const have = {};
  for (const [table, name, type] of ADDED_COLUMNS) {
    if (!have[table]) have[table] = await columns(table);
    if (have[table].has(name)) continue;
    // permintaan lain bisa menambahkannya lebih dulu; hanya gagal bila kolomnya memang tetap tidak ada
    try { await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`).run(); } catch (e) { if (!(await columns(table)).has(name)) throw e; }
  }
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
  return all(db.prepare('SELECT scn, role, best, grade, attempts, best_at, first_pass_at, best_ms, fast_ms, bonus FROM level_progress WHERE email = ?1').bind(email));
}

/**
 * Mencatat satu permainan selesai: percobaan +1, skor terbaik hanya naik, waktu lulus pertama dan percobaan ke berapa
 * saat lulus dicatat sekali. ms = waktu bermain (atau null); passed = lulus dan tuntas, syarat rekor waktu dan bonus.
 * Skor yang sama dengan waktu lebih singkat memperbaiki best_ms, tetapi tidak mengubah best_at.
 */
export async function recordResult(db, email, { scn, role, total, grade, ms = null, passed = false }, now) {
  await db.prepare(
    `INSERT INTO level_progress (email, scn, role, best, grade, attempts, best_at, first_pass_at, pass_attempts, after_pass, best_ms, fast_ms, bonus)
     VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, CASE WHEN ?4 >= ${PASS} THEN ?6 ELSE NULL END,
       CASE WHEN ?4 >= ${PASS} THEN 1 + COALESCE((SELECT SUM(a.attempts) FROM level_progress a WHERE a.email = ?1 AND a.scn = ?2), 0) ELSE NULL END,
       EXISTS (SELECT 1 FROM level_progress b WHERE b.email = ?1 AND b.scn = ?2 AND b.first_pass_at IS NOT NULL), ?7, ?8, ?9)
     ON CONFLICT(email, scn, role) DO UPDATE SET
       attempts = level_progress.attempts + 1,
       grade = CASE WHEN excluded.best > level_progress.best THEN excluded.grade ELSE level_progress.grade END,
       best_at = CASE WHEN excluded.best > level_progress.best THEN excluded.best_at ELSE level_progress.best_at END,
       best = MAX(level_progress.best, excluded.best),
       pass_attempts = CASE WHEN level_progress.first_pass_at IS NULL THEN excluded.pass_attempts ELSE level_progress.pass_attempts END,
       after_pass = level_progress.after_pass + excluded.after_pass,
       best_ms = CASE WHEN excluded.best > level_progress.best THEN excluded.best_ms
         WHEN excluded.best = level_progress.best AND excluded.best_ms IS NOT NULL AND excluded.best_ms < COALESCE(level_progress.best_ms, excluded.best_ms + 1) THEN excluded.best_ms
         ELSE level_progress.best_ms END,
       fast_ms = CASE WHEN excluded.fast_ms IS NOT NULL AND excluded.fast_ms < COALESCE(level_progress.fast_ms, excluded.fast_ms + 1) THEN excluded.fast_ms ELSE level_progress.fast_ms END,
       bonus = MAX(level_progress.bonus, excluded.bonus),
       first_pass_at = COALESCE(level_progress.first_pass_at, excluded.first_pass_at)`,
  ).bind(email, scn, role, total, grade, now, ms, passed ? ms : null, speedBonus(scn, ms, passed)).run();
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

/* ---------------- profil publik: foto dan tautan media sosial ---------------- */

export const SOCIAL = ['ig', 'fb', 'x', 'li'];
const SOCIAL_RULES = {
  ig: { hosts: ['instagram.com'], re: /^[A-Za-z0-9._]{1,30}$/ },
  fb: { hosts: ['facebook.com', 'fb.com'], re: /^[A-Za-z0-9.]{2,50}$|^profile\.php\?id=\d{5,20}$/ },
  x: { hosts: ['x.com', 'twitter.com'], re: /^[A-Za-z0-9_]{1,15}$/ },
  li: { hosts: ['linkedin.com'], re: /^[A-Za-z0-9-]{3,100}$/, prefix: 'in/' },
};
const SOCIAL_BASE = { ig: 'https://www.instagram.com/', fb: 'https://www.facebook.com/', x: 'https://x.com/', li: 'https://www.linkedin.com/in/' };

/**
 * Ubah isian pengguna (nama pengguna, @nama, atau URL profil) menjadi nama pengguna yang aman.
 * Hasil: string (valid), '' (dikosongkan), atau null (tidak valid).
 */
export function normalizeSocial(kind, raw) {
  const rule = SOCIAL_RULES[kind];
  let v = String(raw == null ? '' : raw).trim();
  if (!rule) return null;
  if (!v) return '';
  if (v.length > 200) return null;
  if (/^(https?:\/\/)?([a-z0-9-]+\.)*[a-z0-9-]+\.[a-z]{2,}\//i.test(v) || /^(https?:\/\/)/i.test(v)) {
    let u;
    try { u = new URL(/^https?:\/\//i.test(v) ? v : 'https://' + v); } catch (e) { return null; }
    let host = u.hostname.toLowerCase();
    const sub = /^(www|m|mobile|web|[a-z]{2})\.(.+\..+)$/.exec(host); // www., m., id. dan sejenisnya
    if (sub && !rule.hosts.includes(host)) host = sub[2];
    if (!rule.hosts.includes(host)) return null;
    let path = u.pathname.replace(/^\/+|\/+$/g, '');
    if (kind === 'fb' && path === 'profile.php' && u.searchParams.get('id')) path = 'profile.php?id=' + u.searchParams.get('id');
    if (rule.prefix) { if (!path.startsWith(rule.prefix)) return null; path = path.slice(rule.prefix.length); }
    v = path;
  } else {
    v = v.replace(/^@/, '');
    if (rule.prefix && v.startsWith(rule.prefix)) v = v.slice(rule.prefix.length);
  }
  return rule.re.test(v) ? v : null;
}

export const socialUrl = (kind, handle) => (handle && SOCIAL_BASE[kind] ? SOCIAL_BASE[kind] + handle : null);

const MAX_PHOTO = 48 * 1024;
/** Foto harus JPEG dalam bentuk data URL base64, maksimal 48 KB. Hasil: base64 murni atau null. */
export function cleanPhoto(dataUrl) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!m) return null;
  let bin;
  try { bin = atob(m[1]); } catch (e) { return null; }
  if (bin.length < 200 || bin.length > MAX_PHOTO) return null;
  if (bin.charCodeAt(0) !== 0xff || bin.charCodeAt(1) !== 0xd8 || bin.charCodeAt(2) !== 0xff) return null;
  return m[1];
}

function newPid() {
  const b = new Uint8Array(9);
  crypto.getRandomValues(b);
  return Array.from(b, (c) => c.toString(16).padStart(2, '0')).join('');
}

const PROFILE_COLS = 'pid, photo IS NOT NULL AS has_photo, photo_v, pending IS NOT NULL AS has_pending, pending_at, photo_status, ig, fb, x, li, avatar';

export async function getProfile(db, email) {
  return db.prepare(`SELECT ${PROFILE_COLS} FROM profiles WHERE email = ?1`).bind(email).first();
}

/**
 * Simpan sebagian profil. changes: { photo?: base64|null, avatar?: id, ig?, fb?, x?, li? } (string kosong = hapus).
 * Foto baru menunggu moderasi, kecuali approve = true (unggahan pemilik). Foto lama tetap tampil selama menunggu.
 * photo: null menghapus foto yang tampil dan yang menunggu; avatar pilihan tetap tersimpan dan tampil lagi.
 */
export async function saveProfile(db, email, changes, now, { approve = false } = {}) {
  const cur = await db.prepare('SELECT pid, photo, photo_v, pending, pending_at, photo_status, ig, fb, x, li, avatar FROM profiles WHERE email = ?1').bind(email).first();
  const n = cur ? { ...cur } : { pid: newPid(), photo: null, photo_v: null, pending: null, pending_at: null, photo_status: null, ig: null, fb: null, x: null, li: null, avatar: null };
  if ('photo' in changes) {
    if (!changes.photo) Object.assign(n, { photo: null, photo_v: null, pending: null, pending_at: null, photo_status: null });
    else if (approve) Object.assign(n, { photo: changes.photo, photo_v: now, pending: null, pending_at: null, photo_status: null });
    else Object.assign(n, { pending: changes.photo, pending_at: now, photo_status: 'pending' });
  }
  if ('avatar' in changes) n.avatar = changes.avatar || null;
  for (const k of SOCIAL) if (k in changes) n[k] = changes[k] || null;
  await db.prepare(
    `INSERT INTO profiles (email, pid, photo, photo_v, pending, pending_at, photo_status, ig, fb, x, li, avatar, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
     ON CONFLICT(email) DO UPDATE SET photo = excluded.photo, photo_v = excluded.photo_v, pending = excluded.pending, pending_at = excluded.pending_at,
       photo_status = excluded.photo_status, ig = excluded.ig, fb = excluded.fb, x = excluded.x, li = excluded.li, avatar = excluded.avatar, updated_at = excluded.updated_at`,
  ).bind(email, n.pid, n.photo, n.photo_v, n.pending, n.pending_at, n.photo_status, n.ig, n.fb, n.x, n.li, n.avatar, now).run();
  return getProfile(db, email);
}

/** Foto yang sudah disetujui, untuk URL /api/avatar?p=pid. Hanya pemain yang tampil di Wall of Fame. */
export async function avatar(db, pid) {
  if (!/^[0-9a-f]{18}$/.test(String(pid || ''))) return null;
  const r = await db.prepare('SELECT pr.photo FROM profiles pr JOIN players p ON p.email = pr.email WHERE pr.pid = ?1 AND p.show_in_fame = 1').bind(pid).first();
  return r && r.photo ? r.photo : null;
}

/** Foto yang menunggu moderasi: hanya untuk pemiliknya sendiri (email cocok) atau moderator (anyone = true). */
export async function pendingPhoto(db, pid, email, anyone) {
  if (!/^[0-9a-f]{18}$/.test(String(pid || ''))) return null;
  const r = await db.prepare('SELECT email, pending FROM profiles WHERE pid = ?1').bind(pid).first();
  if (!r || !r.pending || (!anyone && r.email !== email)) return null;
  return r.pending;
}

/** Antrean moderasi foto, yang terlama dulu. */
export async function moderationQueue(db) {
  const rows = await all(db.prepare(
    `SELECT pr.pid, pr.pending_at, p.name, pr.photo IS NOT NULL AS has_photo FROM profiles pr JOIN players p ON p.email = pr.email
      WHERE pr.pending IS NOT NULL ORDER BY pr.pending_at ASC LIMIT 50`,
  ));
  return rows.map((r) => ({ pid: r.pid, name: publicName(r.name), at: r.pending_at, replaces: !!r.has_photo, url: `/api/avatar?p=${r.pid}&pending=1&v=${r.pending_at}` }));
}

/** Setujui (pending menjadi foto yang tampil) atau tolak (pending dibuang, pemain diberi tahu). */
export async function moderate(db, pid, approve, now) {
  if (!/^[0-9a-f]{18}$/.test(String(pid || ''))) return false;
  const q = approve
    ? 'UPDATE profiles SET photo = pending, photo_v = ?2, pending = NULL, pending_at = NULL, photo_status = NULL, updated_at = ?2 WHERE pid = ?1 AND pending IS NOT NULL'
    : "UPDATE profiles SET pending = NULL, pending_at = NULL, photo_status = 'rejected', updated_at = ?2 WHERE pid = ?1 AND pending IS NOT NULL";
  const r = await db.prepare(q).bind(pid, now).run();
  return !!(r && r.meta && r.meta.changes);
}

/** Bentuk publik profil: URL foto bervesi (atau avatar pilihan bila belum ada foto) dan tautan yang dibangun dari nama pengguna yang sudah divalidasi. */
export function publicProfile(r) {
  if (!r) return { photo: null, links: {} };
  const links = {};
  for (const k of SOCIAL) if (r[k]) links[k] = socialUrl(k, r[k]);
  return { photo: r.has_photo ? `/api/avatar?p=${r.pid}&v=${r.photo_v}` : avatarUrl(r.avatar), links };
}

/** Profil untuk pemiliknya sendiri: foto dan avatar dipisah (photo hanya foto sungguhan), ditambah status moderasi foto dan nama pengguna mentah untuk formulir. */
export function ownProfile(r) {
  const pub = publicProfile(r);
  const handles = {};
  for (const k of SOCIAL) handles[k] = (r && r[k]) || '';
  return {
    ...pub,
    photo: r && r.has_photo ? pub.photo : null,
    avatar: r && avatarUrl(r.avatar) ? r.avatar : null,
    handles,
    photoStatus: (r && r.photo_status) || null,
    pendingPhoto: r && r.has_pending ? `/api/avatar?p=${r.pid}&pending=1&v=${r.pending_at}` : null,
  };
}

/** Cari email pemain dari ref (HMAC). Dibandingkan dengan semua pemain; jumlah pemain kecil, jadi cukup cepat. */
export async function emailByRef(db, ref, refOf) {
  if (!/^[0-9a-f]{24}$/.test(String(ref || ''))) return null;
  const rows = await all(db.prepare('SELECT email, name FROM players'));
  for (const r of rows) if ((await refOf(r.email)) === ref) return r;
  return null;
}

/** Hapus data peringkat pemain: skor, pencapaian, simpanan, foto dan tautan profil, serta proyek buatannya. Akun dan preferensinya tetap. */
export async function deletePlayerData(db, email) {
  const del = (t) => db.prepare(`DELETE FROM ${t} WHERE email = ?1`).bind(email);
  await db.batch([
    db.prepare('DELETE FROM custom_results WHERE email = ?1 OR code IN (SELECT code FROM custom_projects WHERE email = ?1)').bind(email), del('custom_projects'),
    del('level_progress'), del('achievements'), del('saves'), del('profiles'),
  ]);
}

/** Baris papan per peran: 25 pemain teratas tiap peran, serta 3 skor terbaik dan 3 waktu tercepat tiap level dan peran. */
async function roleRows(db, mine, roles) {
  const marks = roles.map((_, i) => '?' + (i + 1)).join(',');
  const from = `FROM level_progress lp JOIN players p ON p.email = lp.email WHERE p.show_in_fame = 1 AND ${mine('lp.scn')} AND lp.role IN (${marks})`;
  const rows = (sql) => all(db.prepare(sql).bind(...roles));
  return {
    players: await rows(
      `SELECT * FROM (
          SELECT t.*, ROW_NUMBER() OVER (PARTITION BY role ORDER BY passed DESC, points DESC, bonus DESC, last_at ASC) AS rn
            FROM (SELECT lp.email, p.name, lp.role, COUNT(*) AS levels, SUM(CASE WHEN lp.best >= ${PASS} THEN 1 ELSE 0 END) AS passed,
                         SUM(lp.best) AS points, SUM(lp.bonus) AS bonus, MAX(lp.best_at) AS last_at ${from} GROUP BY lp.email, lp.role) t)
        WHERE rn <= 25 ORDER BY role, rn`,
    ),
    top: await rows(
      `SELECT * FROM (
          SELECT lp.email, lp.scn, lp.role, lp.best, lp.grade, lp.best_at, lp.best_ms, p.name,
                 ROW_NUMBER() OVER (PARTITION BY lp.scn, lp.role ORDER BY lp.best DESC, lp.best_ms IS NULL, lp.best_ms ASC, lp.best_at ASC) AS rn ${from})
        WHERE rn <= 3 ORDER BY scn, role, rn`,
    ),
    quick: await rows(
      `SELECT * FROM (
          SELECT lp.email, lp.scn, lp.role, lp.fast_ms, p.name,
                 ROW_NUMBER() OVER (PARTITION BY lp.scn, lp.role ORDER BY lp.fast_ms ASC, lp.best_at ASC) AS rn ${from} AND lp.fast_ms IS NOT NULL)
        WHERE rn <= 3 ORDER BY scn, role, rn`,
    ),
  };
}

/** Data Wall of Fame. Hanya pemain yang tidak menyembunyikan diri; email diganti nama publik dan penanda "me". */
// app: 'ps' (ProjectSim, bawaan), 'ars' (ArsitekSim), atau 'bim' (BIMSim). Semuanya berbagi tabel, dibedakan dari
// awalan "ars-" dan "bim-" pada kode level dan id pencapaian, supaya papan peringkat masing-masing tidak tercampur.
export const ARS_PREFIX = 'ars-';
export const BIM_PREFIX = 'bim-';
export const isArs = (key) => String(key || '').slice(0, 4) === ARS_PREFIX;
export const isBim = (key) => String(key || '').slice(0, 4) === BIM_PREFIX;
/** Milik aplikasi pendamping (ArsitekSim atau BIMSim), bukan Project Sim. */
export const isSub = (key) => isArs(key) || isBim(key);
/** Syarat SQL: kolom kode level atau id pencapaian milik aplikasi `app`. */
const ownedBy = (app) => {
  const pre = { ars: ARS_PREFIX, bim: BIM_PREFIX }[app];
  return (col) => (pre ? `substr(${col}, 1, 4) = '${pre}'` : `substr(${col}, 1, 4) NOT IN ('${ARS_PREFIX}', '${BIM_PREFIX}')`);
};
// roles: peran yang mendapat papan sendiri (byRole) dan gelar juara (titles). Kosong untuk aplikasi tanpa pilihan peran.
export async function fame(db, email, scns, { refOf, app = 'ps', roles = [] } = {}) {
  const mine = ownedBy(app);
  const players = await all(db.prepare(
    `SELECT p.email, p.name, COUNT(*) AS levels, SUM(CASE WHEN b.best >= ${PASS} THEN 1 ELSE 0 END) AS passed, SUM(b.best) AS points, SUM(b.bonus) AS bonus,
            MAX(b.last_at) AS last_at,
            (SELECT COUNT(*) FROM achievements a WHERE a.email = p.email AND ${mine('a.id')}) AS badges
       FROM players p
       JOIN (SELECT email, scn, MAX(best) AS best, MAX(best_at) AS last_at, MAX(bonus) AS bonus FROM level_progress WHERE ${mine('scn')} GROUP BY email, scn) b ON b.email = p.email
      WHERE p.show_in_fame = 1
      GROUP BY p.email
      ORDER BY passed DESC, points DESC, bonus DESC, last_at ASC
      LIMIT 25`,
  ));
  const top = await all(db.prepare(
    `SELECT * FROM (
        SELECT lp.email, lp.scn, lp.role, lp.best, lp.grade, lp.best_at, lp.best_ms, p.name,
               ROW_NUMBER() OVER (PARTITION BY lp.scn ORDER BY lp.best DESC, lp.best_ms IS NULL, lp.best_ms ASC, lp.best_at ASC) AS rn
          FROM level_progress lp JOIN players p ON p.email = lp.email
         WHERE p.show_in_fame = 1 AND ${mine('lp.scn')})
      WHERE rn <= 12`,
  ));
  const quick = await all(db.prepare(
    `SELECT * FROM (
        SELECT f.email, f.scn, f.ms, p.name, ROW_NUMBER() OVER (PARTITION BY f.scn ORDER BY f.ms ASC, f.at ASC) AS rn
          FROM (SELECT email, scn, MIN(fast_ms) AS ms, MIN(best_at) AS at FROM level_progress WHERE fast_ms IS NOT NULL AND ${mine('scn')} GROUP BY email, scn) f
          JOIN players p ON p.email = f.email
         WHERE p.show_in_fame = 1)
      WHERE rn <= 3 ORDER BY scn, rn`,
  ));
  const recent = await all(db.prepare(
    `SELECT a.email, a.id, a.scn, a.earned_at, p.name FROM achievements a JOIN players p ON p.email = a.email
      WHERE p.show_in_fame = 1 AND ${mine('a.id')} ORDER BY a.earned_at DESC LIMIT 15`,
  ));
  const R = roles.length ? await roleRows(db, mine, roles) : { players: [], top: [], quick: [] };
  const emails = [...new Set([...players, ...top, ...R.players, ...R.top].map((r) => r.email))];
  const prof = {};
  for (let i = 0; i < emails.length; i += 50) {
    const chunk = emails.slice(i, i + 50);
    const rows = await all(db.prepare(`SELECT email, ${PROFILE_COLS} FROM profiles WHERE email IN (${chunk.map((_, j) => '?' + (j + 1)).join(',')})`).bind(...chunk));
    for (const r of rows) prof[r.email] = publicProfile(r);
  }
  const pp = (e) => prof[e] || { photo: null, links: {} };
  const levels = {};
  for (const scn of scns) levels[scn] = [];
  for (const r of top) {
    const list = levels[r.scn];
    if (!list || list.length >= 3 || list.some((x) => x._e === r.email)) continue;
    list.push({ _e: r.email, name: publicName(r.name), photo: pp(r.email).photo, role: r.role, best: r.best, grade: r.grade, ms: r.best_ms, at: r.best_at, me: r.email === email });
  }
  // lulus tercepat per level, maksimal tiga pemain
  const fast = {};
  for (const r of quick) if (levels[r.scn]) (fast[r.scn] || (fast[r.scn] = [])).push({ name: publicName(r.name), ms: r.ms, me: r.email === email });
  // ref hanya untuk pemilik (refOf diisi): penunjuk pemain untuk menghapus data peringkat, tanpa membuka email
  const refs = {};
  if (refOf) for (const e of emails) refs[e] = await refOf(e);
  const withRef = (e) => (refOf ? { ref: refs[e] } : {});
  for (const k of Object.keys(levels)) levels[k] = levels[k].map(({ _e, ...x }) => ({ ...x, ...withRef(_e) }));
  // papan per peran; peringkat 1 yang sudah lulus minimal satu level memegang gelar juara peran itu
  const byRole = {};
  const titles = {};
  for (const role of roles) byRole[role] = { players: [], levels: Object.fromEntries(scns.map((k) => [k, []])), fast: {} };
  for (const p of R.players) {
    if (p.rn === 1 && p.passed > 0) (titles[p.email] || (titles[p.email] = [])).push(p.role);
    byRole[p.role].players.push({ rank: p.rn, name: publicName(p.name), ...pp(p.email), ...withRef(p.email), passed: p.passed, levels: p.levels, points: p.points, bonus: p.bonus || 0, me: p.email === email });
  }
  for (const r of R.top) {
    const list = byRole[r.role].levels[r.scn];
    if (list) list.push({ name: publicName(r.name), photo: pp(r.email).photo, ...withRef(r.email), role: r.role, best: r.best, grade: r.grade, ms: r.best_ms, at: r.best_at, me: r.email === email });
  }
  for (const r of R.quick) {
    const B = byRole[r.role];
    if (B.levels[r.scn]) (B.fast[r.scn] || (B.fast[r.scn] = [])).push({ name: publicName(r.name), ms: r.fast_ms, me: r.email === email });
  }
  return {
    players: players.map((p, i) => ({ rank: i + 1, name: publicName(p.name), ...pp(p.email), ...withRef(p.email), passed: p.passed, levels: p.levels, points: p.points, bonus: p.bonus || 0, badges: p.badges, titles: roles.filter((x) => (titles[p.email] || []).includes(x)), me: p.email === email })),
    levels,
    fast,
    byRole,
    recent: recent.map((r) => ({ name: publicName(r.name), id: r.id, scn: r.scn, at: r.earned_at, me: r.email === email })),
  };
}

/**
 * Wall of Fame untuk publik (tanpa login) dan halaman yang diindeks mesin pencari. Hanya nama tampilan (nama depan
 * dan inisial), skor, jumlah level lulus, bonus kecepatan, lencana, dan waktu. Foto dan tautan media sosial TIDAK ikut: pemain
 * mengisinya untuk papan di dalam gim, bukan untuk internet terbuka. Email dan id akun tidak pernah ada di sini.
 */
export async function publicFame(db, scns, app = 'ps', roles = []) {
  const F = await fame(db, '', scns, { app, roles });
  const board = (B) => ({
    players: B.players.map((p) => ({ rank: p.rank, name: p.name, passed: p.passed, levels: p.levels, points: p.points, bonus: p.bonus, badges: p.badges, titles: p.titles, me: false })),
    levels: Object.fromEntries(Object.entries(B.levels).map(([k, list]) => [k, list.map((x) => ({ name: x.name, role: x.role, best: x.best, grade: x.grade, ms: x.ms, at: x.at, me: false }))])),
    fast: Object.fromEntries(Object.entries(B.fast).map(([k, list]) => [k, list.map((x) => ({ name: x.name, ms: x.ms, me: false }))])),
  });
  return {
    ...board(F),
    byRole: Object.fromEntries(Object.entries(F.byRole).map(([role, B]) => [role, board(B)])),
    recent: F.recent.map((r) => ({ name: r.name, id: r.id, scn: r.scn, at: r.at, me: false })),
  };
}

/**
 * Percobaan ke berapa sebuah level pertama kali lulus, dari baris progres semua peran di level itu.
 * Hasil: null bila belum lulus, atau { min, max, at }. min = max berarti angkanya pasti. Untuk level yang lulus sebelum
 * pass_attempts dicatat, hanya total percobaan yang tersimpan, jadi yang bisa dipastikan hanya rentangnya.
 */
export function triesToPass(rows) {
  const first = rows.filter((r) => r.first_pass_at).sort((a, b) => a.first_pass_at - b.first_pass_at)[0];
  if (!first) return null;
  const at = first.first_pass_at;
  if (first.pass_attempts) return { min: first.pass_attempts, max: first.pass_attempts, at };
  const sum = (k) => rows.reduce((n, r) => n + (r[k] || 0), 0);
  // skor terbaik tiap peran berasal dari satu percobaan yang waktunya diketahui: sebelum atau sesudah lulus pertama
  const before = rows.filter((r) => r.best_at < at).length;
  const after = Math.max(sum('after_pass'), rows.filter((r) => r.best_at > at).length);
  const max = Math.max(1, sum('attempts') - after);
  return { min: Math.min(max, 1 + before), max, at };
}

/**
 * Khusus pemilik: untuk setiap pemain Wall of Fame yang sudah lulus minimal satu level, percobaan hingga lulus per level.
 * Urutan pemain sama dengan papan peringkat. Pemain yang memilih tidak tampil tidak ikut.
 */
export async function passTries(db, scns, app = 'ps') {
  const rows = await all(db.prepare(
    `SELECT lp.email, p.name, lp.scn, lp.best, lp.attempts, lp.best_at, lp.first_pass_at, lp.pass_attempts, lp.after_pass
       FROM level_progress lp JOIN players p ON p.email = lp.email
      WHERE p.show_in_fame = 1 AND ${ownedBy(app)('lp.scn')}`,
  ));
  const players = new Map();
  for (const r of rows) {
    const p = players.get(r.email) || { name: publicName(r.name), last: 0, scns: {} };
    players.set(r.email, p);
    p.last = Math.max(p.last, r.best_at);
    (p.scns[r.scn] || (p.scns[r.scn] = [])).push(r);
  }
  return [...players.values()].map((p) => ({
    name: p.name,
    last: p.last,
    points: Object.values(p.scns).reduce((n, list) => n + Math.max(...list.map((r) => r.best)), 0),
    levels: scns.filter((k) => p.scns[k]).map((k) => ({ scn: k, tries: triesToPass(p.scns[k]) })).filter((l) => l.tries),
  })).filter((p) => p.levels.length)
    .sort((a, b) => b.levels.length - a.levels.length || b.points - a.points || a.last - b.last)
    .map(({ name, levels }) => ({ name, levels }));
}
