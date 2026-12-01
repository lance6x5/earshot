/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Service worker: works offline after the first visit.
// - The app's files are precached on install and served network-first, so
//   a running server (or a new deploy) always wins and the cache is the
//   offline fallback.
// - Only same-origin GET requests are handled; nothing else exists.
// - All paths are relative to this file, so it works at any sub-path
//   (e.g. /earshot/ on GitHub Pages).

// Must equal "version" in package.json (tests/unit/version.test.js checks).
const VERSION = "0.1.1";
const CACHE = `earshot-${VERSION}`;

// PRECACHE-START (tests/unit/sw.test.js checks this matches the files on disk)
const PRECACHE = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "src/ui/styles.css",
  "src/app/learn.js",
  "src/app/main.js",
  "src/app/storage.js",
  "src/audio/synth.js",
  "src/practice/adaptive.js",
  "src/practice/questions.js",
  "src/practice/stats.js",
  "src/theory/chords.js",
  "src/theory/intervals.js",
  "src/theory/notes.js",
  "src/theory/scales.js",
  "src/ui/chart.js",
  "src/ui/piano.js",
  "src/ui/staff.js",
  "src/version.js",
];
// PRECACHE-END

const sw = /** @type {any} */ (self);

sw.addEventListener("install", (/** @type {any} */ event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((p) => new Request(p, { cache: "no-store" }))))
      .then(() => sw.skipWaiting()),
  );
});

sw.addEventListener("activate", (/** @type {any} */ event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("earshot-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener("fetch", (/** @type {any} */ event) => {
  /** @type {Request} */
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          void caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === "navigate") {
          const shell = await cache.match("index.html");
          if (shell) return shell;
        }
        return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
      }),
  );
});
