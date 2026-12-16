// Chef Moha service worker: app offline, dati aggiornati appena c'e' rete, tile della mappa gia' viste salvate.
const V = "as-app-385ad29f2c", TILES = "as-tiles", MAX_TILES = 1200;   // ~25 MB
const SHELL = ["./", "index.html", "app.js", "app.css", "leaflet.js", "leaflet.css", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== TILES).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
async function trim() {
  const c = await caches.open(TILES), ks = await c.keys();
  for (let i = 0; i < ks.length - MAX_TILES; i++) await c.delete(ks[i]);
}
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if ((u.hostname.endsWith("tile.openstreetmap.org"))) {
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      try { const r = await fetch(e.request); if (r.ok || r.type === "opaque") { c.put(e.request, r.clone()); trim(); } return r; }
      catch (err) { return new Response("", { status: 504 }); }
    }));
    return;
  }
  if (u.origin !== location.origin) return;
  if (u.pathname.endsWith("sw.js")) return;
  if (u.pathname.endsWith("dati.json") || u.pathname.includes("/det/")) {   // dati: prima la rete, poi la copia salvata
    const key = u.pathname.endsWith("dati.json") ? "dati.json" : "det/" + u.pathname.split("/det/")[1];
    e.respondWith(fetch(e.request, { cache: "no-store" }).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(key, k)); } return r; })
      .catch(() => caches.match(key)));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(h => h || fetch(e.request).then(r => { const k = r.clone(); caches.open(V).then(c => c.put(e.request, k)); return r; })));
});
