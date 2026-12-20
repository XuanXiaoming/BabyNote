/* 由真实记录计算统计页数据：身高/体重曲线、最近 7 天睡眠作息、喂养/排便次数 */
import { shiftDate, type Rec, type SleepDay } from './data';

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

function parseSleep(detail: string): { start: number; end: number; kind: string; wakes: number } | null {
  const m = detail.match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const start = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  const end = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
  const km = detail.match(/·\s*(小睡|夜睡)/);
  const wm = detail.match(/起夜\s*(\d+)\s*次/);
  return { start, end, kind: km ? km[1] : '', wakes: wm ? parseInt(wm[1], 10) : 0 };
}

function span(a: [number, number]): number {
  return (a[1] - a[0] + 1440) % 1440 || 1440;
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

  /* 最近 7 天睡眠作息 */
  const sleepDays: SleepDay[] = [];
  for (const date of weekDates) {
    const recs = records
      .filter((r) => r.type === 'sleep' && (r.date || today) === date)
      .map((r) => {
        /* 优先用结构化睡眠字段（AI 帮记 / 手机端编辑保存），老记录退回解析备注文本 */
        if (r.sleep && r.sleep.start && r.sleep.end) {
          const [sh, sm] = r.sleep.start.split(':').map((x) => parseInt(x, 10));
          const [eh, em] = r.sleep.end.split(':').map((x) => parseInt(x, 10));
          if (isFinite(sh) && isFinite(sm) && isFinite(eh) && isFinite(em)) {
            const kindRaw = String(r.sleep.kind || '');
            return { rec: r, p: { start: sh * 60 + sm, end: eh * 60 + em, kind: kindRaw === '小睡' || kindRaw === '夜睡' ? kindRaw : '', wakes: Math.max(0, Number(r.sleep.wakes) || 0) } };
          }
        }
        return { rec: r, p: parseSleep(r.detail || '') };
      })
      .filter((x) => !!x.p)
      .map((x) => x.p as { start: number; end: number; kind: string; wakes: number });
    if (!recs.length) continue;
    const durOf = (k: { start: number; end: number }) => (k.end > k.start ? k.end - k.start : k.end + 1440 - k.start);
    let night = recs.find((k) => k.kind === '夜睡') || recs.find((k) => k.kind === '' && (k.end <= k.start || durOf(k) >= 300)) || null;
    let nap = recs.find((k) => k !== night && (k.kind === '小睡' || k.kind === '')) || null;
    if (!night && !nap && recs.length) {
      if (durOf(recs[0]) >= 300 || recs[0].end <= recs[0].start) night = recs[0];
      else nap = recs[0];
    }
    const wakes = recs.reduce((s, k) => s + k.wakes, 0);
    sleepDays.push({
      label: date.slice(5),
      night: night ? [night.start, night.end] : null,
      nap: nap ? [nap.start, nap.end] : null,
      wakes,
    });
  }
  const n = sleepDays.length || 1;
  const totalMin = sleepDays.reduce((s, d) => s + (d.night ? span(d.night) : 0) + (d.nap ? span(d.nap) : 0), 0);
  const avgWakes = sleepDays.reduce((s, d) => s + d.wakes, 0) / n;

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
    avgSleep: sleepDays.length ? { hours: (totalMin / n / 60).toFixed(1), wakes: String(Math.round(avgWakes * 10) / 10) } : { hours: '0', wakes: '0' },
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
