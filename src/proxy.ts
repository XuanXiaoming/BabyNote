import { NextResponse, type NextRequest } from 'next/server';

/**
 * 1) 设备标识 Cookie：给每个浏览器 / 设备分配一个长期有效的 `bg_did`（如 dev-3f9a1c2b4d），
 *    设置页里的「设备名称」按它分设备保存，写入审计日志时就能区分是哪台设备（客厅平板 / 手机…）。
 * 2) 设备入口：访问 `/` 时按 User-Agent 直接跳到 `/mobile` 或 `/desktop`，不用等页面 JS 加载。
 *    - `?to=mobile` / `?to=desktop` 强制指定
 *    - 手机 UA（Android / iPhone / iPod / Mobile / HarmonyOS / Windows Phone）→ /mobile
 *    - 明确的桌面 UA（Windows / X11 / Linux / CrOS，且不是伪装成 Macintosh 的 iPad）→ /desktop
 *    - 其余（例如 Macintosh：可能是真 Mac，也可能是伪装 UA 的 iPadOS）放行给入口页的客户端逻辑，
 *      由它结合 maxTouchPoints / (pointer: coarse) / 屏宽再判断
 */
const MOBILE_UA = /Android|iPhone|iPod|Mobile|HarmonyOS|Windows Phone/i;
const DESKTOP_UA = /Windows NT|X11|Linux x86_64|CrOS/i;
const DID_RE = /^dev-[0-9a-f]{6,16}$/;

export function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const existing = request.cookies.get('bg_did')?.value || '';
  const did = DID_RE.test(existing) ? existing : 'dev-' + crypto.randomUUID().replace(/-/g, '').slice(0, 10);

  /* 只处理入口页 `/` 的设备分流；其它路径原样放行 */
  if (url.pathname === '/') {
    const forced = (url.searchParams.get('to') || '').toLowerCase();
    const ua = request.headers.get('user-agent') || '';
    let isMobile: boolean | null = null;
    if (forced === 'mobile') isMobile = true;
    else if (forced === 'desktop') isMobile = false;
    else if (MOBILE_UA.test(ua)) isMobile = true;
    else if (DESKTOP_UA.test(ua) && !/Macintosh|iPad/i.test(ua)) isMobile = false;

    let res: NextResponse;
    if (isMobile === null) {
      res = NextResponse.next();
    } else {
      const target = url.clone();
      target.pathname = isMobile ? '/mobile' : '/desktop';
      target.searchParams.delete('to');
      res = NextResponse.redirect(target, 307);
    }
    if (did !== existing) res.cookies.set('bg_did', did, { path: '/', maxAge: 60 * 60 * 24 * 730, sameSite: 'lax' });
    return res;
  }

  const res = NextResponse.next();
  if (did !== existing) res.cookies.set('bg_did', did, { path: '/', maxAge: 60 * 60 * 24 * 730, sameSite: 'lax' });
  return res;
}

export const config = {
  /* 所有页面与 API（排除静态资源），保证第一次访问就能拿到 bg_did Cookie */
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|sw.js).*)'],
};
