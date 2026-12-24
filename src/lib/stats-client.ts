/* 由真实记录计算统计页数据：身高/体重曲线、最近 7 天睡眠作息、喂养/排便次数 */
import { hm, inferSleepKind, normalizeSleepRange, shiftDate, type Rec, type SleepDay, type SleepSegment } from './data';

export interface SeriesPoint {
  label: string;
  v: number;
}

export interface BabyStats {
  weekDates: string[];
  weekLabels: string[];
  height: SeriesPoint[];
  weight: SeriesPoint[];
  sleepDays: SleepDay[];
  feedCounts: number[];
  diaperCounts: number[];
  avgSleep: { hours: string; wakes: string };
  growthCount: number;
}

function dayNum(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  if (!m) return NaN;
  return Math.floor(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)) / 86400000);
}

interface ParsedSleep {
  startDate: string;
  startMin: number;
  endDate: string;
  endMin: number;
  durationMin: number;
  kind: '小睡' | '夜睡';
  wakes: number;
}

/** 读取一条睡眠记录的起止（完整日期时间或老数据纯时间）、类型与起夜次数 */
function parseRecordSleep(r: Rec, fallbackDate: string): ParsedSleep | null {
  let sRaw = '';
  let eRaw = '';
  let kindRaw = '';
  let wakes = 0;
  if (r.sleep && r.sleep.start && r.sleep.end) {
    sRaw = String(r.sleep.start);
    eRaw = String(r.sleep.end);
    kindRaw = String(r.sleep.kind || '');
    wakes = Math.max(0, Number(r.sleep.wakes) || 0);
  } else {
    const detail = r.detail || '';
    const m = detail.match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/);
    if (!m) return null;
    sRaw = (m[1].length < 2 ? '0' + m[1] : m[1]) + ':' + m[2];
    eRaw = (m[3].length < 2 ? '0' + m[3] : m[3]) + ':' + m[4];
    const km = detail.match(/·\s*(小睡|夜睡)/);
    kindRaw = km ? km[1] : '';
    const wm = detail.match(/起夜\s*(\d+)\s*次/);
    wakes = wm ? parseInt(wm[1], 10) || 0 : 0;
  }
  const range = normalizeSleepRange(fallbackDate, sRaw, eRaw);
  if (!range) return null;
  const kind: '小睡' | '夜睡' = kindRaw === '夜睡' || kindRaw === '小睡' ? kindRaw : inferSleepKind(range.startMin, range.endMin, range.cross);
  return {
    startDate: range.startDate,
    startMin: range.startMin,
    endDate: range.endDate,
    endMin: range.endMin,
    durationMin: range.durationMin,
    kind,
    wakes,
  };
}

export function computeBabyStats(records: Rec[], today: string): BabyStats {
  const weekDates = Array.from({ length: 7 }, (_, i) => shiftDate(today, i - 6));
  const weekLabels = weekDates.map((d) => d.slice(5));

  /* 身高 / 体重：来自身高体重记录 */
  const growth = records
    .filter((r) => r.type === 'growth')
    .slice()
    .sort((a, b) => ((a.date || '') + a.time).localeCompare((b.date || '') + b.time));
  const height: SeriesPoint[] = [];
  const weight: SeriesPoint[] = [];
  for (const r of growth) {
    const d = r.date || today;
    const label = +d.slice(5, 7) + '/' + +d.slice(8, 10);
    if (r.height != null && r.height > 0) height.push({ label, v: r.height });
    if (r.weight != null && r.weight > 0) weight.push({ label, v: r.weight });
  }

  /* 最近 7 天睡眠作息：横轴 00:00 ~ 24:00，跨夜睡眠按自然日拆成前后两天片段 */
  const weekStartDay = dayNum(weekDates[0]);
  const weekEndDay = dayNum(weekDates[6]) + 1;
  const dayMap = new Map<string, { segments: SleepSegment[]; wakes: number; hasStart: boolean; hasCont: boolean }>();
  let totalMin = 0;
  let totalWakes = 0;
  const startDays = new Set<string>();
  for (const r of records) {
    if (r.type !== 'sleep') continue;
    const sl = parseRecordSleep(r, r.date || today);
    if (!sl) continue;
    const absStart = dayNum(sl.startDate) * 1440 + sl.startMin;
    const absEnd = absStart + sl.durationMin;
    const inWeek = weekDates.indexOf(sl.startDate) !== -1;
    if (inWeek) {
      totalMin += sl.durationMin;
      totalWakes += sl.wakes;
      startDays.add(sl.startDate);
    }
    if (absEnd <= weekStartDay * 1440 || absStart >= weekEndDay * 1440) continue;
    const kind: SleepSegment['kind'] = sl.kind === '夜睡' ? 'night' : 'nap';
    const full = sl.startDate === sl.endDate ? hm(sl.startMin) + '–' + hm(sl.endMin) : hm(sl.startMin) + '–次日 ' + hm(sl.endMin);
    for (const date of weekDates) {
      const dayAbs = dayNum(date) * 1440;
      const a = Math.max(absStart, dayAbs);
      const b = Math.min(absEnd, dayAbs + 1440);
      if (b <= a) continue;
      let entry = dayMap.get(date);
      if (!entry) {
        entry = { segments: [], wakes: 0, hasStart: false, hasCont: false };
        dayMap.set(date, entry);
      }
      const continued = absStart < dayAbs;
      const continues = absEnd > dayAbs + 1440;
      entry.segments.push({
        start: Math.round(a - dayAbs),
        end: Math.round(b - dayAbs),
        kind,
        continued,
        continues,
        full,
        fullMin: sl.durationMin,
      });
      if (absStart >= dayAbs && absStart < dayAbs + 1440) {
        entry.hasStart = true;
        entry.wakes += sl.wakes;
      }
      if (continued) entry.hasCont = true;
    }
  }
  const sleepDays: SleepDay[] = [];
  for (const date of weekDates) {
    const entry = dayMap.get(date);
    if (!entry || !entry.segments.length) continue;
    entry.segments.sort((a, b) => a.start - b.start || a.end - b.end);
    sleepDays.push({ label: date.slice(5), segments: entry.segments, wakes: entry.wakes, hasStart: entry.hasStart, hasCont: entry.hasCont });
  }
  const dayCount = startDays.size || 1;
  const avgSleep = sleepDays.length
    ? { hours: (totalMin / dayCount / 60).toFixed(1), wakes: String(Math.round((totalWakes / dayCount) * 10) / 10) }
    : { hours: '0', wakes: '0' };

  const feedCounts = weekDates.map((d) => records.filter((r) => r.type === 'feed' && (r.date || today) === d).length);
  const diaperCounts = weekDates.map((d) => records.filter((r) => r.type === 'diaper' && (r.date || today) === d).length);

  return {
    weekDates,
    weekLabels,
    height,
    weight,
    sleepDays,
    feedCounts,
    diaperCounts,
    avgSleep,
    growthCount: growth.length,
  };
}

export function chartRange(points: SeriesPoint[], pad: number, minSpan = 1): { min: number; max: number } {
  if (!points.length) return { min: 0, max: minSpan };
  const vals = points.map((p) => p.v);
  let lo = Math.min(...vals) - pad;
  let hi = Math.max(...vals) + pad;
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  return { min: Math.floor(lo), max: Math.ceil(hi) };
}
