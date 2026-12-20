/* 把分享卡片 DOM 渲染成真实 PNG（1080px 宽），并用 Blob 下载 / 生成可长按保存的图片 */

export interface RenderedCardPng {
  dataUrl: string;
  blob: Blob;
  /** Blob 对象地址（用于 a[download] / object URL 释放） */
  url: string;
  fileName: string;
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

/** 仅生成 PNG（dataUrl + Blob + objectURL），不触发下载 */
export async function renderCardPng(node: HTMLElement, fileName: string, targetWidth = 1080): Promise<RenderedCardPng> {
  const { toPng } = await import('html-to-image');
  const width = node.offsetWidth || 300;
  const pixelRatio = Math.min(4, Math.max(1, targetWidth / width));
  let dataUrl: string;
  try {
    dataUrl = await toPng(node, { pixelRatio, cacheBust: true, skipFonts: true });
  } catch (e) {
    /* 某些浏览器对含跨域资源 / 字体的节点第一次渲染会失败，稍后重试一次 */
    await new Promise((r) => setTimeout(r, 200));
    dataUrl = await toPng(node, { pixelRatio, cacheBust: true, skipFonts: true });
    if (!dataUrl) throw e;
  }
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
export async function downloadCardPng(node: HTMLElement, fileName: string, targetWidth = 1080): Promise<RenderedCardPng> {
  const res = await renderCardPng(node, fileName, targetWidth);
  triggerBlobDownload(res.url, res.fileName);
  releaseCardPng(res);
  return res;
}

/** 微信内置浏览器（iOS / Android 微信 WebView）不支持 Blob 文件下载，需要改为展示图片让用户长按保存 */
export function isWeChatBrowser(): boolean {
  return typeof navigator !== 'undefined' && /MicroMessenger/i.test(navigator.userAgent || '');
}
