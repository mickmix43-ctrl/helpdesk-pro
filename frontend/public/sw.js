// Service worker: keeps the app itself (HTML, JS, CSS, icons) on the device so the page
// opens without a connection. It NEVER stores API responses (they contain private data).
// Bump VERSION when you change this file's caching rules.

const VERSION = "v1";
const SHELL_CACHE = `helpdesk-shell-${VERSION}`;
const ASSET_CACHE = `helpdesk-assets-${VERSION}`;
const MAX_ASSETS = 60;

const PRECACHE = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name !== SHELL_CACHE && name !== ASSET_CACHE)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// fetch() that gives up after a while, so a sleeping server does not freeze the page
function fetchWithTimeout(request, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);

  return fetch(request, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

// Page loads: ask the network first (so updates arrive), fall back to the saved copy
async function networkFirstShell(request) {
  const cache = await caches.open(SHELL_CACHE);

  try {
    const response = await fetchWithTimeout(request, 4000);
    const isHtml = (response.headers.get("content-type") || "").includes("text/html");

    if (response.ok && isHtml) {
      cache.put("/", response.clone());
    }

    return response;
  } catch {
    const saved = await cache.match("/");

    if (saved) return saved;

    return new Response("You are offline and the app has not been saved on this device yet.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

// /assets/* have a hash in their name, so a saved file never goes stale
async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const saved = await cache.match(request);

  if (saved) return saved;

  const response = await fetch(request);

  if (response.ok) {
    await cache.put(request, response.clone());

    const keys = await cache.keys();
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ASSETS))) {
      await cache.delete(key);
    }
  }

  return response;
}

// Icons, manifest: show the saved copy now, refresh it in the background
async function staleWhileRevalidate(request) {
  const cache = await caches.open(SHELL_CACHE);
  const saved = await cache.match(request);

  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);

  return saved || (await network) || new Response("", { status: 504 });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // never cache private data

  if (request.mode === "navigate") {
    event.respondWith(networkFirstShell(request));
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});
