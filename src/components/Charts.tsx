/* 统计图表：桌面端 + 手机端（与原型的 SVG 输出一致，入场动画沿用 tokens.css 的 .bar/.line/.dot） */

import { hm, minutesText, sleepDayMinutes, type SleepDay, type SleepSegment } from '@/lib/data';

export interface ChartPoint {
  label: string;
  v: number;
}

export interface ChartSeries {
  color: string;
  min: number;
  max: number;
  points: ChartPoint[];
}

const X = (i: number, L: number, W: number, R: number, n: number) => L + (W - L - R) * (n === 1 ? 0.5 : i / (n - 1));
const Y = (v: number, min: number, max: number, H: number, T: number, B: number) =>
  T + (H - T - B) * (1 - (v - min) / (max - min));

/* ---------- 桌面端 ---------- */

export function DesktopLineChart({ W, H, series, names }: { W: number; H: number; series: ChartSeries[]; names: string }) {
  const L = 52, R = 52, T = 20, B = 34;
  const n = series[0].points.length;
  const grid = [];
  for (let k = 0; k <= 4; k++) {
    const gy = T + ((H - T - B) * k) / 4;
    grid.push(<line key={'g' + k} x1={L} y1={gy} x2={W - R} y2={gy} stroke="var(--line-soft)" strokeWidth={1.3} strokeDasharray="4 6" />);
  }
  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={names}>
      {grid}
      {series[0].points.map((p, i) => (
        <text key={'x' + i} x={X(i, L, W, R, n)} y={H - 10} textAnchor="middle" fontSize={12.5} fill="var(--ink-2)" fontWeight={600}>
          {p.label}
        </text>
      ))}
      {series.map((s, si) => {
        const pts = s.points.map((p, i) => X(i, L, W, R, n) + ',' + Y(p.v, s.min, s.max, H, T, B)).join(' ');
        const first = s.points[0];
        const last = s.points[n - 1];
        return (
          <g key={'s' + si}>
            <polyline
              className="line"
              pathLength={1}
              points={pts}
              fill="none"
              stroke={s.color}
              strokeWidth={3.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {s.points.map((p, i) => (
              <circle
                key={'d' + i}
                className="dot"
                style={{ animationDelay: 160 + i * 55 + 'ms' }}
                cx={X(i, L, W, R, n)}
                cy={Y(p.v, s.min, s.max, H, T, B)}
                r={5}
                fill="var(--surface)"
                stroke={s.color}
                strokeWidth={3}
              />
            ))}
            <text x={L - 10} y={Y(s.max, s.min, s.max, H, T, B) + 4} textAnchor="end" fontSize={11.5} fill="var(--ink-2)" fontWeight={700}>
              {s.max}
            </text>
            <text x={L - 10} y={Y(s.min, s.min, s.max, H, T, B) + 4} textAnchor="end" fontSize={11.5} fill="var(--ink-2)" fontWeight={700}>
              {s.min}
            </text>
            <text x={X(0, L, W, R, n)} y={Y(first.v, s.min, s.max, H, T, B) - 12} textAnchor="middle" fontSize={12.5} fontWeight={700} fill={s.color}>
              {first.v}
            </text>
            <text x={X(n - 1, L, W, R, n)} y={Y(last.v, s.min, s.max, H, T, B) - 12} textAnchor="middle" fontSize={12.5} fontWeight={700} fill={s.color}>
              {last.v}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function DesktopBarChart({
  W,
  H,
  labels,
  values,
  color,
  extraLine,
  annotate = true,
}: {
  W: number;
  H: number;
  labels: string[];
  values: number[];
  color: string;
  extraLine?: { values: number[]; color: string } | null;
  annotate?: boolean;
}) {
  const L = 38, R = 16, T = 24, B = 32;
  const max = Math.max(...values, ...(extraLine ? extraLine.values : [0])) * 1.22 || 1;
  const n = labels.length;
  const step = (W - L - R) / n;
  const bw = Math.min(44, step * 0.52);
  const grid = [];
  for (let k = 0; k <= 3; k++) {
    const gy = T + ((H - T - B) * k) / 3;
    grid.push(<line key={'g' + k} x1={L} y1={gy} x2={W - R} y2={gy} stroke="var(--line-soft)" strokeWidth={1.3} strokeDasharray="4 6" />);
  }
  const linePts = extraLine
    ? extraLine.values.map((v, i) => L + step * (i + 0.5) + ',' + (H - B - ((H - T - B) * v) / max)).join(' ')
    : '';
  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="统计柱状图">
      {grid}
      {labels.map((lab, i) => {
        const cx = L + step * (i + 0.5);
        const bh = ((H - T - B) * values[i]) / max;
        return (
          <g key={'b' + i}>
            <rect
              className="bar"
              x={cx - bw / 2}
              y={H - B - bh}
              width={bw}
              height={Math.max(2, bh)}
              rx={6}
              fill={color}
              stroke="var(--line)"
              strokeWidth={1.6}
            />
            {annotate !== false ? (
              <text x={cx} y={H - B - bh - 7} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--ink)">
                {values[i]}
              </text>
            ) : null}
            <text x={cx} y={H - 10} textAnchor="middle" fontSize={12} fill="var(--ink-2)" fontWeight={600}>
              {lab}
            </text>
          </g>
        );
      })}
      {extraLine ? (
        <g>
          <polyline
            points={linePts}
            fill="none"
            stroke={extraLine.color}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="1 8"
          />
          {extraLine.values.map((v, i) => {
            const cx = L + step * (i + 0.5);
            const cy = H - B - ((H - T - B) * v) / max;
            return (
              <circle
                key={'e' + i}
                className="dot"
                style={{ animationDelay: 120 + i * 50 + 'ms' }}
                cx={cx}
                cy={cy}
                r={4.8}
                fill="var(--surface)"
                stroke={extraLine.color}
                strokeWidth={2.8}
              />
            );
          })}
        </g>
      ) : null}
    </svg>
  );
}

/* ---------- 手机端 ---------- */

export interface MobileSeries extends ChartSeries {
  name: string;
  axis: 'left' | 'right';
}

export function MobileLineChart({ series }: { series: MobileSeries[] }) {
  const W = 340, H = 190, L = 38, R = 38, T = 14, B = 28;
  const n = series[0].points.length;
  const grid = [];
  for (let k = 0; k <= 3; k++) {
    const gy = T + ((H - T - B) * k) / 3;
    grid.push(<line key={'g' + k} x1={L} y1={gy} x2={W - R} y2={gy} stroke="var(--line-soft)" strokeWidth={1.2} strokeDasharray="3 5" />);
  }
  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series[0].name}>
      {grid}
      {series[0].points.map((p, i) => (
        <text key={'x' + i} x={X(i, L, W, R, n)} y={H - 8} textAnchor="middle" fontSize={10.5} fill="var(--ink-2)" fontWeight={600}>
          {p.label}
        </text>
      ))}
      {series.map((s, si) => {
        const pts = s.points.map((p, i) => X(i, L, W, R, n) + ',' + Y(p.v, s.min, s.max, H, T, B)).join(' ');
        const first = s.points[0];
        const last = s.points[s.points.length - 1];
        const tickX = s.axis === 'left' ? L - 6 : W - R + 6;
        const tickAnchor = s.axis === 'left' ? 'end' : 'start';
        return (
          <g key={'s' + si}>
            <polyline
              className="line"
              pathLength={1}
              points={pts}
              fill="none"
              stroke={s.color}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {s.points.map((p, i) => (
              <circle
                key={'d' + i}
                className="dot"
                style={{ animationDelay: 160 + i * 55 + 'ms' }}
                cx={X(i, L, W, R, n)}
                cy={Y(p.v, s.min, s.max, H, T, B)}
                r={4.2}
                fill="var(--surface)"
                stroke={s.color}
                strokeWidth={2.6}
              />
            ))}
            <text x={tickX} y={Y(s.max, s.min, s.max, H, T, B) + 4} textAnchor={tickAnchor} fontSize={10} fill="var(--ink-2)" fontWeight={700}>
              {s.max}
            </text>
            <text x={tickX} y={Y(s.min, s.min, s.max, H, T, B) + 4} textAnchor={tickAnchor} fontSize={10} fill="var(--ink-2)" fontWeight={700}>
              {s.min}
            </text>
            <text x={X(0, L, W, R, n)} y={Y(first.v, s.min, s.max, H, T, B) - 9} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={s.color}>
              {first.v}
            </text>
            <text x={X(n - 1, L, W, R, n)} y={Y(last.v, s.min, s.max, H, T, B) - 9} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={s.color}>
              {last.v}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function MobileBarChart({
  labels,
  values,
  color,
  extraLine,
}: {
  labels: string[];
  values: number[];
  color: string;
  unit?: string;
  extraLine?: { values: number[]; color: string } | null;
}) {
  const W = 340, H = 160, L = 30, R = 12, T = 16, B = 26;
  const max = Math.max(...values, ...(extraLine ? [Math.max(...extraLine.values)] : [0])) * 1.2 || 1;
  const n = labels.length;
  const bw = ((W - L - R) / n) * 0.52;
  const grid = [];
  for (let k = 0; k <= 2; k++) {
    const gy = T + ((H - T - B) * k) / 2;
    grid.push(<line key={'g' + k} x1={L} y1={gy} x2={W - R} y2={gy} stroke="var(--line-soft)" strokeWidth={1.2} strokeDasharray="3 5" />);
  }
  const linePts = extraLine
    ? extraLine.values
        .map((v, i) => L + ((W - L - R) * (i + 0.5)) / n + ',' + (H - B - ((H - T - B) * v) / max))
        .join(' ')
    : '';
  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="最近 7 天统计图">
      {grid}
      {labels.map((lab, i) => {
        const cx = L + ((W - L - R) * (i + 0.5)) / n;
        const bh = ((H - T - B) * values[i]) / max;
        return (
          <g key={'b' + i}>
            <rect
              className="bar"
              x={cx - bw / 2}
              y={H - B - bh}
              width={bw}
              height={Math.max(2, bh)}
              rx={5}
              fill={color}
              stroke="var(--line)"
              strokeWidth={1.4}
            />
            <text x={cx} y={H - B - bh - 5} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="var(--ink)">
              {values[i]}
            </text>
            <text x={cx} y={H - 8} textAnchor="middle" fontSize={10.5} fill="var(--ink-2)" fontWeight={600}>
              {lab}
            </text>
          </g>
        );
      })}
      {extraLine ? (
        <g>
          <polyline
            pathLength={1}
            points={linePts}
            fill="none"
            stroke={extraLine.color}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="1 7"
          />
          {extraLine.values.map((v, i) => {
            const cx = L + ((W - L - R) * (i + 0.5)) / n;
            return (
              <circle
                key={'e' + i}
                className="dot"
                style={{ animationDelay: 120 + i * 50 + 'ms' }}
                cx={cx}
                cy={H - B - ((H - T - B) * v) / max}
                r={4}
                fill="var(--surface)"
                stroke={extraLine.color}
                strokeWidth={2.4}
              />
            );
          })}
        </g>
      ) : null}
    </svg>
  );
}

/* ---------- 睡眠作息时间轴（桌面端 + 手机端共用） ---------- */

const sleepPct = (m: number, full = 1440) => Math.max(0, Math.min(100, (m / full) * 100));
const sleepClock = (m: number) => (m >= 1440 ? '24:00' : hm(m));

function segTitle(seg: SleepSegment): string {
  const kindLabel = seg.kind === 'night' ? '夜睡' : '小睡';
  const len = seg.end - seg.start;
  const span = sleepClock(seg.start) + '–' + sleepClock(seg.end);
  const cont = seg.continued ? '（跨夜延续）' : seg.continues ? '（跨夜前半段）' : '';
  const full = seg.full && (seg.continued || seg.continues) && seg.fullMin ? ' · 整段 ' + seg.full + ' 共 ' + minutesText(seg.fullMin) : '';
  return kindLabel + ' ' + span + cont + ' · 本段 ' + minutesText(len) + full;
}

/**
 * 每一天一行：横轴固定为当天 00:00 → 24:00（24 小时制），蓝色条 = 夜睡、黄色条 = 小睡；
 * 跨夜睡眠按自然日拆开，例如 24 日 21:00–24:00 记在 24 日，25 日 00:00–08:00 记在 25 日。
 */
export function SleepRhythmChart({ days, compact = false }: { days: SleepDay[]; compact?: boolean }) {
  const axis = ['00:00', '06:00', '12:00', '18:00', '24:00'];
  return (
    <div
      className={'sleep-chart' + (compact ? ' sleep-chart--compact' : '')}
      role="img"
      aria-label="最近 7 天睡眠作息：每天 0 点到 24 点的夜睡与小睡时段，跨夜睡眠按天拆分，以及起夜次数"
    >
      <div className="sleep-row sleep-row--axis" aria-hidden="true">
        <span className="sleep-row__label" />
        <div className="sleep-axis">
          {axis.map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </div>
        <span className="sleep-wake-head">{compact ? '起夜' : '起夜次数'}</span>
      </div>
      {days.map((d) => {
        const label = compact ? d.label.replace(/^\d+-/, '') + '日' : d.label;
        const wakeText = d.wakes > 0 ? '起夜 ' + d.wakes + ' 次' : d.hasStart ? '整夜觉' : '跨夜';
        return (
          <div className="sleep-row" key={d.label}>
            <span className="sleep-row__label">{label}</span>
            <div className="sleep-row__track">
              {[25, 50, 75].map((p) => (
                <i key={p} className="sleep-row__tick" style={{ left: p + '%' }} />
              ))}
              {d.segments.map((seg, i) => (
                <span
                  key={i}
                  className={
                    'sleep-bar sleep-bar--' +
                    (seg.kind === 'night' ? 'night' : 'nap') +
                    (seg.continued ? ' sleep-bar--cont' : '') +
                    (seg.continues ? ' sleep-bar--continues' : '')
                  }
                  style={{ left: sleepPct(seg.start) + '%', width: Math.max(0.3, sleepPct(seg.end - seg.start)) + '%' }}
                  title={segTitle(seg)}
                />
              ))}
            </div>
            <span className={'sleep-wake' + (d.wakes > 0 ? ' is-on' : '') + (!d.hasStart && d.hasCont ? ' sleep-wake--cont' : '')}>
              {wakeText}
            </span>
          </div>
        );
      })}
      <div className="sleep-foot" aria-hidden="true">
        {days.map((d) => (
          <span key={d.label} className="sr-only">
            {d.label}：
            {d.segments
              .map((seg) => (seg.kind === 'night' ? '夜睡 ' : '小睡 ') + sleepClock(seg.start) + ' 到 ' + sleepClock(seg.end) + (seg.continued ? '（跨夜延续）' : ''))
              .join('，')}
            ，共 {minutesText(sleepDayMinutes(d))}，起夜 {d.wakes} 次
          </span>
        ))}
      </div>
    </div>
  );
}
