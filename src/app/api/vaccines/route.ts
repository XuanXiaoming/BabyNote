import { auditCtxFromRequest, get, run, stampStr, uid, writeAudit } from '@/lib/server/db';
import { fail, json, num, readJson, str } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

/** 桌面端：给宝宝新增疫苗项目 */
export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const babyId = str(body.babyId);
    if (!babyId || !get('SELECT id FROM babies WHERE id = ?', [babyId])) throw new Error('宝宝档案不存在');
    const name = str(body.name).trim();
    if (!name) throw new Error('请填写疫苗名称');
    if (name.length > 40) throw new Error('疫苗名称不能超过 40 个字');
    const month = num(body.month);
    if (month == null || !Number.isInteger(month) || month < 0 || month > 216) throw new Error('建议接种月龄需要是 0–216 的整数（0 表示出生时）');
    const dose = str(body.dose).trim().slice(0, 30);
    const note = str(body.note).trim().slice(0, 100);
    const maxSort = get<{ m: number }>('SELECT COALESCE(MAX(sort), 0) AS m FROM vaccines WHERE baby_id = ?', [babyId])?.m || 0;
    const id = uid();
    run('INSERT INTO vaccines (id, baby_id, name, dose, note, month, sort, done, done_date, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', [
      id,
      babyId,
      name,
      dose,
      note,
      month,
      maxSort + 1,
      0,
      null,
      stampStr(),
    ]);
    writeAudit(auditCtxFromRequest(req), '新增', '疫苗', name + (dose ? '（' + dose + '）' : '') + ' · ' + month + ' 月龄', '手动');
    return json({ id });
  } catch (e) {
    return fail(e);
  }
}
