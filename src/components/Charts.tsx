/* 统计图表：桌面端 + 手机端（与原型的 SVG 输出一致，入场动画沿用 tokens.css 的 .bar/.line/.dot） */

import { hm, minutesText, sleepDayMinutes, sleepIntervalText, spanMinutes, type SleepDay } from '@/lib/data';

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

const SLEEP_ORIGIN = 12 * 60; /* 横轴从当天 12:00 到次日 12:00，跨夜睡眠连成一段 */
const sleepOffset = (m: number) => (((m - SLEEP_ORIGIN) % 1440) + 1440) % 1440;
const sleepPct = (m: number, len: number, which: 'left' | 'width') =>
  which === 'left' ? (sleepOffset(m) / 1440) * 100 + '%' : (len / 1440) * 100 + '%';

/**
 * 每一天一行：横轴 24 小时（12:00 → 次日 12:00），蓝色条 = 夜间睡眠时段、黄色条 = 小睡时段，
 * 右侧写明起夜次数；鼠标悬停条形可看具体起止时间与时长。
 */
export function SleepRhythmChart({ days, compact = false }: { days: SleepDay[]; compact?: boolean }) {
  const axis = ['12:00', '18:00', '00:00', '06:00', '12:00'];
  return (
    <div
      className={'sleep-chart' + (compact ? ' sleep-chart--compact' : '')}
      role="img"
      aria-label="最近 7 天睡眠作息时间轴：每天夜间睡眠与小睡的时间段，以及起夜次数"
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
        const napLen = d.nap ? spanMinutes(d.nap) : 0;
        const nightLen = d.night ? spanMinutes(d.night) : 0;
        const label = compact ? d.label.replace(/^\d+-/, '') + '日' : d.label;
        return (
          <div className="sleep-row" key={d.label}>
            <span className="sleep-row__label">{label}</span>
            <div className="sleep-row__track">
              {[25, 50, 75].map((p) => (
                <i key={p} className="sleep-row__tick" style={{ left: p + '%' }} />
              ))}
              {d.nap ? (
                <span
                  className="sleep-bar sleep-bar--nap"
                  style={{ left: sleepPct(d.nap[0], napLen, 'left'), width: sleepPct(d.nap[0], napLen, 'width') }}
                  title={'小睡 ' + sleepIntervalText(d.nap) + ' · ' + minutesText(napLen)}
                />
              ) : null}
              {d.night ? (
                <span
                  className="sleep-bar sleep-bar--night"
                  style={{ left: sleepPct(d.night[0], nightLen, 'left'), width: sleepPct(d.night[0], nightLen, 'width') }}
                  title={'夜间睡眠 ' + sleepIntervalText(d.night) + ' · ' + minutesText(nightLen)}
                />
              ) : null}
            </div>
            <span className={'sleep-wake' + (d.wakes > 0 ? ' is-on' : '')}>{d.wakes > 0 ? '起夜 ' + d.wakes + ' 次' : '整夜觉'}</span>
          </div>
        );
      })}
      <div className="sleep-foot" aria-hidden="true">
        {days.map((d) => (
          <span key={d.label} className="sr-only">
            {d.label}：{d.night ? '夜间 ' + hm(d.night[0]) + ' 到 ' + hm(d.night[1]) : '没有夜间睡眠'}
            {d.nap ? '，小睡 ' + hm(d.nap[0]) + ' 到 ' + hm(d.nap[1]) : ''}，共 {minutesText(sleepDayMinutes(d))}，起夜 {d.wakes} 次
          </span>
        ))}
      </div>
    </div>
  );
}
