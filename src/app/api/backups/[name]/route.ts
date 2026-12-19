import fs from 'node:fs';
import path from 'node:path';
import { auditCtxFromRequest, backupsDir, writeAudit } from '@/lib/server/db';
import { fail, json } from '@/lib/server/http';
import { BACKUP_NAME_RE, deleteBackup, listBackupFiles } from '@/lib/server/backup';

export const dynamic = 'force-dynamic';

/** 下载指定的备份 zip */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!BACKUP_NAME_RE.test(name)) return new Response('Not Found', { status: 404 });
  const p = path.join(backupsDir(), name);
  if (!fs.existsSync(p)) return new Response('Not Found', { status: 404 });
  const buf = fs.readFileSync(p);
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Content-Length': String(buf.length),
      'Cache-Control': 'no-store',
    },
  });
}

/** 删除指定的备份（zip + 元数据） */
export async function DELETE(req: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    const { name } = await params;
    const info = deleteBackup(name);
    writeAudit(auditCtxFromRequest(req), '删除', '备份', `删除备份 ${info.name}${info.createdAt ? '（' + info.createdAt + (info.note ? ' · ' + info.note : '') + '）' : ''}`, '系统');
    return json({ ok: true, backup: info, backups: listBackupFiles() });
  } catch (e) {
    return fail(e);
  }
}
