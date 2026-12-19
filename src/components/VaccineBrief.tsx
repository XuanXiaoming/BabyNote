'use client';

import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { addMonths, sortVaccines, type VaccineItem } from '@/lib/data';
import { dateLabelYMD } from '@/lib/timeline';

/**
 * 统计区「疫苗接种情况」组件：只显示三条 ——
 * 1) 上次接种的疫苗（已完成里完成日期最近的一条）
 * 2) 即将接种的两支疫苗（未完成按计划日期与今天距离由近到远，取前两条）及计划接种时间
 */
export function VaccineBrief({
  vaccines,
  birthDate,
  today,
  variant = 'desktop',
}: {
  vaccines: VaccineItem[];
  birthDate: string;
  today: string;
  variant?: 'desktop' | 'mobile';
}) {
  const { pending, done } = sortVaccines(vaccines, birthDate, today);
  const last = done[0] || null;
  const next = pending.slice(0, 2);
  const todayMs = new Date(today + 'T00:00:00').getTime();

  const daysFromToday = (date: string) => {
    const t = new Date(date + 'T00:00:00').getTime();
    if (isNaN(t)) return null;
    return Math.round((t - todayMs) / 86400000);
  };

  const empty = (kicker: string, text: string, key: string) => (
    <div key={key} className="vac-brief__item vac-brief__item--empty" role="listitem">
      <span className="vac-brief__ico tone-m">
        <Icon name="vaccine" size="18px" />
      </span>
      <div className="vac-brief__main">
        <span className="vac-brief__kicker">{kicker}</span>
        <span className="vac-brief__sub">{text}</span>
      </div>
    </div>
  );

  const rows: ReactNode[] = [];

  if (last) {
    rows.push(
      <div key="done" className="vac-brief__item vac-brief__item--done" role="listitem" data-vac-slot="done">
        <span className="vac-brief__ico tone-m">
          <Icon name="check" size="18px" />
        </span>
        <div className="vac-brief__main">
          <span className="vac-brief__kicker">上次接种</span>
          <span className="vac-brief__name">
            {last.name}
            {last.dose ? <span className="badge badge--muted">{last.dose}</span> : null}
          </span>
          <span className="vac-brief__sub">
            {last.doneDate ? (
              <>
                <Icon name="clock" size="13px" />
                {dateLabelYMD(last.doneDate)} 完成
              </>
            ) : (
              '已完成 · 未填写完成日期'
            )}
          </span>
        </div>
      </div>,
    );
  } else {
    rows.push(empty('上次接种', vaccines.length ? '还没有已完成的接种记录' : '还没有疫苗项目', 'done-empty'));
  }

  for (let i = 0; i < 2; i++) {
    const v = next[i];
    if (!v) {
      rows.push(empty('即将接种', pending.length === 0 && vaccines.length ? '待接种计划已全部完成' : '暂无更多待接种计划', 'next-empty-' + i));
      continue;
    }
    const plan = birthDate ? addMonths(birthDate, v.month) : '';
    const diff = plan ? daysFromToday(plan) : null;
    rows.push(
      <div key={v.id} className="vac-brief__item vac-brief__item--next" role="listitem" data-vac-slot={'next-' + i}>
        <span className="vac-brief__ico tone-b">
          <Icon name="vaccine" size="18px" />
        </span>
        <div className="vac-brief__main">
          <span className="vac-brief__kicker">即将接种</span>
          <span className="vac-brief__name">
            {v.name}
            {v.dose ? <span className="badge badge--muted">{v.dose}</span> : null}
          </span>
          <span className="vac-brief__sub">
            {plan && diff != null ? (
              <>
                <Icon name="clock" size="13px" />
                计划 {dateLabelYMD(plan)}
                {diff > 0 ? <span className="badge badge--b">还有 {diff} 天</span> : null}
                {diff === 0 ? <span className="badge badge--y">就是今天</span> : null}
                {diff < 0 ? <span className="badge badge--c">已逾期 {-diff} 天</span> : null}
              </>
            ) : (
              '未填出生日期，无法计算计划时间'
            )}
          </span>
        </div>
      </div>,
    );
  }

  return (
    <div className={'vac-brief vac-brief--' + variant} role="list" aria-label="疫苗接种情况">
      {rows}
    </div>
  );
}
