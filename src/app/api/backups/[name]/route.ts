import fs from 'node:fs';
import path from 'node:path';
import { backupsDir } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** 下载指定的备份 zip */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!/^backup-[0-9A-Za-z_-]+\.zip$/.test(name)) return new Response('Not Found', { status: 404 });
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
