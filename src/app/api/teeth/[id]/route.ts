import { auditCtxFromRequest, get, run, tx, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { renumberBabyTeeth } from '@/lib/server/teeth';

export const dynamic = 'force-dynamic';

interface ToothRow {
  id: string;
  baby_id: string;
  ord: string;
  date: string;
  time: string;
  note: string;
}

/** 修改萌出日期 / 备注 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<ToothRow>('SELECT * FROM teeth_records WHERE id = ?', [id]);
    if (!row) throw new Error('萌出记录不存在');
    const body = await readJson(req);
    const date = body.date !== undefined ? str(body.date).trim() : row.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('日期格式不正确');
    const note = body.note !== undefined ? str(body.note).trim() : row.note;
    tx(() => {
      run('UPDATE teeth_records SET date = ?, note = ? WHERE id = ?', [date, note, id]);
      run("UPDATE records SET date = ?, time = ? WHERE ref_id = ? AND type = 'tooth'", [date, row.time, id]);
      renumberBabyTeeth(row.baby_id);
    });
    if (date !== row.date) writeAudit(auditCtxFromRequest(req), '修改', '出牙记录', '萌出日期改为 ' + date, '手动');
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

/** 删除萌出记录：同步删除对应的时间线记录与时间线缩略图引用，并重排剩余牙位序号 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<ToothRow>('SELECT * FROM teeth_records WHERE id = ?', [id]);
    if (!row) throw new Error('萌出记录不存在');
    tx(() => {
      run('DELETE FROM teeth_records WHERE id = ?', [id]);
      run("DELETE FROM records WHERE ref_id = ? AND type = 'tooth'", [id]);
      renumberBabyTeeth(row.baby_id);
    });
    writeAudit(auditCtxFromRequest(req), '删除', '出牙记录', '删除一条萌出记录', '手动');
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
