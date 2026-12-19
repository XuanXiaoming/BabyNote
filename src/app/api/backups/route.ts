import { auditCtxFromRequest, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { createBackup, listBackupFiles } from '@/lib/server/backup';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return json({ backups: listBackupFiles() });
  } catch (e) {
    return fail(e);
  }
}

/** 立即备份（手动）：生成 zip 快照，保留最新 3 份 */
export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const note = str(body.note).trim() || '手动备份';
    const info = createBackup('手动触发');
    writeAudit(auditCtxFromRequest(req), '备份', '全量备份', `手动触发备份成功（${info.name}）· 保留最近 3 份，更旧的自动清理`, '系统');
    return json({ backup: info, backups: listBackupFiles() });
  } catch (e) {
    return fail(e);
  }
}
