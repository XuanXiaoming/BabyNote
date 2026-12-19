import { auditCtxFromRequest, deleteSetting, deviceIdFromRequest, getSetting, setSetting, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { getSettingsPublic } from '@/lib/server/state';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request) {
  try {
    const body = await readJson(req);
    const key = str(body.apiKey).trim();
    const prev = getSetting('ai_key', '');
    if (!key) {
      deleteSetting('ai_key');
      deleteSetting('ai_caps');
      if (prev) writeAudit(auditCtxFromRequest(req), '修改', 'AI 设置', '清除 DeepSeek API Key', '手动');
      return json({ settings: getSettingsPublic(deviceIdFromRequest(req)) });
    }
    if (key.length > 200 || /\s/.test(key)) throw new Error('API Key 格式不正确');
    setSetting('ai_key', key);
    deleteSetting('ai_caps');
    if (key !== prev) writeAudit(auditCtxFromRequest(req), '修改', 'AI 设置', '更新 DeepSeek API Key（尾号 ' + key.slice(-4) + '）', '手动');
    return json({ settings: getSettingsPublic(deviceIdFromRequest(req)) });
  } catch (e) {
    return fail(e);
  }
}
