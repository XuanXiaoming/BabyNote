/* 浏览器端 API 封装：统一 JSON、错误信息提取 */

export async function api<T = unknown>(url: string, opts: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(opts.headers as Record<string, string> | undefined) };
  if (opts.body && !(opts.body instanceof FormData) && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-store', ...opts, headers });
  } catch {
    throw new Error('网络连接失败，请检查网络后重试');
  }
  let data: unknown = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const obj = data as { error?: string } | null;
    throw new Error(obj && obj.error ? obj.error : `请求失败（HTTP ${res.status}）`);
  }
  return data as T;
}

export const apiGet = <T = unknown>(url: string) => api<T>(url);
export const apiPost = <T = unknown>(url: string, body?: unknown) => api<T>(url, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
export const apiPatch = <T = unknown>(url: string, body: unknown) => api<T>(url, { method: 'PATCH', body: JSON.stringify(body) });
export const apiPut = <T = unknown>(url: string, body: unknown) => api<T>(url, { method: 'PUT', body: JSON.stringify(body) });
export const apiDelete = <T = unknown>(url: string) => api<T>(url, { method: 'DELETE' });

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : '操作失败';
}

/** 触发浏览器下载一个 Blob */
export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** 从 Content-Disposition 解析下载文件名（filename* 优先） */
export function fileNameFromDisposition(cd: string | null, fallback: string): string {
  if (!cd) return fallback;
  const m = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (m) {
    try {
      return decodeURIComponent(m[1]);
    } catch {
      /* ignore */
    }
  }
  const m2 = cd.match(/filename="?([^";]+)"?/i);
  return m2 ? m2[1] : fallback;
}
