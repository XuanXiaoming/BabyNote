import { buildState } from '@/lib/server/state';
import { fail, json } from '@/lib/server/http';
import { deviceIdFromRequest } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    return json(buildState(url.searchParams.get('babyId'), deviceIdFromRequest(req)));
  } catch (e) {
    return fail(e);
  }
}
