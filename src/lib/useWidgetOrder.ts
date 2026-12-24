'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 统计小组件的人工排序。
 * 顺序优先保存在服务端（settings 表 stats_order_desktop / stats_order_mobile），
 * 换浏览器、清缓存、微信内置浏览器都能记住；localStorage 仅作即时缓存与兜底。
 */
export function useWidgetOrder<T extends string>(
  storageKey: string,
  defaults: readonly T[],
  remoteOrder?: readonly string[] | null,
  persist?: (order: T[]) => void,
  /** 旧顺序里还没有的新小组件（如新增的 teeth）插到哪个组件前面，而不是追加到末尾 */
  insertBefore?: Partial<Record<T, T>>,
) {
  const normalize = (arr: readonly unknown[]): T[] => {
    const kept = arr.filter((x): x is T => typeof x === 'string' && (defaults as readonly string[]).indexOf(x) !== -1);
    const uniq = kept.filter((x, i) => kept.indexOf(x) === i);
    const missing = defaults.filter((d) => uniq.indexOf(d) === -1);
    const out = [...uniq];
    for (const id of missing) {
      const before = insertBefore?.[id];
      const at = before ? out.indexOf(before) : -1;
      if (at !== -1) out.splice(at, 0, id);
      else out.push(id);
    }
    return out;
  };

  const [order, setOrder] = useState<T[]>(() => defaults.slice());
  const orderRef = useRef(order);
  orderRef.current = order;
  const persistRef = useRef(persist);
  persistRef.current = persist;

  const remoteKey = (remoteOrder || []).join(',');

  useEffect(() => {
    /* 服务端有保存的顺序：以服务端为准（跨设备 / 清缓存后仍生效） */
    if (remoteKey) {
      const merged = normalize(remoteKey.split(','));
      orderRef.current = merged;
      setOrder(merged);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(merged));
      } catch {
        /* ignore */
      }
      return;
    }
    /* 服务端还没有记录（例如首次升级）：退回本机 localStorage 里的旧顺序 */
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const arr: unknown = JSON.parse(raw);
        if (Array.isArray(arr)) {
          const merged = normalize(arr);
          orderRef.current = merged;
          setOrder(merged);
        }
      }
    } catch {
      /* 无痕模式 / 损坏数据：用默认顺序 */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, remoteKey]);

  const move = useCallback(
    (id: T, dir: -1 | 1) => {
      const prev = orderRef.current;
      const i = prev.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return;
      const next = prev.slice();
      next[i] = prev[j];
      next[j] = prev[i];
      orderRef.current = next;
      setOrder(next);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      try {
        persistRef.current?.(next);
      } catch {
        /* ignore */
      }
    },
    [storageKey],
  );

  return { order, move };
}
