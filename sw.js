const CACHE_NAME = "morning-briefing-pwa-28f6c134";
const FONT_CACHE = "morning-briefing-fonts-v1";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg",
  "./grain.jpg",
  "./grain-night.jpg",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME && k !== FONT_CACHE).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  /* The typeface: kept, so that a page opens in it at once and also without a network. The letters themselves never change;
     the list of them is asked for again in the background. */
  if (url.hostname === "fonts.gstatic.com" || url.hostname === "fonts.googleapis.com") {
    event.respondWith(
      caches.open(FONT_CACHE).then((cache) =>
        cache.match(req.url).then((cached) => {
          if (cached && url.hostname === "fonts.gstatic.com") return cached;
          const fetched = fetch(new Request(req.url, { mode: "cors", credentials: "omit" })).then((res) => {
            if (res && res.ok) cache.put(req.url, res.clone());
            return res;
          });
          if (!cached) return fetched;
          event.waitUntil(fetched.catch(() => null));
          return cached;
        })
      )
    );
    return;
  }
  if (url.origin !== self.location.origin) return;

  const cacheKey = url.origin + url.pathname;
  const isNetworkFirst =
    req.mode === "navigate" ||
    url.pathname.endsWith("/") ||
    url.pathname.endsWith("/index.html") ||
    url.pathname.endsWith("/data/archive.json") ||
    url.pathname.endsWith("/data/meta.json");

  if (isNetworkFirst) {
    event.respondWith(
      fetch(new Request(req.url, { cache: "no-cache" }))
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
          }
          return res;
        })
        .catch(() =>
          caches.open(CACHE_NAME).then((cache) =>
            cache.match(cacheKey).then((cached) => {
              if (cached) return cached;
              if (req.mode === "navigate") {
                return cache.match(self.location.origin + url.pathname.replace(/[^/]*$/, "index.html"));
              }
              return Response.error();
            })
          )
        )
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(cacheKey).then((cached) => {
        const fetched = fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(cacheKey, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    )
  );
});
