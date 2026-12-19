/* 把分享卡片 DOM 渲染成真实 PNG 并下载（1080px 宽） */
export async function downloadCardPng(node: HTMLElement, fileName: string, targetWidth = 1080): Promise<void> {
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
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
