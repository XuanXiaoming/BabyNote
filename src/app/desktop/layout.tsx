import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: '宝宝成长记 · 桌面端工作台',
};

export default function DesktopLayout({ children }: { children: ReactNode }) {
  return children;
}
