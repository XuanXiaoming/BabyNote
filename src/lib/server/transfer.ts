import fs from 'node:fs';
import path from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { all, get, mediaDir, mediaPath, run, stampStr, todayStr, tx, uid, writeAudit, type AuditCtx } from './db';
import { createBackup, restoreFromEntries } from './backup';
import { mediaUrl } from './state';

/* ============================================================
   导出 / 导入（zip = manifest.json + data.json + media/*），按 id 合并
   ============================================================ */

const TABLES: { key: string; table: string; cols: string[] }[] = [
  { key: 'babies', table: 'babies', cols: ['id', 'name', 'gender', 'blood_type', 'birth_date', 'avatar_art', 'avatar_media_id', 'created_at', 'updated_at'] },
  { key: 'media', table: 'media', cols: ['id', 'mime', 'ext', 'size', 'original_name', 'created_at'] },
  { key: 'babyDocs', table: 'baby_docs', cols: ['id', 'baby_id', 'title', 'media_id', 'created_at'] },
  { key: 'milestones', table: 'milestones', cols: ['id', 'baby_id', 'seq', 'title', 'age', 'group_name', 'recorded', 'date', 'time', 'note', 'art', 'photo_media_id', 'photo_original_media_id'] },
  { key: 'teethRecords', table: 'teeth_records', cols: ['id', 'baby_id', 'ord', 'idx', 'date', 'time', 'note'] },
  { key: 'vaccines', table: 'vaccines', cols: ['id', 'baby_id', 'name', 'dose', 'note', 'month', 'sort', 'done', 'done_date', 'created_at'] },
  { key: 'records', table: 'records', cols: ['id', 'baby_id', 'date', 'time', 'type', 'title', 'detail', 'art', 'photo_media_id', 'photo_original_media_id', 'ref_id', 'source', 'height', 'weight', 'created_at', 'updated_at'] },
];

export const EXPORT_FORMAT = 'baby-growth-diary-export';

function plainName(n: string) {
  return String(n || '宝宝').replace(/[【】[\]\s\\/:*?"<>|]/g, '') || '宝宝';
}

export type ZipFiles = Record<string, Uint8Array>;

/** 打包导出：scope = 'all' | 宝宝 id */
export function buildExportData(scope: string): { fileName: string; bytes: Uint8Array; manifest: Record<string, unknown> } {
  const today = todayStr();
  const babyRows = all<Record<string, unknown>>('SELECT * FROM babies ORDER BY created_at ASC, rowid ASC');
  const targetBabies = scope === 'all' ? babyRows : babyRows.filter((b) => b.id === scope);
  if (scope !== 'all' && !targetBabies.length) throw new Error('要导出的宝宝不存在');
  const ids = new Set(targetBabies.map((b) => String(b.id)));

  const pick = (table: string, babyCol = 'baby_id') => {
    if (scope === 'all') return all<Record<string, unknown>>('SELECT * FROM ' + table + ' ORDER BY rowid ASC');
    return all<Record<string, unknown>>('SELECT * FROM ' + table + ' ORDER BY rowid ASC').filter((r) => ids.has(String(r[babyCol])));
  };

  const tables: Record<string, Record<string, unknown>[]> = {
    babies: targetBabies,
    babyDocs: pick('baby_docs'),
    milestones: pick('milestones'),
    teethRecords: pick('teeth_records'),
    vaccines: pick('vaccines'),
    records: pick('records'),
  };

  /* 被引用的媒体 */
  const mediaIds = new Set<string>();
  const add = (v: unknown) => {
    if (v) mediaIds.add(String(v));
  };
  targetBabies.forEach((b) => add(b.avatar_media_id));
  tables.babyDocs.forEach((d) => add(d.media_id));
  tables.milestones.forEach((m) => {
    add(m.photo_media_id);
    add(m.photo_original_media_id);
  });
  tables.records.forEach((r) => {
    add(r.photo_media_id);
    add(r.photo_original_media_id);
  });
  const allMedia = all<Record<string, unknown>>('SELECT * FROM media ORDER BY rowid ASC');
  tables.media = allMedia.filter((m) => mediaIds.has(String(m.id)));

  const scopeName = scope === 'all' ? '全部宝宝' : String(targetBabies[0].name);
  const counts: Record<string, number> = {};
  for (const k of Object.keys(tables)) counts[k] = tables[k].length;

  const manifest = {
    format: EXPORT_FORMAT,
    version: 1,
    exportedAt: stampStr(),
    scope,
    scopeName,
    counts,
  };
  const data = { format: EXPORT_FORMAT, version: 1, exportedAt: manifest.exportedAt, scope, tables };

  const files: ZipFiles = {};
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  files['data.json'] = strToU8(JSON.stringify(data));
  for (const m of tables.media) {
    if (!m.ext) continue;
    const p = mediaPath({ id: String(m.id), ext: String(m.ext) });
    if (fs.existsSync(p)) files['media/' + path.basename(p)] = new Uint8Array(fs.readFileSync(p));
  }
  const bytes = zipSync(files, { level: 6 });
  const fileName = scope === 'all' ? `宝宝成长记-全部-${today}.zip` : `宝宝成长记-${plainName(scopeName)}-${today}.zip`;
  return { fileName, bytes, manifest };
}

export interface ImportResult {
  /** export = 导出迁移包（按 id 合并）；backup = 全量备份包（整库恢复） */
  kind: 'export' | 'backup';
  restored?: boolean;
  added: number;
  skipped: number;
  overwritten: number;
  perTable: Record<string, { added: number; skipped: number; overwritten: number }>;
  preBackup: string;
  scopeName: string;
}

/** 导入导出 zip：保留原 id，按 id 合并；已存在时按 skip / overwrite 处理；导入前自动备份 */
export function importData(zipBytes: Uint8Array, strategy: 'skip' | 'overwrite', ctx: AuditCtx, fileName = ''): ImportResult {
  let entries: ZipFiles;
  try {
    entries = unzipSync(zipBytes) as ZipFiles;
  } catch {
    throw new Error('无法解析 zip 文件，请确认是本应用导出的数据包或备份包');
  }
  const manifestRaw = entries['manifest.json'];
  if (!manifestRaw) throw new Error('zip 内缺少 manifest.json');
  let manifest: { format?: string; scopeName?: string; createdAt?: string; note?: string };
  try {
    manifest = JSON.parse(strFromU8(manifestRaw));
  } catch {
    throw new Error('数据包内容不是合法的 JSON');
  }
  /* 全量备份包（app.db + media/）：整库恢复；恢复前自动备份当前数据 */
  if (manifest.format === 'baby-growth-diary-backup') {
    const label = fileName || ('备份 ' + (manifest.createdAt || ''));
    const r = restoreFromEntries(entries, manifest, label, ctx);
    return {
      kind: 'backup',
      restored: true,
      added: 0,
      skipped: 0,
      overwritten: 0,
      perTable: {},
      preBackup: r.preBackup,
      scopeName: '全量备份' + (manifest.createdAt ? '（' + manifest.createdAt + '）' : ''),
    };
  }
  /* 导出迁移包（manifest + data.json + media/）：按 id 合并 */
  const dataRaw = entries['data.json'];
  if (!dataRaw) throw new Error('zip 内缺少 data.json（既不是导出迁移包，也不是全量备份包）');
  let data: { format?: string; tables?: Record<string, Record<string, unknown>[]> };
  try {
    data = JSON.parse(strFromU8(dataRaw));
  } catch {
    throw new Error('数据包内容不是合法的 JSON');
  }
  if (manifest.format !== EXPORT_FORMAT || data.format !== EXPORT_FORMAT) throw new Error('不是宝宝成长记导出的数据包或备份包');
  const src = data.tables || {};

  const pre = createBackup('导入前自动备份');
  const perTable: ImportResult['perTable'] = {};
  let added = 0;
  let skipped = 0;
  let overwritten = 0;

  tx(() => {
    for (const def of TABLES) {
      const rows = Array.isArray(src[def.key]) ? src[def.key] : [];
      const stat = { added: 0, skipped: 0, overwritten: 0 };
      for (const row of rows) {
        const id = row && row.id != null ? String(row.id) : '';
        if (!id) continue;
        const exists = !!get('SELECT id FROM ' + def.table + ' WHERE id = ?', [id]);
        /* 里程碑记录唯一：同一个里程碑项目在库里已有记录（不同 id 的旧包）时跳过，避免唯一索引冲突 */
        if (def.key === 'records' && row.type === 'milestone' && row.ref_id) {
          const dup = get<{ id: string }>("SELECT id FROM records WHERE type = 'milestone' AND ref_id = ? AND id <> ? LIMIT 1", [String(row.ref_id), id]);
          if (dup) {
            stat.skipped++;
            continue;
          }
        }
        const values = def.cols.map((c) => {
          const v = row[c];
          return v === undefined ? null : (v as string | number | null);
        });
        if (!exists) {
          run(
            `INSERT INTO ${def.table} (${def.cols.join(',')}) VALUES (${def.cols.map(() => '?').join(',')})`,
            values,
          );
          stat.added++;
        } else if (strategy === 'overwrite') {
          const setCols = def.cols.filter((c) => c !== 'id');
          run(
            `UPDATE ${def.table} SET ${setCols.map((c) => c + ' = ?').join(', ')} WHERE id = ?`,
            [...setCols.map((c) => (row[c] === undefined ? null : (row[c] as string | number | null))), id],
          );
          stat.overwritten++;
        } else {
          stat.skipped++;
        }
      }
      perTable[def.key] = stat;
      added += stat.added;
      skipped += stat.skipped;
      overwritten += stat.overwritten;
    }
  });

  /* 媒体文件：已存在时 跳过 保留本机文件；覆盖 时用包内文件替换 */
  let mediaWritten = 0;
  for (const [k, v] of Object.entries(entries)) {
    if (!k.startsWith('media/') || k.endsWith('/')) continue;
    const base = path.basename(k);
    if (!base || base.includes('..')) continue;
    const target = path.join(mediaDir(), base);
    if (fs.existsSync(target) && strategy === 'skip') continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, v);
    mediaWritten++;
  }

  const strategyText = strategy === 'overwrite' ? '覆盖已有' : '跳过已有';
  writeAudit(
    ctx,
    '导入',
    '数据包',
    `导入「${manifest.scopeName || '数据包'}」：新增 ${added} 条、覆盖 ${overwritten} 条、跳过 ${skipped} 条 · 冲突策略：${strategyText}`,
    '导入',
  );
  return { kind: 'export', added, skipped, overwritten, perTable, preBackup: pre.name, scopeName: manifest.scopeName || '数据包' };
}

export { mediaUrl, uid };
