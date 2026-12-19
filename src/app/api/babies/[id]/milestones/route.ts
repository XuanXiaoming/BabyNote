import { all, auditCtxFromRequest, get, run, uid, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { normalizeTitle } from '@/lib/data';

export const dynamic = 'force-dynamic';

/** 给宝宝添加自定义里程碑项目（同宝宝下名称不可重复） */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: babyId } = await params;
    if (!get('SELECT id FROM babies WHERE id = ?', [babyId])) throw new Error('宝宝档案不存在');
    const body = await readJson(req);
    const title = str(body.title).trim();
    const age = str(body.age).trim() || '12 月龄';
    if (!title) throw new Error('请填写项目名称');
    if (title.length > 30) throw new Error('项目名称不能超过 30 个字');
    const existing = all<{ title: string }>('SELECT title FROM milestones WHERE baby_id = ?', [babyId]);
    if (existing.some((x) => normalizeTitle(x.title) === normalizeTitle(title))) throw new Error('已经有「' + title + '」这个项目了，不能重复添加');
    const seq = existing.length + 1;
    const id = uid();
    run('INSERT INTO milestones (id, baby_id, seq, title, age, group_name) VALUES (?,?,?,?,?,?)', [id, babyId, seq, title, age, '自定义']);
    writeAudit(auditCtxFromRequest(req), '新增', '里程碑项目', title + ' · ' + age, '手动');
    return json({ id });
  } catch (e) {
    return fail(e);
  }
}
