import fs from 'node:fs';
import { get, mediaPath } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

function stripExt(name: string, ext: string): string {
  if (ext && name.toLowerCase().endsWith(ext.toLowerCase())) return name.slice(0, -ext.length);
  return name.replace(/\.[a-z0-9]{1,8}$/i, '');
}

/** 读取媒体文件；图片内联显示，重要资料里的文件按类型选择内联预览或附件下载 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = get<{ id: string; mime: string; ext: string; size: number; original_name: string }>(
    'SELECT id, mime, ext, size, original_name FROM media WHERE id = ?',
    [id],
  );
  if (!row) return new Response('Not Found', { status: 404 });
  const p = mediaPath(row);
  if (!fs.existsSync(p)) return new Response('Not Found', { status: 404 });
  const buf = fs.readFileSync(p);
  const mime = (row.mime || 'application/octet-stream').toLowerCase();
  const isImage = /^image\/(jpeg|png|webp|gif)$/.test(mime);
  if (isImage) {
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': row.mime,
        'Content-Length': String(buf.length),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  /* 非图片：优先用所属重要资料的标题 + 原扩展名作为文件名 */
  const doc = get<{ title: string }>(
    'SELECT d.title FROM baby_docs d WHERE d.media_id = ? ORDER BY d.created_at ASC LIMIT 1',
    [id],
  );
  const base = ((doc && doc.title) || stripExt(row.original_name || '', row.ext) || '资料').trim() || '资料';
  const fileName = base + row.ext;
  const previewable = mime === 'application/pdf' || mime.startsWith('text/plain') || mime.startsWith('text/csv') || mime.startsWith('application/json');
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': row.mime || 'application/octet-stream',
      'Content-Length': String(buf.length),
      'Content-Disposition': (previewable ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(fileName),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
