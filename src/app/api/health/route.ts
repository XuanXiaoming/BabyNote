import { get } from '@/lib/server/db';
import { json } from '@/lib/server/http';
import { stampStr } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    get('SELECT 1 AS ok');
    return json({ ok: true, db: 'ok', time: stampStr() });
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : 'db error' }, { status: 503 });
  }
}
