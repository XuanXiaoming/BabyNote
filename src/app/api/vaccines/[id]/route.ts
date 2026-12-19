import { auditCtxFromRequest, get, run, todayStr, writeAudit } from '@/lib/server/db';
import { fail, json, num, readJson, str } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

interface VacRow {
  id: string;
  baby_id: string;
  name: string;
  dose: string;
  note: string;
  month: number;
  sort: number;
  done: number;
  done_date: string | null;
}

/** 编辑疫苗项 / 标记完成 / 取消完成 / 修改完成日期 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<VacRow>('SELECT * FROM vaccines WHERE id = ?', [id]);
    if (!row) throw new Error('疫苗项目不存在');
    const body = await readJson(req);
    const next = { ...row };
    const changes: string[] = [];
    if (body.name !== undefined) {
      const name = str(body.name).trim();
      if (!name) throw new Error('请填写疫苗名称');
      if (name.length > 40) throw new Error('疫苗名称不能超过 40 个字');
      if (name !== row.name) changes.push('名称改为「' + name + '」');
      next.name = name;
    }
    if (body.dose !== undefined) {
      const d = str(body.dose).trim().slice(0, 30);
      if (d !== row.dose) changes.push('剂次改为「' + (d || '无') + '」');
      next.dose = d;
    }
    if (body.note !== undefined) next.note = str(body.note).trim().slice(0, 100);
    if (body.month !== undefined) {
      const m = num(body.month);
      if (m == null || !Number.isInteger(m) || m < 0 || m > 216) throw new Error('建议接种月龄需要是 0–216 的整数');
      if (m !== row.month) changes.push('月龄改为 ' + m + ' 月龄');
      next.month = m;
    }
    let doneToggled: 'done' | 'undone' | null = null;
    if (body.done !== undefined) {
      const want = body.done ? 1 : 0;
      if (want !== row.done) doneToggled = want ? 'done' : 'undone';
      next.done = want;
      if (want) {
        const dd = body.doneDate !== undefined ? str(body.doneDate).trim() : row.done_date || todayStr();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dd)) throw new Error('完成日期格式不正确');
        if (dd > todayStr()) throw new Error('完成日期不能晚于今天');
        next.done_date = dd;
      } else {
        next.done_date = null;
      }
    } else if (body.doneDate !== undefined && row.done) {
      const dd = str(body.doneDate).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dd)) throw new Error('完成日期格式不正确');
      if (dd > todayStr()) throw new Error('完成日期不能晚于今天');
      if (dd !== row.done_date) changes.push('完成日期改为 ' + dd);
      next.done_date = dd;
    }
    run('UPDATE vaccines SET name = ?, dose = ?, note = ?, month = ?, done = ?, done_date = ? WHERE id = ?', [
      next.name,
      next.dose,
      next.note,
      next.month,
      next.done,
      next.done_date,
      id,
    ]);
    const ctx = auditCtxFromRequest(req);
    const label = next.name + (next.dose ? '（' + next.dose + '）' : '');
    if (doneToggled === 'done' && !changes.length) writeAudit(ctx, '完成', '疫苗', label + ' · 完成于 ' + next.done_date, '手动');
    else if (doneToggled === 'undone' && !changes.length) writeAudit(ctx, '取消完成', '疫苗', label + ' · 恢复为未完成', '手动');
    else writeAudit(ctx, '编辑', '疫苗', label + (changes.length ? '：' + changes.join('、') : ''), '手动');
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

/** 删除疫苗项目 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<VacRow>('SELECT * FROM vaccines WHERE id = ?', [id]);
    if (!row) throw new Error('疫苗项目不存在');
    run('DELETE FROM vaccines WHERE id = ?', [id]);
    writeAudit(auditCtxFromRequest(req), '删除', '疫苗', row.name + (row.dose ? '（' + row.dose + '）' : '') + ' · ' + row.month + ' 月龄', '手动');
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
