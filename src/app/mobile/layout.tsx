import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: '宝宝成长记 · 手机端原型',
};

export default function MobileLayout({ children }: { children: ReactNode }) {
  return children;
}
