import fs from 'node:fs';
import path from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import {
  all,
  backupsDir,
  closeDb,
  dbFile,
  getDb,
  getSetting,
  mediaDir,
  mediaPath,
  setSetting,
  stampStr,
  tmpDir,
  uid,
  writeAudit,
  type AuditCtx,
} from './db';

export interface BackupInfo {
  name: string;
  note: string;
  createdAt: string;
  size: number;
}

export const MAX_BACKUPS = 3;
const p2 = (n: number) => (n < 10 ? '0' : '') + n;

/** 备份文件名直接带可读的备份时间：backup-2026-12-20_00-15-30.zip（旧格式 backup-20261219-232719.zip 仍兼容） */
function backupName(d = new Date()) {
  return `backup-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}.zip`;
}

export const BACKUP_NAME_RE = /^backup-[0-9A-Za-z_-]+\.zip$/;

function metaPath(dir: string, zipName: string) {
  return path.join(dir, zipName + '.json');
}

/** 备份列表：读取 sidecar 元数据文件，按创建时间倒序 */
export function listBackupFiles(): BackupInfo[] {
  const dir = backupsDir();
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir).filter((f) => f.endsWith('.zip.json'));
  } catch {
    return [];
  }
  const out: BackupInfo[] = [];
  for (const meta of names) {
    try {
      const info = JSON.parse(fs.readFileSync(path.join(dir, meta), 'utf8')) as BackupInfo;
      const zip = path.join(dir, info.name);
      if (!fs.existsSync(zip)) continue;
      const st = fs.statSync(zip);
      out.push({ ...info, size: st.size });
    } catch {
      /* ignore broken meta */
    }
  }
  out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.name < b.name ? 1 : -1));
  return out;
}

/** 只保留最新 MAX_BACKUPS(3) 份，返回被清理的文件名 */
export function pruneBackups(): string[] {
  const list = listBackupFiles();
  const removed: string[] = [];
  for (const b of list.slice(MAX_BACKUPS)) {
    try {
      fs.rmSync(path.join(backupsDir(), b.name), { force: true });
      fs.rmSync(metaPath(backupsDir(), b.name), { force: true });
      removed.push(b.name);
    } catch {
      /* ignore */
    }
  }
  return removed;
}

/**
 * 生成备份 zip：manifest.json + app.db（VACUUM INTO 一致性快照）+ media/ 全部媒体文件。
 * 手动备份、每日自动备份、恢复前快照、导入前备份统一进同一个列表，最多保留 3 份。
 */
export function createBackup(note: string): BackupInfo {
  fs.mkdirSync(backupsDir(), { recursive: true });
  fs.mkdirSync(tmpDir(), { recursive: true });
  const snap = path.join(tmpDir(), `snap-${uid()}.db`);
  getDb().exec(`VACUUM INTO '${snap.replace(/'/g, "''")}'`);
  const dbBytes = fs.readFileSync(snap);
  fs.rmSync(snap, { force: true });

  const mediaRows = all<{ id: string; ext: string }>('SELECT id, ext FROM media');
  const files: Record<string, Uint8Array> = {};
  const manifest = {
    format: 'baby-growth-diary-backup',
    version: 1,
    createdAt: stampStr(),
    note,
    mediaCount: mediaRows.length,
  };
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  files['app.db'] = new Uint8Array(dbBytes);
  for (const m of mediaRows) {
    const p = mediaPath(m);
    if (fs.existsSync(p)) files['media/' + path.basename(p)] = new Uint8Array(fs.readFileSync(p));
  }
  let name = backupName();
  while (fs.existsSync(path.join(backupsDir(), name))) {
    name = backupName(new Date(Date.now() + 1000));
  }
  const zipped = zipSync(files, { level: 6 });
  fs.writeFileSync(path.join(backupsDir(), name), zipped);
  const info: BackupInfo = { name, note, createdAt: manifest.createdAt, size: zipped.length };
  fs.writeFileSync(metaPath(backupsDir(), name), JSON.stringify(info));
  pruneBackups();
  return info;
}

/** 从已解压的备份条目全量恢复：先自动做一份当前快照，再替换数据库与媒体目录 */
export function restoreFromEntries(
  entries: Record<string, Uint8Array>,
  manifest: { format?: string; createdAt?: string; note?: string },
  label: string,
  ctx: AuditCtx,
): { restored: string; preBackup: string } {
  const dbEntry = entries['app.db'];
  if (!dbEntry) throw new Error('备份文件不完整（缺少 manifest 或数据库）');
  if (manifest.format !== 'baby-growth-diary-backup') throw new Error('不是本应用的备份文件');

  const pre = createBackup('恢复前自动备份');
  closeDb();

  for (const f of [dbFile(), dbFile() + '-wal', dbFile() + '-shm']) {
    try {
      fs.rmSync(f, { force: true });
    } catch {
      /* ignore */
    }
  }
  fs.mkdirSync(path.dirname(dbFile()), { recursive: true });
  fs.writeFileSync(dbFile(), dbEntry);

  /* 媒体目录整体替换 */
  fs.rmSync(mediaDir(), { recursive: true, force: true });
  fs.mkdirSync(mediaDir(), { recursive: true });
  for (const [k, v] of Object.entries(entries)) {
    if (k.startsWith('media/') && !k.endsWith('/')) {
      const base = path.basename(k);
      if (!base || base.includes('..')) continue;
      fs.writeFileSync(path.join(mediaDir(), base), v);
    }
  }

  /* 重新打开数据库（会自动执行建表检查） */
  getDb();
  setSetting('schema_version', '1');
  writeAudit(ctx, '恢复', '备份', `从 ${label} 全量恢复（恢复前已自动备份：${pre.name}）`, '系统');
  return { restored: label, preBackup: pre.name };
}

/** 从服务器备份列表里的 zip 全量恢复 */
export function restoreBackup(name: string, ctx: AuditCtx): { restored: string; preBackup: string } {
  if (!BACKUP_NAME_RE.test(name)) throw new Error('备份文件名不合法');
  const zipPath = path.join(backupsDir(), name);
  if (!fs.existsSync(zipPath)) throw new Error('备份文件不存在');
  let entries: Record<string, Uint8Array>;
  let manifest: { format?: string; createdAt?: string; note?: string };
  try {
    entries = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
    const manifestRaw = entries['manifest.json'];
    if (!manifestRaw) throw new Error('缺少 manifest');
    manifest = JSON.parse(strFromU8(manifestRaw));
  } catch (e) {
    if (e instanceof Error && e.message === '缺少 manifest') throw new Error('备份文件不完整（缺少 manifest 或数据库）');
    throw new Error('无法解析备份文件，可能已损坏');
  }
  return restoreFromEntries(entries, manifest, name, ctx);
}

/** 删除指定备份（zip + sidecar 元数据），返回被删除的备份信息 */
export function deleteBackup(name: string): BackupInfo {
  if (!BACKUP_NAME_RE.test(name)) throw new Error('备份文件名不合法');
  const zipPath = path.join(backupsDir(), name);
  const meta = metaPath(backupsDir(), name);
  if (!fs.existsSync(zipPath) && !fs.existsSync(meta)) throw new Error('备份文件不存在或已删除');
  let info: BackupInfo = { name, note: '', createdAt: '', size: 0 };
  try {
    if (fs.existsSync(meta)) info = { ...info, ...JSON.parse(fs.readFileSync(meta, 'utf8')) };
    else info.createdAt = fs.statSync(zipPath).mtime.toISOString().slice(0, 19).replace('T', ' ');
  } catch {
    /* ignore broken meta */
  }
  fs.rmSync(zipPath, { force: true });
  fs.rmSync(meta, { force: true });
  return info;
}

/** 定时任务：每天 03:00 后首次运行自动备份（记录在 settings.last_auto_backup） */
export function maybeRunDailyBackup(now = new Date()): BackupInfo | null {
  const today = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
  if (now.getHours() < 3) return null;
  if (getSetting('last_auto_backup', '') === today) return null;
  const info = createBackup('每日自动备份');
  setSetting('last_auto_backup', today);
  return info;
}
