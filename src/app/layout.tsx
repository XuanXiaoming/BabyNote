import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';

export const metadata: Metadata = {
  title: '宝宝成长记',
  description: '一本摊在桌上的奶油色宝宝手账 · 家庭 NAS 内网记录应用',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // 真机全屏模式使用 env(safe-area-inset-*) 适配刘海/底部手势条
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbf6e8' },
    { media: '(prefers-color-scheme: dark)', color: '#1d2532' },
  ],
};

/* 在首帧绘制前根据 localStorage 的 bb-theme 设置 data-theme，避免主题闪烁 */
const THEME_BOOT_SCRIPT =
  "(function(){try{var p=localStorage.getItem('bb-theme')||'system';" +
  "var t=p==='dark'?'dark':p==='light'?'light':(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');" +
  "document.documentElement.setAttribute('data-theme',t);}catch(e){}})();";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
