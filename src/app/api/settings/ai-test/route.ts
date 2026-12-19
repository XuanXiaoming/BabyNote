import { auditCtxFromRequest, deviceIdFromRequest, getSetting, setSetting, writeAudit } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { getSettingsPublic } from '@/lib/server/state';
import { testAiKey } from '@/lib/server/ai';

export const dynamic = 'force-dynamic';

/** 测试 DeepSeek API Key：同时验证「对话解析」与「语音转文字」两项能力，并保存结果供设置页显示状态灯 */
export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const inputKey = str(body.apiKey).trim();
    if (inputKey) {
      if (inputKey.length > 200 || /\s/.test(inputKey)) throw new Error('API Key 格式不正确');
      setSetting('ai_key', inputKey);
    }
    const key = getSetting('ai_key', '').trim();
    if (!key) return json({ error: '请先填写 DeepSeek API Key', code: 'EMPTY_KEY' }, { status: 400 });
    const result = await testAiKey(key);
    const caps = {
      chat: result.chat.ok,
      asr: result.asr.ok,
      message: !result.chat.ok ? result.chat.message : !result.asr.ok ? result.asr.message : '',
      testedAt: result.testedAt,
    };
    setSetting('ai_caps', JSON.stringify(caps));
    writeAudit(auditCtxFromRequest(req), '修改', 'AI 设置', `测试 DeepSeek API Key：对话解析${result.chat.ok ? '通过' : '未通过'}，语音转文字${result.asr.ok ? '通过' : '未通过'}`, '手动');
    return json({ result, caps, settings: getSettingsPublic(deviceIdFromRequest(req)) });
  } catch (e) {
    return fail(e);
  }
}
