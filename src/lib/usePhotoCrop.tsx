'use client';

import { useRef, useState, type ReactNode } from 'react';
import { ImageCropDialog } from '@/components/AvatarCropDialog';
import type { ToastKind } from './data';

interface UsePhotoCropOptions {
  /** 裁剪确认后得到两份文件：1:1 裁剪图（1080 JPEG，用于卡片/分享）与用户上传的原始文件（用于压缩保存原图，详情查看） */
  onCropped: (croppedFile: File, originalFile: File) => void | Promise<void>;
  toast?: (msg: string, kind?: ToastKind) => void;
  title?: string;
  hint?: string;
}

/**
 * 记录 / 里程碑照片统一裁剪：选择图片 → 1:1 方形裁剪（拖动 + 缩放）→ 输出 1080px JPEG。
 * 保证上传后的照片在列表、详情、里程碑卡片和分享卡片里都按同一比例展示，不会再被二次裁切。
 */
export function usePhotoCrop({ onCropped, toast, title = '裁剪照片', hint = '拖动图片调整位置，滑块缩放；照片会按 1:1 正方形裁剪，列表、详情和分享卡片都使用这张方图。' }: UsePhotoCropOptions) {
  const [src, setSrc] = useState<string | null>(null);
  const srcRef = useRef<string | null>(null);
  const nameRef = useRef('照片.jpg');
  const origRef = useRef<File | null>(null);

  const close = () => {
    if (srcRef.current) {
      try {
        URL.revokeObjectURL(srcRef.current);
      } catch {
        /* ignore */
      }
      srcRef.current = null;
    }
    setSrc(null);
    origRef.current = null;
  };

  const open = (file: File | null | undefined) => {
    if (!file) return;
    const looksImage = /^image\//.test(file.type || '') || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name || '');
    if (!looksImage) {
      toast?.('只支持 JPG、PNG、WebP 等图片文件', 'err');
      return;
    }
    if (srcRef.current) {
      try {
        URL.revokeObjectURL(srcRef.current);
      } catch {
        /* ignore */
      }
    }
    const url = URL.createObjectURL(file);
    srcRef.current = url;
    nameRef.current = file.name || '照片.jpg';
    origRef.current = file;
    setSrc(url);
  };

  const dialog: ReactNode = (
    <ImageCropDialog
      open={!!src}
      src={src}
      shape="square"
      outputSize={1080}
      title={title}
      hint={hint}
      onCancel={close}
      onConfirm={async (blob) => {
        const base = (nameRef.current || '照片').replace(/\.[^.]+$/, '') || '照片';
        const croppedFile = new File([blob], base + '.jpg', { type: 'image/jpeg' });
        const originalFile = origRef.current || croppedFile;
        await onCropped(croppedFile, originalFile);
        close();
      }}
    />
  );

  return { open, dialog, active: !!src, close };
}
