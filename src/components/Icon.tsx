import type { CSSProperties } from 'react';
import { ICONS } from '@/lib/icons';
import { ART_LABELS, artInner, mascotInner, type MascotKind } from '@/lib/art';

interface IconProps {
  name: string;
  /** 图标尺寸，默认 20px（与原型的 1.25em 等价） */
  size?: string | number;
  className?: string;
}

/** 手绘图标：统一 1.9px 圆头描边，尺寸由 --od-icon-size 控制 */
export function Icon({ name, size = '20px', className }: IconProps) {
  return (
    <svg
      className={className ? 'od-icon ' + className : 'od-icon'}
      style={{ '--od-icon-size': size } as CSSProperties}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICONS[name] || '' }}
    />
  );
}

/** 吉祥物：小熊（主）/ 小兔（搭配） */
export function Mascot({ kind, size = 96, className = 'mascot' }: { kind: MascotKind; size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={kind === 'rabbit' ? '小兔吉祥物' : '小熊吉祥物'}
      dangerouslySetInnerHTML={{ __html: mascotInner(kind) }}
    />
  );
}

/** 本地手绘示例插画（替代真实家庭照片） */
export function Art({ kind }: { kind: string }) {
  return (
    <svg
      className="art"
      viewBox="0 0 400 300"
      role="img"
      aria-label={ART_LABELS[kind] || '手绘插画'}
      preserveAspectRatio="xMidYMid meet"
      dangerouslySetInnerHTML={{ __html: artInner(kind) }}
    />
  );
}
