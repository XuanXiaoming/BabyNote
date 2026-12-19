import { auditCtxFromRequest, deviceIdFromRequest, setDeviceName, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { getSettingsPublic } from '@/lib/server/state';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request) {
  try {
    const body = await readJson(req);
    if (body.deviceName !== undefined) {
      const name = str(body.deviceName).trim();
      if (!name) throw new Error('设备名不能为空');
      if (name.length > 30) throw new Error('设备名不能超过 30 个字');
      /* 设备名称按设备保存：只影响当前这台设备之后写出的审计日志 */
      setDeviceName(deviceIdFromRequest(req), name);
      writeAudit(auditCtxFromRequest(req), '修改', '设备设置', '设备重命名为 ' + name, '手动');
    }
    return json({ settings: getSettingsPublic(deviceIdFromRequest(req)) });
  } catch (e) {
    return fail(e);
  }
}
