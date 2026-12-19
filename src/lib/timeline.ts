/* 时间线：搜索（时间 / 分类 / 模糊）、排序、按日期分组（桌面端与手机端共用） */
import { TYPES, TYPE_KEYS, type Rec, type RecType } from './data';

/** 2026-12-19 → 2026年12月19日（不带星期） */
export function dateLabelYMD(date: string): string {
  const p = String(date || '').split('-');
  if (p.length !== 3) return date || '';
  return p[0] + '年' + +p[1] + '月' + +p[2] + '日';
}

function normalize(s: string): string {
  return String(s || '').toLowerCase().replace(/\s+/g, '');
}

/** 模糊匹配：子串命中，或按顺序的子序列命中（如「眼跟人」命中「眼跟踪走动的人」） */
export function fuzzyMatch(text: string, q: string): boolean {
  const t = normalize(text);
  const n = normalize(q);
  if (!n) return true;
  if (t.indexOf(n) !== -1) return true;
  let i = 0;
  for (let k = 0; k < t.length && i < n.length; k++) {
    if (t[k] === n[i]) i++;
  }
  return i === n.length;
}

/** 分类关键词：喂养 / 睡眠 / 拉便 / 身高体重 / 出牙 / 里程碑 / 备注，以及英文 key */
function matchCategory(r: Rec, token: string): boolean {
  const meta = TYPES[r.type] || TYPES.note;
  const t = token.toLowerCase();
  if (meta.label.toLowerCase().indexOf(t) !== -1) return true;
  if (t.length >= 2 && String(r.type).toLowerCase().indexOf(t) !== -1) return true;
  /* 常见别名 */
  const aliases: Record<string, string[]> = {
    feed: ['喂', '吃奶', '奶'],
    sleep: ['睡', '觉'],
    diaper: ['便', '屎', '尿', '换尿布'],
    growth: ['身高', '体重', '长高', '称重'],
    tooth: ['牙', '长牙', '乳牙'],
    milestone: ['里程', '发育', 'babymilestone'],
    note: ['备忘', '笔记'],
  };
  const list = aliases[r.type] || [];
  return list.some((a) => a.indexOf(t) !== -1 || (t.length >= 1 && a === t));
}

/** 日期关键词：2026-12-19 / 20261219 / 12-19 / 12月19日 / 2026年12月 等 */
function matchDate(r: Rec, token: string): boolean {
  const date = r.date || '';
  /* 只把纯数字 / 日期符号组成的关键词当日期，避免带文字的模糊词误命中 */
  if (!date || !/\d/.test(token) || !/^[\d年月日/\-.:：]+$/.test(token)) return false;
  const p = date.split('-');
  if (p.length !== 3) return date === token;
  const y = p[0];
  const m = +p[1];
  const d = +p[2];
  const mm = p[1];
  const dd = p[2];
  /* 只写月份：12月 / 2026年12月 */
  const mon = /^(\d{4})?年?(\d{1,2})月$/.exec(token);
  if (mon) {
    if (mon[1] && mon[1] !== y) return false;
    return +mon[2] === m;
  }
  if (/^\d{4}年$/.test(token)) return token.slice(0, 4) === y;
  const t = token.toLowerCase().replace(/[年月/.]/g, '-').replace(/日/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const exact = [date, y + mm + dd, m + '-' + d, mm + '-' + dd, y + '-' + m + '-' + d, y + '-' + m, y + mm, m + '月' + d + '日', y + '年' + m + '月' + d + '日', y + '年' + m + '月'];
  if (exact.indexOf(t) !== -1) return true;
  if (token.length >= 4 && date.indexOf(token) !== -1) return true;
  return false;
}

/** 时间关键词：21:24 / 2124 / 21 / 8（匹配 08:xx）/ :24 等 */
export function matchTime(r: { time: string }, token: string): boolean {
  const time = r.time || '';
  /* 只把数字 / 冒号 / 点组成的关键词当时间，避免带文字的模糊词（如「母120」）误命中 */
  if (!time || !/\d/.test(token) || !/^[\d:：.\s]+$/.test(token)) return false;
  const t = token.replace(/[：]/g, ':').trim();
  const [h, m] = time.split(':');
  if (!h) return false;
  const compact = h + (m || '');
  const variants = [time, compact, h, String(+h), h + '.' + m];
  if (variants.indexOf(t) !== -1) return true;
  if (t.indexOf(':') !== -1) return time.indexOf(t) !== -1;
  if (t.indexOf('.') !== -1) return time.indexOf(t.replace('.', ':')) !== -1;
  const digits = t.replace(/[^\d]/g, '');
  if (!digits) return false;
  /* 2 位数字：按小时或分钟前缀匹配（"08" / "21" 命中 21:xx；"24" 命中 :24） */
  if (digits.length === 2) {
    if (h === digits || (!digits.startsWith('0') && String(+h) === digits)) return true;
    if ((m || '').indexOf(digits) === 0) return true;
    return false;
  }
  if (digits.length >= 3) return compact.indexOf(digits) === 0 || compact.indexOf(digits) !== -1;
  return false;
}

export function tokenizeQuery(q: string): string[] {
  return String(q || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/** 桌面端搜索：每个关键词都要命中（时间 / 日期 / 分类 / 标题备注模糊）中的任意一项 */
export function matchRecordQuery(r: Rec, tokens: string[]): boolean {
  if (!tokens.length) return true;
  return tokens.every((t) => matchTime(r, t) || matchDate(r, t) || matchCategory(r, t) || fuzzyMatch(r.title, t) || fuzzyMatch(r.detail, t));
}

/** 手机端搜索：只做时间与分类查询（关键词逐个匹配时间或分类，空关键词表示全部） */
export function matchRecordTimeType(r: Rec, tokens: string[]): boolean {
  if (!tokens.length) return true;
  return tokens.every((t) => matchTime(r, t) || matchCategory(r, t));
}

export interface TimelineFilter {
  query: string;
  date: string;
  type: '' | RecType;
}

function sortByDateTime(list: Rec[], order: 'desc' | 'asc', today: string): Rec[] {
  const dir = order === 'desc' ? -1 : 1;
  return list.sort((a, b) => {
    const da = a.date || today;
    const db = b.date || today;
    if (da !== db) return da < db ? -dir : dir;
    const ta = a.time || '';
    const tb = b.time || '';
    if (ta !== tb) return ta < tb ? -dir : dir;
    return 0;
  });
}

/** 桌面端：过滤 + 排序（日期为主键、时间为次键；desc 新在前，asc 旧在前） */
export function selectTimeline(records: Rec[], filter: TimelineFilter, order: 'desc' | 'asc', today: string): Rec[] {
  const tokens = tokenizeQuery(filter.query);
  const out: Rec[] = [];
  for (const r of records) {
    if (filter.date && (r.date || today) !== filter.date) continue;
    if (filter.type && r.type !== filter.type) continue;
    if (!matchRecordQuery(r, tokens)) continue;
    out.push(r);
  }
  return sortByDateTime(out, order, today);
}

/** 手机端：默认全部数据，只做时间与分类查询（query 匹配时间 / 分类关键词），同样按日期时间排序 */
export function selectTimelineMobile(records: Rec[], query: string, type: '' | RecType, order: 'desc' | 'asc', today: string): Rec[] {
  const tokens = tokenizeQuery(query);
  const out: Rec[] = [];
  for (const r of records) {
    if (type && r.type !== type) continue;
    if (!matchRecordTimeType(r, tokens)) continue;
    out.push(r);
  }
  return sortByDateTime(out, order, today);
}

export interface DayGroup {
  date: string;
  items: Rec[];
}

/** 把已排好序的记录按日期切成分组（保持顺序） */
export function groupByDate(list: Rec[], today: string): DayGroup[] {
  const groups: DayGroup[] = [];
  let cur: DayGroup | null = null;
  for (const r of list) {
    const d = r.date || today;
    if (!cur || cur.date !== d) {
      cur = { date: d, items: [] };
      groups.push(cur);
    }
    cur.items.push(r);
  }
  return groups;
}

export const ALL_TYPE_KEYS: RecType[] = TYPE_KEYS;
