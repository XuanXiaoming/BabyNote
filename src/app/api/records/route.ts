import { auditCtxFromRequest, get, run, stampStr, timeStr, todayStr, uid, writeAudit } from '@/lib/server/db';
import { fail, json, num, readJson, str } from '@/lib/server/http';
import { typeMeta, type RecType } from '@/lib/data';

export const dynamic = 'force-dynamic';

const ALLOWED: RecType[] = ['feed', 'sleep', 'diaper', 'growth', 'note'];

function mapSource(v: unknown): string {
  const s = str(v);
  if (s === 'AI' || s === 'ai') return 'AI';
  if (s === '导入') return '导入';
  return '手动';
}

/** 新增一条记录（喂养 / 睡眠 / 拉便 / 身高体重 / 备注），写入 SQLite 并记审计 */
export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const babyId = str(body.babyId);
    if (!babyId || !get('SELECT id FROM babies WHERE id = ?', [babyId])) throw new Error('宝宝档案不存在');
    const type = str(body.type) as RecType;
    if (ALLOWED.indexOf(type) === -1) throw new Error('不支持的记录类型');
    let date = str(body.date) || todayStr();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('记录日期格式不正确');
    let time = str(body.time) || timeStr();
    if (!/^\d{2}:\d{2}$/.test(time)) throw new Error('记录时间格式不正确');
    const title = str(body.title).trim();
    if (!title) throw new Error('记录标题不能为空');
    const detail = str(body.detail).trim();
    const art = str(body.art).trim() || null;
    const photoMediaId = str(body.photoMediaId).trim() || null;
    if (photoMediaId && !get('SELECT id FROM media WHERE id = ?', [photoMediaId])) throw new Error('照片不存在，请重新上传');
    const photoOriginalMediaId = str(body.photoOriginalMediaId).trim() || null;
    if (photoOriginalMediaId && !get('SELECT id FROM media WHERE id = ?', [photoOriginalMediaId])) throw new Error('原图不存在，请重新上传');
    if (art && !/^[a-z]+$/.test(art)) throw new Error('示例图类型不合法');
    let height: number | null = null;
    let weight: number | null = null;
    if (type === 'growth') {
      const extra = (body.extra && typeof body.extra === 'object' ? body.extra : {}) as Record<string, unknown>;
      const h = num(body.height ?? extra.height);
      const w = num(body.weight ?? extra.weight);
      if (h != null && h > 0) height = h;
      if (w != null && w > 0) weight = w;
      if (height == null && weight == null) throw new Error('身高体重至少填写一项');
    }
    /* 睡眠结构化字段：开始 / 结束 / 小睡或夜睡 / 起夜次数；备注 detail 可以保持为空 */
    let sleepStart: string | null = null;
    let sleepEnd: string | null = null;
    let sleepKind: string | null = null;
    let sleepWakes: number | null = null;
    if (type === 'sleep' && body.sleep && typeof body.sleep === 'object') {
      const sl = body.sleep as Record<string, unknown>;
      const s = str(sl.start);
      const e = str(sl.end);
      const okDT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(e);
      const okT = /^\d{2}:\d{2}$/.test(s) && /^\d{2}:\d{2}$/.test(e) && s !== e;
      if ((okDT && e > s) || okT) {
        sleepStart = s;
        sleepEnd = e;
        const k = str(sl.kind);
        sleepKind = k === '小睡' || k === '夜睡' ? k : null;
        const w = num(sl.wakes);
        sleepWakes = w != null ? Math.max(0, Math.min(12, Math.round(w))) : 0;
        /* 睡眠记录的 date / time 以开始日期时间为准（跨夜记录归到开始日） */
        if (okDT) {
          date = s.slice(0, 10);
          time = s.slice(11, 16);
        }
      } else {
        throw new Error('请填写正确的开始和结束日期时间');
      }
    }
    /* 里程碑记录只有日期，不写小时分钟 */
    if (type === 'milestone') time = '';
    const source = mapSource(body.source);
    const id = uid();
    const now = stampStr();
    run(
      'INSERT INTO records (id, baby_id, date, time, type, title, detail, art, photo_media_id, photo_original_media_id, ref_id, source, height, weight, sleep_start, sleep_end, sleep_kind, sleep_wakes, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [id, babyId, date, time, type, title, detail, art, photoMediaId, photoOriginalMediaId, null, source, height, weight, sleepStart, sleepEnd, sleepKind, sleepWakes, now, now],
    );
    const summary = title + (detail ? ' · ' + detail.slice(0, 26) : '');
    writeAudit(auditCtxFromRequest(req), '新增', typeMeta(type).label + '记录', summary, source === 'AI' ? 'AI' : '手动');
    return json({ id });
  } catch (e) {
    return fail(e);
  }
}
