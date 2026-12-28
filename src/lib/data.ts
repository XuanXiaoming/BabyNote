/* 宝宝成长记 · 公共类型、常量与纯函数工具 */

import type { MascotKind } from './art';

export type Tone = 'b' | 'm' | 'y' | 'c';
export type RecType = 'feed' | 'sleep' | 'diaper' | 'growth' | 'tooth' | 'milestone' | 'note';
export type ToastKind = 'ok' | 'err' | 'info';

/* 本地今天的 YYYY-MM-DD（随设备日期动态计算；硬编码日期会让日期选择器的 max / 默认值过期） */
export const TODAY = (() => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
})();

export const TYPE_KEYS: RecType[] = ['feed', 'sleep', 'diaper', 'growth', 'tooth', 'milestone', 'note'];

export const TYPES: Record<RecType, { label: string; icon: string; tone: Tone }> = {
  feed: { label: '喂养', icon: 'drop', tone: 'b' },
  sleep: { label: '睡眠', icon: 'bed', tone: 'm' },
  diaper: { label: '拉便', icon: 'refresh', tone: 'y' },
  growth: { label: '身高体重', icon: 'ruler', tone: 'b' },
  tooth: { label: '出牙', icon: 'tooth', tone: 'm' },
  milestone: { label: '里程碑', icon: 'milestone', tone: 'c' },
  note: { label: '备注', icon: 'note', tone: 'm' },
};

export function typeMeta(t: string) {
  return TYPES[t as RecType] || TYPES.note;
}

/* ---------- 里程碑项目（卫健委 0-6 岁儿童发育行为评估表 · 社交行为列） ---------- */

export const SOCIAL_MILESTONES: { age: string; title: string }[] = [
  { age: '1 月', title: '眼跟踪走动的人' },
  { age: '2 月', title: '逗引时有反应' },
  { age: '3 月', title: '见人会笑' },
  { age: '4 月', title: '认出熟悉的人' },
  { age: '5 月', title: '会躲猫猫' },
  { age: '6 月', title: '认生' },
  { age: '7 月', title: '见生人有反应' },
  { age: '8 月', title: '会拍手' },
  { age: '9 月', title: '表示“再见”' },
  { age: '10 月', title: '模仿拍娃娃' },
  { age: '11 月', title: '懂得“不”' },
  { age: '12 月', title: '穿衣服合作' },
  { age: '15 月', title: '会指示要东西' },
  { age: '18 月', title: '会自己用勺' },
  { age: '21 月', title: '会脱袜子' },
  { age: '24 月', title: '会自己洗手' },
  { age: '30 月', title: '会穿鞋袜' },
  { age: '36 月', title: '会穿衣服，会扣扣子' },
  { age: '42 月', title: '会自己上厕所' },
  { age: '48 月', title: '会自己穿脱衣服' },
  { age: '54 月', title: '参与集体游戏' },
  { age: '60 月', title: '会系鞋带' },
  { age: '66 月', title: '遵守规则' },
  { age: '72 月', title: '独立自理' },
];

export const MS_AGES = [
  '1 月', '2 月', '3 月', '4 月', '5 月', '6 月', '7 月', '8 月', '9 月', '10 月', '11 月', '12 月',
  '15 月', '18 月', '21 月', '24 月', '30 月', '36 月', '42 月', '48 月', '54 月', '60 月', '66 月', '72 月',
];

export interface MilestoneItem {
  id: string;
  seq: number;
  title: string;
  age: string;
  group: string;
  recorded: boolean;
  date: string;
  time: string;
  note: string;
  media: string | null;
  /** 1:1 裁剪图（用于卡片 / 分享） */
  photo: string | null;
  photoId?: string | null;
  /** 上传时未裁剪的完整原图（用于详情查看） */
  photoOriginal?: string | null;
  photoOriginalId?: string | null;
}

export interface SeedRecord {
  date: string;
  time: string;
  note: string;
  media?: string;
}

export function normalizeTitle(t: string): string {
  return String(t || '').replace(/\s+/g, '').replace(/[“”"'‘’]/g, '').toLowerCase();
}

/** 每个宝宝一份固定项目清单：recorded=true 表示已记录，不再允许重复添加 */
export function buildCatalog(recordedMap: Record<number, SeedRecord>, seqSeed = 0): MilestoneItem[] {
  let seq = seqSeed || 0;
  return SOCIAL_MILESTONES.map((it, i) => {
    const rec = recordedMap && recordedMap[i];
    seq = Math.max(seq, i + 1);
    return {
      id: 'ms' + (i + 1),
      seq: i + 1,
      title: it.title,
      age: it.age,
      group: '社交行为',
      recorded: !!rec,
      date: rec ? rec.date : '',
      time: rec ? rec.time : '',
      note: rec ? rec.note : '',
      media: rec && rec.media ? rec.media : null,
      photo: null,
    };
  });
}

export function nextCatalogSeq(catalog: MilestoneItem[]): number {
  return catalog.reduce((m, it) => Math.max(m, it.seq || 0), 0) + 1;
}

/* ---------- 记录 / 宝宝 / 审计 / 备份 ---------- */

export interface Rec {
  id: string;
  type: RecType;
  /** 记录所属日期 YYYY-MM-DD；缺省视为 TODAY（时间线按日期切换用） */
  date?: string;
  time: string;
  title: string;
  detail: string;
  media: string | null;
  /** 1:1 裁剪图（用于卡片 / 分享） */
  photo?: string | null;
  /** 上传照片的媒体 id（删除记录时服务端据此清理文件） */
  photoId?: string | null;
  /** 上传时未裁剪的完整原图（用于详情查看） */
  photoOriginal?: string | null;
  photoOriginalId?: string | null;
  itemId?: string | null;
  source: string;
  mediaKind?: string | null;
  /** 身高体重记录（统计图表用） */
  height?: number | null;
  weight?: number | null;
  /** 睡眠结构化字段：不依赖备注文本，备注栏可以为空 */
  sleep?: SleepMeta | null;
}

export interface SleepMeta {
  start: string;
  end: string;
  kind: '' | '小睡' | '夜睡' | string;
  wakes: number;
}

export interface ToothRecord {
  id: string;
  order: string;
  idx: number[];
  date: string;
  time: string;
  note: string;
}

export interface BabyCommon {
  id: string;
  name: string;
  age: string;
  meta: string;
  art: MascotKind;
  teeth: number;
  teethRecords: ToothRecord[];
  catalog: MilestoneItem[];
}

export interface AuditEntry {
  deviceId: string;
  device: string;
  ip: string;
  time: string;
  op: string;
  object: string;
  summary: string;
  source: string;
}

export interface BackupEntry {
  name: string;
  time: string;
  size: string;
  note: string;
}

/* ---------- 审计日志筛选（日期 / 设备 / 操作 / 对象 / 来源，可单独也可联合） ---------- */

export interface AuditFilters {
  date: string;
  device: string;
  op: string;
  object: string;
  source: string;
}

export const EMPTY_AUDIT_FILTERS: AuditFilters = { date: 'all', device: 'all', op: 'all', object: 'all', source: 'all' };

export function auditDate(a: AuditEntry): string {
  return String(a.time || '').slice(0, 10);
}

/** 所有条件取交集：未选（'all'）的条件不参与过滤 */
export function filterAudit<T extends AuditEntry>(list: T[], f: AuditFilters): T[] {
  return list.filter(
    (a) =>
      (f.date === 'all' || auditDate(a) === f.date) &&
      (f.device === 'all' || a.device === f.device) &&
      (f.op === 'all' || a.op === f.op) &&
      (f.object === 'all' || a.object === f.object) &&
      (f.source === 'all' || a.source === f.source),
  );
}

export function auditOptions(list: AuditEntry[]) {
  const uniq = (arr: string[]) => Array.from(new Set(arr)).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
  return {
    dates: Array.from(new Set(list.map(auditDate))).sort().reverse(),
    devices: uniq(list.map((a) => a.device)),
    ops: uniq(list.map((a) => a.op)),
    objects: uniq(list.map((a) => a.object)),
    sources: ['手动', 'AI', '导入', '系统', ...uniq(list.map((a) => a.source)).filter((s) => ['手动', 'AI', '导入', '系统'].indexOf(s) === -1)],
  };
}

/* ---------- 睡眠日期时间 ---------- */

export interface SleepRange {
  /** 完整 datetime-local 值 YYYY-MM-DDTHH:MM */
  startDT: string;
  endDT: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  /** 从 0:00 起的分钟数 */
  startMin: number;
  endMin: number;
  durationMin: number;
  cross: boolean;
}

/** 解析睡眠时间：支持完整日期时间（YYYY-MM-DDTHH:MM）与老数据的纯时间（HH:MM，用 fallbackDate 补日期） */
export function parseSleepDateTime(v: string, fallbackDate: string): { date: string; min: number; full: boolean } | null {
  const raw = String(v || '').trim();
  const full = /^(\d{4}-\d{2}-\d{2})[T ](\d{1,2}):(\d{2})/.exec(raw);
  if (full) {
    const h = parseInt(full[2], 10);
    const mi = parseInt(full[3], 10);
    if (h > 23 || mi > 59) return null;
    return { date: full[1], min: h * 60 + mi, full: true };
  }
  const t = /^(\d{1,2}):(\d{2})$/.exec(raw);
  if (t) {
    const h = parseInt(t[1], 10);
    const mi = parseInt(t[2], 10);
    if (h > 23 || mi > 59) return null;
    return { date: fallbackDate, min: h * 60 + mi, full: false };
  }
  return null;
}

function dateDayNum(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  if (!m) return NaN;
  return Math.floor(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)) / 86400000);
}

/** 规范化睡眠起止（兼容老的纯时间：结束早于开始按跨夜到次日）；非法 / 结束不晚于开始返回 null */
export function normalizeSleepRange(fallbackDate: string, startRaw: string, endRaw: string): SleepRange | null {
  const s = parseSleepDateTime(startRaw, fallbackDate);
  const e = parseSleepDateTime(endRaw, fallbackDate);
  if (!s || !e) return null;
  const endDate = !s.full && !e.full && e.min <= s.min ? shiftDate(s.date, 1) : e.full ? e.date : e.date;
  const ds = dateDayNum(s.date);
  const de = dateDayNum(endDate);
  if (!isFinite(ds) || !isFinite(de)) return null;
  const durationMin = (de - ds) * 1440 + e.min - s.min;
  if (durationMin <= 0 || durationMin > 48 * 60) return null;
  const startTime = hm(s.min);
  const endTime = hm(e.min);
  return {
    startDT: s.date + 'T' + startTime,
    endDT: endDate + 'T' + endTime,
    startDate: s.date,
    startTime,
    endDate,
    endTime,
    startMin: s.min,
    endMin: e.min,
    durationMin,
    cross: endDate !== s.date,
  };
}

/** 睡眠记录 / 编辑表单回填：老数据（纯时间）自动补全日期，跨夜自动把结束日期放到次日 */
export function sleepEditPair(fallbackDate: string, startRaw: string, endRaw: string): { start: string; end: string; range: SleepRange | null } {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(fallbackDate || '') ? fallbackDate : TODAY;
  const r = normalizeSleepRange(base, startRaw, endRaw);
  if (r) return { start: r.startDT, end: r.endDT, range: r };
  const s = parseSleepDateTime(startRaw, base);
  const start = s ? s.date + 'T' + hm(s.min) : base + 'T13:00';
  const e = parseSleepDateTime(endRaw, base);
  const end = e ? e.date + 'T' + hm(e.min) : base + 'T15:00';
  return { start, end, range: null };
}

/** 没有明确类型的老睡眠记录 / AI 草稿按时间段推断：跨夜或 ≥5 小时 / 深夜开始 / 清晨结束算夜睡，其余算小睡 */
export function inferSleepKind(startMin: number, endMin: number, cross = endMin <= startMin): '小睡' | '夜睡' {
  const dur = cross ? endMin + 1440 - startMin : endMin - startMin;
  if (cross || dur >= 300 || startMin >= 20 * 60 || endMin <= 7 * 60) return '夜睡';
  return '小睡';
}

/** 从睡眠记录的 detail 文本里取出备注（剥掉开头的起止时间 / 小睡·夜睡 / 起夜次数） */
export function sleepNoteFromDetail(detail: string): string {
  let t = (detail || '').trim();
  if (!t) return '';
  const orig = t;
  t = t.replace(/^(?:\d{1,2}-\d{2}\s+)?\d{1,2}:\d{2}\s*[–-]\s*(?:(?:\d{1,2}-\d{2})\s+)?\d{1,2}:\d{2}/, '');
  t = t.replace(/^\s*·?\s*/, '');
  t = t.replace(/^(?:小睡|夜睡)(?:\s*·\s*|\s+|$)/, '');
  t = t.replace(/^起夜\s*\d+\s*次(?:\s*·\s*|\s+|$)/, '');
  t = t.replace(/^\s*·\s*/, '').trim();
  const changed = t !== orig;
  return t || (changed ? '' : orig);
}

/** 统一生成睡眠记录的 detail 文本（同日只显示时间，跨夜带上日期） */
export function formatSleepDetail(range: SleepRange, kind: string, wakes: number, note: string): string {
  const span = range.cross
    ? range.startDate.slice(5) + ' ' + range.startTime + ' – ' + range.endDate.slice(5) + ' ' + range.endTime
    : range.startTime + ' – ' + range.endTime;
  return span + ' · ' + kind + ' · 起夜 ' + wakes + ' 次' + (note ? ' · ' + note : '');
}

/* ---------- 睡眠作息（统计页「睡眠作息」图表） ---------- */

export interface SleepSegment {
  /** 当天 0:00 起分钟数（0 ~ 1440） */
  start: number;
  end: number;
  kind: 'night' | 'nap';
  /** 这一段是前一晚跨夜睡眠的后半段 */
  continued?: boolean;
  /** 这一段跨夜延续到次日 */
  continues?: boolean;
  /** 整段睡眠（含跨夜）的起止描述与总时长，用于悬停提示 */
  full?: string;
  fullMin?: number;
}

export interface SleepDay {
  /** 日期标签，如 12-13 */
  label: string;
  /** 当天 00:00 ~ 24:00 内所有睡眠片段（跨夜已按天拆开） */
  segments: SleepSegment[];
  /** 当天开始记录的睡眠里填写的起夜次数之和 */
  wakes: number;
  /** 当天有新开始的睡眠 */
  hasStart: boolean;
  /** 当天只包含前一晚延续过来的睡眠 */
  hasCont: boolean;
}

export function sleepDayMinutes(d: SleepDay): number {
  return d.segments.reduce((sum, seg) => sum + Math.max(0, seg.end - seg.start), 0);
}

/** 睡眠时长分钟 → “X 小时 Y 分钟” */
export function minutesText(mins: number): string {
  return Math.floor(mins / 60) + ' 小时 ' + (mins % 60) + ' 分钟';
}

export function hm(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
}

export function sleepAvgText(days: SleepDay[]): { hours: string; wakes: string } {
  const n = days.length || 1;
  const avgMin = days.reduce((s, d) => s + sleepDayMinutes(d), 0) / n;
  const avgWakes = days.reduce((s, d) => s + d.wakes, 0) / n;
  return { hours: (avgMin / 60).toFixed(1), wakes: String(Math.round(avgWakes * 10) / 10) };
}

/* ---------- 日期 / 时间 ---------- */

export function pad(n: number): string {
  return (n < 10 ? '0' : '') + n;
}

export function nowTime(): string {
  const d = new Date();
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}

/** 当前本地日期时间的 datetime-local 值（可加分钟偏移，如睡眠默认结束 = 当前 + 60 分钟） */
export function nowDateTimeLocal(offsetMinutes = 0): string {
  const d = new Date(Date.now() + offsetMinutes * 60000);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

export function dateLabel(d: string): string {
  return String(d || '').replace(/-/g, '.');
}

export function weekdayCN(date: string): string {
  return '日一二三四五六'.charAt(new Date(date + 'T00:00:00').getDay());
}

/** 2026-12-19 → 2026年12月19日 周六 */
export function dateCN(date: string): string {
  const p = date.split('-');
  return p[0] + '年' + +p[1] + '月' + +p[2] + '日 周' + weekdayCN(date);
}

/** 日期加减天数，返回 YYYY-MM-DD */
export function shiftDate(date: string, delta: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + delta);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/** 日期加月份（月末自动对齐到当月最后一天），返回 YYYY-MM-DD */
export function addMonths(date: string, months: number): string {
  const d = new Date(date + 'T00:00:00');
  if (isNaN(d.getTime())) return '';
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/** 按出生日期计算年龄文案：1 岁 2 个月 / 3 个月 / 12 天 */
export function ageTextOf(birth: string, today: string): string {
  if (!birth) return '';
  const b = new Date(birth + 'T00:00:00');
  const t = new Date(today + 'T00:00:00');
  if (isNaN(b.getTime()) || isNaN(t.getTime())) return '';
  if (b > t) return '还没出生';
  let months = (t.getFullYear() - b.getFullYear()) * 12 + (t.getMonth() - b.getMonth());
  if (t.getDate() < b.getDate()) months--;
  if (months < 1) {
    return Math.max(0, Math.round((t.getTime() - b.getTime()) / 86400000)) + ' 天';
  }
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y > 0 && m > 0) return y + ' 岁 ' + m + ' 个月';
  if (y > 0) return y + ' 岁';
  return m + ' 个月';
}

/* ---------- 疫苗 ---------- */

export interface VaccineItem {
  id: string;
  name: string;
  dose: string;
  note: string;
  month: number;
  sort: number;
  done: boolean;
  doneDate: string;
}

export function vaccineMonthLabel(month: number): string {
  if (month <= 0) return '出生时';
  if (month % 12 === 0) return month / 12 + ' 周岁';
  return month + ' 月龄';
}

/** 某剂疫苗的计划接种日期（出生日期 + 建议月龄） */
export function vaccinePlanDate(v: { month: number }, birthDate: string): string {
  return birthDate ? addMonths(birthDate, v.month) : '';
}

/**
 * 疫苗列表排序：
 * 未完成：按计划接种日期与今天的时间差（绝对值）升序——越接近今天越靠上；同距按月龄、录入顺序。
 * 已完成：按完成日期倒序（最近完成的在最上），放未完成下面。
 */
export function sortVaccines<T extends VaccineItem>(list: T[], birthDate: string, today: string): { pending: T[]; done: T[] } {
  const t0 = new Date(today + 'T00:00:00').getTime();
  const diff = (v: T) => {
    const p = vaccinePlanDate(v, birthDate);
    if (!p) return Number.MAX_SAFE_INTEGER;
    return Math.abs(new Date(p + 'T00:00:00').getTime() - t0);
  };
  const pending = list.filter((v) => !v.done).sort((a, b) => diff(a) - diff(b) || a.month - b.month || a.sort - b.sort || a.name.localeCompare(b.name, 'zh'));
  const done = list
    .filter((v) => v.done)
    .sort(
      (a, b) =>
        (b.doneDate || '').localeCompare(a.doneDate || '') ||
        vaccinePlanDate(b, birthDate).localeCompare(vaccinePlanDate(a, birthDate)) ||
        a.month - b.month ||
        a.sort - b.sort,
    );
  return { pending, done };
}

/* ---------- 乳牙位置图（20 颗乳牙） ---------- */

export const TOOTH_NAMES: [string[], string[]] = [
  ['右上第二乳磨牙', '右上第一乳磨牙', '右上乳尖牙', '右上乳侧切牙', '右上乳中切牙', '左上乳中切牙', '左上乳侧切牙', '左上乳尖牙', '左上第一乳磨牙', '左上第二乳磨牙'],
  ['右下第二乳磨牙', '右下第一乳磨牙', '右下乳尖牙', '右下乳侧切牙', '右下乳中切牙', '左下乳中切牙', '左下乳侧切牙', '左下乳尖牙', '左下第一乳磨牙', '左下第二乳磨牙'],
];

export const TOOTH_SHORT: Record<string, string> = {
  乳中切牙: '门牙',
  乳侧切牙: '侧门牙',
  乳尖牙: '尖牙',
  第一乳磨牙: '第一乳磨牙',
  第二乳磨牙: '第二乳磨牙',
};

export function toothFull(idx: number): string {
  return idx < 10 ? TOOTH_NAMES[0][idx] : TOOTH_NAMES[1][idx - 10];
}

export function toothShort(idx: number): string {
  const full = toothFull(idx);
  return full.slice(0, 2) + (TOOTH_SHORT[full.slice(2)] || full.slice(2));
}

export type ToothKind = 'incisor' | 'canine' | 'molar';

export function toothKind(idx: number): ToothKind {
  const n = toothFull(idx);
  if (n.indexOf('切牙') !== -1) return 'incisor';
  if (n.indexOf('尖牙') !== -1) return 'canine';
  return 'molar';
}

/** 椭圆中心 (160,148)，rx 127，ry 110；上排从左到右 196°→344°，下排 164°→16° */
export function toothPos(idx: number): { left: number; top: number } {
  const cx = 160, cy = 148, rx = 127, ry = 110;
  const deg = idx < 10 ? 196 + idx * (148 / 9) : 164 - (idx - 10) * (148 / 9);
  const rad = (deg * Math.PI) / 180;
  return {
    left: ((cx + rx * Math.cos(rad)) / 320) * 100,
    top: ((cy + ry * Math.sin(rad)) / 286) * 100,
  };
}

export function toothErupted(teethRecords: ToothRecord[]): Record<number, ToothRecord> {
  const map: Record<number, ToothRecord> = {};
  teethRecords.forEach((rec) => rec.idx.forEach((i) => { map[i] = rec; }));
  return map;
}

export function toothCountOf(b: { teethRecords: ToothRecord[] }): number {
  let n = 0;
  b.teethRecords.forEach((r) => { n += r.idx.length; });
  return n;
}

export function toothOrderLabel(rec: ToothRecord): string {
  return '第 ' + rec.order + ' 颗' + (rec.idx.length > 1 ? '（同时）' : '');
}

export function toothWhen(rec: ToothRecord): string {
  const p = String(rec.date).split('-');
  const wd = '日一二三四五六'.charAt(new Date(rec.date + 'T00:00:00').getDay());
  return p[0] + '年' + +p[1] + '月' + +p[2] + '日 周' + wd + ' ' + rec.time;
}
