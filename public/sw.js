/* Memo POS offline shell + private read cache.
   GET data and visited pages are cached on this device for offline viewing.
   Mutations are deliberately never queued: stock is reserved atomically on the server. */
const STATIC_CACHE = "memo-pos-static-v2";
const PAGE_CACHE = "memo-pos-private-pages-v2";
const DATA_CACHE = "memo-pos-private-data-v2";

async function clearPrivateCaches() {
  await Promise.all([caches.delete(PAGE_CACHE), caches.delete(DATA_CACHE)]);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      cache.addAll(["/offline.html", "/icon-192.png"]).catch(() => undefined),
    ),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => ![STATIC_CACHE, PAGE_CACHE, DATA_CACHE].includes(key))
          .map((key) => caches.delete(key)),
      ),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "CLEAR_PRIVATE_CACHE") {
    event.waitUntil(clearPrivateCaches());
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Cache authenticated GET responses for read-only offline access.
  if (url.pathname.startsWith("/api/")) {
    if (
      url.pathname.startsWith("/api/auth/") ||
      url.pathname.startsWith("/api/portal/")
    ) return;

    event.respondWith((async () => {
      const cache = await caches.open(DATA_CACHE);
      try {
        const response = await fetch(request);
        if (response.status === 401) {
          await clearPrivateCaches();
          return response;
        }
        if (response.ok && response.type === "basic") {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cached = await cache.match(request);
        if (cached) return cached;
        return new Response(
          JSON.stringify({ error: "Offline: this information has not been cached on this device yet." }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        );
      }
    })());
    return;
  }

  // Cache visited app pages so they can be reopened after closing the browser.
  if (request.mode === "navigate") {
    const isLogin = url.pathname.startsWith("/owner-login") || url.pathname.startsWith("/login");
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const finalPath = new URL(response.url || request.url).pathname;
        const endedAtLogin = finalPath.startsWith("/owner-login") || finalPath.startsWith("/login");
        if (!isLogin && !endedAtLogin && !response.redirected && response.ok && response.type === "basic") {
          const cache = await caches.open(PAGE_CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cachedPage = !isLogin && await caches.match(request, { cacheName: PAGE_CACHE });
        if (cachedPage) return cachedPage;
        return (await caches.match("/offline.html", { cacheName: STATIC_CACHE })) ||
          new Response("You are offline. Open a page you have visited before.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
      }
    })());
    return;
  }

  // Next.js build assets are immutable and safe to cache by URL.
  if (url.pathname.startsWith("/_next/static/") || ["style", "script", "image", "font"].includes(request.destination)) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === "basic") await cache.put(request, response.clone());
      return response;
    })());
  }
});
