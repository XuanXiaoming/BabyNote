'use client';

import { useEffect, useLayoutEffect, useRef, useState, type DependencyList, type RefObject } from 'react';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * 单行标题自适应字号：先按 maxPx 显示，若一行放不下就逐级缩小字号直到放得下或到 minPx。
 * 配合 CSS 的 white-space: nowrap; overflow: hidden; text-overflow: ellipsis 使用。
 */
export function useFitText<T extends HTMLElement>(text: string, maxPx: number, minPx: number, deps: DependencyList = []): [RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState(maxPx);

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const fit = () => {
      if (cancelled) return;
      const cur = ref.current;
      if (!cur) return;
      /* 容器宽度（卡片内文字区宽度） */
      const maxW = cur.clientWidth || cur.parentElement?.clientWidth || 0;
      if (maxW <= 0) return;
      let s = maxPx;
      cur.style.fontSize = s + 'px';
      let guard = 0;
      while (cur.scrollWidth > maxW + 0.5 && s > minPx && guard < 200) {
        s = Math.max(minPx, Math.round((s - 0.5) * 2) / 2);
        cur.style.fontSize = s + 'px';
        guard++;
      }
      setSize(s);
    };
    fit();
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fit) : 0;
    /* 字体 / 图片加载完成后可能宽度有变化，再量一次 */
    const fonts = (document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts;
    if (fonts && fonts.ready && typeof fonts.ready.then === 'function') {
      fonts.ready.then(() => { if (!cancelled) fit(); }).catch(() => {});
    }
    const onResize = () => fit();
    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, maxPx, minPx, ...deps]);

  return [ref, size];
}
