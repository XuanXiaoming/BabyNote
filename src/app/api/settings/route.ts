import { auditCtxFromRequest, deviceIdFromRequest, setDeviceName, setSetting, writeAudit } from '@/lib/server/db';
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
    if (body.widgetOrder && typeof body.widgetOrder === 'object') {
      const w = body.widgetOrder as { scope?: unknown; order?: unknown };
      const scope = w.scope === 'mobile' ? 'mobile' : 'desktop';
      const order = Array.isArray(w.order)
        ? Array.from(new Set(w.order.filter((x): x is string => typeof x === 'string' && /^[a-z]+$/.test(x)))).slice(0, 20)
        : [];
      setSetting(scope === 'mobile' ? 'stats_order_mobile' : 'stats_order_desktop', JSON.stringify(order));
      writeAudit(auditCtxFromRequest(req), '修改', '界面设置', (scope === 'mobile' ? '手机端' : '桌面端') + '统计小组件顺序已更新', '手动');
    }
    return json({ settings: getSettingsPublic(deviceIdFromRequest(req)) });
  } catch (e) {
    return fail(e);
  }
}
