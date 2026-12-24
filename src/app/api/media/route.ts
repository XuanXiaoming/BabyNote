import fs from 'node:fs';
import path from 'node:path';
import { MIME_EXT, mediaDir, mediaPath, run, stampStr, uid } from '@/lib/server/db';
import { fail, json } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** 可直接在浏览器里打开预览的非图片类型（其余文件一律按附件下载，避免同源执行风险） */
const INLINE_FILE_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

/** 上传媒体：照片 / 重要资料图片走图片通道（8 MB）；其他任意文件走文件通道（20 MB） */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) throw new Error('没有收到文件');
    const mime = (file.type || '').toLowerCase();
    const ext = MIME_EXT[mime];
    const rawName = String(file.name || '').slice(0, 180);

    if (ext) {
      /* 图片（JPG / PNG / WebP / GIF） */
      if (file.size > MAX_IMAGE_BYTES) throw new Error('图片超过 8 MB 限制，请换一张小一点的图片');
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
        rawName,
        stampStr(),
      ]);
      return json({ id, url: '/api/media/' + id, mime, size: buf.length });
    }

    /* 重要资料文件（PDF / Word / Excel / 文本 / 压缩包等任意文件） */
    if (rawName && /\.(jpe?g|png|webp|gif)$/i.test(rawName) && /^image\//.test(mime)) {
      throw new Error('只支持 JPG、PNG、WebP、GIF 图片');
    }
    if (file.size > MAX_FILE_BYTES) throw new Error('文件超过 20 MB 限制，请压缩后再上传');
    if (file.size === 0) throw new Error('文件内容为空');
    const rawExt = (path.extname(rawName) || '').toLowerCase();
    const fileExt = /^\.[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : '.bin';
    const storedMime = INLINE_FILE_MIME[fileExt] || 'application/octet-stream';
    const id = uid();
    const buf = Buffer.from(await file.arrayBuffer());
    fs.mkdirSync(mediaDir(), { recursive: true });
    fs.writeFileSync(mediaPath({ id, ext: fileExt }), buf);
    run('INSERT INTO media (id, mime, ext, size, original_name, created_at) VALUES (?,?,?,?,?,?)', [
      id,
      storedMime,
      fileExt,
      buf.length,
      rawName || '文件' + fileExt,
      stampStr(),
    ]);
    return json({ id, url: '/api/media/' + id, mime: storedMime, size: buf.length });
  } catch (e) {
    return fail(e);
  }
}
