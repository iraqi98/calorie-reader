// قارئ السعرات: Service Worker حتى يفتح التطبيق بدون نت.
// غيّر VERSION عند كل نشر حتى تتحدّث النسخة المحفوظة عند المستخدمين.
const VERSION = 'cr-v8-2026-12-15';
const SHELL = [
  './', './index.html', './barcode-app.html', './ds.css', './manifest.json', './anthropic-sdk.js', './foods.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'
];
// مصادر خارجية نحفظها بعد أول تحميل (الخطوط ومكتبة الباركود وقارئ الصور وملفات لغاته)
const CDN = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com|cdn\.jsdelivr\.net)\//;
// طلبات لازم تروح للنت دائمًا (القراءة بالذكاء الاصطناعي وقاعدة المنتجات)
const LIVE = /^https:\/\/(api\.anthropic\.com|world\.openfoodfacts\.org|api\.nal\.usda\.gov)\//;

// المتصفح يرفض ردًّا محوَّلًا (redirect) لفتح صفحة، فننسخه كرد عادي
const clean = res => res && res.redirected
  ? res.blob().then(b => new Response(b, { status: res.status, statusText: res.statusText, headers: res.headers }))
  : res;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || LIVE.test(req.url)) return;
  const url = new URL(req.url);

  // الصفحات: النت أولًا حتى توصل التحديثات، وبدون نت نرجع للمحفوظ
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then(r => r || (url.pathname.endsWith('.html') ? null : caches.match(url.pathname + '.html')))
      .then(r => r || caches.match('./index.html'))
      .then(clean)));
    return;
  }

  // ملفات التطبيق نفسه: النت أولًا حتى تبقى متطابقة ويا الصفحة، وبدون نت المحفوظ
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req)));
    return;
  }

  // الخطوط والمكتبات (ثابتة النسخة): المحفوظ أولًا، ونحدّثه بالخلفية
  if (CDN.test(req.url)) {
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
});
