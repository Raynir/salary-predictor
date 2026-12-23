// Service worker of the web version (GitHub Pages): the app opens offline with the files from the last visit.
// Network first, so a new release shows up on the next online visit. Pages from file:// never load it.
// Requests skip the browser's own cache (GitHub Pages allows it 10 minutes), or files of two releases could mix.
// make_zip.py --site fills in VERSION and FILES; a new VERSION makes browsers install the new worker.
const VERSION = "dev";
const FILES = ["./"];
const CACHE = `sp-${VERSION}`;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("sp-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return; // CBR, Google: straight through
  e.respondWith(fetch(req, { cache: "no-cache" })
    .then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })
    .catch(() => caches.match(req, { ignoreSearch: req.mode === "navigate" }) // ?v= of scripts must match
      .then((hit) => hit || (req.mode === "navigate" ? caches.match("./") : Response.error()))));
});
