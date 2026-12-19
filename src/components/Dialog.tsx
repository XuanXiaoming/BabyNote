'use client';

import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Icon } from './Icon';

interface DialogProps {
  id: string;
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** 标题 h3 的 id（默认 `${id}Title`，沿用原型的 recordDlgTitle / msPickTitle 等命名） */
  titleId?: string;
  /** 自定义宽度（默认沿用 desktop.css 中 dialog 的 min(600px, calc(100% - 32px))） */
  width?: string;
  headExtra?: ReactNode;
  footer?: ReactNode;
  bodyId?: string;
  footerId?: string;
  bodyRef?: RefObject<HTMLDivElement | null>;
  children?: ReactNode;
}

/**
 * 桌面端原生 <dialog> 封装：showModal/close 由 open 驱动，
 * Esc（cancel）、点击遮罩、关闭按钮都会调用 onClose。
 */
export function Dialog({ id, open, onClose, title, titleId, width, headExtra, footer, bodyId, footerId, bodyRef, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const h3Id = titleId || id + 'Title';

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open) {
      if (!d.open) {
        try {
          d.showModal();
        } catch {
          d.setAttribute('open', '');
        }
      }
    } else if (d.open) {
      try {
        d.close();
      } catch {
        d.removeAttribute('open');
      }
    }
  }, [open]);

  return (
    <dialog
      id={id}
      ref={ref}
      aria-labelledby={h3Id}
      style={width ? { width } : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dlg">
        <div className="dlg-head">
          <h3 id={h3Id}>{title}</h3>
          {headExtra}
          <button type="button" className="icon-btn icon-btn--plain dlg-close" aria-label="关闭" onClick={onClose}>
            <Icon name="close" size="20px" />
          </button>
        </div>
        <div className="dlg-body" id={bodyId} ref={bodyRef}>
          {open ? children : null}
        </div>
        <div className="dlg-foot" id={footerId}>{footer}</div>
      </div>
    </dialog>
  );
}
