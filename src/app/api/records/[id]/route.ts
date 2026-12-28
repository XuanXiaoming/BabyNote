import { auditCtxFromRequest, get, removeMediaIfOrphan, run, stampStr, tx, writeAudit } from '@/lib/server/db';
import { fail, json, num, readJson, str } from '@/lib/server/http';
import { renumberBabyTeeth } from '@/lib/server/teeth';
import { typeMeta, type RecType } from '@/lib/data';

export const dynamic = 'force-dynamic';

interface RecRow {
  id: string;
  baby_id: string;
  date: string;
  time: string;
  type: string;
  title: string;
  detail: string;
  art: string | null;
  photo_media_id: string | null;
  photo_original_media_id: string | null;
  ref_id: string | null;
  source: string;
  height: number | null;
  weight: number | null;
  sleep_start: string | null;
  sleep_end: string | null;
  sleep_kind: string | null;
  sleep_wakes: number | null;
}

/** 编辑记录（备注、照片、标题、时间等；手机端只改备注与照片也走这里） */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<RecRow>('SELECT * FROM records WHERE id = ?', [id]);
    if (!row) throw new Error('记录不存在');
    if (row.type === 'tooth') throw new Error('出牙记录请在出牙表单里修改');
    const body = await readJson(req);
    const next: RecRow = { ...row };
    if (body.date !== undefined) {
      const d = str(body.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('记录日期格式不正确');
      next.date = d;
    }
    if (body.time !== undefined) {
      const t = str(body.time);
      if (row.type !== 'milestone') {
        if (!/^\d{2}:\d{2}$/.test(t)) throw new Error('记录时间格式不正确');
        next.time = t;
      }
    }
    if (row.type === 'milestone') next.time = '';
    if (body.title !== undefined) {
      const t = str(body.title).trim();
      if (!t) throw new Error('记录标题不能为空');
      next.title = t;
    }
    if (body.detail !== undefined) next.detail = str(body.detail).trim();
    if (body.art !== undefined) {
      const a = body.art === null ? '' : str(body.art).trim();
      if (a && !/^[a-z]+$/.test(a)) throw new Error('示例图类型不合法');
      next.art = a || null;
    }
    const oldMedias: Array<string | null> = [];
    if (body.photoMediaId !== undefined) {
      const m = body.photoMediaId === null ? null : str(body.photoMediaId).trim() || null;
      if (m && !get('SELECT id FROM media WHERE id = ?', [m])) throw new Error('照片不存在，请重新上传');
      if (m !== row.photo_media_id) oldMedias.push(row.photo_media_id);
      next.photo_media_id = m;
    }
    if (body.photoOriginalMediaId !== undefined) {
      const m = body.photoOriginalMediaId === null ? null : str(body.photoOriginalMediaId).trim() || null;
      if (m && !get('SELECT id FROM media WHERE id = ?', [m])) throw new Error('原图不存在，请重新上传');
      if (m !== (row.photo_original_media_id || null)) oldMedias.push(row.photo_original_media_id);
      next.photo_original_media_id = m;
    }
    if (body.sleep !== undefined && row.type === 'sleep') {
      if (body.sleep === null) {
        next.sleep_start = null;
        next.sleep_end = null;
        next.sleep_kind = null;
        next.sleep_wakes = null;
      } else if (typeof body.sleep === 'object') {
        const sl = body.sleep as Record<string, unknown>;
        const s = str(sl.start);
        const e = str(sl.end);
        const okDT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(e);
        const okT = /^\d{2}:\d{2}$/.test(s) && /^\d{2}:\d{2}$/.test(e);
        if (!okDT && !okT) throw new Error('请选择开始和结束日期时间');
        if (okDT && e <= s) throw new Error('结束时间需要晚于开始时间');
        if (okT && s === e) throw new Error('结束时间需要晚于开始时间');
        const k = str(sl.kind);
        const w = num(sl.wakes);
        next.sleep_start = s;
        next.sleep_end = e;
        next.sleep_kind = k === '小睡' || k === '夜睡' ? k : null;
        next.sleep_wakes = w != null ? Math.max(0, Math.min(12, Math.round(w))) : 0;
        if (okDT) {
          next.date = s.slice(0, 10);
          next.time = s.slice(11, 16);
        }
      }
    }
    if (row.type === 'growth') {
      if (body.height !== undefined) next.height = num(body.height);
      if (body.weight !== undefined) next.weight = num(body.weight);
      if (body.extra && typeof body.extra === 'object') {
        const ex = body.extra as Record<string, unknown>;
        if (body.height === undefined && num(ex.height) != null) next.height = num(ex.height);
        if (body.weight === undefined && num(ex.weight) != null) next.weight = num(ex.weight);
      }
    }
    if (row.type === 'growth' && (body.height !== undefined || body.weight !== undefined) && next.height == null && next.weight == null) {
      throw new Error('身高体重至少填写一项');
    }
    run('UPDATE records SET date = ?, time = ?, title = ?, detail = ?, art = ?, photo_media_id = ?, photo_original_media_id = ?, height = ?, weight = ?, sleep_start = ?, sleep_end = ?, sleep_kind = ?, sleep_wakes = ?, updated_at = ? WHERE id = ?', [
      next.date,
      next.time,
      next.title,
      next.detail,
      next.art,
      next.photo_media_id,
      next.photo_original_media_id,
      next.height,
      next.weight,
      next.sleep_start,
      next.sleep_end,
      next.sleep_kind,
      next.sleep_wakes,
      stampStr(),
      id,
    ]);
    /* 里程碑记录与里程碑项目保持一致：编辑时间线里的里程碑，里程碑页与详情同步更新 */
    if (row.type === 'milestone' && row.ref_id) {
      run('UPDATE milestones SET title = ?, date = ?, time = ?, note = ?, art = ?, photo_media_id = ?, photo_original_media_id = ? WHERE id = ?', [
        next.title,
        next.date,
        next.time,
        next.detail,
        next.art,
        next.photo_media_id,
        next.photo_original_media_id,
        row.ref_id,
      ]);
    }
    oldMedias.forEach((m) => {
      if (m && m !== next.photo_media_id && m !== next.photo_original_media_id) removeMediaIfOrphan(m);
    });
    if (row.type === 'milestone' && (next.title !== row.title || next.detail !== row.detail)) {
      writeAudit(auditCtxFromRequest(req), '编辑', '里程碑记录', '改为：' + next.title + (next.detail ? ' · ' + next.detail.slice(0, 26) : ''), '手动');
    } else {
      const changed: string[] = [];
      if (next.detail !== row.detail) changed.push('备注');
      if (next.photo_media_id !== row.photo_media_id) changed.push(next.photo_media_id ? '更换照片' : '移除照片');
      if (next.title !== row.title) changed.push('标题改为「' + next.title + '」');
      if (next.time !== row.time) changed.push('时间改为 ' + next.time);
      if (next.date !== row.date) changed.push('日期改为 ' + next.date);
      if (next.art !== row.art && next.art) changed.push('改用示例照片');
      if (next.height !== row.height || next.weight !== row.weight) changed.push('身高体重数据已更新');
      writeAudit(auditCtxFromRequest(req), '编辑', typeMeta(next.type as RecType).label + '记录', next.title + '：' + (changed.length ? changed.join('、') : '修改记录'), '手动');
    }
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

/** 删除记录：一并清理照片文件；里程碑记录会把项目恢复为未记录，出牙记录同步移除牙位记录 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<RecRow>('SELECT * FROM records WHERE id = ?', [id]);
    if (!row) throw new Error('记录不存在');
    const isMs = row.type === 'milestone' && !!row.ref_id;
    const isTooth = row.type === 'tooth' && !!row.ref_id;
    tx(() => {
      if (isMs && row.ref_id) {
        run("UPDATE milestones SET recorded = 0, date = '', time = '', note = '', art = NULL, photo_media_id = NULL, photo_original_media_id = NULL WHERE id = ?", [row.ref_id]);
      }
      if (isTooth && row.ref_id) {
        run('DELETE FROM teeth_records WHERE id = ?', [row.ref_id]);
      }
      run('DELETE FROM records WHERE id = ?', [id]);
      if (isTooth) renumberBabyTeeth(row.baby_id);
    });
    removeMediaIfOrphan(row.photo_media_id);
    removeMediaIfOrphan(row.photo_original_media_id);
    writeAudit(
      auditCtxFromRequest(req),
      '删除',
      typeMeta(row.type as RecType).label + '记录',
      row.title + (isMs ? ' · 项目恢复为未记录' : '') + (isTooth ? ' · 同步移除萌出记录' : ''),
      '手动',
    );
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
