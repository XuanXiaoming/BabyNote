import { NextResponse } from 'next/server';
import { AiError } from './ai';

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(e: unknown) {
  if (e instanceof AiError) {
    return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
  }
  const msg = e instanceof Error ? e.message : '服务器错误';
  let status = 500;
  if (/不存在|找不到/.test(msg)) status = 404;
  else if (/不合法|不能为空|请|无效|需要|超过|只能|不支持|不完整/.test(msg)) status = 400;
  if (status === 500) console.error('[api]', e);
  return NextResponse.json({ error: msg }, { status });
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const v = await req.json();
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : v == null ? fallback : String(v);
}

export function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : null;
}
