/* 把分享卡片用 Canvas 2D 直接绘制成真实 PNG（1080px 宽，透明圆角），再用 Blob 下载 / 生成可长按保存的图片 */
import { ICONS } from './icons';
import { artInner, mascotInner } from './art';
import { TYPES, type RecType, type Tone } from './data';

export interface RenderedCardPng {
  dataUrl: string;
  blob: Blob;
  /** Blob 对象地址（用于 a[download] / object URL 释放） */
  url: string;
  fileName: string;
}

export interface ShareCardDrawData {
  babyName: string;
  title: string;
  note: string;
  date: string;
  time?: string;
  photo: string | null;
  /** 手绘示例插画类型（如 balloon / photo） */
  art: string | null;
  /** 记录类型：决定右上角角标的图标与配色 */
  type: RecType;
  ratio: '3:4' | '1:1';
}

/** 记录类型 → 色板变量名（与全站 tone-* 一致） */
export function toneCssVars(tone: Tone): { bg: string; ink: string } {
  const map: Record<Tone, [string, string]> = {
    b: ['--blue', '--blue-ink'],
    m: ['--mint', '--mint-ink'],
    y: ['--yellow', '--yellow-ink'],
    c: ['--coral', '--coral-ink'],
  };
  const [bg, ink] = map[tone] || map.y;
  return { bg, ink };
}

function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) throw new Error('生成的图片数据无效');
  const head = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  const mime = /data:([^;]+)/.exec(head)?.[1] || 'image/png';
  const bin = atob(body);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/* ---------- 颜色 / 字体：从页面 CSS 变量读取，跟随白天 / 黑夜主题 ---------- */
function cssVar(name: string, fallback: string): string {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  } catch {
    return fallback;
  }
}

function cssFont(name: string, fallback: string): string {
  /* 直接使用 CSS 字体栈原值（保留字体名两边的引号），否则 canvas 会把它判成非法字体并退回默认 10px sans-serif */
  return cssVar(name, fallback) || fallback;
}

/* ---------- 图片加载（缓存） ---------- */
const imgCache = new Map<string, Promise<HTMLImageElement>>();
function loadImage(src: string): Promise<HTMLImageElement> {
  const hit = imgCache.get(src);
  if (hit) return hit;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('图片加载失败'));
    im.src = src;
  });
  imgCache.set(src, p);
  p.catch(() => imgCache.delete(src));
  return p;
}

const ART_VARS = ['--art-bg', '--art-ink', '--art-y', '--art-b', '--art-m', '--art-p', '--art-cream', '--art-soft'];

function svgDataUrl(svg: string): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function iconUrl(name: string, color: string): string {
  const inner = ICONS[name] || ICONS.note;
  return svgDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`,
  );
}

/** 同一标签里重复的属性只保留最后一个（插画 / 吉祥物片段里 common 带 stroke-width 后再覆盖一次，HTML 能容错，但 SVG 作为图片解析时是非法 XML） */
function dedupeSvgAttrs(inner: string): string {
  return inner.replace(/<([a-zA-Z][\w-]*)((?:\s+[\w:-]+="[^"]*")+)(\s*\/?)>/g, (_m, tag: string, attrs: string, close: string) => {
    const list = Array.from(attrs.matchAll(/([\w:-]+)="([^"]*)"/g), (x) => [x[1], x[2]] as [string, string]);
    const last = new Map<string, number>();
    list.forEach(([k], i) => last.set(k, i));
    const kept = list
      .filter(([k], i) => last.get(k) === i)
      .map(([k, v]) => ` ${k}="${v}"`)
      .join('');
    return `<${tag}${kept}${close}>`;
  });
}

/** 把 SVG 里的 var(--art-*) 直接替换成当前主题的色值（data URL 图片里 CSS 变量 / <style> 在部分浏览器不生效） */
function resolveArtVars(inner: string): string {
  const map = new Map<string, string>();
  for (const v of ART_VARS) map.set(v, cssVar(v, '#000'));
  const resolved = inner.replace(/var\((--art-[a-z0-9-]+)\)/g, (_m, name: string) => map.get(name) || '#000');
  return dedupeSvgAttrs(resolved);
}

function artUrl(kind: string): string {
  return svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">${resolveArtVars(artInner(kind))}</svg>`);
}

function mascotUrl(kind: 'bear' | 'rabbit'): string {
  return svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${resolveArtVars(mascotInner(kind))}</svg>`);
}

/* ---------- 画布几何辅助 ---------- */
type Corner = [number, number, number, number];

/** 不规则圆角矩形路径：rx / ry 分别为 TL, TR, BR, BL 的椭圆半径，贴合手绘卡片的不规则圆角 */
function roundedPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rx: Corner, ry: Corner) {
  const [tlx, trx, brx, blx] = rx;
  const [tly, try_, bry, bly] = ry;
  ctx.beginPath();
  ctx.moveTo(x + tlx, y);
  ctx.lineTo(x + w - trx, y);
  ctx.ellipse(x + w - trx, y + try_, trx, try_, 0, -Math.PI / 2, 0);
  ctx.lineTo(x + w, y + h - bry);
  ctx.ellipse(x + w - brx, y + h - bry, brx, bry, 0, 0, Math.PI / 2);
  ctx.lineTo(x + blx, y + h);
  ctx.ellipse(x + blx, y + h - bly, blx, bly, 0, Math.PI / 2, Math.PI);
  ctx.lineTo(x, y + tly);
  ctx.ellipse(x + tlx, y + tly, tlx, tly, 0, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | Corner) {
  const a: Corner = typeof r === 'number' ? [r, r, r, r] : r;
  ctx.beginPath();
  ctx.moveTo(x + a[0], y);
  ctx.lineTo(x + w - a[1], y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + a[1]);
  ctx.lineTo(x + w, y + h - a[2]);
  ctx.quadraticCurveTo(x + w, y + h, x + w - a[2], y + h);
  ctx.lineTo(x + a[3], y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - a[3]);
  ctx.lineTo(x, y + a[0]);
  ctx.quadraticCurveTo(x, y, x + a[0], y);
  ctx.closePath();
}

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number, family: string) {
  ctx.font = `${weight} ${size}px ${family}`;
}

/** 单行放不下就缩小字号（最小 minSize），仍放不下则截断加省略号 */
function fitOneLine(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxSize: number, minSize: number, weight: number, family: string): { size: number; text: string } {
  let size = maxSize;
  setFont(ctx, weight, size, family);
  let guard = 0;
  while (ctx.measureText(text).width > maxW && size > minSize && guard < 200) {
    size = Math.max(minSize, Math.round((size - 0.5) * 2) / 2);
    setFont(ctx, weight, size, family);
    guard++;
  }
  let out = text;
  if (ctx.measureText(out).width > maxW) {
    while (out.length > 1 && ctx.measureText(out + '…').width > maxW) out = out.slice(0, -1);
    out = out + '…';
  }
  return { size, text: out };
}

/** 按字符折行（中文友好），最多 maxLines 行，超出加省略号 */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const lines: string[] = [];
  const chars = Array.from(text.replace(/\r/g, ''));
  let cur = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '\n') {
      lines.push(cur);
      cur = '';
      continue;
    }
    const test = cur + ch;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = ch;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
  kept[maxLines - 1] = last + '…';
  return kept;
}

/** 在矩形内按 object-fit 方式绘制图片 */
function drawFitted(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, mode: 'cover' | 'contain') {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = mode === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

/**
 * 仅生成分享卡片 PNG（1080px 宽）+ Blob + objectURL，不触发下载。
 * 直接 Canvas 2D 绘制：圆角外为透明像素、照片与图标稳定显示、不出现 html-to-image 在 Safari/WebKit 的缺失照片 / 横线 / 灰色三角伪影。
 */
export async function renderCardPng(data: ShareCardDrawData, fileName: string, targetWidth = 1080): Promise<RenderedCardPng> {
  const kind: '3:4' | '1:1' = data.ratio === '1:1' ? '1:1' : '3:4';
  const LW = kind === '1:1' ? 320 : 300;
  const LH = kind === '1:1' ? 320 : 400;
  const S = targetWidth / LW;
  const W = Math.round(targetWidth);
  const H = Math.round(LH * S);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持 Canvas，无法生成分享图片');

  const C = {
    surface: cssVar('--surface', '#fffdf6'),
    surface2: cssVar('--surface-2', '#f7f1e1'),
    line: cssVar('--line', '#3b3429'),
    lineSoft: cssVar('--line-soft', '#e2d8c2'),
    ink: cssVar('--ink', '#3b3429'),
    ink2: cssVar('--ink-2', '#655b4b'),
    artBg: cssVar('--art-bg', '#fdf7e7'),
    mint: cssVar('--mint', '#a9d6ba'),
  };
  const hand = cssFont('--font-hand', 'KaiTi, serif');
  const num = cssFont('--font-num', 'sans-serif');
  const body = cssFont('--font-body', '"PingFang SC", "Microsoft YaHei", sans-serif');
  const meta = TYPES[data.type] || TYPES.note;
  const tone = toneCssVars(meta.tone);
  const toneBg = cssVar(tone.bg, '#f3cd76');
  const toneInk = cssVar(tone.ink, '#4a3a12');

  /* 预先并行加载图片 / 图标，避免绘制时缺图 */
  const needsPhoto = !!data.photo;
  const needsArt = !needsPhoto && !!data.art;
  const needsBlank = !needsPhoto && !needsArt;
  const iconColor2 = C.ink2;
  const [photoImg, artImg, stickerIcon, babyIcon, clockIcon, mascotImg] = await Promise.all([
    needsPhoto ? loadImage(data.photo as string).catch(() => null) : Promise.resolve(null),
    needsArt ? loadImage(artUrl(data.art as string)).catch(() => null) : Promise.resolve(null),
    loadImage(iconUrl(meta.icon, toneInk)).catch(() => null),
    loadImage(iconUrl('baby', iconColor2)).catch(() => null),
    loadImage(iconUrl('clock', iconColor2)).catch(() => null),
    needsBlank ? loadImage(mascotUrl('rabbit')).catch(() => null) : Promise.resolve(null),
  ]);

  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.clearRect(0, 0, LW, LH);

  /* ---- 1. 量文字，算高度，确定照片区 ---- */
  const pad = 12;
  const textX = pad + 2;
  const textW = LW - textX * 2;

  setFont(ctx, 700, 11, body);
  const kickerIconW = 12;
  const kickerGap = 5;
  const kickerFit = fitOneLine(ctx, `宝宝成长记 · ${data.babyName || ''}`, textW - kickerIconW - kickerGap, 11, 8, 700, body);
  const kickerText = kickerFit.text;
  const kickerH = 16;

  const maxTitle = kind === '1:1' ? 18 : 21;
  const titleFit = fitOneLine(ctx, data.title || '分享卡片', textW, maxTitle, 10, 700, hand);
  const titleH = Math.round(titleFit.size * 1.25 * 100) / 100;

  const noteText = (data.note || '').trim();
  let noteLines: string[] = [];
  setFont(ctx, 400, 12.5, body);
  if (noteText) noteLines = wrapLines(ctx, noteText, textW, kind === '1:1' ? 1 : 2);
  const noteLineH = 18.75;
  const noteH = noteLines.length ? noteLines.length * noteLineH : 0;

  const dateText = (data.date || '') + (data.time ? ' ' + data.time : '');
  const dateIconW = 12;
  const dateH = 16;

  const gap = 3;
  const textH = kickerH + gap + titleH + (noteLines.length ? gap + noteH : 0) + gap + dateH;
  /* 照片统一 1:1 方形：宽度不超过内容区，高度 = 剩余空间（文字多时方形略缩小并水平居中），与上传时的裁剪比例一致，不再二次裁切 */
  const photoGap = 8;
  const maxSide = LH - pad - pad - 2 - textH - photoGap;
  const side = Math.max(80, Math.min(LW - pad * 2, maxSide));
  const photoW = side;
  const photoH = side;
  const photoX = (LW - side) / 2;
  const photoY = pad;
  const textTop = photoY + side + photoGap;

  /* ---- 2. 卡片底（透明圆角外） ---- */
  const cardRx: Corner = [18, 22, 20, 24];
  const cardRy: Corner = [22, 18, 24, 20];
  const cardPath = () => roundedPath(ctx, 0, 0, LW, LH, cardRx, cardRy);

  ctx.save();
  cardPath();
  ctx.fillStyle = C.surface;
  ctx.fill();
  ctx.clip();

  /* 轻微纸纹点（保持卡片为干净奶油底） */
  ctx.fillStyle = 'rgba(59, 52, 41, 0.022)';
  for (let i = 0; i < 90; i++) {
    const px = ((i * 73) % 997) / 997 * LW;
    const py = ((i * 131) % 991) / 991 * LH;
    ctx.beginPath();
    ctx.arc(px, py, 0.7 + (i % 3) * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  /* ---- 3. 顶部胶带 ---- */
  ctx.save();
  ctx.translate(LW / 2, pad - 1);
  ctx.rotate((-2 * Math.PI) / 180);
  rr(ctx, -27, -7, 54, 14, [3, 5, 4, 6]);
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = C.mint;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = C.line;
  ctx.stroke();
  ctx.restore();

  /* ---- 4. 照片 / 示例插画 / 留白占位 ---- */
  const photoRx: Corner = [12, 14, 13, 15];
  ctx.save();
  roundedPath(ctx, photoX, photoY, photoW, photoH, photoRx, photoRx);
  ctx.fillStyle = photoImg ? C.surface2 : C.artBg;
  ctx.fill();
  ctx.clip();
  if (photoImg) {
    drawFitted(ctx, photoImg, photoX, photoY, photoW, photoH, 'cover');
  } else if (artImg) {
    drawFitted(ctx, artImg, photoX, photoY, photoW, photoH, 'contain');
  } else {
    /* 无照片：留白 + 小兔 + 去拍一张 */
    ctx.fillStyle = C.surface2;
    ctx.fillRect(photoX, photoY, photoW, photoH);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = C.lineSoft;
    rr(ctx, photoX + 6, photoY + 6, photoW - 12, photoH - 12, 10);
    ctx.stroke();
    ctx.restore();
    const cy = photoY + photoH / 2;
    if (mascotImg) ctx.drawImage(mascotImg, photoX + photoW / 2 - 30, cy - 56, 60, 60);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setFont(ctx, 700, 18, hand);
    ctx.fillStyle = C.ink;
    ctx.fillText('去拍一张', photoX + photoW / 2, cy + 18);
    setFont(ctx, 400, 12, body);
    ctx.fillStyle = C.ink2;
    ctx.fillText('还没有照片，留白等你来补', photoX + photoW / 2, cy + 38);
    ctx.textAlign = 'left';
  }
  ctx.restore();
  /* 照片边框 */
  ctx.save();
  roundedPath(ctx, photoX, photoY, photoW, photoH, photoRx, photoRx);
  ctx.lineWidth = 2;
  ctx.strokeStyle = C.line;
  ctx.stroke();
  ctx.restore();

  /* ---- 5. 右上角角标：按记录类型显示对应图标与色板（喂养=水滴、睡眠=床、拉便=循环、身高体重=尺子、出牙=牙、里程碑=旗、备注=纸） ---- */
  const scx = LW - 20 - 19;
  const scy = 20 + 19;
  ctx.save();
  ctx.translate(scx, scy);
  ctx.rotate((8 * Math.PI) / 180);
  ctx.beginPath();
  ctx.ellipse(0, 0, 19, 18.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = toneBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = C.line;
  ctx.stroke();
  if (stickerIcon) ctx.drawImage(stickerIcon, -9, -9, 18, 18);
  ctx.restore();

  /* ---- 6. 文字区 ---- */
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  let y = textTop;

  /* 宝宝成长记 · 名字 */
  if (babyIcon) ctx.drawImage(babyIcon, textX, y + (kickerH - kickerIconW) / 2, kickerIconW, kickerIconW);
  setFont(ctx, 700, kickerFit.size, body);
  ctx.fillStyle = C.ink2;
  ctx.fillText(kickerText, textX + kickerIconW + kickerGap, y + kickerH / 2 + 0.5);
  y += kickerH + gap;

  /* 标题：单行，放不下自动缩小字号 */
  setFont(ctx, 700, titleFit.size, hand);
  ctx.fillStyle = C.ink;
  ctx.fillText(titleFit.text, textX, y + titleH / 2 + 0.5);
  y += titleH + (noteLines.length ? gap : 0);

  /* 备注 */
  if (noteLines.length) {
    setFont(ctx, 400, 12.5, body);
    ctx.fillStyle = C.ink2;
    for (const line of noteLines) {
      ctx.fillText(line, textX, y + noteLineH / 2);
      y += noteLineH;
    }
    y += gap;
  }

  /* 日期 */
  if (clockIcon) ctx.drawImage(clockIcon, textX, y + (dateH - dateIconW) / 2, dateIconW, dateIconW);
  setFont(ctx, 700, 11.5, num);
  ctx.fillStyle = C.ink2;
  ctx.fillText(dateText, textX + dateIconW + 4, y + dateH / 2 + 0.5);

  ctx.restore();

  /* ---- 7. 卡片描边（最上层，盖住内部内容边缘） ---- */
  cardPath();
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = C.line;
  ctx.stroke();

  const dataUrl = canvas.toDataURL('image/png');
  const blob = dataUrlToBlob(dataUrl);
  const url = URL.createObjectURL(blob);
  return { dataUrl, blob, url, fileName };
}

/** 用 Blob URL + a[download] 触发浏览器下载（桌面 Chrome / Edge / Firefox、Android、iOS Safari 均走浏览器下载） */
export function triggerBlobDownload(url: string, fileName: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function releaseCardPng(res: RenderedCardPng | null | undefined, delay = 60000) {
  if (!res?.url) return;
  window.setTimeout(() => {
    try {
      URL.revokeObjectURL(res.url);
    } catch {
      /* ignore */
    }
  }, delay);
}

/** 生成并触发浏览器下载；返回生成结果（调用方可按需释放 url） */
export async function downloadCardPng(data: ShareCardDrawData, fileName: string, targetWidth = 1080): Promise<RenderedCardPng> {
  const res = await renderCardPng(data, fileName, targetWidth);
  triggerBlobDownload(res.url, res.fileName);
  releaseCardPng(res);
  return res;
}

/** 微信内置浏览器（iOS / Android 微信 WebView）不支持 Blob 文件下载，需要改为展示图片让用户长按保存 */
export function isWeChatBrowser(): boolean {
  return typeof navigator !== 'undefined' && /MicroMessenger/i.test(navigator.userAgent || '');
}
