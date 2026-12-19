import { all } from '@/lib/server/db';
import { fail, json } from '@/lib/server/http';
import { mapAuditRow } from '@/lib/server/state';

export const dynamic = 'force-dynamic';

/** 审计日志按需加载（桌面端审计页 / 手机端审计层打开时才请求，不再随首屏 /api/state 一起下发） */
export async function GET() {
  try {
    const audit = all('SELECT * FROM audit_logs ORDER BY time DESC, rowid DESC LIMIT 500').map(mapAuditRow);
    return json({ audit });
  } catch (e) {
    return fail(e);
  }
}
