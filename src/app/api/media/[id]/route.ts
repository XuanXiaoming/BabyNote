import fs from 'node:fs';
import { get, mediaPath } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** 读取媒体文件（图片）；文件名与数据库里的 id 一一对应，不存在路径穿越问题 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = get<{ id: string; mime: string; ext: string; size: number }>('SELECT id, mime, ext, size FROM media WHERE id = ?', [id]);
  if (!row) return new Response('Not Found', { status: 404 });
  const p = mediaPath(row);
  if (!fs.existsSync(p)) return new Response('Not Found', { status: 404 });
  const buf = fs.readFileSync(p);
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': row.mime,
      'Content-Length': String(buf.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
