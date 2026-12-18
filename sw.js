// Service Worker — 大学時間割 PWA
const CACHE_NAME = 'timetable-v13';
// 書体（Google Fonts）と、紙面・フライヤーが使う部品（unpkg）。URL ごとに中身が変わらないので、
// 版が変わっても消さずに使い回す
const EXT_CACHE = 'timetable-ext-v1';
const EXT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com'];
// 電波が弱いとき、画面（HTML）の新しい版を待つ時間。来なければ保存してある版を出す
const PAGE_WAIT_MS = 2500;
// インストールで書体の CSS を待つ時間
const FONT_WAIT_MS = 10000;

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

const VERSIONED = /(?:href|src)="([^"]+\?v=[^"]*)"/g;               // 画面が読み込む ?v= 付きのファイル
const FONT_CSS = /href="(https:\/\/fonts\.googleapis\.com\/[^"]+)"/g; // 画面が読み込む書体の CSS

const isPage = (a) => a.endsWith('/') || a.endsWith('.html');
// ブラウザの HTTP キャッシュ（GitHub Pages は10分）を使わず、サーバーにある今の版を取る
const fresh = (u) => new Request(u, { cache: 'no-cache' });
const pageKey = (u) => { const x = new URL(u, self.location.href); return x.origin + x.pathname; };
const decodeAmp = (s) => s.replace(/&amp;/g, '&');

// 画面の HTML から、その画面が読み込む ?v= 付きのファイル（このサイトのもの）を集める
function versionedFiles(html, pageUrl) {
  const base = new URL(pageUrl, self.location.href);
  const out = new Set();
  for (const m of html.matchAll(VERSIONED)) {
    const u = new URL(decodeAmp(m[1]), base);
    if (u.origin === self.location.origin) out.add(u.href);
  }
  return out;
}

// 画面（HTML）を、その画面が読み込む ?v= 付きのファイルとそろえて保存する。
// ファイルが1つでも取れなければ画面は保存しない（保存は前の版の組のまま残り、HTML と CSS・JS が混ざらない）
async function storePage(cache, url, res) {
  const html = await res.clone().text();
  const missing = [];
  for (const f of versionedFiles(html, url)) if (!(await cache.match(f))) missing.push(fresh(f));
  await cache.addAll(missing);
  await cache.put(pageKey(url), res);
}

// 書体・部品は CORS で取る（中身と成否が読めるので、エラーの応答を保存しない）
function fetchExt(url) {
  return fetch(url, { mode: 'cors', credentials: 'omit' });
}

// インストール時：画面とそのファイルを組で保存し、画面が読み込む書体の CSS も保存する。
// 画面かファイルが1つでも取れなければインストールをやめる（いまの版のまま動き、次に開いたときにやり直す）
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const pages = await Promise.all(ASSETS.filter(isPage).map(async (page) => {
      const res = await fetch(fresh(page));
      if (!res.ok) throw new Error(`${page}: ${res.status}`);
      return { page, res, html: await res.clone().text() };
    }));
    const files = new Set();
    const fontCss = new Set();
    for (const { page, html } of pages) {
      for (const f of versionedFiles(html, page)) files.add(f);
      for (const m of html.matchAll(FONT_CSS)) fontCss.add(decodeAmp(m[1]));
    }
    // ?v= 付きで読み込まれるファイルは、?v= なしでは取らない（同じファイルを2回取らない）
    const versionedPaths = new Set([...files].map((f) => new URL(f).pathname));
    for (const a of ASSETS.filter((x) => !isPage(x))) {
      const u = new URL(a, self.location.href);
      if (!versionedPaths.has(u.pathname)) files.add(u.href);
    }
    await cache.addAll([...files].map(fresh));
    await Promise.all(pages.map(({ page, res }) => cache.put(pageKey(page), res)));
    // 書体の CSS は取れなくてもインストールを止めない（開いたときに取る）。
    // Google Fonts だけが返らないときにインストールが終わらなくならないよう、待つのは FONT_WAIT_MS まで
    const ext = await caches.open(EXT_CACHE);
    const fonts = Promise.all([...fontCss].map((u) =>
      ext.match(u, { ignoreVary: true })
        .then((hit) => hit || fetchExt(u).then((r) => (r.ok ? ext.put(u, r) : null)))
        .catch(() => {})
    ));
    await Promise.race([fonts, new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS))]);
  })());
  self.skipWaiting();
});

// アクティベート時：このアプリの古い版の保存だけを消す（同じ nutoso.github.io のほかのアプリの保存は消さない）
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('timetable-') && key !== CACHE_NAME && key !== EXT_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// 取得の方針（2026-12-18 変更）
//   画面（HTML）      : サーバーにある今の版を優先。PAGE_WAIT_MS 待っても来ないとき・エラーのときは保存してある版を出す。
//                       届いた版は、その画面の ?v= 付きのファイルをそろえてから保存する
//   ?v= 付きのファイル : 保存してあればそれを出す（URL ごとに中身が変わらない）
//   ?v= のないファイル : 保存してある版をすぐ出し、裏で新しい版に入れ替える
//   書体・部品（外のサイト）: 保存してあればそれを出す。なければ取りに行って保存する
//
// それまでのネットワーク優先は、電波が弱いと画面が出るまで待たされた（Google Fonts の読み込みも同じ）。
// さらに前の cache-first + ignoreSearch は、?v= を上げても端末に新しいファイルが届かなかった。
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (EXT_HOSTS.includes(url.hostname)) {
    event.respondWith(extResponse(event, req));
    return;
  }
  if (url.origin !== self.location.origin) return;

  const page = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  event.respondWith(page ? pageResponse(event, req) : fileResponse(event, req, url));
});

function pageResponse(event, req) {
  const net = fetch(req.url, {
    cache: 'no-cache', credentials: 'same-origin',
    redirect: req.mode === 'navigate' ? 'manual' : 'follow',
  })
    .then((res) => {
      if (res.ok) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE_NAME).then((c) => storePage(c, req.url, copy)).catch(() => {}));
      }
      return res;
    });
  event.waitUntil(net.catch(() => {}));   // 保存した版を先に出しても、届いた版の保存は続ける
  const late = new Promise((resolve) => setTimeout(resolve, PAGE_WAIT_MS, null));
  const saved = () => caches.open(CACHE_NAME).then((c) =>
    c.match(req, { ignoreSearch: true }).then((hit) => hit || c.match(pageKey('./index.html'))));
  return Promise.race([net.catch(() => null), late]).then(async (res) => {
    if (res && (res.ok || res.type === 'opaqueredirect')) return res;
    const hit = await saved();
    return hit || res || net;
  });
}

function fileResponse(event, req, url) {
  return caches.match(req).then((hit) => {
    if (hit && url.searchParams.has('v')) return hit;
    const net = fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {}));
      }
      return res;
    });
    if (hit) {
      event.waitUntil(net.catch(() => {}));
      return hit;
    }
    return net.catch(() =>
      caches.match(req, { ignoreSearch: true }).then((old) => old || Response.error())
    );
  });
}

function extResponse(event, req) {
  return caches.open(EXT_CACHE).then((c) =>
    c.match(req.url, { ignoreVary: true }).then((hit) =>
      hit || fetchExt(req.url)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            event.waitUntil(c.put(req.url, copy).catch(() => {}));
          }
          return res;
        })
        .catch(() => fetch(req))   // CORS で取れないときは、画面からの取得のまま取る（保存はしない）
    )
  );
}
