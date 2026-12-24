import { auditCtxFromRequest, get, removeMediaIfOrphan, run, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

interface DocRow {
  id: string;
  baby_id: string;
  title: string;
  media_id: string;
}

function cleanTitle(raw: string, ext: string): string {
  let t = raw.trim();
  /* 更名只改文件名本体，不能更改 / 重复带文件后缀 */
  if (ext && t.toLowerCase().endsWith(ext.toLowerCase())) t = t.slice(0, -ext.length).trim();
  return t.slice(0, 30);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<DocRow>('SELECT * FROM baby_docs WHERE id = ?', [id]);
    if (!row) throw new Error('资料不存在');
    const media = get<{ ext: string }>('SELECT ext FROM media WHERE id = ?', [row.media_id]);
    const body = await readJson(req);
    const title = cleanTitle(str(body.title), media?.ext || '');
    run('UPDATE baby_docs SET title = ? WHERE id = ?', [title, id]);
    writeAudit(auditCtxFromRequest(req), '修改', '重要资料', '更名为「' + (title || '未命名资料') + (media?.ext || '') + '」', '手动');
    return json({ ok: true, title });
  } catch (e) {
    return fail(e);
  }
}

/** 删除重要资料：数据库行与磁盘文件一起删除 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<DocRow>('SELECT * FROM baby_docs WHERE id = ?', [id]);
    if (!row) throw new Error('资料不存在');
    run('DELETE FROM baby_docs WHERE id = ?', [id]);
    removeMediaIfOrphan(row.media_id);
    writeAudit(auditCtxFromRequest(req), '删除', '重要资料', row.title || '未命名资料', '手动');
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
