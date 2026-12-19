import { auditCtxFromRequest, createBaby, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { mapBaby } from '@/lib/server/state';
import { todayStr } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const name = str(body.name).trim();
    if (!name) throw new Error('请填写宝宝昵称');
    if (name.length > 20) throw new Error('宝宝昵称不能超过 20 个字');
    const birthDate = str(body.birthDate).trim();
    if (birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) throw new Error('出生日期格式不正确');
    if (birthDate && birthDate > todayStr()) throw new Error('出生日期不能晚于今天');
    const row = createBaby({ name, gender: str(body.gender), bloodType: str(body.bloodType), birthDate, avatarArt: str(body.avatarArt) });
    writeAudit(auditCtxFromRequest(req), '新增', '宝宝', '添加宝宝 ' + name, '手动');
    return json({ baby: mapBaby(row) });
  } catch (e) {
    return fail(e);
  }
}
