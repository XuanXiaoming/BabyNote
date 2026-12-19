'use client';

import { Icon } from './Icon';
import { useTheme, type ThemePref } from './ThemeProvider';

export const THEME_LABEL: Record<ThemePref, string> = { light: '白天', dark: '黑夜', system: '系统' };
export const THEME_ICON: Record<ThemePref, string> = { light: 'sun', dark: 'moon', system: 'monitor' };

const PREFS: ThemePref[] = ['light', 'dark', 'system'];

/** 胶囊三选主题切换（桌面端顶栏 / 分享卡片页） */
export function ThemeSeg() {
  const { pref, setPref } = useTheme();
  return (
    <div className="theme-seg" role="group" aria-label="主题切换">
      {PREFS.map((p) => (
        <button key={p} type="button" data-pref={p} aria-pressed={p === pref} onClick={() => setPref(p)}>
          <Icon name={THEME_ICON[p]} size="16px" />
          {THEME_LABEL[p]}
        </button>
      ))}
    </div>
  );
}
