import { auditCtxFromRequest, get, timeStr, todayStr, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { addTeeth } from '@/lib/server/teeth';
import { toothShort } from '@/lib/data';

export const dynamic = 'force-dynamic';

/** 新增萌出记录：可一次记录同一时间萌出的多颗牙，自动编号为第 N 颗 / 第 N-M 颗（同时） */
export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const babyId = str(body.babyId);
    if (!babyId || !get('SELECT id FROM babies WHERE id = ?', [babyId])) throw new Error('宝宝档案不存在');
    const idx = Array.isArray(body.idx) ? body.idx.map((n) => Number(n)) : [];
    if (!idx.length) throw new Error('请选择要记录的牙位');
    const { toothId, ord } = addTeeth(babyId, idx);
    const sorted = idx.slice().sort((a, b) => a - b);
    const names = sorted.map(toothShort);
    const label = sorted.length > 1 ? `第 ${ord} 颗（同时）` : `第 ${ord} 颗`;
    writeAudit(auditCtxFromRequest(req), '新增', '出牙记录', label + ' ' + names.join('、') + ' · ' + todayStr(), '手动');
    return json({ id: toothId, ord, time: timeStr() });
  } catch (e) {
    return fail(e);
  }
}
