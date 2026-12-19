import { auditCtxFromRequest, get, removeMediaIfOrphan, run, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<{ id: string; baby_id: string; title: string; media_id: string }>('SELECT * FROM baby_docs WHERE id = ?', [id]);
    if (!row) throw new Error('图片不存在');
    const body = await readJson(req);
    const title = str(body.title).trim().slice(0, 30);
    run('UPDATE baby_docs SET title = ? WHERE id = ?', [title, id]);
    writeAudit(auditCtxFromRequest(req), '修改', '宝宝档案图片', '标题改为「' + (title || '未命名图片') + '」', '手动');
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

/** 删除档案图片：数据库行与磁盘图片文件一起删除 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<{ id: string; baby_id: string; title: string; media_id: string }>('SELECT * FROM baby_docs WHERE id = ?', [id]);
    if (!row) throw new Error('图片不存在');
    run('DELETE FROM baby_docs WHERE id = ?', [id]);
    removeMediaIfOrphan(row.media_id);
    writeAudit(auditCtxFromRequest(req), '删除', '宝宝档案图片', row.title || '未命名图片', '手动');
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
