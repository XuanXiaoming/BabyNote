'use client';

import { useEffect, useState } from 'react';
import './gate.css';
import { Mascot } from '@/components/Icon';

/**
 * 设备入口（无界面）：按 UA / 触屏 + 屏宽自动跳到 /mobile 或 /desktop；
 * 可用 ?to=mobile / ?to=desktop 强制指定。
 */
export default function GatePage() {
  const [text, setText] = useState('正在按当前设备打开合适的页面…');
  const [linksHidden, setLinksHidden] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const forced = (params.get('to') || '').toLowerCase();
    const ua = navigator.userAgent || '';
    const mobileUa =
      /Android|iPhone|iPod|Mobile|HarmonyOS|Windows Phone/i.test(ua) ||
      (/iPad|Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const narrow = Math.min(window.screen && screen.width ? screen.width : 9999, window.innerWidth || 9999) <= 820;
    const isMobile = forced === 'mobile' ? true : forced === 'desktop' ? false : mobileUa || (coarse && narrow);
    const target = isMobile ? '/mobile' : '/desktop';

    setLinksHidden(true);
    setText('已识别为' + (isMobile ? '手机 / 平板' : '电脑') + '，正在打开' + (isMobile ? '手机端' : '桌面端') + '…');

    /* 用 replace，避免用户在返回时又被弹回入口页；保留除 to 之外的查询参数与 hash */
    params.delete('to');
    const search = params.toString();
    window.location.replace(target + (search ? '?' + search : '') + window.location.hash);
  }, []);

  return (
    <main className="gate">
      <div className="card gate__card">
        <span aria-hidden="true">
          <Mascot kind="rabbit" size={72} />
        </span>
        <b>宝宝成长记</b>
        <p id="gateText">{text}</p>
        <noscript>
          <p>
            需要开启 JavaScript。也可以直接选择：<a href="/mobile">手机端</a> · <a href="/desktop">桌面端</a>
          </p>
        </noscript>
        <div className="gate__links" id="gateLinks" hidden={linksHidden}>
          <a className="btn btn--primary btn--sm" href="/mobile">
            打开手机端
          </a>
          <a className="btn btn--sm" href="/desktop">
            打开桌面端
          </a>
        </div>
      </div>
    </main>
  );
}
