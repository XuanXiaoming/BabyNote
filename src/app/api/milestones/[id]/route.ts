import { all, auditCtxFromRequest, get, removeMediaIfOrphan, run, stampStr, todayStr, tx, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { normalizeTitle } from '@/lib/data';

export const dynamic = 'force-dynamic';

interface MsRow {
  id: string;
  baby_id: string;
  title: string;
  age: string;
  recorded: number;
  date: string;
  time: string;
  note: string;
  art: string | null;
  photo_media_id: string | null;
  photo_original_media_id: string | null;
}

/** 编辑里程碑项目：改名 / 改月龄 / 添加·更换·移除照片，已记录的里程碑记录同步更新 */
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

    /* 里程碑记录时间与备注（详情编辑）：日期不晚于今天，时间 HH:MM */
    let nextDate = item.date || '';
    if (body.date !== undefined) {
      const d = str(body.date).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('请选择日期');
      if (d > todayStr()) throw new Error('日期不能晚于今天');
      nextDate = d;
    }
    /* 里程碑记录只记日期，不再保存 / 校验小时分钟（旧记录的时间在保存时一并清空） */
    const nextTime = '';
    const nextNote = body.note !== undefined ? str(body.note).trim().slice(0, 300) : item.note || '';

    let nextPhoto: string | null | undefined;
    if (body.photoMediaId !== undefined) {
      const m = body.photoMediaId === null ? null : str(body.photoMediaId).trim() || null;
      if (m && !get('SELECT id FROM media WHERE id = ?', [m])) throw new Error('照片不存在，请重新上传');
      nextPhoto = m;
    }
    let nextOrigPhoto: string | null | undefined;
    if (body.photoOriginalMediaId !== undefined) {
      const m = body.photoOriginalMediaId === null ? null : str(body.photoOriginalMediaId).trim() || null;
      if (m && !get('SELECT id FROM media WHERE id = ?', [m])) throw new Error('原图不存在，请重新上传');
      nextOrigPhoto = m;
    }
    let nextArt: string | null | undefined;
    if (body.art !== undefined) {
      const a = body.art === null ? '' : str(body.art).trim();
      if (a && !/^[a-z]+$/.test(a)) throw new Error('示例图类型不合法');
      nextArt = a || null;
    }
    const photo = nextPhoto !== undefined ? nextPhoto : item.photo_media_id;
    const origPhoto = nextOrigPhoto !== undefined ? nextOrigPhoto : item.photo_original_media_id || null;
    const art = nextArt !== undefined ? nextArt : item.art || null;
    const metaChanged = title !== item.title || age !== item.age;
    const photoChanged = photo !== item.photo_media_id || origPhoto !== (item.photo_original_media_id || null) || art !== (item.art || null);
    const timeChanged = nextDate !== (item.date || '') || (item.time || '') !== '';
    const noteChanged = nextNote !== (item.note || '');
    const now = stampStr();
    tx(() => {
      run('UPDATE milestones SET title = ?, age = ?, date = ?, time = ?, note = ?, art = ?, photo_media_id = ?, photo_original_media_id = ? WHERE id = ?', [
        title,
        age,
        nextDate,
        nextTime,
        nextNote,
        art,
        photo,
        origPhoto,
        id,
      ]);
      run("UPDATE records SET title = ?, date = ?, time = ?, detail = ?, art = ?, photo_media_id = ?, photo_original_media_id = ?, updated_at = ? WHERE ref_id = ? AND type = 'milestone'", [
        title,
        nextDate,
        nextTime,
        nextNote,
        art,
        photo,
        origPhoto,
        now,
        id,
      ]);
    });
    if (item.photo_media_id && item.photo_media_id !== photo) removeMediaIfOrphan(item.photo_media_id);
    if (item.photo_original_media_id && item.photo_original_media_id !== origPhoto) removeMediaIfOrphan(item.photo_original_media_id);
    if (metaChanged) writeAudit(auditCtxFromRequest(req), '修改', '里程碑项目', item.title + ' → ' + title + ' · ' + age, '手动');
    if (photoChanged) {
      const what = photo ? '更换了照片' : art ? '改用示例照片' : '移除了照片';
      writeAudit(auditCtxFromRequest(req), '修改', '里程碑记录', item.title + ' · ' + what, '手动');
    }
    if (timeChanged || noteChanged) {
      const parts: string[] = [];
      if (timeChanged) parts.push('日期改为 ' + nextDate);
      if (noteChanged) parts.push('备注已更新');
      writeAudit(auditCtxFromRequest(req), '编辑', '里程碑记录', item.title + ' · ' + parts.join('、'), '手动');
    }
    return json({ ok: true, title, age, date: nextDate, time: nextTime, note: nextNote, photoMediaId: photo, photoOriginalMediaId: origPhoto, art });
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
    const recs = all<{ id: string; photo_media_id: string | null; photo_original_media_id: string | null }>("SELECT id, photo_media_id, photo_original_media_id FROM records WHERE ref_id = ? AND type = 'milestone'", [id]);
    tx(() => {
      run("DELETE FROM records WHERE ref_id = ? AND type = 'milestone'", [id]);
      run('DELETE FROM milestones WHERE id = ?', [id]);
    });
    const mediaIds = new Set<string>();
    if (item.photo_media_id) mediaIds.add(item.photo_media_id);
    if (item.photo_original_media_id) mediaIds.add(item.photo_original_media_id);
    recs.forEach((r) => {
      if (r.photo_media_id) mediaIds.add(r.photo_media_id);
      if (r.photo_original_media_id) mediaIds.add(r.photo_original_media_id);
    });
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
