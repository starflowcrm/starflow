export const dynamic = "force-static";

// Built once per deploy, so every deploy ships a different file and phones
// drop the old shell.
const VERSION = process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now());

const SOURCE = `
const CACHE = "starflow-${VERSION}";
const OFFLINE = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch(OFFLINE, { cache: "reload" });
    const html = await page.clone().text();
    await cache.put(OFFLINE, page);
    const assets = new Set(html.match(/\\/(?:_next\\/static|art|icons)\\/[^"'\\\\\\s)]+/g) || []);
    await Promise.all([...assets].map((url) => cache.add(url).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

// Only our own static files are ever stored. API calls, messages and media go
// straight to the network.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
    return;
  }
  if (!/^\\/(_next\\/static|art|icons)\\//.test(url.pathname)) return;
  event.respondWith((async () => {
    const hit = await caches.match(request);
    if (hit) return hit;
    const response = await fetch(request);
    if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
    return response;
  })());
});
// A new fan message. The server sends the account name and the fan name, and
// the message text only when this device asked for it.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {}
  event.waitUntil((async () => {
    await self.registration.showNotification(data.title || "Starflow", {
      body: data.body || "New message",
      tag: data.tag || "starflow",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/inbox" },
    });
    if (typeof data.badge === "number" && self.navigator.setAppBadge) {
      try {
        if (data.badge > 0) await self.navigator.setAppBadge(data.badge);
        else await self.navigator.clearAppBadge();
      } catch (e) {}
    }
  })());
});

// A tap opens that conversation, in the app that is already open when there is one.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/inbox", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const page of pages) {
      if (new URL(page.url).origin !== target.origin) continue;
      await page.focus();
      page.postMessage({ type: "open", url: target.pathname + target.search });
      return;
    }
    await self.clients.openWindow(target.href);
  })());
});
`;

export function GET() {
  return new Response(SOURCE, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-cache, max-age=0, must-revalidate",
    },
  });
}
