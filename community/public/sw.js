// 清理此前根路径遗留的旧工作台 Service Worker 缓存，避免老访客在 / 看到旧页面
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('argiai-shell')).map((k) => caches.delete(k)));
      } catch {
        // ignore
      }
      await self.registration.unregister().catch(() => {});
    })(),
  );
});
