// Chef Moha service worker: app offline, dati aggiornati appena c'e' rete, tile della mappa gia' viste salvate.
const V = "as-app-3a2e3607c2", TILES = "as-tiles", MAX_TILES = 1200, IMG = "as-img", MAX_IMG = 500;   // ~25 MB + ~10 MB di copertine
const SHELL = ["./", "index.html", "app.js", "valuta.js", "prezzi.js", "app.css", "leaflet.js", "leaflet.css", "manifest.webmanifest", "icon-192.png", "icon-512.png", "fonts/InstrumentSerif-normal-400.woff2", "fonts/InstrumentSerif-italic-400.woff2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== TILES && k !== IMG).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
async function trim(nome = TILES, max = MAX_TILES) {
  const c = await caches.open(nome), ks = await c.keys();
  for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]);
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
  if (u.hostname === "wsrv.nl" && u.searchParams.get("w") === "240") {   // copertine delle card: restano anche offline
    e.respondWith(caches.open(IMG).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      try { const r = await fetch(e.request); if (r.ok || r.type === "opaque") { c.put(e.request, r.clone()); trim(IMG, MAX_IMG); } return r; }
      catch (err) { return new Response("", { status: 504 }); }
    }));
    return;
  }
  if (u.origin !== location.origin) return;
  if (u.pathname.includes("/foto/")) {   // foto prese dai PDF: quelle gia' viste restano anche offline
    e.respondWith(caches.open(IMG).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) { c.put(e.request, r.clone()); trim(IMG, MAX_IMG); }
      return r;
    }));
    return;
  }
  if (u.pathname.endsWith("sw.js")) return;
  if (u.pathname.endsWith("dati.json") || u.pathname.includes("/det/")) {   // dati: prima la rete, poi la copia salvata
    const key = u.pathname.endsWith("dati.json") ? "dati.json" : "det/" + u.pathname.split("/det/")[1];
    e.respondWith(fetch(e.request, { cache: "no-store" }).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(key, k)); } return r; })
      .catch(() => caches.match(key)));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(h => h || fetch(e.request).then(r => { const k = r.clone(); caches.open(V).then(c => c.put(e.request, k)); return r; })));
});
