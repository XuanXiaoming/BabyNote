import { auditCtxFromRequest, get, run, stampStr, uid, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { mapDoc } from '@/lib/server/state';

export const dynamic = 'force-dynamic';

/** 给宝宝档案添加一份重要资料（图片 / PDF / 文档等任意文件） */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: babyId } = await params;
    const baby = get<{ id: string; name: string }>('SELECT id, name FROM babies WHERE id = ?', [babyId]);
    if (!baby) throw new Error('宝宝档案不存在');
    const body = await readJson(req);
    const mediaId = str(body.mediaId).trim();
    if (!mediaId || !get('SELECT id FROM media WHERE id = ?', [mediaId])) throw new Error('请先上传文件');
    const title = str(body.title).trim().slice(0, 30);
    const id = uid();
    const now = stampStr();
    run('INSERT INTO baby_docs (id, baby_id, title, media_id, created_at) VALUES (?,?,?,?,?)', [id, babyId, title, mediaId, now]);
    writeAudit(auditCtxFromRequest(req), '新增', '重要资料', baby.name + '：' + (title || '未命名资料'), '手动');
    return json({ doc: mapDoc({ id, baby_id: babyId, title, media_id: mediaId, created_at: now }) });
  } catch (e) {
    return fail(e);
  }
}
