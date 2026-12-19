'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type ThemePref = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  /** 用户选择的主题偏好（light / dark / system），存于 localStorage 的 bb-theme */
  pref: ThemePref;
  /** 当前实际生效的主题 */
  resolved: ResolvedTheme;
  setPref: (p: ThemePref) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function systemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveTheme(pref: ThemePref): ResolvedTheme {
  if (pref === 'dark') return 'dark';
  if (pref === 'light') return 'light';
  return systemTheme();
}

function readStoredPref(): ThemePref {
  try {
    const v = localStorage.getItem('bb-theme');
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    /* ignore */
  }
  return 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>('system');
  const [resolved, setResolved] = useState<ResolvedTheme>('light');

  const applyPref = useCallback((p: ThemePref) => {
    const t = resolveTheme(p);
    document.documentElement.setAttribute('data-theme', t);
    try {
      localStorage.setItem('bb-theme', p);
    } catch {
      /* ignore */
    }
    setResolved(t);
    document.dispatchEvent(new CustomEvent('od-theme', { detail: { pref: p, theme: t } }));
  }, []);

  useEffect(() => {
    const p = readStoredPref();
    setPrefState(p);
    const t = resolveTheme(p);
    document.documentElement.setAttribute('data-theme', t);
    setResolved(t);

    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (readStoredPref() === 'system') {
        const tt = mq.matches ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', tt);
        setResolved(tt);
      }
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    applyPref(p);
  }, [applyPref]);

  const value = useMemo(() => ({ pref, resolved, setPref }), [pref, resolved, setPref]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
