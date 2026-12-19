import { auditCtxFromRequest } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { restoreBackup } from '@/lib/server/backup';

export const dynamic = 'force-dynamic';

/** 从备份恢复：先自动做一份当前快照，再全量替换数据库与媒体 */
export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const name = str(body.name).trim();
    if (!name) throw new Error('请选择要恢复的备份');
    const result = restoreBackup(name, auditCtxFromRequest(req));
    return json(result);
  } catch (e) {
    return fail(e);
  }
}
