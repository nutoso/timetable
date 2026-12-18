// Service Worker — 大学時間割 PWA
const CACHE_NAME = 'timetable-v10';

const ASSETS = [
  './',
  './index.html',
  './records.html',
  './settings.html',
  './lecture.html',
  './shinmen.html',
  './flyer.html',
  './manifest.json',
  './css/glass.css',
  './js/storage.js',
  './js/app.js',
  './js/sheet.js',
  './js/timetable.js',
  './js/records.js',
  './js/settings.js',
  './js/lecture.js',
  './js/lucide.min.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  // 旧デザイン（設定から開ける）
  './legacy/index.html',
  './legacy/records.html',
  './legacy/settings.html',
  './legacy/lecture.html',
  './legacy/css/variables.css',
  './legacy/css/base.css',
  './legacy/css/components.css',
  './legacy/css/pages.css',
  './legacy/js/app.js',
  './legacy/js/storage.js',
  './legacy/js/timetable.js',
  './legacy/js/records.js',
  './legacy/js/settings.js',
  './legacy/js/lecture.js',
  './legacy/js/swipe.js',
  './legacy/js/lucide.min.js',
];

// インストール時：全ファイルをキャッシュ
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

// アクティベート時：古いキャッシュを削除
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// フェッチ時：ネットワーク優先。成功したらキャッシュを更新し、失敗時だけキャッシュを返す。
//
// 以前は cache-first + ignoreSearch だったため、HTML の ?v= を上げても
// 端末に新しいファイルが届かなかった（キャッシュが常に優先されていた）。
// 更新を確実に反映させるため、オンライン時は必ずネットワークを見るようにしている。
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          if (req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html')) {
            return caches.match('./index.html', { ignoreSearch: true });
          }
          return Response.error();
        })
      )
  );
});
