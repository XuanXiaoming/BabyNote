'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/**
 * 动态加载（增量渲染）：数据很多时先渲染 page 条，滚动到列表底部的哨兵元素附近再追加 page 条。
 * key 变化（筛选条件 / 宝宝切换）时自动回到第一页。
 */
export function useIncrementalLimit(key: string, total: number, page: number, rootRef: RefObject<HTMLElement | null>, active = true) {
  const [state, setState] = useState<{ key: string; limit: number }>({ key, limit: page });
  const limit = state.key === key ? Math.min(state.limit, Math.max(total, page)) : page;

  useEffect(() => {
    setState((s) => (s.key === key && s.limit === page ? s : { key, limit: page }));
  }, [key, page]);

  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const el = sentinelRef.current;
    if (!el || limit >= total) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        setState((s) => {
          const cur = s.key === key ? s.limit : page;
          if (cur >= total) return s;
          return { key, limit: Math.min(total, cur + page) };
        });
      },
      { root: rootRef.current || null, rootMargin: '260px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [key, total, page, limit, active, rootRef]);

  const loadMore = useCallback(() => {
    setState((s) => {
      const cur = s.key === key ? s.limit : page;
      if (cur >= total) return s;
      return { key, limit: Math.min(total, cur + page) };
    });
  }, [key, total, page]);

  return { limit, sentinelRef, hasMore: limit < total, loadMore };
}
