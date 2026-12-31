// densho service worker: app shell cache-first, API always from the network (never cached).
const CACHE = "densho-shell-v13";
const SHELL = ["/", "/ui/app.css", "/ui/app.js", "/ui/md.js", "/ui/graph.js", "/ui/rules.js", "/ui/drag.js", "/ui/panel.js", "/ui/i18n.js", "/ui/lang-el.js", "/ui/help.js", "/ui/fonts/jetbrains-mono-latin-wght-normal.woff2", "/ui/fonts/jetbrains-mono-greek-wght-normal.woff2", "/manifest.webmanifest", "/ui/icon-192.png", "/ui/icon-32.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (!(url.pathname === "/" || url.pathname.startsWith("/ui/") || url.pathname === "/manifest.webmanifest")) return;
  // network first so updates land at once; cache only when offline
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then((r) => r ?? caches.match("/"))),
  );
});
