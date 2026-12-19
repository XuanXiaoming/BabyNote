'use client';

import { useEffect } from 'react';
import { Icon } from './Icon';

/** 点击图片放大、再点图片或空白处缩小（全屏光箱，Esc 也可关闭） */
export function Lightbox({ src, alt, onClose }: { src: string | null; alt?: string; onClose: () => void }) {
  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [src, onClose]);

  if (!src) return null;
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="放大查看图片" onClick={onClose}>
      <img
        src={src}
        alt={alt || '放大图片'}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      />
      <span className="lightbox__tip">点击图片或空白处缩小 · Esc 关闭</span>
      <button type="button" className="icon-btn lightbox__close" aria-label="缩小" onClick={onClose}>
        <Icon name="close" size="22px" />
      </button>
    </div>
  );
}
