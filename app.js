// AsteScout app: dati da dati.json (aggiornato dalla run del PC), decisioni e note salvate SOLO su questo dispositivo.
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const eur = v => v == null ? "n.d." : Math.round(v).toLocaleString("it-IT") + " €";
const pct = v => v == null ? "n.d." : Math.round(v * 100) + "%";
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("Spazio locale non disponibile: le modifiche non verranno salvate"); } }
};
let S = LS.get("as-stato", {});            // {lotto_key: {fav, st, note, visto, ts}}
let D = [], AGG = "", NEW = new Set(), LIM = 60, map = null, layer = null, markers = {}, moved = false;
const ST = {"": "", scartato: "scartato", sopralluogo: "sopralluogo", offerta: "offerta"};

function toast(t) { const e = document.createElement("div"); e.className = "toast"; e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 2600); }
function save(k, patch) { S[k] = {...(S[k] || {}), ...patch, ts: new Date().toISOString()}; LS.set("as-stato", S); }
// stato effettivo: quello del tablet vince, altrimenti quello scritto nell'Excel
function eff(d) {
  const l = S[d.k] || {}, dec = d.dec || "";
  return {
    fav: l.fav ?? ["seguo", "sopralluogo", "offerta"].includes(dec),
    st: l.st ?? (ST[dec] !== undefined ? ST[dec] : ""),
    note: l.note ?? "", visto: !!l.visto
  };
}

try { const t = localStorage.getItem("as-theme"); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
$("#theme").onclick = () => { const r = document.documentElement, dark = (r.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
  r.dataset.theme = dark ? "light" : "dark"; try { localStorage.setItem("as-theme", r.dataset.theme); } catch (e) {} };
$("#menuBtn").onclick = () => { $("#menu").hidden = !$("#menu").hidden; statoLocale(); };
function statoLocale() {
  const v = Object.values(S);
  $("#statoLocale").textContent = `Salvati su questo dispositivo: ${v.filter(x => x.fav).length} preferiti, ${v.filter(x => x.st === "scartato").length} scartati, ${v.filter(x => x.note).length} note, ${v.filter(x => x.visto).length} visti.`;
}
$("#exp").onclick = () => {
  const lotti = {};
  for (const d of D) { const l = S[d.k]; if (l && (l.fav !== undefined || l.st !== undefined || l.note)) lotti[d.k] = {id: d.id, comune: d.com, fav: !!l.fav, stato: l.st || "", note: l.note || "", ts: l.ts}; }
  const blob = new Blob([JSON.stringify({versione: 1, esportato: new Date().toISOString(), lotti}, null, 1)], {type: "application/json"});
  const a = document.createElement("a"), oggi = new Date();
  a.href = URL.createObjectURL(blob);
  a.download = `decisioni_tablet_${oggi.getFullYear()}-${String(oggi.getMonth() + 1).padStart(2, "0")}-${String(oggi.getDate()).padStart(2, "0")}.json`;
  document.body.append(a); a.click(); a.remove();
  toast(`${Object.keys(lotti).length} lotti esportati: copia il file nella cartella AsteScout del PC`);
};
$("#segnaVisti").onclick = () => { filtrati().forEach(d => { S[d.k] = {...(S[d.k] || {}), visto: true}; }); LS.set("as-stato", S); render(); toast("Segnati come visti"); };
addEventListener("online", () => $("#off").hidden = true); addEventListener("offline", () => $("#off").hidden = false);

function initMap() {
  if (!window.L) { $("#map").innerHTML = '<p class="mut" style="padding:12px">Mappa non disponibile.</p>'; return; }
  map = L.map("map", {preferCanvas: true, attributionControl: false}).setView([45.4, 9.6], 7);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom: 19, attribution: "&copy; OpenStreetMap"}).addTo(map);
  L.control.attribution({prefix: false}).addTo(map);
  layer = L.layerGroup().addTo(map);
  map.on("dragstart zoomstart", () => { moved = true; });
}
const col = p => p >= 70 ? "#1d7a46" : p >= 55 ? "#1f5fbf" : p >= 40 ? "#b26a00" : "#8a94a3";

function filtrati() {
  const q = $("#q").value.trim().toLowerCase(), r = $("#reg").value, pv = $("#prov").value, cm = +$("#cmax").value || 0, pm = +$("#pmin").value || 0,
    co = $("#conc").value, sl = $("#sl").checked, om = $("#omi").checked, fav = $("#fFav").checked, nw = $("#fNew").checked,
    nov = $("#fNoVisti").checked, sc = $("#fScart").checked;
  return D.filter(d => {
    const e = eff(d);
    if (e.st === "scartato" && !sc) return false;
    if (fav && !e.fav) return false;
    if (nw && !NEW.has(d.k)) return false;
    if (nov && e.visto && !e.fav) return false;
    return (!r || d.reg === r) && (!pv || d.prov === pv) && (!cm || (d.costo != null && d.costo <= cm)) && (d.p || 0) >= pm && (!co || d.conc === co)
      && (!sl || d.sl) && (!om || d.val === "OMI") && (!q || [d.com, d.ind, d.id, d.note, e.note, d.prov].join(" ").toLowerCase().includes(q));
  });
}
function ordina(a) {
  const k = {p: d => -(d.p || 0), sconto: d => -(d.sconto ?? -9), costo: d => d.costo ?? 1e12, gg: d => d.gg ?? 1e9, marg: d => -(d.marg ?? -1e12), rend: d => -(d.rend ?? -9)}[$("#ord").value];
  return a.sort((x, y) => k(x) - k(y));
}
function card(d) {
  const e = eff(d), ch = [];
  if (e.fav) ch.push('<span class="chip fav">⭐ preferito</span>');
  if (e.st) ch.push('<span class="chip ' + (e.st === "scartato" ? "bad" : "ok") + '">' + esc(e.st) + '</span>');
  if (NEW.has(d.k)) ch.push('<span class="chip new">NUOVO</span>');
  if (d.sl) ch.push('<span class="chip">shortlist</span>');
  ch.push('<span class="chip">concorrenza ' + esc(d.conc || "n.d.") + '</span>');
  if (d.occ !== "n.d.") ch.push('<span class="chip">' + esc(d.occ) + '</span>');
  if (d.flag) ch.push('<span class="chip bad">red flag</span>');
  if (d.val !== "OMI") ch.push('<span class="chip warn">senza mq: stima su perizia</span>');
  if (e.visto) ch.push('<span class="chip">visto</span>');
  const gg = d.gg == null ? "" : d.gg <= 14 ? '<span class="urg">' + d.gg + ' gg</span>' : d.gg + " gg";
  const tr = (k, v) => '<tr><td>' + k + '</td><td>' + v + '</td></tr>';
  const bt = (a, t, on, cls) => '<button data-a="' + a + '" class="' + (on ? (cls || "on") : "") + '">' + t + '</button>';
  return '<div class="c' + (e.visto ? " visto" : "") + (e.st === "scartato" ? " scart" : "") + '" data-k="' + esc(d.k) + '">'
    + '<div class="hd"><div><div class="t">' + (e.fav ? "⭐ " : "") + esc(d.com) + ' (' + esc(d.prov) + ')</div><div class="mut">' + esc(d.ind || "indirizzo n.d.") + '</div></div><div class="sc" style="color:' + col(d.p) + '">' + (d.p ?? "") + '</div></div>'
    + '<div class="row"><span><span class="k">offerta min</span> <span class="b">' + eur(d.om) + '</span></span><span><span class="k">costo tot.</span> <span class="b">' + eur(d.costo) + '</span></span><span><span class="k">sconto</span> <span class="b">' + pct(d.sconto) + '</span></span>' + (d.mq ? '<span>' + d.mq + ' mq</span>' : '') + '<span><span class="k">asta</span> ' + esc(d.asta) + ' ' + gg + '</span></div>'
    + '<div>' + ch.join("") + '</div>'
    + '<div class="acts">' + bt("fav", e.fav ? "⭐ Preferito" : "☆ Preferito", e.fav, "favon") + bt("sopralluogo", "Sopralluogo", e.st === "sopralluogo") + bt("offerta", "Offerta", e.st === "offerta")
    + (e.st === "scartato" ? bt("rimetti", "Rimetti in lista") : bt("scartato", "Scarta")) + bt("visto", e.visto ? "Segna non visto" : "Segna visto") + '</div>'
    + '<div class="det"><textarea data-a="note" placeholder="Le tue note (salvate su questo dispositivo)">' + esc(e.note) + '</textarea>'
    + (d.note || d.dec ? '<div class="xl"><b>Dall\'Excel</b> ' + esc(d.dec || "") + ' ' + esc(d.note || "") + '</div>' : '')
    + '<table>' + tr("Aggiudicazione attesa", eur(d.agg)) + tr("Valore attuale (OMI min)", eur(d.vatt)) + tr("Valore post-lavori", eur(d.vpost)) + tr("Stima perito", eur(d.stima))
    + tr("Lavori (" + esc(d.lav || "n.d.") + ")", eur(d.clav)) + tr("Margine flip", eur(d.marg) + " · ROI " + pct(d.roi)) + tr("Rendimento netto affitto", pct(d.rend))
    + tr("<b>Prezzo max offerta flip</b>", "<b>" + eur(d.pmf) + "</b>") + tr("<b>Prezzo max offerta affitto</b>", "<b>" + eur(d.pma) + "</b>") + tr("Strategia", esc(d.strat || "n.d."))
    + tr("Aste precedenti", (d.nprec ?? 0) + " · ribasso " + pct(d.rib)) + tr("Termine offerte", esc(d.term || "n.d.")) + '</table>'
    + (d.mot.length ? '<div class="k">Perché</div><ul>' + d.mot.map(m => '<li>' + esc(m) + '</li>').join("") + '</ul>' : '')
    + (d.flag ? '<div class="k" style="color:var(--bad)">Red flag dalla perizia (da verificare)</div><div>' + esc(d.flag) + '</div>' : '')
    + (d.doc ? '<div class="k">Documenti</div><div>' + esc(d.doc) + '</div>' : '')
    + (d.inc.length ? '<div class="k">Incertezze</div><div>' + esc(d.inc.join("; ")) + '</div>' : '')
    + '<div class="mut" style="margin-top:6px">' + esc(d.desc) + '</div>'
    + '<div class="row"><a href="' + esc(d.url) + '" target="_blank" rel="noopener">Annuncio PVP</a>'
    + (d.lat != null ? '<a href="https://www.google.com/maps/search/?api=1&amp;query=' + d.lat + ',' + d.lon + '" target="_blank" rel="noopener">Google Maps</a>' : '')
    + '<span class="mut">ID ' + esc(d.id) + ' · fonte valore: ' + esc(d.omif || d.val) + '</span></div></div></div>';
}
function render() {
  const a = ordina(filtrati());
  $("#cnt").textContent = a.length + " lotti su " + D.length;
  $("#list").innerHTML = a.slice(0, LIM).map(card).join("") + (a.length > LIM ? '<button id="more">Mostra altri (' + (a.length - LIM) + ')</button>' : "")
    + (a.length ? "" : '<p class="mut">Nessun lotto con questi filtri.</p>');
  const m = $("#more"); if (m) m.onclick = () => { LIM += 60; render(); };
  if (!layer) return;
  layer.clearLayers(); markers = {}; const pts = [];
  a.forEach(d => {
    if (d.lat == null || d.lon == null) return;
    const e = eff(d), sc = e.st === "scartato", c = sc ? "#8a94a3" : col(d.p);
    const mk = L.circleMarker([d.lat, d.lon], {radius: e.fav ? 9 : d.sl ? 7 : 5, color: e.fav ? "#e0a100" : c, weight: e.fav ? 3 : 1, fillColor: c,
      fillOpacity: sc ? .25 : e.visto ? .4 : .8, dashArray: sc ? "3" : null})
      .bindPopup('<b>' + esc(d.com) + '</b> · ' + (d.p ?? "") + ' pt<br>costo ' + eur(d.costo) + ' · sconto ' + pct(d.sconto)).on("click", () => apri(d.k, true));
    mk.addTo(layer); markers[d.k] = mk; pts.push([d.lat, d.lon]);
  });
  if (pts.length && !moved) {
    const q = (v, f) => { v = v.slice().sort((x, y) => x - y); return v[Math.min(v.length - 1, Math.floor(f * (v.length - 1)))]; };
    const la = pts.map(p => p[0]), lo = pts.map(p => p[1]), t = pts.length > 20 ? .02 : 0;
    map.fitBounds([[q(la, t), q(lo, t)], [q(la, 1 - t), q(lo, 1 - t)]], {padding: [20, 20], maxZoom: 12});
    moved = false;
  }
}
function apri(k, scroll) {
  document.querySelectorAll(".c.sel").forEach(e => e.classList.remove("sel"));
  const sel = '.c[data-k="' + CSS.escape(k) + '"]';
  let e = document.querySelector(sel);
  if (!e && scroll) { LIM = 1e6; render(); e = document.querySelector(sel); }
  if (!e) return;
  e.classList.add("sel", "open"); segnaVisto(k, e);
  if (scroll) e.scrollIntoView({behavior: "smooth", block: "center"});
}
function segnaVisto(k, el) { if (!(S[k] || {}).visto) { S[k] = {...(S[k] || {}), visto: true}; LS.set("as-stato", S); } }
$("#list").addEventListener("click", ev => {
  const c = ev.target.closest(".c"); if (!c) return; const k = c.dataset.k;
  const b = ev.target.closest("button[data-a]");
  if (b) {
    const d = D.find(x => x.k === k), e = eff(d), a = b.dataset.a;
    if (a === "fav") save(k, {fav: !e.fav});
    else if (a === "visto") save(k, {visto: !e.visto});
    else if (a === "rimetti") save(k, {st: ""});
    else save(k, {st: e.st === a ? "" : a});
    if (a === "scartato") toast("Scartato: lo ritrovi con «mostra scartati»");
    const open = c.classList.contains("open"); render();
    const n = document.querySelector('.c[data-k="' + CSS.escape(k) + '"]'); if (n && open) n.classList.add("open");
    return;
  }
  if (ev.target.closest("a,textarea")) return;
  if (!ev.target.closest(".hd")) return;
  c.classList.toggle("open");
  if (c.classList.contains("open")) {
    segnaVisto(k, c);
    const mk = markers[k]; if (mk) { moved = true; map.setView(mk.getLatLng(), Math.max(map.getZoom(), 12)); mk.openPopup(); }
  }
});
$("#list").addEventListener("input", ev => { const t = ev.target; if (t.dataset.a === "note") save(t.closest(".c").dataset.k, {note: t.value}); });
function scad() {
  const a = D.filter(d => { const e = eff(d); return d.gg != null && d.gg >= 0 && d.gg <= 30 && e.st !== "scartato" && (e.fav || d.sl || ["sopralluogo", "offerta"].includes(e.st)); }).sort((x, y) => x.gg - y.gg);
  $("#scadb").innerHTML = a.length ? a.map(d => { const e = eff(d); return '<tr data-k="' + esc(d.k) + '"><td class="' + (d.gg <= 14 ? "urg" : "") + '">' + d.gg + '</td><td>' + esc(d.term) + '</td><td>' + (e.fav ? "⭐ " : "") + esc(d.com) + ' (' + esc(d.prov) + ')</td><td class="n">' + eur(d.om) + '</td><td>' + esc(e.st || (d.sl ? "shortlist" : "")) + '</td></tr>'; }).join("")
    : '<tr><td colspan="5" class="mut">Nessuna scadenza nei prossimi 30 giorni.</td></tr>';
}
$("#scadb").addEventListener("click", ev => { const tr = ev.target.closest("tr[data-k]"); if (!tr) return; vista("lotti"); apri(tr.dataset.k, true); });
function vista(v) {
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("on", x.dataset.v === v));
  $("#vlotti").hidden = v !== "lotti"; $("#filtri").hidden = v !== "lotti"; $("#scad").hidden = v === "lotti";
  if (v === "lotti" && map) map.invalidateSize(); else scad();
}
document.querySelectorAll("nav button").forEach(b => b.onclick = () => vista(b.dataset.v));
function fillProv() { const r = $("#reg").value, s = $("#prov"), cur = s.value; s.length = 1;
  [...new Set(D.filter(d => !r || d.reg === r).map(d => d.prov).filter(Boolean))].sort().forEach(p => s.add(new Option(p, p))); s.value = cur; }
const FILTRI = ["q", "reg", "prov", "cmax", "pmin", "conc", "ord", "fFav", "fNew", "fNoVisti", "fScart", "sl", "omi"];
FILTRI.forEach(i => $("#" + i).addEventListener(i === "q" ? "input" : "change", () => {
  if (i === "reg") fillProv(); LIM = 60; moved = false; render();
  const f = {}; FILTRI.forEach(j => { const e = $("#" + j); f[j] = e.type === "checkbox" ? e.checked : e.value; }); LS.set("as-filtri", f);
}));

async function start() {
  initMap();
  let j;
  // etichetta "offline": una richiesta leggera alla rete (il service worker non la intercetta)
  fetch("dati.json?probe=" + Date.now(), {method: "HEAD", cache: "no-store"}).then(r => { $("#off").hidden = r.ok; }).catch(() => { $("#off").hidden = false; });
  try { j = await (await fetch("dati.json", {cache: "no-store"})).json(); }
  catch (e) { $("#agg").textContent = "dati non disponibili: apri l'app una volta con internet"; return; }
  D = j.lotti; AGG = j.agg;
  $("#agg").textContent = "dati del " + AGG;
  // "nuovi dall'ultima visita": confronto con l'elenco dell'aggiornamento precedente
  const cur = LS.get("as-keys-cur", null);
  if (!cur || cur.agg !== AGG) { if (cur) LS.set("as-keys-prev", cur.keys); LS.set("as-keys-cur", {agg: AGG, keys: D.map(d => d.k)}); }
  const prev = LS.get("as-keys-prev", null);
  NEW = new Set(prev ? D.map(d => d.k).filter(k => !prev.includes(k)) : []);
  [...new Set(D.map(d => d.reg).filter(Boolean))].sort().forEach(r => $("#reg").add(new Option(r, r)));
  const f = LS.get("as-filtri", {});
  FILTRI.forEach(i => { if (f[i] === undefined) return; const e = $("#" + i); if (e.type === "checkbox") e.checked = f[i]; else if (i !== "prov") e.value = f[i]; });
  fillProv(); if (f.prov) $("#prov").value = f.prov;
  render(); scad();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
start();
}
