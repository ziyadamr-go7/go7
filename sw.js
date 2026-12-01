const SHELL = "go7-shell-v2";
const DATA = "go7-data-v2";
const SHELL_FILES = [
  "./", "./index.html", "./css/styles.css",
  "./js/i18n.js", "./js/sample.js", "./js/api.js", "./js/app.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png", "./icons/favicon-64.png", "./icons/wordmark.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => ![SHELL, DATA].includes(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  // ESPN API + logos: network first, fall back to last cached copy.
  if (url.hostname.endsWith("espn.com") || url.hostname.endsWith("espncdn.com")) {
    e.respondWith(
      caches.open(DATA).then(cache =>
        fetch(e.request).then(res => {
          if (res.ok) cache.put(e.request, res.clone());
          return res;
        }).catch(() => cache.match(e.request).then(m => m || Response.error()))
      )
    );
    return;
  }
  // App shell: cache first.
  e.respondWith(
    caches.match(e.request).then(m => m || fetch(e.request).then(res => {
      if (res.ok) caches.open(SHELL).then(c => c.put(e.request, res.clone()));
      return res;
    }))
  );
});
