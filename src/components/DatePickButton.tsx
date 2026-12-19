'use client';

import { useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { Icon } from './Icon';
import { dateLabelYMD } from '@/lib/timeline';

/**
 * 整块可点的日期选择按钮：外层是手绘胶囊样式，透明原生 date 输入铺满整个按钮。
 * 点击按钮任意位置都会调用 showPicker() 弹出日历（不支持的浏览器退回原生点击行为）。
 */
export function DatePickButton({
  value,
  onChange,
  placeholder = '全部日期',
  ariaLabel,
  id,
  className = '',
  showIcon = true,
  min,
  max,
  title = '点击任意位置选择日期',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  ariaLabel: string;
  id?: string;
  className?: string;
  showIcon?: boolean;
  min?: string;
  max?: string;
  title?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);

  const openPicker = (e: MouseEvent<HTMLInputElement>) => {
    const el = ref.current || e.currentTarget;
    if (!el) return;
    const anyEl = el as HTMLInputElement & { showPicker?: () => void };
    if (typeof anyEl.showPicker === 'function') {
      try {
        e.preventDefault();
        anyEl.showPicker();
      } catch {
        /* 需要用户手势等限制时退回原生行为 */
      }
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'ArrowDown') return;
    const el = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
    if (typeof el.showPicker === 'function') {
      try {
        e.preventDefault();
        el.showPicker();
      } catch {
        /* ignore */
      }
    }
  };

  return (
    <span className={'datepick' + (value ? ' is-on' : '') + (className ? ' ' + className : '')}>
      <span className="datepick__face" aria-hidden="true">
        {showIcon ? <Icon name="today" size="16px" /> : null}
        <span className="datepick__text" id={id}>
          {value ? dateLabelYMD(value) : placeholder}
        </span>
        <Icon name="chevron-down" size="14px" />
      </span>
      <input
        ref={ref}
        type="date"
        className="datepick__input"
        value={value}
        min={min}
        max={max}
        aria-label={ariaLabel}
        title={title}
        onClick={openPicker}
        onKeyDown={onKeyDown}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  );
}
