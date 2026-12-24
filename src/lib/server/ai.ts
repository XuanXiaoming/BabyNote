import { getSetting } from './db';
import { hm, inferSleepKind, shiftDate } from '@/lib/data';

/* ============================================================
   DeepSeek：对话整理（Chat Completions）+ 语音识别（/v1/tools/asr）
   语音只在内存里转发给 DeepSeek，不落盘、不保存音频。
   ============================================================ */

const BASE = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const CHAT_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-flash';

export class AiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 502, code = 'AI_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getAiKey(): string {
  return getSetting('ai_key', '').trim();
}

export function requireAiKey(): string {
  const key = getAiKey();
  if (!key) throw new AiError('还没有填写 DeepSeek API Key，请先到「设置 → 设备命名与 AI」填写并测试', 412, 'NO_AI_KEY');
  return key;
}

function mapHttpError(status: number, bodyText: string): AiError {
  const brief = (bodyText || '').slice(0, 200);
  if (status === 401 || status === 403) return new AiError('API Key 无效或已失效，请检查后重新填写', 401, 'BAD_KEY');
  if (status === 402) return new AiError('DeepSeek 账户余额不足，请充值后再试', 402, 'NO_BALANCE');
  if (status === 429) return new AiError('请求过于频繁或并发超限，请稍后再试', 429, 'RATE_LIMIT');
  if (status === 413) return new AiError('音频文件超过 8 MB 限制，请缩短录音时长', 413, 'TOO_LARGE');
  if (status === 503) return new AiError('DeepSeek 服务繁忙，请稍后再试', 503, 'BUSY');
  if (status === 504 || status === 408) return new AiError('处理超时，请稍后再试', status, 'TIMEOUT');
  if (status === 400) return new AiError('DeepSeek 拒绝了请求：' + (brief || '参数格式不正确'), 400, 'BAD_REQUEST');
  return new AiError(`DeepSeek 接口错误（HTTP ${status}）${brief ? '：' + brief : ''}`, 502, 'UPSTREAM');
}

/* ---------- 对话 ---------- */

async function chatRequest(key: string, body: Record<string, unknown>): Promise<Response> {
  return fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
}

export async function chatCompletion(
  key: string,
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  opts: { json?: boolean; maxTokens?: number } = {},
): Promise<string> {
  const base: Record<string, unknown> = {
    model: CHAT_MODEL,
    messages,
    stream: false,
  };
  if (opts.maxTokens) base.max_tokens = opts.maxTokens;
  if (opts.json) base.response_format = { type: 'json_object' };
  else base.temperature = 0.2;

  let res: Response;
  try {
    res = await chatRequest(key, { ...base, thinking: { type: 'disabled' } });
    if (!res.ok && res.status === 400) {
      const txt = await res.text();
      /* 部分账户/模型不认 thinking 参数时退回默认再试一次 */
      if (/thinking|reasoning|unknown|unrecognized|unsupported|invalid/i.test(txt)) {
        res = await chatRequest(key, base);
        if (!res.ok) throw mapHttpError(res.status, await res.text());
      } else {
        throw mapHttpError(400, txt);
      }
    } else if (!res.ok) {
      throw mapHttpError(res.status, await res.text());
    }
  } catch (e) {
    if (e instanceof AiError) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    if (/timeout|aborted/i.test(msg)) throw new AiError('连接 DeepSeek 超时，请检查 NAS 外网连接后重试', 504, 'TIMEOUT');
    throw new AiError('无法连接 DeepSeek 服务：' + msg, 502, 'NETWORK');
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new AiError('DeepSeek 返回了意外的内容', 502, 'BAD_RESPONSE');
  return content;
}

/* ---------- 语音识别 ---------- */

/** 生成一段极短的静音 WAV（16kHz 单声道 16-bit PCM），用于测试 ASR 能力 */
export function silentWav(ms = 240, rate = 16000): Uint8Array {
  const samples = Math.round((ms / 1000) * rate);
  const buf = new ArrayBuffer(44 + samples * 2);
  const dv = new DataView(buf);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  dv.setUint32(4, 36 + samples * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  w(36, 'data');
  dv.setUint32(40, samples * 2, true);
  return new Uint8Array(buf);
}

export async function asrTranscribe(key: string, wav: Uint8Array, filename = 'speech.wav'): Promise<string> {
  if (wav.length > 8 * 1024 * 1024) throw new AiError('音频超过 8 MB 限制，请缩短录音', 413, 'TOO_LARGE');
  const form = new FormData();
  form.append('file', new Blob([wav as unknown as BlobPart], { type: 'audio/wav' }), filename);
  let res: Response;
  try {
    res = await fetch(`${BASE}/v1/tools/asr`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(90000),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/timeout|aborted/i.test(msg)) throw new AiError('语音识别超时，请后再试', 504, 'TIMEOUT');
    throw new AiError('无法连接 DeepSeek 语音识别服务：' + msg, 502, 'NETWORK');
  }
  if (!res.ok) throw mapHttpError(res.status, await res.text());
  const data = (await res.json()) as { text?: string };
  if (typeof data.text !== 'string') throw new AiError('DeepSeek 语音识别返回了意外的内容', 502, 'BAD_RESPONSE');
  return data.text;
}

/* ---------- 能力测试（设置页：对话解析 / 语音转文字 两盏灯） ---------- */

export interface AiCapResult {
  chat: { ok: boolean; message: string };
  asr: { ok: boolean; message: string };
  testedAt: string;
}

export async function testAiKey(key: string): Promise<AiCapResult> {
  const k = key.trim();
  if (!k) {
    return {
      chat: { ok: false, message: '未填写 API Key' },
      asr: { ok: false, message: '未填写 API Key' },
      testedAt: new Date().toISOString(),
    };
  }
  let chat: { ok: boolean; message: string };
  try {
    await chatCompletion(k, [{ role: 'user', content: '只回复两个字母：OK' }], { maxTokens: 8 });
    chat = { ok: true, message: '对话模型调用成功' };
  } catch (e) {
    chat = { ok: false, message: e instanceof Error ? e.message : '调用失败' };
  }
  let asr: { ok: boolean; message: string };
  try {
    await asrTranscribe(k, silentWav());
    asr = { ok: true, message: '语音识别接口可用' };
  } catch (e) {
    asr = { ok: false, message: e instanceof Error ? e.message : '调用失败' };
  }
  return { chat, asr, testedAt: new Date().toISOString() };
}

/* ---------- 文本 → 结构化草稿 ---------- */

export interface AiDraft {
  key: string;
  type: 'feed' | 'sleep' | 'diaper' | 'growth' | 'note';
  time: string;
  title: string;
  detail: string;
  height?: number;
  weight?: number;
  /** 睡眠草稿的结构化时间；保存时写入 records.sleep_*，备注 detail 默认为空 */
  sleep?: { start: string; end: string; kind: string; wakes: number };
  fields: { label: string; value: string }[];
}

function pad2(n: number) {
  return (n < 10 ? '0' : '') + n;
}

function normTime(v: unknown, fallback: string): string {
  const s = String(v ?? '').replace(/：/g, ':').trim();
  const m = s.match(/(\d{1,2}):(\d{2})/);
  if (!m) return fallback;
  const h = Math.min(23, Math.max(0, parseInt(m[1], 10)));
  const mi = Math.min(59, Math.max(0, parseInt(m[2], 10)));
  return pad2(h) + ':' + pad2(mi);
}

function toMinutes(t: string): number {
  const [h, m] = t.split(':').map((x) => parseInt(x, 10));
  return h * 60 + m;
}

function dayNumOf(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  if (!m) return NaN;
  return Math.floor(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)) / 86400000);
}

/** AI 输出的睡眠时间：优先完整日期时间 YYYY-MM-DDTHH:MM，也兼容只给 HH:MM（用今天补日期） */
function normSleepDT(v: unknown, fallbackDate: string): { date: string; min: number; full: boolean } | null {
  const s = String(v ?? '').replace(/：/g, ':').trim();
  const fm = /^(\d{4}-\d{2}-\d{2})[T ]?(\d{1,2}):(\d{2})/.exec(s);
  if (fm) {
    const h = Math.min(23, Math.max(0, parseInt(fm[2], 10)));
    const mi = Math.min(59, Math.max(0, parseInt(fm[3], 10)));
    return { date: fm[1], min: h * 60 + mi, full: true };
  }
  const t = normTime(v, '');
  if (!t) return null;
  return { date: fallbackDate, min: toMinutes(t), full: false };
}

export function normalizeDrafts(rawItems: unknown[], ctx: { today: string; now: string }): AiDraft[] {
  const drafts: AiDraft[] = [];
  const arr = Array.isArray(rawItems) ? rawItems : [];
  for (const raw of arr) {
    if (!raw || typeof raw !== 'object') continue;
    const it = raw as Record<string, unknown>;
    const type = String(it.type || '').toLowerCase();
    const key = 'ai-' + drafts.length + '-' + Date.now().toString(36);
    if (type === 'feed') {
      const ftRaw = String(it.feedType || it.feed_type || it.foodType || '').trim();
      const feedType = ['母乳', '配方奶', '辅食', '其他'].indexOf(ftRaw) !== -1 ? ftRaw : ftRaw ? '其他' : '配方奶';
      const mlNum = Number(it.ml);
      const ml = isFinite(mlNum) && mlNum > 0 ? Math.round(mlNum) : null;
      const content = String(it.content || '').trim();
      const note = String(it.note || '').trim();
      const time = normTime(it.time, ctx.now);
      /* 内容并入标题；备注（detail）默认留空，只有用户明确说了备注才填 */
      const title = ml != null ? `${feedType} ${ml} ml` + (content ? ' · ' + content : '') : content ? `${feedType} · ${content}` : feedType;
      const fields: { label: string; value: string }[] = [{ label: '时间', value: time }, { label: '类型', value: feedType }];
      if (ml != null) fields.push({ label: '奶量', value: ml + ' ml' });
      if (content) fields.push({ label: '内容', value: content });
      if (note) fields.push({ label: '备注', value: note });
      drafts.push({ key, type: 'feed', time, title, detail: note, fields });
    } else if (type === 'sleep') {
      const s = normSleepDT(it.start, ctx.today);
      const e = normSleepDT(it.end, ctx.today);
      if (!s || !e) continue;
      let endDate = e.date;
      if (!s.full && !e.full && e.min <= s.min) endDate = shiftDate(s.date, 1);
      const ds = dayNumOf(s.date);
      const de = dayNumOf(endDate);
      if (!isFinite(ds) || !isFinite(de)) continue;
      const dur = (de - ds) * 1440 + e.min - s.min;
      if (dur <= 0) continue;
      const startTime = hm(s.min);
      const endTime = hm(e.min);
      const startDT = s.date + 'T' + startTime;
      const endDT = endDate + 'T' + endTime;
      const cross = endDate !== s.date;
      const kindRaw = String(it.kind || '').trim();
      const kind = kindRaw === '小睡' || kindRaw === '夜睡' ? kindRaw : inferSleepKind(s.min, e.min, cross);
      const wakeNum = Number(it.wake ?? it.wakes ?? 0);
      const wake = isFinite(wakeNum) ? Math.max(0, Math.min(12, Math.round(wakeNum))) : 0;
      const note = String(it.note || '').trim();
      const hh = Math.floor(dur / 60);
      const mm = dur % 60;
      const title = `睡眠 ${hh} 小时 ${mm} 分钟`;
      const fields: { label: string; value: string }[] = [
        { label: '开始', value: startDT.replace('T', ' ') },
        { label: '结束', value: endDT.replace('T', ' ') },
        { label: '时长', value: `${hh} 小时 ${mm} 分钟` },
        { label: '类型', value: kind },
        { label: '起夜', value: wake + ' 次' },
      ];
      if (note) fields.push({ label: '备注', value: note });
      /* 备注默认留空；起止日期时间 / 类型 / 起夜次数作为结构化字段保存，统计图表直接读取 */
      drafts.push({ key, type: 'sleep', time: startTime, title, detail: note, sleep: { start: startDT, end: endDT, kind, wakes: wake }, fields });
    } else if (type === 'diaper') {
      const time = normTime(it.time, ctx.now);
      const note = String(it.note || '').trim();
      const fields: { label: string; value: string }[] = [{ label: '时间', value: time }];
      if (note) fields.push({ label: '备注', value: note });
      drafts.push({ key, type: 'diaper', time, title: '拉便', detail: note, fields });
    } else if (type === 'growth') {
      const height = Number(it.height);
      const weight = Number(it.weight);
      const hOk = isFinite(height) && height > 0;
      const wOk = isFinite(weight) && weight > 0;
      if (!hOk && !wOk) continue;
      const note = String(it.note || '').trim();
      const title = [hOk ? `身高 ${height} cm` : '', wOk ? `体重 ${weight} kg` : ''].filter(Boolean).join(' · ');
      const fields: { label: string; value: string }[] = [];
      if (hOk) fields.push({ label: '身高', value: height + ' cm' });
      if (wOk) fields.push({ label: '体重', value: weight + ' kg' });
      if (note) fields.push({ label: '备注', value: note });
      drafts.push({
        key,
        type: 'growth',
        time: ctx.now,
        title,
        detail: note,
        height: hOk ? height : undefined,
        weight: wOk ? weight : undefined,
        fields,
      });
    } else if (type === 'note') {
      const content = String(it.content || it.note || it.text || '').trim();
      if (!content) continue;
      const time = normTime(it.time, ctx.now);
      drafts.push({
        key,
        type: 'note',
        time,
        title: '备注',
        detail: content,
        fields: [
          { label: '时间', value: time },
          { label: '内容', value: content },
        ],
      });
    }
    if (drafts.length >= 8) break;
  }
  return drafts;
}

const PARSE_SYSTEM = `你是「宝宝成长记」App 的记录整理助手。用户会给出一段口语化的育儿记录（可能是语音转写，存在识别误差，请按语义合理理解），请把其中明确提到的内容拆成若干条结构化记录草稿。

只允许输出以下 5 种 type，不要输出出牙和里程碑：
1. feed（喂养）：{"type":"feed","time":"HH:MM","feedType":"母乳|配方奶|辅食|其他","ml":数字(可选，单位毫升),"content":"内容文本(可选)","note":"备注(可选)"}
2. sleep（睡眠）：{"type":"sleep","start":"YYYY-MM-DDTHH:MM","end":"YYYY-MM-DDTHH:MM","kind":"小睡|夜睡","wake":起夜次数整数(默认0),"note":"备注(可选)"}；开始和结束都必须带日期，按当前日期时间换算（例：当前 12-25 早上说“昨晚9点睡到今天早上8点” → start 2026-12-24T21:00，end 2026-12-25T08:00）；kind 只能是“小睡”或“夜睡”，没说明时按时间段判断（跨夜或 ≥5 小时算夜睡，其余算小睡）
3. diaper（拉便）：{"type":"diaper","time":"HH:MM","note":"备注(可选)"}
4. growth（身高体重）：{"type":"growth","height":厘米数字(可选),"weight":公斤数字(可选),"note":"备注(可选)"}
5. note（其他备注）：{"type":"note","time":"HH:MM","content":"文字内容"}

规则：
- 时间一律 24 小时制；用户说“下午三点”= 15:00，“晚上八点半”= 20:30；没提到时间就用当前时间，睡眠的起止要带上日期（YYYY-MM-DDTHH:MM）。
- 只提取用户明确说到的内容，不要编造没有提到的数据或事件；同一件事不要重复拆。
- 数字只输出纯数字（如 120、76.5），不要带单位。
- 输出必须是合法 JSON 对象：{"items":[...]}，不要输出任何 JSON 以外的文字。`;

export async function parseRecordText(key: string, text: string, ctx: { today: string; now: string; babyName: string }): Promise<AiDraft[]> {
  const content = await chatCompletion(
    key,
    [
      { role: 'system', content: PARSE_SYSTEM },
      {
        role: 'user',
        content: `当前日期：${ctx.today}，当前时间：${ctx.now}，宝宝昵称：${ctx.babyName || '宝宝'}。\n请整理下面这段记录：\n"""${text}"""`,
      },
    ],
    { json: true, maxTokens: 1200 },
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    const m = content.match(/\{[\s\S]*\}/);
    if (!m) throw new AiError('AI 返回的内容不是有效 JSON，请重试', 502, 'BAD_JSON');
    try {
      parsed = JSON.parse(m[0]);
    } catch {
      throw new AiError('AI 返回的内容不是有效 JSON，请重试', 502, 'BAD_JSON');
    }
  }
  const obj = parsed as { items?: unknown[]; drafts?: unknown[] };
  const items = Array.isArray(obj.items) ? obj.items : Array.isArray(obj.drafts) ? obj.drafts : Array.isArray(parsed) ? (parsed as unknown[]) : [];
  return normalizeDrafts(items, ctx);
}
