/* 图片压缩 + 带进度的真实上传 */

export interface UploadResult {
  id: string;
  url: string;
}

export interface PhotoStage {
  stage: 'compress' | 'upload' | 'done';
  pct: number;
  srcMB: number;
  outMB: number;
  name: string;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('无法读取这张图片，请换一张 JPG / PNG / WebP 试试'));
    };
    img.src = url;
  });
}

/** 浏览器端压缩图片：长边 ≤ 2048、JPEG、质量 0.85 起步，超过 5 MB 时逐步降质量 */
export async function compressImage(file: File, maxDim = 2048, maxBytes = 5 * 1024 * 1024): Promise<Blob> {
  if (!/^image\//.test(file.type || '')) throw new Error('只支持图片文件');
  if (file.type === 'image/gif' && file.size <= maxBytes) return file;
  const img = await loadImage(file);
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器不支持图片压缩');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  let quality = 0.85;
  let blob: Blob | null = null;
  for (let i = 0; i < 5; i++) {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= maxBytes) break;
    quality -= 0.12;
  }
  if (!blob) throw new Error('图片压缩失败，请换一张图片');
  if (blob.size > maxBytes) throw new Error('图片压缩后仍超过 5 MB，请换一张小一点的图片');
  return blob;
}

export function uploadMedia(blob: Blob, name: string, onProgress?: (pct: number) => void): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media');
    xhr.responseType = 'text';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onload = () => {
      let data: { id?: string; url?: string; error?: string } | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && data && data.id && data.url) {
        if (onProgress) onProgress(100);
        resolve({ id: data.id, url: data.url });
      } else {
        reject(new Error(data && data.error ? data.error : '上传失败（HTTP ' + xhr.status + '）'));
      }
    };
    xhr.onerror = () => reject(new Error('上传失败，请检查网络后重试'));
    const form = new FormData();
    const ext = blob.type === 'image/png' ? '.png' : blob.type === 'image/webp' ? '.webp' : blob.type === 'image/gif' ? '.gif' : '.jpg';
    const fileName = /\.[a-z0-9]+$/i.test(name) ? name : name + ext;
    form.append('file', blob, fileName);
    xhr.send(form);
  });
}

/** 压缩 + 上传一张图片，过程中回调进度（真实进度，不是模拟） */
export async function processAndUploadPhoto(file: File, onStage?: (s: PhotoStage) => void): Promise<UploadResult> {
  const srcMB = file.size / 1048576;
  const name = file.name || '照片.jpg';
  onStage?.({ stage: 'compress', pct: 0, srcMB, outMB: srcMB, name });
  const blob = await compressImage(file);
  const outMB = blob.size / 1048576;
  onStage?.({ stage: 'upload', pct: 0, srcMB, outMB, name });
  const res = await uploadMedia(blob, name, (pct) => onStage?.({ stage: 'upload', pct, srcMB, outMB, name }));
  onStage?.({ stage: 'done', pct: 100, srcMB, outMB, name });
  return res;
}

/**
 * 记录 / 里程碑照片双图上传：
 * - originalFile：用户上传的未裁剪原图，压缩到长边 ≤ 2048 / ≤ 5MB，用于详情查看原图
 * - croppedFile：1:1 裁剪图（1080px JPEG，已压缩），直接上传，用于卡片 / 分享卡片与导出
 */
export async function uploadCroppedPhotoPair(
  originalFile: File,
  croppedFile: File,
  onStage?: (s: PhotoStage) => void,
): Promise<{ photo: UploadResult; original: UploadResult }> {
  const srcMB = originalFile.size / 1048576;
  const name = originalFile.name || '照片.jpg';
  const cropMB = croppedFile.size / 1048576;
  onStage?.({ stage: 'compress', pct: 0, srcMB, outMB: cropMB, name });
  const blob = await compressImage(originalFile, 2048, 5 * 1024 * 1024);
  const outMB = (blob.size + croppedFile.size) / 1048576;
  onStage?.({ stage: 'upload', pct: 0, srcMB, outMB, name });
  let origPct = 0;
  let cropPct = 0;
  const emit = () => onStage?.({ stage: 'upload', pct: Math.min(99, Math.round(origPct * 0.85 + cropPct * 0.15)), srcMB, outMB, name });
  const [original, photo] = await Promise.all([
    uploadMedia(blob, name, (p) => {
      origPct = p;
      emit();
    }),
    uploadMedia(croppedFile, croppedFile.name || '照片.jpg', (p) => {
      cropPct = p;
      emit();
    }),
  ]);
  onStage?.({ stage: 'done', pct: 100, srcMB, outMB, name });
  return { photo, original };
}
