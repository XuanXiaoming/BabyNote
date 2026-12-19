'use client';

import { useRef, useState } from 'react';
import { Icon } from './Icon';
import type { ToastKind } from '@/lib/data';

export interface ToastItem {
  id: number;
  msg: string;
  kind: ToastKind;
  out?: boolean;
}

/** 全局 toast 列表（桌面端 2600ms 后淡出，手机端 2400ms 后淡出） */
export function useToasts(holdMs = 2600) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const toast = (msg: string, kind: ToastKind = 'ok') => {
    const id = ++seq.current;
    setToasts((list) => [...list, { id, msg, kind }]);
    window.setTimeout(() => {
      setToasts((list) => list.map((t) => (t.id === id ? { ...t, out: true } : t)));
      window.setTimeout(() => {
        setToasts((list) => list.filter((t) => t.id !== id));
      }, 220);
    }, holdMs);
  };

  return { toasts, toast };
}

export function ToastRegion({ toasts, regionId, fixed = true }: { toasts: ToastItem[]; regionId?: string; fixed?: boolean }) {
  return (
    <div
      className={fixed ? 'toast-region toast-region--fixed' : 'toast-region'}
      id={regionId}
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((t) => (
        <div key={t.id} className={'toast toast--' + t.kind + (t.out ? ' toast--out' : '')}>
          <Icon name={t.kind === 'err' ? 'alert' : t.kind === 'info' ? 'info' : 'check'} size="20px" />
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}
