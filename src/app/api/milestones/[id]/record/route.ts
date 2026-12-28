import { all, auditCtxFromRequest, get, removeMediaIfOrphan, run, stampStr, timeStr, todayStr, tx, uid, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

interface MsRow {
  id: string;
  baby_id: string;
  title: string;
  age: string;
  group_name: string;
  recorded: number;
}

/** 记录一个里程碑（固定项目，每个宝宝只能记录一次；仅支持照片，不落视频） */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const item = get<MsRow>('SELECT * FROM milestones WHERE id = ?', [id]);
    if (!item) throw new Error('里程碑项目不存在');
    if (item.recorded) throw new Error('「' + item.title + '」已经记录过了，不能重复添加');
    const body = await readJson(req);
    const date = str(body.date).trim() || todayStr();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('请选择日期');
    if (date > todayStr()) throw new Error('日期不能晚于今天');
    const art = str(body.art).trim() || null;
    if (art && !/^[a-z]+$/.test(art)) throw new Error('示例图类型不合法');
    const photoMediaId = str(body.photoMediaId).trim() || null;
    if (photoMediaId && !get('SELECT id FROM media WHERE id = ?', [photoMediaId])) throw new Error('照片不存在，请重新上传');
    const photoOriginalMediaId = str(body.photoOriginalMediaId).trim() || null;
    if (photoOriginalMediaId && !get('SELECT id FROM media WHERE id = ?', [photoOriginalMediaId])) throw new Error('原图不存在，请重新上传');
    const note = str(body.note).trim();
    const finalNote = note || item.age + ' · ' + item.group_name + ' · 已达成';
    /* 里程碑记录只记日期，不记小时 / 分钟 */
    const tm = '';
    const now = stampStr();
    /* 校验与写入放在同一个事务里：并发 / 连点两次时，第二次进入事务会看到 recorded = 1 或唯一索引冲突，不会重复插入 */
    tx(() => {
      const cur = get<MsRow>('SELECT * FROM milestones WHERE id = ?', [id]);
      if (!cur) throw new Error('里程碑项目不存在');
      if (cur.recorded) throw new Error('「' + cur.title + '」已经记录过了，不能重复添加');
      const already = get<{ id: string }>("SELECT id FROM records WHERE type = 'milestone' AND ref_id = ? LIMIT 1", [id]);
      if (already) throw new Error('「' + cur.title + '」已经记录过了，不能重复添加');
      run('UPDATE milestones SET recorded = 1, date = ?, time = ?, note = ?, art = ?, photo_media_id = ?, photo_original_media_id = ? WHERE id = ? AND recorded = 0', [
        date,
        tm,
        finalNote,
        art,
        photoMediaId,
        photoOriginalMediaId,
        id,
      ]);
      run(
        'INSERT INTO records (id, baby_id, date, time, type, title, detail, art, photo_media_id, photo_original_media_id, ref_id, source, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [uid(), item.baby_id, date, tm, 'milestone', item.title, finalNote, art, photoMediaId, photoOriginalMediaId, item.id, '手动', now, now],
      );
    });
    writeAudit(auditCtxFromRequest(req), '新增', '里程碑记录', item.title + (photoMediaId || art ? ' · 含照片' : '') + ' · ' + date, '手动');
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

/** 清除里程碑记录：保留固定项目卡片本身，把用户记录的照片、时间与备注全部清掉，恢复为“未记录”可重新记录 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const item = get<{ id: string; title: string; recorded: number; photo_media_id: string | null; photo_original_media_id: string | null }>('SELECT id, title, recorded, photo_media_id, photo_original_media_id FROM milestones WHERE id = ?', [id]);
    if (!item) throw new Error('里程碑项目不存在');
    if (!item.recorded) throw new Error('这个里程碑还没有记录');
    const recs = all<{ id: string; photo_media_id: string | null; photo_original_media_id: string | null }>("SELECT id, photo_media_id, photo_original_media_id FROM records WHERE ref_id = ? AND type = 'milestone'", [id]);
    tx(() => {
      run("DELETE FROM records WHERE ref_id = ? AND type = 'milestone'", [id]);
      run("UPDATE milestones SET recorded = 0, date = '', time = '', note = '', art = NULL, photo_media_id = NULL, photo_original_media_id = NULL WHERE id = ?", [id]);
    });
    const mediaIds = new Set<string>();
    if (item.photo_media_id) mediaIds.add(item.photo_media_id);
    if (item.photo_original_media_id) mediaIds.add(item.photo_original_media_id);
    recs.forEach((r) => {
      if (r.photo_media_id) mediaIds.add(r.photo_media_id);
      if (r.photo_original_media_id) mediaIds.add(r.photo_original_media_id);
    });
    mediaIds.forEach((m) => removeMediaIfOrphan(m));
    writeAudit(auditCtxFromRequest(req), '清除', '里程碑记录', item.title + ' · 已清除图片、时间与备注（保留里程碑卡片）', '手动');
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
