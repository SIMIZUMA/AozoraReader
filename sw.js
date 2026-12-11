// アプリ本体をオフラインでも開けるようにするService Worker。
// 作品の本文は、アプリ側(index.html)が Cache Storage に保存する(ダウンロードした本は、ここに残る)。
const V = 'aozora-shell-v8';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png'];
const FONTS = 'aozora-fonts-v1';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('aozora-shell-') && k !== V).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (FONT_HOSTS.includes(u.hostname)) {
    // 文字(Shippori Mincho)とアイコン(Material Symbols)は、いちど読み込んだら端末に残し、通信なしでも表示できるようにする
    e.respondWith(
      caches.open(FONTS).then(async (c) => {
        const m = await c.match(e.request);
        if (m) return m;
        try {
          const r = await fetch(e.request);
          if (r.ok || r.type === 'opaque') c.put(e.request, r.clone());
          return r;
        } catch (err) {
          return Response.error();
        }
      }),
    );
    return;
  }
  if (u.origin !== location.origin) return;
  const url = e.request.url;
  const save = (r) => { if (r.ok) caches.open(V).then((c) => c.put(url, r.clone())); return r; };
  const fresh = e.request.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('/index.html') || u.pathname.endsWith('/data/catalog.json');
  if (fresh) {
    // ページ本体と作品一覧は、通信できるときは常に最新を取りに行く(古い版が残らないように)。通信できないときだけ保存分を使う。
    e.respondWith(
      fetch(url, { cache: 'no-cache' }).then(save).catch(() => caches.match(url).then((m) => m || caches.match('index.html'))),
    );
    return;
  }
  e.respondWith(caches.match(url).then((m) => m || fetch(e.request).then(save)));
});
