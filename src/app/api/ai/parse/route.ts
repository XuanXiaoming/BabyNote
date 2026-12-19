import { get, todayStr, timeStr } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { parseRecordText, requireAiKey } from '@/lib/server/ai';

export const dynamic = 'force-dynamic';

/** 文本 → 结构化草稿（不写入数据库；由用户勾选确认后再逐条保存） */
export async function POST(req: Request) {
  try {
    const key = requireAiKey();
    const body = await readJson(req);
    const text = str(body.text).trim();
    if (!text) throw new Error('请先说话或输入文字');
    if (text.length > 2000) throw new Error('文字太长了（最多 2000 字），请精简后再试');
    let babyName = '';
    const babyId = str(body.babyId);
    if (babyId) {
      const b = get<{ name: string }>('SELECT name FROM babies WHERE id = ?', [babyId]);
      if (b) babyName = b.name;
    }
    const today = /^\d{4}-\d{2}-\d{2}$/.test(str(body.date)) ? str(body.date) : todayStr();
    const drafts = await parseRecordText(key, text, { today, now: timeStr(), babyName });
    return json({ drafts });
  } catch (e) {
    return fail(e);
  }
}
