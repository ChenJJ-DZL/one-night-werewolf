/* 壹夜狼 · 月蚀议会 — Service Worker
   离线壳缓存；页面与代码走网络优先（保证更新立即生效），音频走缓存优先。 */
const VERSION = 'onuw-v1.0.23';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './data.js',
  './engine.js',
  './audio.js',
  './cards.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './art/role/s/alphawolf.webp',
  './art/role/s/apprentice.webp',
  './art/role/s/cursed.webp',
  './art/role/s/doppelganger.webp',
  './art/role/s/dreamwolf.webp',
  './art/role/s/drunk.webp',
  './art/role/s/hunter.webp',
  './art/role/s/idiot.webp',
  './art/role/s/insomniac.webp',
  './art/role/s/mason.webp',
  './art/role/s/minion.webp',
  './art/role/s/mysticwolf.webp',
  './art/role/s/pi.webp',
  './art/role/s/prince.webp',
  './art/role/s/robber.webp',
  './art/role/s/seer.webp',
  './art/role/s/sentinel.webp',
  './art/role/s/tanner.webp',
  './art/role/s/troublemaker.webp',
  './art/role/s/villager.webp',
  './art/role/s/werewolf.webp',
  './art/role/s/witch.webp',
  './quotes/zh/villager.mp3',
  './quotes/zh/drunk.mp3',
  './quotes/zh/werewolf.mp3',
  './quotes/zh/alphawolf.mp3',
  './quotes/zh/hunter.mp3',
  './quotes/zh/witch.mp3',
  './quotes/zh/robber.mp3',
  './quotes/zh/mysticwolf.mp3',
  './quotes/zh/insomniac.mp3',
  './quotes/zh/cursed.mp3',
  './quotes/zh/dreamwolf.mp3',
  './quotes/zh/prince.mp3',
  './quotes/zh/pi.mp3',
  './quotes/zh/tanner.mp3',
  './quotes/zh/seer.mp3',
  './quotes/zh/minion.mp3',
  './quotes/zh/apprentice.mp3',
  './quotes/zh/idiot.mp3',
  './quotes/zh/mason.mp3',
  './quotes/zh/doppelganger.mp3',
  './quotes/zh/sentinel.mp3',
  './quotes/en/villager.mp3',
  './quotes/en/drunk.mp3',
  './quotes/en/werewolf.mp3',
  './quotes/en/alphawolf.mp3',
  './quotes/en/hunter.mp3',
  './quotes/en/witch.mp3',
  './quotes/en/robber.mp3',
  './quotes/en/mysticwolf.mp3',
  './quotes/en/insomniac.mp3',
  './quotes/en/cursed.mp3',
  './quotes/en/dreamwolf.mp3',
  './quotes/en/prince.mp3',
  './quotes/en/pi.mp3',
  './quotes/en/tanner.mp3',
  './quotes/en/seer.mp3',
  './quotes/en/minion.mp3',
  './quotes/en/apprentice.mp3',
  './quotes/en/idiot.mp3',
  './quotes/en/mason.mp3',
  './quotes/en/doppelganger.mp3',
  './quotes/en/sentinel.mp3'
];

self.addEventListener('install', (e) => {
  /* 逐个用 cache:'reload' 取 shell：绕过 HTTP 缓存，避免把旧版 index/JS 装进新版本缓存
     （addAll 走默认缓存模式，会被浏览器启发式缓存里的旧响应顶替 → 新 SW 却缓存了旧文件） */
  e.waitUntil(
    caches.open(VERSION).then((c) => Promise.all(SHELL.map((u) =>
      fetch(new Request(u, { cache: 'reload' })).then((res) => {
        if (!res || res.status !== 200) throw new Error('shell ' + u + ' ' + (res && res.status));
        return c.put(u, res);
      })
    ))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* 环境音：首次按需整段取回并缓存，之后直接命中（忽略 Range 差异） */
  if (url.pathname.indexOf('/voicetest/') > -1) {
    /* 试听页常改版：文档绕过 HTTP 缓存；音频强制重验证（304 则复用，改了才会重下） */
    const isDoc = /\.html?$/.test(url.pathname) || /\/$/.test(url.pathname);
    e.respondWith(fetch(req, isDoc ? { cache: 'no-store' } : { cache: 'no-cache' }));
    return;
  }

  /* 音色包：清单每次校验，音频按 hash 命名可长期缓存 */
  if (url.pathname.indexOf('/voice/') > -1) {
    if (/\.json$/.test(url.pathname)) {
      e.respondWith(fetch(req, { cache: 'no-cache' }));
      return;
    }
    e.respondWith(
      caches.open(VERSION).then((c) => c.match(req.url).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.status === 200) c.put(req.url, res.clone()).catch(() => {});
          return res;
        });
      }))
    );
    return;
  }

  if (url.pathname.indexOf('/ambience/') > -1 || url.pathname.indexOf('/rolesfx/') > -1 || url.pathname.indexOf('/quotes/') > -1) {
    const isQuote = url.pathname.indexOf('/quotes/') > -1;
    e.respondWith(
      caches.open(VERSION).then((c) => c.match(req.url, isQuote ? { ignoreSearch: true } : undefined).then((hit) => {
        if (hit) return hit;
        return fetch(req.url).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            c.put(req.url, copy).catch(() => {});
          }
          return res;
        });
      }))
    );
    return;
  }

  if (req.mode === 'navigate') {
    /* 只有首页走"网络优先 + 离线回退"；
       其他页面（如 /voicetest/）必须直连，否则会把它们的响应写进首页缓存。 */
    const isHome = url.pathname === '/' || url.pathname === '/index.html';
    if (!isHome) {
      e.respondWith(fetch(req).catch(() => caches.match(req)));
      return;
    }
    e.respondWith(
      /* 导航强制走网络（no-store）：不读 HTTP 缓存，否则首页会停在旧版 */
      fetch(req, { cache: 'no-store' }).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  /* 代码与样式：网络优先（2.5 秒超时回退缓存）。
     之前是 cache-first，改完必须刷新两次才生效，用户看到的一直是旧逻辑。 */
  const isCode = /\/(index\.html|styles\.css|data\.js|engine\.js|audio\.js|cards\.js|app\.js|manifest\.webmanifest)$/.test(url.pathname);
  if (isCode) {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      try {
        const res = await Promise.race([
          /* 代码类请求不读 HTTP 缓存；超时/失败才回退 SW 缓存 */
          fetch(req, { cache: 'no-store' }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500))
        ]);
        if (res && res.status === 200) cache.put(req, res.clone()).catch(() => {});
        return res;
      } catch (err) {
        const hit = await cache.match(req);
        if (hit) return hit;
        throw err;
      }
    })());
    return;
  }

  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
