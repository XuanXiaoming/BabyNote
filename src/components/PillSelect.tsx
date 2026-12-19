'use client';

import { Icon } from './Icon';

export interface PillOption {
  value: string;
  label: string;
}

/** 手绘胶囊下拉：原生 select 去掉默认外观，统一描边、投影、主题感知的箭头，选中后高亮为黄色 */
export function PillSelect({
  value,
  onChange,
  options,
  ariaLabel,
  id,
  className = '',
  title,
}: {
  value: string;
  onChange: (v: string) => void;
  options: PillOption[];
  ariaLabel: string;
  id?: string;
  className?: string;
  title?: string;
}) {
  return (
    <span className={'pill-select' + (value ? ' is-on' : '') + (className ? ' ' + className : '')} title={title}>
      <select id={id} className="pill-select__native" value={value} aria-label={ariaLabel} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chevron-down" size="14px" className="pill-select__chev" />
    </span>
  );
}
