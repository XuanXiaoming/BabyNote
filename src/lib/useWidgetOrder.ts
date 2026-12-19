'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * 统计小组件的人工排序：顺序保存在 localStorage（每台设备各自记忆）。
 * 保存的顺序里已不存在的 id 会被忽略，新出现的小组件自动追加在末尾。
 */
export function useWidgetOrder<T extends string>(storageKey: string, defaults: readonly T[]) {
  const [order, setOrder] = useState<T[]>(() => defaults.slice());

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const arr: unknown = JSON.parse(raw);
        if (Array.isArray(arr)) {
          const kept = arr.filter((x): x is T => typeof x === 'string' && (defaults as readonly string[]).indexOf(x) !== -1);
          const uniq = kept.filter((x, i) => kept.indexOf(x) === i);
          const missing = defaults.filter((d) => uniq.indexOf(d) === -1);
          setOrder([...uniq, ...missing]);
        }
      }
    } catch {
      /* 无痕模式 / 损坏数据：用默认顺序 */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const move = useCallback(
    (id: T, dir: -1 | 1) => {
      setOrder((prev) => {
        const i = prev.indexOf(id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= prev.length) return prev;
        const next = prev.slice();
        next[i] = prev[j];
        next[j] = prev[i];
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    [storageKey],
  );

  return { order, move };
}
