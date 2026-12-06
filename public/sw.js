const SHARE_CACHE_NAME = "bookmark-vault-share-v1";
const APP_CACHE_NAME = "bookmark-vault-shell-v2";
const SHELL_URLS = ["/", "/login", "/share"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(APP_CACHE_NAME).then((cache) =>
      Promise.allSettled(
        SHELL_URLS.map((url) =>
          cache.add(url).catch(() => undefined)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith("bookmark-vault-shell-") && key !== APP_CACHE_NAME
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  if (url.pathname === "/share-target" && event.request.method === "POST") {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const title = String(formData.get("title") || "");
          const text = String(formData.get("text") || "");
          const sharedUrl = String(formData.get("url") || "");
          const mediaEntries = formData.getAll("media");

          const cache = await caches.open(SHARE_CACHE_NAME);
          const fileMeta = [];

          for (let i = 0; i < mediaEntries.length; i += 1) {
            const entry = mediaEntries[i];
            if (entry && typeof entry === "object" && "arrayBuffer" in entry) {
              const fileKey = `/__shared_file_${i}`;
              await cache.put(
                fileKey,
                new Response(entry, {
                  headers: {
                    "Content-Type": entry.type || "application/octet-stream",
                    "X-File-Name": encodeURIComponent(entry.name || `shared-${i}`),
                  },
                })
              );
              fileMeta.push({
                key: fileKey,
                name: entry.name || `shared-${i}`,
                type: entry.type || "application/octet-stream",
                size: entry.size || 0,
              });
            }
          }

          await cache.put(
            "/__shared_payload.json",
            new Response(
              JSON.stringify({
                title,
                text,
                url: sharedUrl,
                files: fileMeta,
                receivedAt: Date.now(),
              }),
              { headers: { "Content-Type": "application/json" } }
            )
          );

          return Response.redirect("/share?incoming=1", 303);
        } catch {
          return Response.redirect("/share?error=share_parse_failed", 303);
        }
      })()
    );
    return;
  }

  // Network-first fallback for navigation
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(async () => {
        const cached = await caches.match(event.request);
        return cached || caches.match("/") || Response.error();
      })
    );
  }
});
