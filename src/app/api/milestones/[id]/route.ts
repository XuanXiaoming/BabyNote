import { all, auditCtxFromRequest, get, removeMediaIfOrphan, run, tx, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { normalizeTitle } from '@/lib/data';

export const dynamic = 'force-dynamic';

interface MsRow {
  id: string;
  baby_id: string;
  title: string;
  age: string;
  recorded: number;
  photo_media_id: string | null;
}

/** 编辑里程碑项目：改名 / 改月龄，已记录的里程碑记录标题同步更新 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const item = get<MsRow>('SELECT * FROM milestones WHERE id = ?', [id]);
    if (!item) throw new Error('里程碑项目不存在');
    const body = await readJson(req);
    const title = body.title !== undefined ? str(body.title).trim() : item.title;
    const age = body.age !== undefined ? str(body.age).trim() || item.age : item.age;
    if (!title) throw new Error('项目名称不能为空');
    if (title.length > 30) throw new Error('项目名称不能超过 30 个字');
    const others = all<{ id: string; title: string }>('SELECT id, title FROM milestones WHERE baby_id = ?', [item.baby_id]);
    if (others.some((x) => x.id !== id && normalizeTitle(x.title) === normalizeTitle(title))) throw new Error('已经有同名项目了，不能重复');
    tx(() => {
      run('UPDATE milestones SET title = ?, age = ? WHERE id = ?', [title, age, id]);
      run("UPDATE records SET title = ?, updated_at = datetime('now','localtime') WHERE ref_id = ? AND type = 'milestone'", [title, id]);
    });
    writeAudit(auditCtxFromRequest(req), '修改', '里程碑项目', item.title + ' → ' + title + ' · ' + age, '手动');
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

/** 删除里程碑项目：同时移除它的里程碑记录与照片文件 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const item = get<MsRow>('SELECT * FROM milestones WHERE id = ?', [id]);
    if (!item) throw new Error('里程碑项目不存在');
    const recs = all<{ id: string; photo_media_id: string | null }>("SELECT id, photo_media_id FROM records WHERE ref_id = ? AND type = 'milestone'", [id]);
    tx(() => {
      run("DELETE FROM records WHERE ref_id = ? AND type = 'milestone'", [id]);
      run('DELETE FROM milestones WHERE id = ?', [id]);
    });
    const mediaIds = new Set<string>();
    if (item.photo_media_id) mediaIds.add(item.photo_media_id);
    recs.forEach((r) => r.photo_media_id && mediaIds.add(r.photo_media_id));
    mediaIds.forEach((m) => removeMediaIfOrphan(m));
    writeAudit(
      auditCtxFromRequest(req),
      '删除',
      '里程碑项目',
      item.recorded ? '删除已记录项目「' + item.title + '」及其里程碑记录' : item.title,
      '手动',
    );
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
