'use client';

import { Icon } from './Icon';

/** 统计小组件的人工排序按钮（上移 / 下移） */
export function WidgetTools({
  index,
  total,
  name,
  onMove,
  compact = false,
}: {
  index: number;
  total: number;
  name: string;
  onMove: (dir: -1 | 1) => void;
  compact?: boolean;
}) {
  return (
    <span className={'wgt-tools' + (compact ? ' wgt-tools--compact' : '')} role="group" aria-label={name + ' 排序'}>
      <button type="button" className="wgt-btn" disabled={index <= 0} aria-label={'上移「' + name + '」'} title="上移" onClick={() => onMove(-1)}>
        <Icon name="chevron-up" size="16px" />
      </button>
      <button type="button" className="wgt-btn" disabled={index >= total - 1} aria-label={'下移「' + name + '」'} title="下移" onClick={() => onMove(1)}>
        <Icon name="chevron-down" size="16px" />
      </button>
    </span>
  );
}
