/* Web Push notifications (push + notificationclick). */
try {
  importScripts("/sw-push.js");
} catch (e) {
  /* Push handlers are optional; the offline shell still works. */
}

/* Azantix service worker: keeps the ticket wallet and the gate usable with no signal. API calls are never cached here;
   tickets keep their own signed copy in localStorage. */
const CACHE = "azantix-shell-v1";
const SHELL = ["/tickets", "/scanner", "/offline.html"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  const page = req.mode === "navigate";
  const asset = url.pathname.startsWith("/_next/static/");
  if (!page && !asset) return;
  if (asset) {
    // Static build files are content-hashed, so cache-first is safe.
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })));
    return;
  }
  // Pages: network first, then the last copy, then the offline page.
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && (url.pathname.startsWith("/tickets") || url.pathname === "/scanner")) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/offline.html"))),
  );
});
