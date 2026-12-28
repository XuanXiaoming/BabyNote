import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { MILESTONE_TEMPLATE, VACCINE_TEMPLATE } from '@/lib/templates';

/* ============================================================
   数据目录与数据库连接（SQLite，Node 24 内置 node:sqlite）
   ============================================================ */

export function dataDir(): string {
  return process.env.DATA_DIR || path.join(process.cwd(), 'data');
}
export function mediaDir(): string {
  return path.join(dataDir(), 'media');
}
export function backupsDir(): string {
  return path.join(dataDir(), 'backups');
}
export function tmpDir(): string {
  return path.join(dataDir(), 'tmp');
}
export function dbFile(): string {
  return path.join(dataDir(), 'app.db');
}

function ensureDirs() {
  for (const d of [dataDir(), mediaDir(), backupsDir(), tmpDir()]) {
    fs.mkdirSync(d, { recursive: true });
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS babies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT '',
  blood_type TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  avatar_art TEXT NOT NULL DEFAULT 'bear',
  avatar_media_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  ext TEXT NOT NULL,
  size INTEGER NOT NULL,
  original_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS baby_docs (
  id TEXT PRIMARY KEY,
  baby_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  media_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS milestones (
  id TEXT PRIMARY KEY,
  baby_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  title TEXT NOT NULL,
  age TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT '社交行为',
  recorded INTEGER NOT NULL DEFAULT 0,
  date TEXT NOT NULL DEFAULT '',
  time TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  art TEXT,
  photo_media_id TEXT,
  photo_original_media_id TEXT
);
CREATE TABLE IF NOT EXISTS teeth_records (
  id TEXT PRIMARY KEY,
  baby_id TEXT NOT NULL,
  ord TEXT NOT NULL,
  idx TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS vaccines (
  id TEXT PRIMARY KEY,
  baby_id TEXT NOT NULL,
  name TEXT NOT NULL,
  dose TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  month INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  done_date TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS records (
  id TEXT PRIMARY KEY,
  baby_id TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  art TEXT,
  photo_media_id TEXT,
  photo_original_media_id TEXT,
  ref_id TEXT,
  source TEXT NOT NULL DEFAULT '手动',
  height REAL,
  weight REAL,
  sleep_start TEXT,
  sleep_end TEXT,
  sleep_kind TEXT,
  sleep_wakes INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  time TEXT NOT NULL,
  device_id TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  op TEXT NOT NULL,
  object TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '手动'
);
CREATE INDEX IF NOT EXISTS idx_records_baby_date ON records(baby_id, date);
CREATE INDEX IF NOT EXISTS idx_milestones_baby ON milestones(baby_id);
CREATE INDEX IF NOT EXISTS idx_teeth_baby ON teeth_records(baby_id);
CREATE INDEX IF NOT EXISTS idx_vaccines_baby ON vaccines(baby_id);
CREATE INDEX IF NOT EXISTS idx_docs_baby ON baby_docs(baby_id);
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(time DESC);
CREATE INDEX IF NOT EXISTS idx_records_baby_date_time ON records(baby_id, date, time);
-- 里程碑记录去重：同一个里程碑项目只保留一条记录（修复早期并发重复提交留下的脏数据）
DELETE FROM records WHERE type = 'milestone' AND ref_id IS NOT NULL
  AND rowid NOT IN (SELECT MIN(rowid) FROM records WHERE type = 'milestone' AND ref_id IS NOT NULL GROUP BY ref_id);
-- 数据库层兜底：同一个里程碑项目只允许存在一条记录
CREATE UNIQUE INDEX IF NOT EXISTS idx_records_ms_ref ON records(ref_id) WHERE type = 'milestone' AND ref_id IS NOT NULL;
`;

const g = globalThis as unknown as { __bgDb?: DatabaseSync | null; __bgSchemaV?: number };
/** 表结构版本：新增表 / 加列时 +1，已有连接（含开发模式热更新复用的连接）会重新执行 CREATE IF NOT EXISTS */
const SCHEMA_VERSION = 6;

/** 旧库补列：睡眠结构化字段（开始 / 结束 / 小睡或夜睡 / 起夜次数），让备注栏可以保持为空 */
function ensureRecordColumns(db: DatabaseSync) {
  try {
    const have = new Set(db.prepare('PRAGMA table_info(records)').all().map((r) => String((r as { name: unknown }).name)));
    const extra: [string, string][] = [
      ['sleep_start', 'TEXT'],
      ['sleep_end', 'TEXT'],
      ['sleep_kind', 'TEXT'],
      ['sleep_wakes', 'INTEGER'],
      ['photo_original_media_id', 'TEXT'],
    ];
    for (const [name, type] of extra) {
      if (!have.has(name)) db.exec('ALTER TABLE records ADD COLUMN ' + name + ' ' + type);
    }
    /* 里程碑表也补原图字段（旧库升级） */
    const mHave = new Set(db.prepare('PRAGMA table_info(milestones)').all().map((r) => String((r as { name: unknown }).name)));
    if (!mHave.has('photo_original_media_id')) db.exec('ALTER TABLE milestones ADD COLUMN photo_original_media_id TEXT');
  } catch {
    /* ignore */
  }
}

export function getDb(): DatabaseSync {
  if (g.__bgDb) {
    if (g.__bgSchemaV !== SCHEMA_VERSION) {
      g.__bgDb.exec(SCHEMA);
      ensureRecordColumns(g.__bgDb);
      g.__bgSchemaV = SCHEMA_VERSION;
    }
    return g.__bgDb;
  }
  ensureDirs();
  const db = new DatabaseSync(dbFile());
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  ensureRecordColumns(db);
  g.__bgDb = db;
  g.__bgSchemaV = SCHEMA_VERSION;
  return db;
}

/** 恢复备份前关闭连接；下次 getDb() 会重新打开 */
export function closeDb() {
  if (g.__bgDb) {
    try {
      g.__bgDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      /* ignore */
    }
    try {
      g.__bgDb.close();
    } catch {
      /* ignore */
    }
    g.__bgDb = null;
  }
}

/* ---------- 查询小工具 ---------- */

type Param = string | number | null;

export function all<T = Record<string, unknown>>(sql: string, params: Param[] = []): T[] {
  return getDb().prepare(sql).all(...params) as unknown as T[];
}

export function get<T = Record<string, unknown>>(sql: string, params: Param[] = []): T | undefined {
  return getDb().prepare(sql).get(...params) as unknown as T | undefined;
}

export function run(sql: string, params: Param[] = []) {
  return getDb().prepare(sql).run(...params);
}

export function tx<T>(fn: () => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function uid(): string {
  return crypto.randomUUID();
}

/* ---------- 时间 ---------- */

function p2(n: number) {
  return (n < 10 ? '0' : '') + n;
}
export function todayStr(d = new Date()): string {
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
}
export function timeStr(d = new Date()): string {
  return p2(d.getHours()) + ':' + p2(d.getMinutes());
}
/** YYYY-MM-DD HH:mm */
export function stampStr(d = new Date()): string {
  return todayStr(d) + ' ' + timeStr(d);
}

/* ---------- 设置 ---------- */

export function getSetting(key: string, def = ''): string {
  const row = get<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row ? row.value : def;
}
export function setSetting(key: string, value: string) {
  run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}
export function deleteSetting(key: string) {
  run('DELETE FROM settings WHERE key = ?', [key]);
}

/* ---------- 审计 ---------- */

export const DEFAULT_DEVICE_NAME = '未命名设备';

function cookieValue(req: Request, name: string): string {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    if (part.slice(0, i).trim() === name) {
      const v = part.slice(i + 1).trim();
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    }
  }
  return '';
}

/**
 * 当前请求来自哪台设备：优先读 proxy 下发的 bg_did Cookie（每个浏览器 / 设备一个独立 id），
 * 没有 Cookie 时退回按 UA 哈希，保证老客户端或脚本调用也能记账。
 */
export function deviceIdFromRequest(req: Request): string {
  const did = cookieValue(req, 'bg_did');
  if (/^dev-[0-9a-f]{6,16}$/.test(did)) return did;
  const ua = req.headers.get('user-agent') || 'unknown';
  return 'dev-' + crypto.createHash('sha1').update(ua).digest('hex').slice(0, 4);
}

/** 某台设备在设置里保存的名字（未命名时为空字符串） */
export function getDeviceName(deviceId: string): string {
  const row = get<{ name: string }>('SELECT name FROM devices WHERE id = ?', [deviceId]);
  return (row && row.name) || '';
}

/** 保存 / 修改某台设备的设备名称（只影响这台设备写出的审计日志） */
export function setDeviceName(deviceId: string, name: string) {
  const now = stampStr();
  run(
    'INSERT INTO devices (id, name, created_at, last_seen_at) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, last_seen_at = excluded.last_seen_at',
    [deviceId, name, now, now],
  );
}

export interface AuditCtx {
  deviceId: string;
  device: string;
  ip: string;
}

export function auditCtxFromRequest(req: Request): AuditCtx {
  const h = req.headers;
  const xff = h.get('x-forwarded-for') || '';
  const ip = (xff.split(',')[0] || h.get('x-real-ip') || '127.0.0.1').trim();
  const deviceId = deviceIdFromRequest(req);
  const device = getDeviceName(deviceId) || DEFAULT_DEVICE_NAME;
  return { deviceId, device, ip };
}

export function writeAudit(ctx: AuditCtx, op: string, object: string, summary: string, source = '手动') {
  run('INSERT INTO audit_logs (id, time, device_id, device, ip, op, object, summary, source) VALUES (?,?,?,?,?,?,?,?,?)', [
    uid(),
    stampStr(),
    ctx.deviceId,
    ctx.device,
    ctx.ip,
    op,
    object,
    summary,
    source,
  ]);
}

/* ---------- 媒体 ---------- */

export const MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export function mediaPath(row: { id: string; ext: string }): string {
  return path.join(mediaDir(), row.id + row.ext);
}

/** 若媒体已无任何引用，删除数据库行与磁盘文件（删除记录 / 换图 / 删宝宝时调用） */
export function removeMediaIfOrphan(mediaId: string | null | undefined) {
  if (!mediaId) return;
  const refs =
    (get<{ n: number }>('SELECT COUNT(*) AS n FROM records WHERE photo_media_id = ? OR photo_original_media_id = ?', [mediaId, mediaId])?.n || 0) +
    (get<{ n: number }>('SELECT COUNT(*) AS n FROM milestones WHERE photo_media_id = ? OR photo_original_media_id = ?', [mediaId, mediaId])?.n || 0) +
    (get<{ n: number }>('SELECT COUNT(*) AS n FROM babies WHERE avatar_media_id = ?', [mediaId])?.n || 0) +
    (get<{ n: number }>('SELECT COUNT(*) AS n FROM baby_docs WHERE media_id = ?', [mediaId])?.n || 0);
  if (refs > 0) return;
  const row = get<{ id: string; ext: string }>('SELECT id, ext FROM media WHERE id = ?', [mediaId]);
  if (!row) return;
  run('DELETE FROM media WHERE id = ?', [mediaId]);
  try {
    fs.rmSync(mediaPath(row), { force: true });
  } catch {
    /* ignore */
  }
}

/**
 * 清理没有任何引用的媒体（裁切图 / 原图 / 头像 / 重要资料都检查）：
 * 1. 删除 media 表中不再被 records / milestones / babies / baby_docs 引用的行和磁盘文件；
 * 2. 删除 media 目录里已经不在 media 表中的残留文件。
 * olderThanMs > 0 时只清理早于该时长的孤儿资源，避免误删用户正在编辑、尚未保存的上传。
 */
export function cleanupOrphanMedia(olderThanMs = 0): { removedRows: number; removedFiles: number; bytes: number } {
  const now = Date.now();
  const isOldEnough = (timeMs: number) => olderThanMs <= 0 || !isFinite(timeMs) || now - timeMs >= olderThanMs;
  const orphans = all<{ id: string; ext: string; size: number; created_at: string }>(
    `SELECT m.id, m.ext, m.size, m.created_at FROM media m
     WHERE NOT EXISTS (SELECT 1 FROM records r WHERE r.photo_media_id = m.id OR r.photo_original_media_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM milestones mi WHERE mi.photo_media_id = m.id OR mi.photo_original_media_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM babies b WHERE b.avatar_media_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM baby_docs d WHERE d.media_id = m.id)`,
  );
  let removedRows = 0;
  let bytes = 0;
  for (const row of orphans) {
    const created = Date.parse(String(row.created_at || '').replace(' ', 'T'));
    if (!isOldEnough(created)) continue;
    run('DELETE FROM media WHERE id = ?', [row.id]);
    try {
      fs.rmSync(mediaPath(row), { force: true });
    } catch {
      /* ignore */
    }
    removedRows++;
    bytes += Number(row.size) || 0;
  }
  /* 磁盘上存在但 media 表里完全没有记录的文件（异常中断 / 手动拷贝残留） */
  let removedFiles = 0;
  try {
    const known = new Set(all<{ id: string; ext: string }>('SELECT id, ext FROM media').map((r) => r.id + r.ext));
    const dir = mediaDir();
    if (fs.existsSync(dir)) {
      for (const name of fs.readdirSync(dir)) {
        if (known.has(name)) continue;
        const fp = path.join(dir, name);
        try {
          const st = fs.statSync(fp);
          if (!st.isFile()) continue;
          if (!isOldEnough(st.mtimeMs)) continue;
          fs.rmSync(fp, { force: true });
          removedFiles++;
          bytes += st.size || 0;
        } catch {
          /* ignore */
        }
      }
    }
  } catch {
    /* ignore */
  }
  return { removedRows, removedFiles, bytes };
}

/* ---------- 宝宝 / 模板 ---------- */

export interface BabyRow {
  id: string;
  name: string;
  gender: string;
  blood_type: string;
  birth_date: string;
  avatar_art: string;
  avatar_media_id: string | null;
  created_at: string;
  updated_at: string;
}

/** 新建宝宝并写入两份功能模板（24 项里程碑 + 22 剂免疫规划疫苗） */
export function createBaby(input: { name: string; gender?: string; bloodType?: string; birthDate?: string; avatarArt?: string }): BabyRow {
  const id = uid();
  const now = stampStr();
  const row: BabyRow = {
    id,
    name: input.name.trim(),
    gender: input.gender || '',
    blood_type: input.bloodType || '',
    birth_date: input.birthDate || '',
    avatar_art: input.avatarArt === 'rabbit' || input.avatarArt === 'bear' ? input.avatarArt : (input.gender === '女' ? 'rabbit' : 'bear'),
    avatar_media_id: null,
    created_at: now,
    updated_at: now,
  };
  tx(() => {
    run('INSERT INTO babies (id, name, gender, blood_type, birth_date, avatar_art, avatar_media_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)', [
      row.id,
      row.name,
      row.gender,
      row.blood_type,
      row.birth_date,
      row.avatar_art,
      null,
      now,
      now,
    ]);
    MILESTONE_TEMPLATE.forEach((m, i) => {
      run('INSERT INTO milestones (id, baby_id, seq, title, age, group_name) VALUES (?,?,?,?,?,?)', [uid(), id, i + 1, m.title, m.age, m.group]);
    });
    VACCINE_TEMPLATE.forEach((v, i) => {
      run('INSERT INTO vaccines (id, baby_id, name, dose, note, month, sort, done, done_date, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', [
        uid(),
        id,
        v.name,
        v.dose,
        '',
        v.month,
        i + 1,
        0,
        null,
        now,
      ]);
    });
  });
  return row;
}
