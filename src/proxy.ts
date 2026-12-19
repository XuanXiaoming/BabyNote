import { NextResponse, type NextRequest } from 'next/server';

/**
 * 设备入口的服务端重定向（Next 16 proxy）：访问 `/` 时按 User-Agent 直接跳到 `/mobile` 或 `/desktop`，
 * 不用等页面 JS 加载，也不会有先闪一下入口卡片。
 * - `?to=mobile` / `?to=desktop` 强制指定
 * - 手机 UA（Android / iPhone / iPod / Mobile / HarmonyOS / Windows Phone）→ /mobile
 * - 明确的桌面 UA（Windows / X11 / Linux / CrOS，且不是伪装成 Macintosh 的 iPad）→ /desktop
 * - 其余（例如 Macintosh：可能是真 Mac，也可能是伪装 UA 的 iPadOS）放行给入口页的客户端逻辑，
 *   由它结合 maxTouchPoints / (pointer: coarse) / 屏宽再判断
 */
const MOBILE_UA = /Android|iPhone|iPod|Mobile|HarmonyOS|Windows Phone/i;
const DESKTOP_UA = /Windows NT|X11|Linux x86_64|CrOS/i;

export function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const forced = (url.searchParams.get('to') || '').toLowerCase();
  const ua = request.headers.get('user-agent') || '';

  let isMobile: boolean | null = null;
  if (forced === 'mobile') isMobile = true;
  else if (forced === 'desktop') isMobile = false;
  else if (MOBILE_UA.test(ua)) isMobile = true;
  else if (DESKTOP_UA.test(ua) && !/Macintosh|iPad/i.test(ua)) isMobile = false;

  if (isMobile === null) return NextResponse.next();

  const target = url.clone();
  target.pathname = isMobile ? '/mobile' : '/desktop';
  target.searchParams.delete('to');
  return NextResponse.redirect(target, 307);
}

export const config = {
  matcher: '/',
};
