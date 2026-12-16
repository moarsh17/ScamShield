// Service worker: only for the Android share target. Everything else goes to the network as usual
// (no offline caching, so a new deploy is never hidden behind an old cache).
//
// "Share → Scam Shield" POSTs the shared text and screenshots to /share-target. A static page can't
// read a POST body, so we keep them in Cache Storage for a moment and redirect to /share, which
// reads them once and deletes them. Nothing leaves the phone until the user's check runs.

const SHARE_CACHE = "share-target-v1";
const MAX_FILES = 6;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || url.origin !== self.location.origin || url.pathname !== "/share-target") return;
  event.respondWith(receiveShare(event.request));
});

async function receiveShare(request) {
  try {
    const form = await request.formData();
    const cache = await caches.open(SHARE_CACHE);
    for (const key of await cache.keys()) await cache.delete(key);

    const str = (k) => {
      const v = form.get(k);
      return typeof v === "string" ? v : "";
    };
    const files = form
      .getAll("media")
      .filter((f) => typeof f !== "string" && f.type && f.type.startsWith("image/"))
      .slice(0, MAX_FILES);

    await Promise.all(
      files.map((f, i) =>
        cache.put(
          `/shared/file-${i}`,
          new Response(f, { headers: { "content-type": f.type, "x-file-name": encodeURIComponent(f.name || `shared-${i}.png`) } }),
        ),
      ),
    );
    await cache.put(
      "/shared/meta",
      new Response(JSON.stringify({ title: str("title"), text: str("text"), url: str("url"), files: files.length, at: Date.now() }), {
        headers: { "content-type": "application/json" },
      }),
    );
    return Response.redirect("/share?shared=1", 303);
  } catch {
    return Response.redirect("/share?shared=0", 303);
  }
}
