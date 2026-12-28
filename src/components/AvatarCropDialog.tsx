'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Icon } from './Icon';

export interface ImageCropDialogProps {
  open: boolean;
  /** 待裁剪图片的 object URL */
  src: string | null;
  onCancel: () => void;
  /** 确认裁剪：回调收到 outputSize × outputSize JPEG Blob；抛错时弹窗保持打开并显示错误 */
  onConfirm: (blob: Blob) => Promise<void>;
  /** 弹窗标题（默认头像裁剪） */
  title?: string;
  /** 说明文案 */
  hint?: string;
  /** 裁剪区域形状：头像 = 圆形遮罩（输出仍是方形）；记录照片 = 方形 */
  shape?: 'circle' | 'square';
  /** 输出边长（像素） */
  outputSize?: number;
  confirmLabel?: string;
}

/** 通用图片裁剪弹窗：拖动图片调整位置 + 滑块缩放，输出 1:1 正方形 JPEG；头像用圆形遮罩，记录照片用方形 */
export function ImageCropDialog({
  open,
  src,
  onCancel,
  onConfirm,
  title = '裁剪头像',
  hint = '拖动图片调整位置，滑块缩放；头像会按中间圆形区域裁剪。',
  shape = 'circle',
  outputSize = 512,
  confirmLabel = '使用这张照片',
}: ImageCropDialogProps) {
  const [vp, setVp] = useState(280);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const [busy, setBusy] = useState(false);
  const OUT_SIZE = outputSize;
  const [err, setErr] = useState('');
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    if (!open || !src) return;
    let cancelled = false;
    setNat(null);
    setErr('');
    setBusy(false);
    setZoom(1);
    const im = new Image();
    im.onload = () => {
      if (cancelled) return;
      const size = Math.max(180, Math.round(stageRef.current?.clientWidth || 280));
      const nw = im.naturalWidth || im.width || 1;
      const nh = im.naturalHeight || im.height || 1;
      const base = Math.max(size / nw, size / nh);
      imgRef.current = im;
      setVp(size);
      setNat({ w: nw, h: nh });
      setZoom(1);
      setTx((size - nw * base) / 2);
      setTy((size - nh * base) / 2);
    };
    im.onerror = () => {
      if (!cancelled) setErr('无法读取这张图片，请换一张 JPG / PNG / WebP 试试');
    };
    im.src = src;
    return () => {
      cancelled = true;
      imgRef.current = null;
    };
  }, [open, src]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onCancel]);

  const baseScale = nat ? Math.max(vp / nat.w, vp / nat.h) : 1;
  const scale = baseScale * zoom;
  const dw = nat ? nat.w * scale : vp;
  const dh = nat ? nat.h * scale : vp;

  const clampXY = (x: number, y: number, sc = scale): [number, number] => {
    if (!nat) return [x, y];
    const w = nat.w * sc;
    const h = nat.h * sc;
    return [Math.min(0, Math.max(vp - w, x)), Math.min(0, Math.max(vp - h, y))];
  };

  const changeZoom = (nz: number) => {
    if (!nat) {
      setZoom(nz);
      return;
    }
    const old = zoom || 1;
    const cx = vp / 2;
    const cy = vp / 2;
    const wx = (cx - tx) / (baseScale * old);
    const wy = (cy - ty) / (baseScale * old);
    const ns = baseScale * nz;
    const [nx, ny] = clampXY(cx - wx * ns, cy - wy * ns, ns);
    setZoom(nz);
    setTx(nx);
    setTy(ny);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!nat || busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: tx, oy: ty };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const [nx, ny] = clampXY(d.ox + (e.clientX - d.sx), d.oy + (e.clientY - d.sy));
    setTx(nx);
    setTy(ny);
  };
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current && dragRef.current.id === e.pointerId) dragRef.current = null;
  };

  const confirm = async () => {
    if (!nat || busy || !src) return;
    const im = imgRef.current;
    if (!im) {
      setErr('图片还没准备好，请稍后再试');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUT_SIZE;
      canvas.height = OUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('浏览器不支持图片裁剪');
      const sx = -tx / scale;
      const sy = -ty / scale;
      const sw = vp / scale;
      const sh = vp / scale;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, OUT_SIZE, OUT_SIZE);
      ctx.drawImage(im, sx, sy, sw, sh, 0, 0, OUT_SIZE, OUT_SIZE);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      if (!blob) throw new Error('裁剪失败，请重试');
      await onConfirm(blob);
    } catch (e) {
      setErr(e instanceof Error ? e.message : '裁剪失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  if (!open || !src) return null;

  return (
    <div
      className="crop-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="imageCropTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="crop-card">
        <div className="crop-head">
          <h3 id="imageCropTitle">{title}</h3>
          <button type="button" className="icon-btn icon-btn--plain" aria-label="取消裁剪" disabled={busy} onClick={onCancel}>
            <Icon name="close" size="20px" />
          </button>
        </div>
        <div
          className="crop-stage"
          ref={stageRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {nat ? (
            <img
              src={src}
              alt="裁剪预览"
              draggable={false}
              style={{ width: dw, height: dh, left: tx, top: ty }}
            />
          ) : null}
          <div className={'crop-mask' + (shape === 'square' ? ' crop-mask--square' : '')} aria-hidden="true" />
          {err ? <div className="crop-err">{err}</div> : null}
        </div>
        <label className="crop-zoom">
          <span>缩放</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            disabled={!nat || busy}
            aria-label="头像缩放"
            onChange={(e) => changeZoom(Number(e.target.value))}
          />
          <span className="crop-zoom__val">{Math.round(zoom * 100)}%</span>
        </label>
        <p className="card-sub">{hint}</p>
        <div className="crop-foot">
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={onCancel}>
            取消
          </button>
          <button type="button" className="btn btn--primary" id="avatarCropConfirm" disabled={!nat || busy} onClick={() => void confirm()}>
            {busy ? (
              <span className="spin" style={{ display: 'inline-flex' }}>
                <Icon name="refresh" size="17px" />
              </span>
            ) : (
              <Icon name="check" size="17px" />
            )}
            {busy ? '上传中…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 头像裁剪沿用原导出名 */
export const AvatarCropDialog = ImageCropDialog;
