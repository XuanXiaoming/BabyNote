/*
 * 自毁 Service Worker。
 *
 * 背景：本机 localhost:3000 之前可能跑过别的项目，并在浏览器里注册了旧的 Service Worker
 * （例如缓存名 xm-static-v1），它会用旧缓存响应 /desktop、/mobile 等页面，导致看到过期界面。
 *
 * 本应用自身不注册任何 Service Worker；这里只提供 /sw.js，让仍被旧 SW 控制的浏览器在下次
 * 导航时按标准更新流程拉到这里：安装后立即接管、清空该源下全部 Cache Storage、注销自己并刷新页面。
 * 没有旧 SW 的浏览器永远不会请求或安装它，不受影响。
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch (e) {
        /* ignore */
      }
      try {
        await self.registration.unregister();
      } catch (e) {
        /* ignore */
      }
      try {
        const clients = await self.clients.matchAll({ type: 'window' });
        clients.forEach((c) => {
          try {
            c.navigate(c.url);
          } catch (e) {
            /* ignore */
          }
        });
      } catch (e) {
        /* ignore */
      }
    })(),
  );
});
