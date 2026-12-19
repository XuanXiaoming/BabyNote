import fs from 'node:fs';
import path from 'node:path';
import { MIME_EXT, mediaDir, mediaPath, run, stampStr, uid } from '@/lib/server/db';
import { fail, json } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 8 * 1024 * 1024;

/** 上传图片（照片 / 头像 / 出生证明等），返回媒体 id 与访问地址 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) throw new Error('没有收到图片文件');
    const mime = (file.type || '').toLowerCase();
    const ext = MIME_EXT[mime];
    if (!ext) throw new Error('只支持 JPG、PNG、WebP、GIF 图片');
    if (file.size > MAX_BYTES) throw new Error('图片超过 8 MB 限制，请换一张小一点的图片');
    if (file.size === 0) throw new Error('图片文件为空');
    const id = uid();
    const buf = Buffer.from(await file.arrayBuffer());
    fs.mkdirSync(mediaDir(), { recursive: true });
    fs.writeFileSync(mediaPath({ id, ext }), buf);
    run('INSERT INTO media (id, mime, ext, size, original_name, created_at) VALUES (?,?,?,?,?,?)', [
      id,
      mime,
      ext,
      buf.length,
      String(file.name || '').slice(0, 120),
      stampStr(),
    ]);
    return json({ id, url: '/api/media/' + id, mime, size: buf.length });
  } catch (e) {
    return fail(e);
  }
}
