// Chef Moha: dati da dati.json (scritto dalla run del PC); decisioni e note salvate SOLO su questo dispositivo.
// I conti sono in valuta.js, gemella di astescout/valuation.py.
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const num = v => (v < 0 ? "−" : "") + String(Math.round(Math.abs(v))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const eur = v => v == null ? "n.d." : num(v) + "\u00a0€";
const keur = v => v == null ? "n.d." : Math.abs(v) >= 1000 ? (v < 0 ? "−" : "") + (Math.abs(v) / 1000).toFixed(Math.abs(v) >= 9950 ? 0 : 1).replace(".", ",").replace(",0", "") + "k\u00a0€" : num(v) + "\u00a0€";
const piu = v => (v > 0 ? "+" : "") + keur(v);
const pct = v => v == null ? "n.d." : Math.round(v * 100) + "%";
const prob = v => v == null ? "n.d." : v < .05 ? "meno del 5%" : v > .95 ? "oltre il 95%" : pct(v);
const nome = s => s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'.-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : s || "";   // il PVP scrive molti nomi in maiuscolo
const km = v => v == null ? "n.d." : String(v).replace(".", ",") + " km";
const DATA = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/;
const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const dt = s => { const m = DATA.exec(s || ""); return m ? `${+m[3]} ${MESI[m[2] - 1]} ${m[1]}${m[4] && m[4] + m[5] !== "0000" ? ` ore ${m[4]}:${m[5]}` : ""}` : s || "n.d."; };
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("Spazio pieno: le modifiche non vengono salvate"); } }
};
// ---------- stato ----------
let S = LS.get("as-stato", {});   // scelte per lotto: {lotto_key: {fav, st, note, visto, sf, pm, vf, ck, ts}}
let D = [], COL = {}, BYK = {}, AGG = "", NB = 40, PAR = null, NEW = new Set(), LIST = [], SHOWN = 0;
let LAV = LS.get("as-lav", false), CMP = LS.get("as-cmp", []), Q = new Set(LS.get("as-quick", []));
let F = LS.get("as-filtri", {}), STATO = LS.get("as-vista", "davedere"), SEZ = "lotti";
let SEL = null, OFFERTA = null, TAB = "sintesi", AREA = false;
const LIV = ["pessimo", "da ristrutturare", "da sistemare", "discreto", "buono", "ottimo"];
const STRETTO = matchMedia("(max-width:899px)"), LARGO = matchMedia("(min-width:1440px)");
const TEMI = [["ardesia", "Ardesia", ["#0a0a0b", "#ff7a1a", "#e8c9a0"]], ["rosso", "Nero e rosso", ["#0E0E10", "#D00000", "#F3F3F4"]], ["carta", "Carta", ["#f5f1e8", "#1f3a5f", "#1d2430"]],
  ["notte", "Notte", ["#0b1220", "#f0a500", "#eef2fa"]], ["salvia", "Salvia", ["#eef1ea", "#c0603a", "#4f6b4a"]], ["grafite", "Grafite", ["#17181b", "#c9a45c", "#f1efe9"]], ["laguna", "Laguna", ["#f2f7f8", "#0f6e7a", "#14262b"]]];
const CK = [["Perizia letta", "vincoli, conformità, occupazione e spese"],
  ["Foto viste o sopralluogo fatto", "stato reale, parti comuni, vicinato"],
  ["Spese condominiali chieste all'amministratore", "arretrate (anno in corso e precedente) e straordinarie già deliberate"],
  ["Occupazione verificata con il custode", "chi c'è, con quale titolo, tempi di liberazione"],
  ["Difformità e costi di sanatoria chiariti", "con un tecnico se la perizia parla di difformità"],
  ["Prezzo massimo deciso", "e da non superare durante la gara"],
  ["Cauzione pronta", "di solito il 10% del prezzo offerto, con le modalità dell'avviso"],
  ["Firma digitale e PEC pronte, avviso riletto", "termine offerte, modalità di gara, saldo prezzo"],
  ["Mutuo, se serve", "delibera della banca prima dell'asta: il saldo va pagato entro il termine dell'avviso"]];

function toast(t, undo) {
  $$(".toast").forEach(e => e.remove());
  const e = document.createElement("div"); e.className = "toast"; e.setAttribute("role", "status"); e.textContent = t;
  if (undo) { const b = document.createElement("button"); b.textContent = "Annulla"; b.onclick = () => { undo(); e.remove(); }; e.append(b); }
  document.body.append(e); setTimeout(() => e.remove(), undo ? 6000 : 3000);
}
function save(k, patch) { S[k] = {...(S[k] || {}), ...patch, ts: new Date().toISOString()}; LS.set("as-stato", S); if (BYK[k]) BYK[k]._vk = null; }
function eff(d) {   // le scelte fatte qui vincono; altrimenti quelle scritte nell'Excel
  const l = S[d.k] || {}, dec = d.dec || "";
  return {fav: l.fav ?? ["seguo", "sopralluogo", "offerta"].includes(dec),
    st: l.st ?? (["scartato", "sopralluogo", "offerta"].includes(dec) ? dec : ""), note: l.note ?? "", visto: !!l.visto, ck: l.ck || []};
}

// ---------- valutazione ----------
const pmDi = d => { const s = S[d.k] || {}; return s.pm !== undefined ? s.pm || null : (d.vm && d.vm.pm) || null; };
const sfDi = d => (S[d.k] || {}).sf ?? d.sfu ?? "";
const vfDi = d => !!((S[d.k] || {}).vf ?? d.vf);   // "ho verificato": toglie il tetto al punteggio
const cpDi = d => (S[d.k] || {}).cp || [];                  // vendite e annunci che hai incollato
const mieiPrezzi = d => !pmDi(d) && d.vm && d.vm.mq ? Prezzi.sintesi(cpDi(d), d.vm.mq, d.vm, PAR) : null;   // il prezzo scritto a mano vince
const opz = (d, lav = LAV) => { const sf = sfDi(d), c = mieiPrezzi(d); return {lav, verificato: vfDi(d), voto: sf && PAR.liv[sf] != null ? PAR.liv[sf] : null, pm: c ? c.pm : pmDi(d), vp: c ? c.vp : null}; };
const conto = (d, P, lav = LAV) => Valuta.calcola(!pmDi(d) && d.vm.pm ? {...d.vm, pm: null} : d.vm, PAR, {...opz(d, lav), P});
// numeri del lotto con le tue scelte. Se non hai cambiato nulla bastano quelli gia' calcolati dalla run
function V(d) {
  const mio = LAV || sfDi(d) !== (d.sfu ?? "") || pmDi(d) !== ((d.vm && d.vm.pm) || null) || vfDi(d) !== !!d.vf || cpDi(d).length > 0, sig = mio ? `${LAV}|${sfDi(d)}|${pmDi(d)}|${vfDi(d)}|${JSON.stringify(cpDi(d))}` : "run";
  if (d._vk === sig) return d._v;
  let v;
  if (!mio || !d.vm) v = {p: d.p, pot: d.pot ?? d.p, P: d.agg, cf: d.cf, valore: d.va, lo: d.lo, hi: d.hi, marg: d.marg, roi: d.roi, rend: d.rend, p20: d.p20, perdi: d.perdi,
    pari: d.pari, solo: d.solo, vinci: d.vinci, pmf: d.pmf, pma: d.pma, max: Math.max(d.pmf || 0, d.pma || 0), strat: d.strat};
  else {
    v = conto(d);
    const o = opz(d);
    v.pot = Valuta.calcola(d.vm, PAR, {...o, soloOmi: true, verificato: true}).p;
    if (d.vm.cap === 30) v.strat = "bloccata: " + (d.qv || d.vinc || "vincolo");
  }
  d._vk = sig; d._v = v; return v;
}
// prezzo da cui partono i conti della scheda: la tua offerta oppure quello probabile, arrotondato alle centinaia
const prezzo = d => OFFERTA ?? Math.max(d.om, Math.round(V(d).P / 100) * 100);
const nAsta = d => `${d.nasc ? "almeno " : ""}${(d.nprec || 0) + (d.nasc || 0) + 1}ª asta`;   // nasc: aste deserte ricavate dal prezzo
const bloccato = d => !!d.vm && d.vm.cap === 30;
const FASCE = [[65, "Occasione", "a"], [50, "Interessante", "b"], [35, "Al limite", "c"], [-1, "Debole", "d"]];
const fascia = (d, v = V(d)) => bloccato(d) ? [0, "Bloccato", "x"] : FASCE.find(f => v.p >= f[0]);
// non e' (ancora) un'occasione, ma lo diventa se i controlli a mano vanno bene
const potenziale = (d, v = V(d)) => !bloccato(d) && v.p < 65 && v.pot >= 65 && v.pot >= v.p + 8;
const fermo = d => d.vm && d.vm.ct && !vfDi(d) ? d.vm.ct : null;

// ---------- date: i giorni si contano adesso, non al momento della run ----------
function giorni(d) {
  const m = DATA.exec(d.term || d.asta || ""); if (!m) return null;
  const o = new Date(), g = Math.round((Date.UTC(m[1], m[2] - 1, m[3]) - Date.UTC(o.getFullYear(), o.getMonth(), o.getDate())) / 864e5);
  if (g === 0 && m[4] && m[4] + m[5] !== "0000" && o.getHours() * 60 + o.getMinutes() > +m[4] * 60 + +m[5]) return -1;
  return g;
}
const scaduto = d => { const g = giorni(d); return g != null && g < 0; };
function quando(d) {
  const g = giorni(d); if (g == null) return "data da verificare";
  return g < 0 ? "termine passato" : g === 0 ? "scade oggi" : g === 1 ? "scade domani" : `scade tra ${g} giorni`;
}
const urg = d => { const g = giorni(d); return g == null || g < 0 ? "" : g <= 7 ? "u" : ""; };

// ---------- filtri ----------
const QUICK = [["sl", "In shortlist", d => d.sl], ["nov", "Senza vincoli", d => !d.vinc], ["lib", "Libere", d => d.occ === "libero"], ["foto", "Con foto", d => d.nf > 0],
  ["rib", "Già ribassate", d => (d.nprec || 0) + (d.nasc || 0) >= 1], ["urg", "Scade entro 14 giorni", d => { const g = giorni(d); return g != null && g <= 14; }], ["pv", "Prezzo verificato da me", d => !!pmDi(d) || cpDi(d).length > 0]];
const OPZ = {
  conc: ["Concorrenza", [["bassa", "Bassa"], ["media", "Media"], ["alta", "Alta"]], (d, x) => d.conc === x],
  roundf: ["Numero d'asta", [["1", "1ª"], ["2", "2ª"], ["3", "3ª"], ["4", "4ª o oltre"]], (d, x) => { const n = (d.nprec || 0) + (d.nasc || 0); return x === "r" ? n >= 1 : x === "4" ? n >= 3 : n + 1 === +x; }],
  liqf: ["Rivendita entro", [["1", "6 mesi"], ["2", "9 mesi"], ["3", "12 mesi"]], (d, x) => d.liq && d.liq.mesi_max <= [0, 6, 9, 12][x]],
  locf: ["Località", [["vac", "Vacanza"], ["mare", "Mare"], ["lago", "Lago"], ["montagna", "Montagna"]], (d, x) => d.loc && (x === "vac" ? d.loc.tipi.length > 0 : d.loc.tipi.includes(x))]};
const ORD = [["p", "punteggio", (d, v) => -v.p], ["pot", "punteggio se i controlli vanno bene", (d, v) => -v.pot], ["p20", "probabilità di guadagno", (d, v) => -v.p20], ["marg", "guadagno netto", (d, v) => -v.marg],
  ["costo", "costo più basso", (d, v) => v.cf], ["gg", "scadenza più vicina", d => giorni(d) ?? 1e6], ["rend", "rendimento da affitto", (d, v) => -(v.rend ?? -9)], ["liq", "rivendita più rapida", d => d.liq ? d.liq.mesi_max : 99]];
const STATI = [["davedere", "Da vedere", (d, e) => !e.visto], ["nuovi", "Nuovi", (d, e) => NEW.has(d.k) && !e.visto], ["verificare", "Da verificare", (d, e) => !e.visto && potenziale(d)],
  ["visti", "Visti", (d, e) => e.visto], ["scartati", "Scartati", (d, e) => e.st === "scartato"], ["tutti", "Tutti", () => true]];
function inStato(d, s) {
  const e = eff(d);
  if (s === "preferiti") return e.fav && e.st !== "scartato";
  if (s === "scartati") return e.st === "scartato";
  if (s !== "tutti" && (e.st === "scartato" || scaduto(d))) return false;
  return STATI.find(x => x[0] === s)[2](d, e);
}
const cercabile = d => d._t || (d._t = [d.com, d.ind, d.id, d.note, d.prov, d.reg, d.vinc].join(" ").toLowerCase());
function passa(d) {
  const v = V(d), q = (F.q || "").trim().toLowerCase();
  return (!F.reg || d.reg === F.reg) && (!F.prov || d.prov === F.prov) && (!F.cmax || v.cf <= +F.cmax) && (!F.pmin || v.p >= +F.pmin) && (!F.omi || d.val !== "solo perito")
    && Object.keys(OPZ).every(k => !F[k] || OPZ[k][2](d, F[k])) && QUICK.every(x => !Q.has(x[0]) || x[2](d))
    && (!AREA || !map || (d.lat != null && map.getBounds().contains([d.lat, d.lon])))
    && (!q || q.split(/\s+/).every(w => cercabile(d).includes(w) || eff(d).note.toLowerCase().includes(w)));
}
function filtriAttivi() {   // [chiave, etichetta]: diventano i gettoni sopra l'elenco
  const a = [];
  if (F.reg) a.push(["reg", F.reg]); if (F.prov) a.push(["prov", F.prov]); if (F.cmax) a.push(["cmax", "fino a " + keur(+F.cmax)]); if (F.pmin) a.push(["pmin", `da ${F.pmin} punti`]); if (F.omi) a.push(["omi", "con superficie nota"]);
  for (const k in OPZ) if (F[k]) { const o = OPZ[k][1].find(x => x[0] === F[k]); a.push([k, `${OPZ[k][0]}: ${o ? o[1].toLowerCase() : "ribassate"}`]); }
  QUICK.forEach(x => Q.has(x[0]) && a.push(["#" + x[0], x[1]]));
  if (AREA) a.push(["area", "area della mappa"]);
  return a;
}
function togliFiltro(k) { if (k === "area") AREA = false; else if (k[0] === "#") Q.delete(k.slice(1)); else { delete F[k]; if (k === "reg") delete F.prov; } filtra(); }
function azzera() { F = F.ord ? {ord: F.ord} : {}; Q.clear(); AREA = false; $("#q").value = ""; filtra(); }
function filtra(fit = true) { LS.set("as-filtri", F); LS.set("as-quick", [...Q]); render(fit && !AREA); }

// ---------- elenco ----------
const img = (u, w) => u.startsWith("data:") ? u : `https://wsrv.nl/?url=${encodeURIComponent(u)}&w=${w}&output=jpg&q=78`;
const iniziali = s => (s || "?").split(/[\s'-]+/).filter(w => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "?";
// Mini grafico: sopra quanto spendi in tutto, sotto la forbice del valore. Se la forbice sta a destra della barra, ci guadagni.
function mini(v) {
  const t = Math.max(v.hi, v.cf) * 1.02, w = x => (100 * x / t).toFixed(1) + "%";
  return `<span class="mini" aria-hidden="true"><i class="co" style="width:${w(v.cf)}"></i><i class="va" style="left:${w(v.lo)};width:${w(v.hi - v.lo)}"></i><i class="me" style="left:${w(v.valore)}"></i></span>`;
}
function riga(d) {
  const v = V(d), e = eff(d), f = fascia(d, v), tg = [];
  if (NEW.has(d.k) && !e.visto) tg.push('<b class="t n">Nuovo</b>');
  if (d.vinc) tg.push(`<b class="t r">${esc(d.vinc)}</b>`);
  if (e.st && e.st !== "scartato") tg.push(`<b class="t n">${esc(e.st)}</b>`);
  if (potenziale(d, v)) tg.push(`<b class="t p">da verificare, può arrivare a ${Math.round(v.pot)}</b>`);
  if (d.occ.startsWith("occ")) tg.push('<b class="t">occupato</b>');
  if (pmDi(d) || cpDi(d).length) tg.push(`<b class="t g">${pmDi(d) ? "prezzo verificato" : cpDi(d).some(x => x.t === "v") ? "vendite vere" : "annunci visti"}</b>`);
  return `<article class="riga${d.k === SEL ? " sel" : ""}${e.visto ? " visto" : ""}" data-k="${esc(d.k)}" tabindex="0">
  <span class="cop">${esc(iniziali(d.com))}${d.f0 ? `<img loading="lazy" decoding="async" src="${img(d.f0, 240)}" alt="" onerror="this.remove()">` : d.fc && !window.DATI ? `<img data-c="${d.id}" alt="">` : ""}</span>
  <span class="corpo"><span class="tit">${esc(d.com)} <small>${esc(d.prov)}</small></span>
  <span class="meta">${d.mq ? Math.round(d.mq) + " mq" : "senza mq"} · ${nAsta(d)} · <span class="${urg(d)}">${quando(d).replace("scade ", "").replace("termine passato", "scaduta")}</span></span>
  ${mini(v)}<span class="cifre"><span>costa <b>${keur(v.cf)}</b></span><span>vale <b>${keur(v.valore)}</b></span><span class="${v.marg >= 0 ? "g" : "r"}">${piu(v.marg)}<span class="net"> netti</span></span></span>
  ${tg.length ? `<span class="tags">${tg.join("")}</span>` : ""}</span>
  <span class="lato"><span class="voto ${f[2]}"><b>${Math.round(v.p)}</b><small>${f[1]}</small></span><button class="stella${e.fav ? " on" : ""}" data-a="fav" aria-pressed="${e.fav}" aria-label="Preferito">${e.fav ? "★" : "☆"}</button></span></article>`;
}
let io = null;
// copertine prese dai PDF: si scaricano solo quando la riga sta per comparire
const ioc = new IntersectionObserver(en => { for (const x of en) if (x.isIntersecting) { const i = x.target; ioc.unobserve(i); fetch(`foto/${i.dataset.c}-c.txt`).then(r => r.ok ? r.text() : Promise.reject()).then(b => i.src = "data:image/webp;base64," + b).catch(() => i.remove()); } }, {rootMargin: "400px"});
function altri() {
  const p = LIST.slice(SHOWN, SHOWN + 40); SHOWN += p.length; $(".coda")?.remove();
  $("#list").insertAdjacentHTML("beforeend", p.map(riga).join("") + (SHOWN < LIST.length ? '<div class="coda"></div>' : ""));
  document.querySelectorAll("#list img[data-c]:not([src])").forEach(i => ioc.observe(i));
  const s = $(".coda"); if (s) { io = io || new IntersectionObserver(en => en[0].isIntersecting && altri(), {root: null, rootMargin: "800px"}); io.disconnect(); io.observe(s); }
}
function render(fit) {
  const vis = SEZ === "preferiti" ? "preferiti" : STATO, ord = ORD.find(o => o[0] === F.ord) || ORD[0];
  LIST = D.filter(d => inStato(d, vis) && passa(d)).map(d => [ord[2](d, V(d)), d]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  SHOWN = 0; $("#list").innerHTML = ""; $("#list").scrollTop = 0;
  if (LIST.length) altri();
  else $("#list").innerHTML = `<div class="vuoto"><p>${SEZ === "preferiti" ? "Nessun preferito. Tocca la stella su un lotto per tenerlo qui." : filtriAttivi().length || F.q ? "Nessun lotto con questi filtri." : STATO === "davedere" ? "Li hai visti tutti." : "Nessun lotto qui."}</p>${filtriAttivi().length || F.q ? '<button class="btn" data-azz>Togli i filtri</button>' : ""}</div>`;
  testata(); disegnaMappa(fit);
}
function testata() {
  const n = {}; for (const s of STATI) n[s[0]] = 0; let pref = 0;
  for (const d of D) { for (const s of STATI) if (inStato(d, s[0])) n[s[0]]++; if (inStato(d, "preferiti")) pref++; }
  $("#stati").hidden = SEZ !== "lotti";
  $("#stati").innerHTML = STATI.filter(s => n[s[0]] || s[0] === STATO || s[0] === "tutti").map(s => `<button role="tab" data-s="${s[0]}" aria-selected="${s[0] === STATO}">${s[1]} <small>${num(n[s[0]])}</small></button>`).join("");
  const a = filtriAttivi(); $("#filtBtn b").textContent = a.length || "";
  $("#attivi").innerHTML = a.map(([k, t]) => `<button data-t="${esc(k)}" aria-label="Togli il filtro ${esc(t)}">${esc(t)} ✕</button>`).join("") + (a.length > 1 ? '<button class="lk" data-azz>Togli tutti</button>' : "");
  $("#quanti").innerHTML = `${num(LIST.length)} ${LIST.length === 1 ? "lotto" : "lotti"}` + (SEZ === "preferiti" && LIST.some(d => d.lat != null) ? ' · <button class="lk" id="giro">Giro sopralluoghi</button>' : "");
  $("#ord").value = F.ord || "p";
  const c = {preferiti: pref, scad: inScadenza().length, cmp: CMP.length};
  $$("#nav button, #tabbar button").forEach(b => { const x = b.querySelector("b"); if (x) x.textContent = c[b.dataset.v] || ""; b.setAttribute("aria-current", b.dataset.v === "mappa" ? $("#app").dataset.pane === "map" : b.dataset.v === SEZ && $("#app").dataset.pane !== "map"); });
}
const rigaEl = k => document.querySelector(`.riga[data-k="${CSS.escape(k)}"]`);
function aggiorna(k) {   // dopo una scelta: riga, segnaposto, numeri. La riga resta dov'e' finche' non cambi vista
  const el = rigaEl(k); if (el) el.outerHTML = riga(BYK[k]);
  if (markers[k]) markers[k].setStyle(stile(BYK[k]));
  testata();
}

// ---------- mappa ----------
let map = null, layer = null, markers = {}, PAL = [], SFONDO = "#000", INK = "#fff", leg = null;
const colore = d => { const f = fascia(d)[2]; return f === "a" ? PAL[3] : f === "b" ? PAL[2] : f === "c" ? PAL[1] : PAL[0]; };
const stile = d => { const sel = d.k === SEL, e = eff(d); return {radius: sel ? 13 : {a: 9, b: 7.5, c: 6}[fascia(d)[2]] || 4.5, color: sel || e.fav ? INK : SFONDO, weight: sel ? 3 : e.fav ? 2.5 : 1.5, fillColor: colore(d), fillOpacity: e.visto ? .4 : .95}; };
function creaMappa() {
  if (!window.L) { $("#map").innerHTML = '<p class="vuoto">Mappa non disponibile.</p>'; return; }
  map = L.map("map", {preferCanvas: true, renderer: L.canvas({tolerance: 10}), attributionControl: false, zoomSnap: .5, zoomControl: false}).setView([45.4, 9.6], 7);
  L.control.zoom({position: "bottomright"}).addTo(map);
  // keepBuffer basso e niente aggiornamenti durante lo zoom: molta meno memoria sul tablet
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom: 19, keepBuffer: 1, updateWhenZooming: false, updateWhenIdle: true}).addTo(map);
  L.control.attribution({prefix: false}).addAttribution('&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>').addTo(map);
  const C = L.Control.extend({onAdd() { leg = L.DomUtil.create("div", "legenda"); return leg; }}); new C({position: "bottomleft"}).addTo(map);
  layer = L.layerGroup().addTo(map);
  map.on("moveend", () => { if (AREA) render(false); });
}
function disegnaMappa(fit) {
  if (!layer) return;
  const keep = new Set(), pts = [];
  for (const d of [...LIST].sort((a, b) => V(a).p - V(b).p)) {   // i migliori disegnati sopra gli altri
    if (d.lat == null) continue;
    keep.add(d.k); pts.push([d.lat, d.lon]);
    let m = markers[d.k];
    if (m) m.setStyle(stile(d));
    else {
      m = markers[d.k] = L.circleMarker([d.lat, d.lon], stile(d)); m._k = d.k;
      m.bindTooltip(() => { const v = V(d); return `<b>${esc(d.com)}</b><br>${Math.round(v.p)} punti, costa ${keur(v.cf)}, vale ${keur(v.valore)}`; }, {direction: "top", offset: [0, -8]});
      m.on("click", ev => { L.DomEvent.stop(ev); apri(d.k); });
    }
    if (!layer.hasLayer(m)) layer.addLayer(m); else m.bringToFront();
  }
  layer.eachLayer(m => keep.has(m._k) || layer.removeLayer(m));
  if (fit && pts.length) {   // inquadra il 96% dei lotti: pochi punti lontani non rimpiccioliscono tutto
    const q = (i, f) => { const a = pts.map(p => p[i]).sort((x, y) => x - y); return a[Math.floor(f * (a.length - 1))]; }, t = pts.length > 20 ? .02 : 0;
    inquadra = [[q(0, t), q(1, t)], [q(0, 1 - t), q(1, 1 - t)]]; mappaPronta();
  }
}
let inquadra = null;
function mappaPronta() {   // la mappa va misurata solo quando si vede
  if (!map || !$("#map").offsetWidth) return;
  map.invalidateSize({animate: false});
  if (inquadra) { map.fitBounds(inquadra, {padding: [28, 28], maxZoom: 13, animate: false}); inquadra = null; }
}
$("#area").onclick = () => { AREA = !AREA; render(false); $("#area").setAttribute("aria-pressed", AREA); };

// ---------- scheda ----------
const SCHEDE = {};
async function dettagli(d) {   // scheda completa: caricata solo quando serve (det/NN.json)
  if (d._det) return d;
  const b = d.id % NB;
  const x = window.SCHEDE ? window.SCHEDE[b] : await (SCHEDE[b] = SCHEDE[b] || fetch(`det/${b}.json`).then(r => r.json()).catch(() => { delete SCHEDE[b]; return null; }));
  for (const k of ["probl", "pro", "contro", "cont", "mot", "leggi", "foto", "storia", "inc", "concm"]) d[k] = d[k] || [];
  d.imm = d.imm || {};
  if (x) { Object.assign(d, x[d.k] || {}); d._det = true; }
  if (d._det && d.fe && d.fe.n && !d.foto.length && !window.DATI) fetch(`foto/${d.id}.json`).then(r => r.json()).then(j => { d.foto = j.f.map(b => "data:image/webp;base64," + b); d.f0 = d.foto[0]; if (SEL === d.k) scheda(); }).catch(() => {});
  return d;
}
const sez = (t, h, n) => `<section class="sez"><h3>${t}${n ? ` <small>${n}</small>` : ""}</h3>${h}</section>`;
const tr = (k, v, f, c) => `<tr${c ? ` class="${c}"` : ""}><th>${k}${f ? `<small>${f}</small>` : ""}</th><td>${v}</td></tr>`;

// Grafico della decisione: spesa totale contro forbice del valore, con il punto di pareggio
function grafico(d, r) {
  const t = Math.max(r.hi, r.cf, r.pari) * 1.06, w = x => (100 * Math.max(0, x) / t).toFixed(2) + "%", pp = Math.min(r.hi, Math.max(r.lo, r.pari));
  const est = !pmDi(d) && !cpDi(d).length && r.O && r.E ? [["OMI", r.O], ["perito", r.E]].filter(x => x[1] < t) : [];
  return `<div class="graf" role="img" aria-label="Spendi ${eur(r.cf)} in tutto. Il valore sta tra ${eur(r.lo)} e ${eur(r.hi)}, più probabile ${eur(r.valore)}. Vai in pari se rivendi a ${eur(r.pari)}.">
  <div class="rg"><span class="et">Spendi</span><div class="bn"><i class="as" style="width:${w(r.P)}" title="Asta ${eur(r.P)}"></i><i class="al" style="left:${w(r.P)};width:${w(r.cf - r.P)}" title="Imposte, spese e tenuta ${eur(r.cf - r.P)}"></i><b style="left:${w(r.cf)}">${keur(r.cf)}</b></div></div>
  <div class="rg v"><span class="et">Vale</span><div class="bn">${r.pari > r.lo ? `<i class="ko" style="left:${w(r.lo)};width:${w(pp - r.lo)}" title="Qui ci perdi"></i>` : ""}${r.pari < r.hi ? `<i class="ok" style="left:${w(pp)};width:${w(r.hi - pp)}" title="Qui ci guadagni"></i>` : ""}<i class="me" style="left:${w(r.valore)}"></i>
  ${est.map(x => `<i class="pt" style="left:${w(x[1])}" title="Secondo ${x[0]}: ${eur(x[1])}"></i>`).join("")}${!est.length ? "" : est.length > 1 && Math.abs(est[0][1] - est[1][1]) / t < .16 ? `<em style="left:${w((est[0][1] + est[1][1]) / 2)}">OMI, perito</em>` : est.map(x => `<em style="left:${w(x[1])}">${x[0]}</em>`).join("")}<b style="left:${w(r.valore)}">${keur(r.valore)}</b><u style="left:${w(r.pari)}"></u></div></div>
  <p>${est.length ? est.map(x => `Secondo ${x[0] === "OMI" ? "l'OMI" : "il perito"} ${keur(x[1])}. `).join("") : ""}In pari se rivendi a <b>${keur(r.pari)}</b>. Forbice del valore: ${keur(r.lo)} – ${keur(r.hi)}.</p></div>`;
}
function banco(d) {   // la tua offerta: tutto si ricalcola mentre muovi il cursore
  const v = V(d), passo = d.ril && d.ril <= 5000 ? Math.max(100, d.ril) : 500, lo = d.om, hi = Math.ceil(Math.max(d.pb || 0, v.max, d.aggx || 0, d.om * 1.6) * 1.1 / passo) * passo;
  const P = prezzo(d);
  const b = [["Minima", d.om], ["Prezzo probabile", Math.max(d.om, Math.round(v.P / 100) * 100)]].concat(v.max >= d.om ? [["Il tuo massimo", v.max]] : []);
  return `<div class="banco"><div class="off"><label for="cur">Se la prendi a</label><output id="offv">${eur(P)}</output></div>
  <input type="range" id="cur" min="${lo}" max="${hi}" step="${Math.max(1, Math.round((hi - lo) / 300 / 100) * 100)}" value="${P}">
  <div class="salti">${b.map(([t, x]) => `<button data-a="vai" data-v="${x}">${t} <b>${keur(x)}</b></button>`).join("")}</div>
  <div id="esito"></div></div>`;
}
function esito(d, P) {
  const r = conto(d, P), t = (k, v, c) => `<div><dt>${k}</dt><dd${c ? ` class="${c}"` : ""}>${v}</dd></div>`;
  $("#offv").textContent = eur(P);
  const c = $("#cur"); c.style.setProperty("--x", (100 * (P - c.min) / (c.max - c.min || 1)).toFixed(1) + "%");
  $("#esito").innerHTML = `${grafico(d, r)}<dl class="cif">${t("Guadagno netto", eur(r.marg), r.marg >= 0 ? "g" : "r")}${t("Guadagni almeno il 20%", prob(r.p20))}${t("Ci perdi", prob(r.perdi), r.perdi > .25 ? "r" : "")}${t("Vinci fermandoti qui", prob(r.vinciCon(P)))}</dl>`;
}
function giudizio(d, v) {
  if (d.qv) return `<b>Attenzione: si vende solo ${esc(d.qv)}.</b> I conti qui sotto valgono per la casa intera, quindi il punteggio è limitato a 30.`;
  if (bloccato(d)) return `Chi compra non entra in casa: c'è ${esc(d.vinc)} opponibile. Il punteggio è limitato a 30.`;
  if (!v.max || v.max < d.om) return `Al prezzo minimo è già cara: per guadagnare almeno il 20% ${v.max ? `dovresti pagarla ${eur(v.max)}, sotto l'offerta minima` : "non c'è un prezzo che funzioni"}.`;
  return `Conviene offrire <b>fino a ${eur(v.max)}</b>${v.max === v.pma && v.pma > v.pmf ? " se la affitti" : ""}. Fermandoti lì vinci ${Math.round(v.vinci * 100)} volte su 100.`;
}
// Cosa controllare prima: ogni verifica e' ordinata per quanto puo' spostare il punteggio
function verifiche(d) {
  const v = V(d), o = opz(d), p = (vm, x = {}) => Valuta.calcola({...d.vm, ...vm}, PAR, {...o, ...x}).p, out = [];
  const add = (t, h, a, b, peso = 0) => out.push({t, h, a: Math.min(a, b), b: Math.max(a, b), s: peso + Math.abs(a - b)});
  const I = d.imm;
  if (d.vinc) add(`Leggi in perizia: ${esc(d.vinc)}`, `${d.vincd && d.vincd.e ? `<q>${esc(d.vincd.e)}</q> <small>${esc(d.vincd.f)}</small><br>` : ""}${bloccato(d) ? "Controlla se è stato trascritto prima del pignoramento e quanto dura. Se non è opponibile, il lotto torna in gioco." : "Il contratto resta valido dopo l'asta: per rivendere libero aspetti la scadenza (nel conto ci sono 36 mesi in più)."}`, v.p, v.p, 200);
  if (!d.mq) add("Trova la superficie nella perizia", "Senza metri quadri il valore è solo quello del perito. Cerca la superficie commerciale e confronta il prezzo al metro con gli annunci." + (d.flag ? "" : ` ${d.vm.ct ? `<button class="btn" data-a="vf">${vfDi(d) ? "Rimetti il limite" : "Ho verificato, il valore torna"}</button>` : ""}`), v.p, d.flag ? v.p : Valuta.calcola(d.vm, PAR, {...o, verificato: true}).p, 40);
  else {
    if (!pmDi(d) && !cpDi(d).length) {
      const solo = d.vm.E ? p({B: null, PL: null, mq: null}) : v.p, omi = d.vm.B ? p({}, {soloOmi: true}) : v.p;
      add("Controlla a quanto si vende davvero", `<p>Nella scheda «Rivendita» incolli le vendite vere dell'Agenzia delle Entrate o una pagina di annunci e il valore si ricalcola. <button class="btn pr" data-a="tab" data-v="vendita">Apri Rivendita</button></p>`, solo, omi, v.gap > 1.8 || v.gap < .55 ? 10 : 2);
    }
    if (d.vm.dq) add("Conferma la superficie", esc(d.vm.dq[0].toUpperCase() + d.vm.dq.slice(1)) + `. Nel conto: ${Math.round(d.mq)} mq.`, p({mq: d.vm.mq * .8}), p({mq: d.vm.mq * 1.15}));
    if (!sfDi(d)) add(d.nf ? "Guarda le foto e scegli lo stato" : "Scopri in che stato è", statoForm(d), p({}, {voto: PAR.liv["da ristrutturare"]}), p({}, {voto: PAR.liv.buono}), d.nf && !I.stato ? 3 : 0);
  }
  if (d.occ.startsWith("occ") || (I.occupazione_perizia && I.occupazione_perizia.v.startsWith("occ"))) add("Chiedi al custode chi ci abita", "Con quale titolo e quando esce. Nel conto ci sono 6 mesi in più per liberarla.", p({mx: 18}), p({mx: 0}), 2);
  const lib = Valuta.calcola(d.vm, PAR, {...o, verificato: true}).p, vf = d.vm.ct ? `<button class="btn" data-a="vf">${vfDi(d) ? "Rimetti il limite" : "Ho verificato, è a posto"}</button>` : "";
  if (d.per && d.per.q) add("Controlla se si vende la casa intera", `La tabella della perizia (p.${d.per.pag}) conta solo il ${Math.round(d.per.q * 100)}%. Nell'avviso deve esserci scritto «piena proprietà 1/1».${vf}`, v.p, lib, 70);
  else if (d.ill) add("Apri la perizia: il PC non la legge", `È una scansione senza testo, quindi difetti, superficie e abusi non sono stati controllati. ${link(d.url, "Apri sul PVP")}${vf}`, v.p, lib, 60);
  else if (d.vm.ct && !d.flag && d.mq) add("Controlla che cosa stai comprando", `${esc(d.vm.ct[0].toUpperCase() + d.vm.ct.slice(1))}.${d.vm.ct.includes("magazzini") ? " Si rivendono più lentamente e con altri prezzi." : ""}${vf}`, v.p, lib, 50);
  if (d.usu && !(d.per && d.per.q)) add("Controlla che si venda tutta la proprietà", `La casa è divisa tra proprietari e un usufruttuario (${esc(d.usu.f)}). Nell'avviso deve esserci scritto «piena proprietà 1/1».<q>${esc(d.usu.e)}</q>`, v.p, v.p, 45);
  if (d.per && d.per.anno && d.per.anno <= new Date().getFullYear() - 4) add(`La perizia è del ${d.per.anno}`, "Prezzi e stato della casa possono essere cambiati. Chiedi al custode foto recenti.", v.p, v.p, 4);
  if (d.flag) add("Leggi il punto segnalato in perizia", `<p>${esc(d.flag)}</p>${I.abuso ? `<q>${esc(I.abuso.e)}</q>` : ""}${vf}`, v.p, lib, fermo(d) ? 60 : 15);
  else if (I.conf_urbanistica && I.conf_urbanistica.v === "difforme" && !I.costo_regolarizzazione) add("Fatti dire quanto costa la sanatoria", `Difformità urbanistica (${esc(I.conf_urbanistica.f)}). Nel conto: ${eur(d.vm.sa)}.`, p({sa: 12000}), p({sa: 1000}));
  return out.sort((a, b) => b.s - a.s).slice(0, 4);
}
const pmForm = d => { const pm = pmDi(d); return `<form class="pm" data-f="pm"><label>€/mq chiesti per case simili in buono stato<input type="number" inputmode="numeric" min="200" max="20000" step="10" value="${pm || ""}" placeholder="${d.vm.B ? Math.round(d.vm.B / 10) * 10 : "2000"}"></label><button class="btn pr">Ricalcola</button>${pm ? '<button type="button" class="btn" data-a="pmdel">Torna alla stima</button>' : ""}</form>`; };
const slug = x => (x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const link = (u, t) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`;
function prezzoForm(d) {
  const c = slug(d.com), mq = d.mq ? `&superficieMinima=${Math.round(d.mq * .7)}&superficieMassima=${Math.round(d.mq * 1.3)}` : "", pm = pmDi(d);
  return `<p>${pm ? `Usi il tuo prezzo: ${num(pm)} €/mq, meno ${Math.round(PAR.tt * 100)}% di trattativa.` : `${d.vm.B ? `Una casa così in buono stato qui vale circa ${num(d.vm.B)} €/mq (OMI corretta con i prezzi usati dai periti)` : "Quotazione OMI non disponibile"}${d.eperito ? `, il perito questa la stima ${num(d.eperito)} €/mq com'è` : ""}.`}</p>
  <div class="lks">${link(`https://www.immobiliare.it/vendita-case/${c}/?criterio=rilevanza${mq}`, "Immobiliare.it")}${link(`https://www.idealista.it/vendita-case/${c}/`, "Idealista")}${link(`https://www.immobiliare.it/mercato-immobiliare/${slug(d.reg)}/${c}/`, "Prezzi del comune")}${link(`https://www.google.com/search?q=${encodeURIComponent(`case in vendita ${d.com} ${d.ind || ""} ${d.mq ? Math.round(d.mq) + " mq" : ""}`)}`, "Google")}</div>${pmForm(d)}`;
}
const statoForm = d => { const s = sfDi(d); return `${d.imm.stato ? `<p>La perizia dice: <b>${esc(d.imm.stato.v)}</b> <small>${esc(d.imm.stato.f)}</small></p>` : ""}<div class="scelta" role="group" aria-label="Stato dell'immobile">${LIV.map(l => `<button data-a="sf" data-v="${l}" aria-pressed="${s === l}">${l}</button>`).join("")}${s ? '<button data-a="sf" data-v="">automatico</button>' : ""}</div>`; };

function tSintesi(d) {
  const v = V(d), ver = verifiche(d);
  return `${banco(d)}
  ${ver.length ? sez("Controlla prima", `<ol class="ver">${ver.map((x, i) => `<li><details${i ? "" : " open"}><summary><span>${x.t}</span>${x.b - x.a >= 3 ? `<small>${Math.round(x.a)}–${Math.round(x.b)} punti</small>` : ""}</summary><div>${x.h}</div></details></li>`).join("")}</ol>`, "in ordine di quanto può cambiare il punteggio") : ""}
  <div class="pc">${sez("A favore", `<ul>${d.pro.map(x => `<li>${esc(x)}</li>`).join("") || "<li>niente di evidente</li>"}</ul>`)}${sez("Contro", `<ul class="no">${d.contro.map(x => `<li>${esc(x)}</li>`).join("") || "<li>niente di evidente</li>"}</ul>`)}</div>
  ${perche(d)}`;
}
function perche(d) {   // da dove viene il punteggio
  const r = conto(d); if (!r.voci) return "";
  const n = {guadagno: "Probabilità di guadagno", roi: "Resa sull'investimento", vincibile: "Probabilità di vincere", importo: "Importo del guadagno", liquidita: "Facilità di rivendita", rischio: "Assenza di rischi legali"};
  return `<details class="piega"><summary>Da dove viene il punteggio</summary><table class="voci">${Object.keys(n).map(k => `<tr><th>${n[k]}</th><td><span class="lin"><i style="width:${(100 * r.voci[k] / PAR.w[k]).toFixed(0)}%"></i></span></td><td>${Math.round(r.voci[k])} su ${PAR.w[k]}</td></tr>`).join("")}</table>${bloccato(d) || fermo(d) ? `<p>Punteggio massimo per questo lotto: ${d.vm.cap}${fermo(d) ? ", finché non verifichi" : ""}.</p>` : ""}</details>`;
}
const TC = {annuncio: "In vendita", asta: "Venduta all'asta", rogito: "Venduta"};
const tabella = (h, R) => `<table class="tb"><thead><tr>${h.map(x => `<th>${x}</th>`).join("")}</tr></thead><tbody>${R.map(x => `<tr>${x.map(y => `<td>${y}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
// Tutti i pareri sul valore di QUESTA casa, ciascuno da una fonte diversa. usa = entra nel conto
function pareri(d, r) {
  const mq = d.vm.mq, c = mieiPrezzi(d), pm = pmDi(d), o = opz(d), v = o.voto ?? d.vm.vo, out = [], sf = x => x <= 4 ? Valuta.interp(PAR.sf, x) : 1;
  const casa = e => e * sf(v) / sf(PAR.vt) * mq + (d.vm.al || 0);     // da €/mq di una casa in stato tipico al valore di questa
  const base = pm || c ? Valuta.calcola({...d.vm, pm: null}, PAR, {...o, pm: null, vp: null}) : r, cit = (d.cfr || []).filter(x => x.t !== "asta" && x.mq);
  if (pm) out.push({t: "mio", n: "Il prezzo che hai scritto tu", s: `${num(pm)} €/mq chiesti`, v: r.O, usa: 1});
  if (c && c.v) out.push({t: "vere", n: "Vendite vere che hai incollato", s: `${c.v.n} ${c.v.n === 1 ? "atto" : "atti"}, mediana ${num(c.v.grezzo)} €/mq`, v: casa(c.v.e), usa: 1});
  if (c && c.a) out.push({t: "ann", n: "Annunci che hai incollato", s: `${c.a.n}, mediana ${num(c.a.grezzo)} €/mq chiesti`, v: casa(c.a.e), usa: 1});
  if (d.vm.E) out.push({t: "per", n: "Il perito del tribunale", s: d.per ? `tabella della perizia, p.${d.per.pag}` : d.vm.fE === "primo" ? "ricavato dal primo prezzo d'asta" : "stima indicata sul PVP", v: d.vm.E, usa: !pm});
  if (base.O) out.push({t: "omi", n: "Quotazioni OMI corrette", s: "sui prezzi veri della zona", v: base.O, usa: !pm && !c});
  for (const [t, n, k] of [["rogito", "Vendite vere citate in perizia", 1], ["annuncio", "Annunci citati in perizia", 1 - (d.vm.tt ?? PAR.tt)]]) {
    const L = cit.filter(x => x.t === t); if (!L.length || !mq) continue;
    const e = L.map(x => x.mq * k * (t === "rogito" && x.d ? Prezzi.aOggi(+x.d.slice(-4)) : 1)).sort((a, b) => a - b)[L.length >> 1];
    out.push({t: t === "rogito" ? "vere" : "ann", n, s: `${L.length}, già viste dal perito`, v: casa(e)});
  }
  if (d.mut && d.mut.v) out.push({t: "ban", n: "La banca", s: `mutuo di ${keur(d.mut.cap)} nel ${d.mut.a}`, v: d.mut.v});
  return out.filter(x => x.v > 0);
}
// A, B o C: quante fonti diverse danno lo stesso valore, e quanto e' larga la forbice
function affidabile(d, r, P) {
  // il gruppo piu' numeroso di fonti diverse che stanno entro il 25% l'una dall'altra
  const gruppo = Math.max(1, ...P.map(x => new Set(P.filter(y => Math.abs(Math.log(y.v / x.v)) < .25).map(y => y.t)).size)), vere = P.some(x => (x.t === "vere" || x.t === "mio") && x.usa);
  const giu = 1 - r.valore / (1 - r.vinc) / r.fonti, scese = giu > .15;     // quanto hanno tolto le aste andate deserte
  let g = r.sig <= .36 && gruppo >= 3 || vere && r.sig <= .34 ? "A" : gruppo >= 2 && r.sig <= .46 ? "B" : "C";
  if (scese && g === "A") g = "B";
  const w = gruppo >= 2 ? `${gruppo} fonti diverse danno un valore simile` : P.length > 1 ? "le fonti non sono d'accordo tra loro" : "c'è una sola fonte";
  return [g, {A: "Stima solida", B: "Stima discreta", C: "Stima debole"}[g], w + (scese ? `${gruppo >= 2 ? ", ma" : " e"} le aste andate deserte dicono che c'è qualcosa che allontana i compratori: cercalo in perizia e sul posto` : ""), giu];
}
function fonti(d, r, P) {   // un punto per fonte sopra la forbice: si vede subito chi e' d'accordo e chi no
  const t = Math.max(r.hi, ...P.map(x => x.v)) * 1.05, w = x => (100 * Math.min(x, t) / t).toFixed(1) + "%";
  return `<div class="fonti" style="--lo:${w(r.lo)};--wi:${(100 * (r.hi - r.lo) / t).toFixed(1)}%;--me:${w(r.valore)}">${P.map(x => `<div class="fo${x.usa ? "" : " no"}"><span>${x.n}<small>${x.s}${x.usa ? "" : ", solo confronto"}</small></span><b>${keur(x.v)}</b><i><u style="left:${w(x.v)}"></u></i></div>`).join("")}</div>
  <p class="nota">La fascia colorata è la forbice del valore (${keur(r.lo)} – ${keur(r.hi)}), la riga il valore usato. Ogni punto è una fonte.</p>`;
}
const AGE = "https://www.agenziaentrate.gov.it/portale/schede/fabbricatiterreni/omi/consultazione-valori-immobiliari-dichiarati-cittadini";
function incolla(d) {
  const L = cpDi(d), c = mieiPrezzi(d), sl = slug(d.com), mq = `&superficieMinima=${Math.round(d.vm.mq * .7)}&superficieMassima=${Math.round(d.vm.mq * 1.3)}`;
  return sez("Aggiungi prezzi veri", `<p>${c ? `Stai usando ${c.v ? `${c.v.n} vendite vere` : ""}${c.v && c.a ? " e " : ""}${c.a ? `${c.a.n} annunci` : ""}: una casa come questa si vende a circa <b>${num(c.e)} €/mq</b>.` : pmDi(d) && L.length ? "Hai anche scritto un prezzo a mano: finché c'è, vale quello." : "Apri una di queste pagine, seleziona tutto, copia e incolla qui sotto. Bastano 5 case simili nella stessa zona."}</p>
  <div class="lks">${link(AGE, "Vendite vere (Agenzia Entrate)")}${link(`https://www.immobiliare.it/vendita-case/${sl}/?criterio=rilevanza${mq}`, "Immobiliare.it")}${link(`https://www.idealista.it/vendita-case/${sl}/`, "Idealista")}${link(`https://www.immobiliare.it/mercato-immobiliare/${slug(d.reg)}/${sl}/`, "Prezzi del comune")}</div>
  <form class="incolla" data-f="cp"><textarea name="t" rows="4" aria-label="Testo copiato" placeholder="Incolla qui il testo della pagina, oppure scrivi una riga per casa: prezzo e metri quadri&#10;125000 85"></textarea>
  <p class="letti nota" aria-live="polite"></p><div class="lks"><button class="btn pr" name="v" value="v" disabled>Sono vendite vere</button><button class="btn pr" name="v" value="a" disabled>Sono annunci</button></div></form>
  ${L.length ? `<details class="piega"><summary>Le ${L.length} case che hai aggiunto</summary>${tabella(["", "mq", "€/mq", ""], L.map((x, i) => [`${eur(x.p)}<small>${x.t === "v" ? "venduta" : "in vendita"}${x.a ? " nel " + x.a : ""}</small>`, num(x.mq), num(x.p / x.mq), `<button class="lk" data-a="cpx" data-v="${i}" aria-label="Togli questa casa">togli</button>`]))}<button class="btn" data-a="cpdel">Toglile tutte</button></details>` : ""}
  <details class="piega"><summary>Come trovo le vendite vere?</summary><p>L'Agenzia delle Entrate mostra i prezzi scritti negli atti di vendita degli ultimi 5 anni. È gratis e si entra con SPID o carta d'identità elettronica. Cerca «Residenziale», disegna un cerchio di 300-500 metri intorno a ${esc(d.ind || d.com)}, apri gli atti e copia prezzo e superficie. Se i risultati sono meno di 5 allarga il cerchio. Il servizio non copre Trentino-Alto Adige e parte del Friuli-Venezia Giulia.</p></details>
  <details class="piega"><summary>Scrivi solo il prezzo al metro</summary>${pmForm(d)}</details>`);
}
function tVendita(d) {
  const r = conto(d, prezzo(d)), P = pareri(d, r), [g, gt, gw, giu] = affidabile(d, r, P), tt = d.vm.tt ?? PAR.tt, p = d.per, vic = d.vic || [], o = d.omi, mq = d.vm.mq, I = d.imm;
  const cash = d.vm.st || (I.stato && I.stato.v === "pessimo"), diff = [I.conf_urbanistica, I.conf_catastale].some(x => x && x.v === "difforme"), arr = x => Math.round(x / 500) * 500;
  return `<div class="vend"><div><small>Prezzo di vendita atteso</small><b>${eur(arr(r.valore))}</b>${r.eur_mq ? `<small>${num(r.eur_mq)} €/mq${LAV ? ", rinnovata" : " com'è"}</small>` : ""}</div>
    <div><small>Da chiedere nell'annuncio</small><b>${eur(arr(r.valore / (1 - tt)))}</b><small>si tratta in media del ${Math.round(tt * 100)}%</small></div>
    <div><small>Prezzo prudente</small><b>${eur(arr(r.valore * Math.exp(-.674 * r.sig)))}</b><small>3 volte su 4 vendi a di più</small></div></div>
  <p class="grado ${g}"><b>${g}</b><span><b>${gt}.</b> ${gw[0].toUpperCase() + gw.slice(1)}.${g !== "A" && mq && cpDi(d).length < 5 ? " Con 5 vendite vere incollate qui sotto diventa più precisa." : ""}</span></p>
  ${sez("Chi dice quanto vale", fonti(d, r, P) + `<p class="nota">Mettendo insieme le fonti si arriva a ${keur(r.fonti)}.${giu > .01 ? ` Togliamo il ${Math.round(100 * giu)}% perché ${(d.vm.ho || []).length > 1 ? "le aste precedenti sono andate deserte" : "l'asta precedente è andata deserta"}` : " Togliamo"}${giu > .01 ? " e" : ""} il ${Math.max(1, Math.round(100 * r.vinc))}% per prudenza: se vinci tu, gli altri che l'hanno vista la valutavano meno.</p>`)}
  ${mq ? incolla(d) : ""}
  ${sez("Chi te la ricompra", `<p>${d.liq ? `Tempo previsto <b>${d.liq.mesi_min}–${d.liq.mesi_max} mesi</b>, mercato ${esc(d.liq.classe)}. ` : ""}${cash ? "Così com'è la banca difficilmente concede il mutuo: la compra solo chi ha i contanti, cioè pochi." : "In Italia circa 7 acquisti su 10 si fanno con il mutuo, quindi conta che la casa sia finanziabile."}${diff ? " <b>Le difformità segnalate in perizia vanno sanate prima di rivendere</b>, altrimenti il notaio e la banca si fermano." : ""}</p>`)}
  ${d.acq || d.mut ? sez("La storia di questa casa", `<table class="kv">${d.acq ? tr("Pagata dal proprietario", eur(d.acq.p), `nel ${d.acq.a}, dalla perizia`) : ""}${d.mut ? tr("Mutuo concesso dalla banca", eur(d.mut.cap), `nel ${d.mut.a}${d.mut.v ? `. Case con mutui di quegli anni oggi valgono in mediana ${String(d.mut.k).replace(".", ",")} volte il mutuo: qui ${keur(d.mut.v)}` : ". Forse copriva più immobili: non lo usiamo"}`) : ""}</table>`) : ""}
  ${p ? sez("La stima del perito", tabella(["", "mq", "€/mq", "valore"], p.r.map(x => [x.n, x.mq ? num(x.mq) : "", x.e ? num(x.e) : "", eur(x.v)]).concat([["<b>Totale</b>", "", "", `<b>${eur(p.M)}</b>`]], p.rid ? [[`Meno ${(p.det || []).join(" e ")} per lo stato o la posizione`, "", "", eur(-p.rid)]] : [])) + `<p class="nota">Perizia ${p.anno ? `del ${p.anno}, ` : ""}pagina ${p.pag}. È il valore di mercato${p.asta ? `, prima dello sconto d'asta del ${num(p.asta)}%` : ", prima dello sconto d'asta"}.${p.sicura ? "" : " Il totale non è ripetuto altrove: dai un'occhiata alla pagina."}</p>`) : ""}
  ${d.cfr ? sez("Prezzi citati nella perizia", tabella(["", "€/mq", "prezzo"], d.cfr.map(x => [`${TC[x.t]}${x.d ? ` <small>${esc(x.d)}</small>` : ""}${x.i ? `<small>${esc(x.i)}</small>` : ""}${x.ctu ? `<small>${Math.round(100 * x.p / x.ctu)}% della stima</small>` : ""}`, x.mq ? num(x.mq) : "", eur(x.p)])), "case simili trovate dal perito") : ""}
  ${vic.length ? sez("Altri periti qui vicino", tabella(["", "mq", "€/mq"], vic.map(x => { const y = D.find(z => z.id === x.id); return [`${y ? `<button class="lk" data-a="vic" data-v="${esc(y.k)}">${esc(x.com)}</button>` : esc(x.com)}<small>${x.km < 1 ? "meno di 1 km" : `${num(Math.round(x.km))} km`}${x.stato ? ", " + esc(x.stato) : ""}${x.anno ? ", " + x.anno : ""}</small>`, num(x.mq), num(x.p)]; })), "quanto stimano case all'asta della zona") : ""}
  ${mq && o && o.min ? sez("Quotazioni OMI", `<table class="kv">${tr("Stato normale", `${num(o.min)}–${num(o.max)} €/mq`, `${esc(o.tip || "")}, ${o.zona ? "zona " + esc(o.zona) : "media del comune"}, ${esc(o.sem || "")}`)}${o.omin ? tr("Stato ottimo", `${num(o.omin)}–${num(o.omax)} €/mq`) : ""}${tr("Quanto costa a te", num(r.cf / mq) + " €/mq", "tutto compreso")}</table>${d.fb ? `<p class="nota">${esc(d.fb)}</p>` : ""}`) : ""}`;
}
// Offrire adesso o aspettare la prossima asta, che parte da un quarto in meno? Guadagno atteso nei due casi, con le stesse formule.
function attesa(d) {
  const v = V(d), vm = d.vm, g = r => r.max >= r.om0 ? r.vinci * Math.max(0, conto2(r)) : 0;
  const conto2 = r => Valuta.calcola(r.vm0, PAR, {...opz(d), P: Math.max(r.om0, r.prezzoA(r.vinci / 2))}).marg;
  const calc = x => Object.assign(Valuta.calcola(x, PAR, opz(d)), {vm0: x, om0: x.om}), ora = calc(vm);
  const dopo = calc({...vm, om: Math.round(vm.om * .75), ho: [...(vm.ho || []), vm.om].slice(-6)});
  return {solo: ora.solo, ora: g(ora), dopo: ora.solo * g(dopo), om: dopo.om0, vinci: ora.vinci, v};
}
function tConto(d) {
  const r = conto(d, prezzo(d)), vm = d.vm, alt = r.O ? conto(d, prezzo(d), !LAV) : null, o = d.omi;
  return `<p class="nota">Conto con aggiudicazione a <b>${eur(r.P)}</b>${OFFERTA == null ? ", il prezzo più probabile" : ", la tua offerta"}, scenario «${LAV ? "con lavori" : "com'è"}».</p>
  <table class="kv">${tr("Aggiudicazione", eur(r.P), d.conc ? "concorrenza " + esc(d.conc) : "")}${tr("Imposte d'acquisto", eur(r.imp), vm.re ? `9% sul valore catastale (rendita ${eur(vm.re)}) + 100\u00a0€` : "9% sul prezzo + 100\u00a0€, rendita non trovata")}
  ${tr("Spese di procedura", eur(vm.sp))}${tr("Arretrati di condominio", eur(vm.ar), d.imm.arretrati_condominio ? "dalla perizia" : "stima, fino a 2 anni")}${vm.sa ? tr("Sanatoria", eur(vm.sa)) : ""}
  ${LAV ? tr("Lavori e 20% di imprevisti", eur(r.lv)) : ""}${tr(`Tenerla ${Math.round(r.mesi)} mesi`, eur(r.det), `IMU ${eur(vm.im)} l'anno, condominio ${eur(vm.cm)} e utenze ${eur(vm.ut)} al mese`)}${tr("Spendi in tutto", eur(r.cf), "", "tot")}
  ${tr(LAV ? "La rivendi rinnovata" : "La rivendi com'è", eur(r.valore), vm.mq ? `${num(r.eur_mq)} €/mq per ${Math.round(vm.mq)} mq` : d.mq ? "stima del perito" : "stima del perito, superficie non trovata")}${tr("Costi di vendita", eur(-r.cvend), Math.round(PAR.cv * 100) + "% del valore")}${tr("Tasse sulla plusvalenza", eur(-r.tasse), Math.round(PAR.tp * 100) + "%, se rivendi entro 5 anni")}
  ${tr("Guadagno netto", eur(r.marg), `resa ${pct(r.roi)} sul capitale, ${pct(r.roia)} l'anno`, "tot " + (r.marg >= 0 ? "g" : "r"))}</table>
  <p class="prova ${r.duro >= 0 ? "g" : "r"}"><b>Prova di resistenza.</b> Se vendi al ${Math.round(PAR.dv * 100)}% in meno e ${PAR.dm} mesi più tardi ${r.duro >= 0 ? `ti restano ${eur(r.duro)}` : `perdi ${eur(-r.duro)}`}.</p>
  ${alt ? `<p class="nota">${LAV ? "Rivendendola com'è" : `Con i lavori (${keur(r.lavori)})`} il guadagno netto sarebbe ${eur(alt.marg)}, punteggio ${Math.round(alt.p)}. <button class="lk" data-a="lav">Passa a «${LAV ? "com'è" : "con lavori"}»</button></p>` : ""}
  ${r.canone ? sez("Se la affitti", `<table class="kv">${tr("Canone probabile", eur(r.canone / 12) + " al mese")}${tr("Rendimento netto", pct(r.rend), "dopo tasse, IMU, manutenzione e un mese sfitto")}${tr("Offerta massima", r.pma ? eur(r.pma) : "nessuna", `per rendere almeno il ${Math.round(PAR.tr * 100)}%`)}</table>`) : ""}`;
}
const camp = (k, x, f) => `<div class="cp"><dt>${k}</dt><dd>${x}</dd>${f ? `<small>${esc(f)}</small>` : ""}</div>`;
function tImmobile(d) {
  const I = d.imm, si = [["ascensore", "Ascensore"], ["balcone", "Balcone o terrazzo"], ["box", "Box"], ["posto_auto", "Posto auto"], ["cantina", "Cantina o solaio"], ["esterno", "Giardino o cortile"]].filter(x => I[x[0]]);
  const doc = [["occupazione_perizia", "Occupazione"], ["conf_urbanistica", "Conformità urbanistica"], ["conf_catastale", "Conformità catastale"], ["costo_regolarizzazione", "Costo per regolarizzare", eur], ["arretrati_condominio", "Arretrati di condominio", eur], ["categoria", "Categoria catastale"], ["rendita", "Rendita catastale", eur]].filter(x => I[x[0]]);
  const segn = (n, f, e) => `<div class="prob"><b>${esc(n)}</b> <small>${esc(f)}</small><q>${esc(e)}</q></div>`;
  return `${d.foto.length ? `<div class="gal">${d.foto.map((u, i) => `<button data-a="foto" data-v="${i}" aria-label="Foto ${i + 1}"><img loading="lazy" decoding="async" src="${img(u, 480)}" alt="" onerror="this.parentNode.remove()"></button>`).join("")}</div>${d.fe ? `<p class="nota">Sul PVP non ci sono immagini: queste vengono dal PDF «${esc(d.fe.da)}».${d.fe.piu ? " La perizia riguarda più lotti: controlla che siano di questo." : ""}</p>` : ""}` : `<p class="nota">${d.fe && d.fe.n ? window.DATI ? "Le foto sono nell'app online." : "Carico le foto…" : `Nessuna foto sul PVP${d.fe ? " né nei PDF allegati" : ""}. Chiedile al custode dalla scheda «Asta».`}</p>`}
  ${sez("Stato", statoForm(d) + `<p class="nota">Lavori stimati ${eur(conto(d).lavori)} con il 20% di imprevisti${sfDi(d) ? ", con lo stato scelto da te" : d.lavw ? ` (${esc(d.lavw)})` : ""}.${LAV ? "" : " Entrano nel conto solo se scegli «Con lavori»."}</p>`)}
  ${sez("Caratteristiche", `<dl class="grid">${d.mq ? camp("Superficie", d.mq + " mq", (d.mqf || "") + (I.mq_alt ? ". Altre letture: " + I.mq_alt.join(", ") : "")) : ""}${I.piano || d.piano_pvp ? camp("Piano", esc(I.piano ? I.piano.v : d.piano_pvp), I.piano ? I.piano.f : "PVP") : ""}${[["locali", "Locali"], ["bagni", "Bagni"], ["riscaldamento", "Riscaldamento"], ["classe_energetica", "Classe energetica"], ["anno", "Anno"]].filter(x => I[x[0]]).map(x => camp(x[1], esc(I[x[0]].v), I[x[0]].f)).join("")}${si.map(x => camp(x[1], I[x[0]].v ? "sì" : "no", I[x[0]].f)).join("")}</dl>`)}
  ${sez("Perizia e documenti", (d.perizia ? `<dl class="grid">${doc.map(x => camp(x[1], esc((x[2] || String)(I[x[0]].v)), I[x[0]].f)).join("")}</dl>` : `<p class="nota">${d.ill ? "La perizia è una scansione senza testo: il PC non la può leggere, aprila tu dal PVP." : "Perizia non ancora letta: ci pensa la prossima run."}</p>`) + d.probl.map(p => segn(p.n, p.f, p.e)).join("") + (I.abuso ? segn("Possibile abuso non sanabile", I.abuso.f, I.abuso.e) : "") + (d.flag ? `<div class="prob"><b>Da verificare in perizia</b><q>${esc(d.flag)}</q></div>` : "") + (d.leggi.length ? `<p class="nota">Da leggere a mano: ${d.leggi.map(esc).join(", ")}.</p>` : ""))}
  ${d.loc ? sez("Località", `<p>${d.loc.tipi.length ? d.loc.tipi.join(", ") : "Né mare, né lago, né montagna"}. Quota ${d.loc.alt ?? "n.d."} m, costa a ${km(d.loc.mare_km)}, ${esc(d.loc.lago || "lago")} a ${km(d.loc.lago_km)}.</p>`) : ""}
  ${d.liq ? sez("Quanto ci metti a rivenderla", `<p><b>${d.liq.mesi_min}–${d.liq.mesi_max} mesi</b>, mercato ${esc(d.liq.classe)}. ${(d.liq.motivi || []).map(esc).join(", ")}.</p>`) : ""}
  ${sez("Descrizione del PVP", `<p class="desc">${esc(d.desc)}</p>`)}`;
}
function mailto(c, d) {
  const og = `Richiesta informazioni - ${d.trib ? "Tribunale di " + d.trib + " - " : ""}RGE ${d.rge || ""} lotto ${d.lotto || ""} - ${d.com}`;
  const t = `Buongiorno ${c.nome || ""},\n\nsono interessato all'immobile in vendita in ${d.ind || ""}, ${d.com} (${d.prov}), procedura RGE ${d.rge || ""}, lotto ${d.lotto || ""} (annuncio PVP ${d.id}).\n\nPotrebbe gentilmente inviarmi:\n- foto aggiornate dell'immobile e delle parti comuni;\n- eventuali spese condominiali arretrate e straordinarie deliberate;\n- lo stato di occupazione e i tempi previsti per la liberazione;\n- le disponibilità per una visita.\n\nGrazie, cordiali saluti`;
  return `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(og)}&body=${encodeURIComponent(t)}`;
}
function tAsta(d) {
  const st = d.storia.map(([t, p]) => ({t, p})).concat(d.pb ? [{t: d.asta, p: d.pb}] : []), max = Math.max(...st.map(x => x.p), 1);
  const maps = d.mapq ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(d.mapq) : d.lat != null ? `https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lon}` : null;
  return `<table class="kv">${tr("Termine per le offerte", esc(dt(d.term)), quando(d))}${tr("Data dell'asta", esc(dt(d.asta)))}${tr("Prezzo base", eur(d.pb))}${tr("Offerta minima", eur(d.om))}${tr("Cauzione", "di solito " + eur(d.om * .1), "10% del prezzo offerto: controlla l'avviso")}${d.ril ? tr("Rilancio minimo", eur(d.ril)) : ""}${d.mod ? tr("Modalità", esc(String(d.mod).toLowerCase())) : ""}${tr("Procedura", `${esc(nome(d.trib))}, RGE ${esc(d.rge || "")}, ${/lotto/i.test(d.lotto || "") ? esc(d.lotto.toLowerCase()) : "lotto " + esc(d.lotto || "")}`)}</table>
  <div class="lks"><button class="btn" data-a="ics">Metti in calendario</button>${link(d.url, "Annuncio PVP")}${maps ? link(maps, "Google Maps") : ""}${d.lat != null ? link(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${d.lat},${d.lon}`, "Street View") + '<button class="btn" data-a="mappa">Sulla mappa</button>' : ""}</div>
  ${sez("Quanti altri offerenti", `<p>Al prezzo minimo sei l'unico ${Math.round(V(d).solo * 100)} volte su 100: concorrenza ${esc(d.conc || "n.d.")}${d.concm.length ? " (" : ""}${d.concm.map(esc).join("; ")}${d.concm.length ? ")." : "."}</p>`)}
  ${bloccato(d) ? "" : (() => { const a = attesa(d), asp = a.dopo > a.ora * 1.1 && a.dopo > 500, nes = a.ora < 500 && a.dopo < 500; return sez("Offrire ora o aspettare?", `<p>${nes ? "Per ora non conviene in nessuno dei due casi." : asp ? "<b>Meglio aspettare.</b>" : "<b>Meglio offrire ora.</b>"} ${Math.round(100 * a.solo)} volte su 100 nessun altro si presenta e la prossima asta parte da circa ${eur(a.om)}; le altre volte la casa è persa.</p><table class="kv">${tr("Guadagno atteso offrendo ora", eur(a.ora), "guadagno per probabilità di vincere")}${tr("Guadagno atteso aspettando", eur(a.dopo), "conta anche il rischio che la prenda un altro")}</table>`); })()}
  ${d.pb ? sez("Storia del prezzo", `<table class="storia">${st.map((x, i) => `<tr><th>${i + 1 + (d.nasc || 0)}ª asta<small>${esc(dt(x.t))}</small></th><td><span class="lin"><i style="width:${(100 * x.p / max).toFixed(0)}%"></i></span></td><td>${eur(x.p)}</td></tr>`).join("")}</table>${d.nasc ? `<p class="nota">La base è molto sotto la stima del perito: a un quarto in meno per volta, prima ci sono state altre ${d.nasc} aste deserte circa che il PVP non mostra.</p>` : ""}<p class="nota">Se va deserta, la prossima parte di solito dal 25% in meno: base ${eur(d.pb * .75)}, offerta minima ${eur(d.pb * .5625)}.</p>`) : ""}
  ${sez("Contatti", d.cont.length ? d.cont.map(c => `<div class="cont"><b>${esc(nome(c.nome))}</b><small>${esc(c.ruolo)}${c.visite ? ", gestisce le visite" : ""}</small><span class="lks">${c.email ? `<a class="btn" href="${mailto(c, d)}">Chiedi foto e info</a>` : ""}${c.tel ? `<a class="btn" href="tel:${esc(c.tel)}">${esc(c.tel)}</a>` : ""}</span></div>`).join("") : '<p class="nota">Non sono sul PVP: li trovi nell\'avviso di vendita.</p>')}`;
}
function tAppunti(d) {
  const e = eff(d);
  return `${sez("Note", `<textarea id="note" placeholder="Restano su questo dispositivo e nel backup" aria-label="Note">${esc(e.note)}</textarea>${d.note || d.dec ? `<p class="nota">Dall'Excel: ${esc(d.dec || "")} ${esc(d.note || "")}</p>` : ""}`)}
  ${sez("A che punto sei", `<div class="scelta" role="group">${[["", "Lo guardo"], ["sopralluogo", "Sopralluogo"], ["offerta", "Faccio un'offerta"]].map(x => `<button data-a="st" data-v="${x[0]}" aria-pressed="${e.st === x[0]}">${x[1]}</button>`).join("")}</div>`)}
  ${sez("Prima di offrire", `<div class="ck">${CK.map(([t, s], i) => `<label><input type="checkbox" data-ck="${i}"${e.ck.includes(i) ? " checked" : ""}><span>${t}<small>${s}</small></span></label>`).join("")}</div>`, `${e.ck.length} di ${CK.length}`)}`;
}
const TABS = [["sintesi", "Sintesi", tSintesi], ["conto", "Conto", tConto], ["vendita", "Rivendita", tVendita], ["immobile", "Immobile", tImmobile], ["asta", "Asta", tAsta], ["appunti", "Appunti", tAppunti]];
function scheda(su) {
  const d = BYK[SEL], el = $("#scheda"); if (!d) return;
  const v = V(d), e = eff(d), f = fascia(d, v), sc = $("#sc"), y = sc ? sc.scrollTop : 0, i = LIST.indexOf(d);
  el.innerHTML = `<div class="sh"><button class="btn ic" data-a="chiudi" aria-label="Chiudi la scheda">←</button><span>${i >= 0 ? `${i + 1} di ${num(LIST.length)}` : ""}</span>
    <button class="btn ic" data-a="prec" aria-label="Lotto precedente"${i <= 0 ? " disabled" : ""}>↑</button><button class="btn ic" data-a="succ" aria-label="Lotto successivo"${i < 0 || i >= LIST.length - 1 ? " disabled" : ""}>↓</button></div>
  <div class="scroll" id="sc"><div class="testa">${d.f0 ? `<button class="hero" data-a="foto" data-v="0" aria-label="Apri le foto"><img src="${img(d.f0, 900)}" alt="" onerror="this.parentNode.remove()">${d.nf > 1 ? `<span>${d.nf} foto</span>` : ""}</button>` : ""}
    <div class="tt"><div><h2>${esc(d.com)} <small>${esc(d.prov)}</small></h2><p>${esc(d.ind || "Indirizzo non indicato")}${d.mq ? `, ${Math.round(d.mq)} mq` : ""}<br>${nAsta(d)}, <span class="${urg(d)}">${quando(d)}</span>${d.occ !== "n.d." ? ", " + esc(d.occ) : ""}</p></div><div class="voto ${f[2]}"><b>${Math.round(v.p)}</b><small>${f[1]}</small></div></div>
    <p class="giud">${giudizio(d, v)}</p>${potenziale(d, v) ? `<p class="pot">${fermo(d) ? `Il punteggio è fermo a ${d.vm.cap} perché ${esc(fermo(d))}. Se controlli ed è a posto arriva a` : "Se gli annunci confermano i prezzi OMI arriva a"} <b>${Math.round(v.pot)}</b>.</p>` : ""}</div>
    <div class="tabs" role="tablist">${TABS.map(t => `<button role="tab" data-a="tab" data-v="${t[0]}" aria-selected="${t[0] === TAB}">${t[1]}</button>`).join("")}</div>
    <div class="tab" id="tab">${d._det ? TABS.find(t => t[0] === TAB)[2](d) : '<p class="nota">Carico la scheda…</p>'}</div></div>
  <div class="azioni"><button data-a="fav" aria-pressed="${e.fav}" aria-label="Preferito">${e.fav ? "★" : "☆"}<span> Preferito</span></button><button data-a="cmp" aria-pressed="${CMP.includes(d.k)}">Confronta</button>
    ${e.st === "scartato" ? '<button data-a="rimetti">Rimetti</button>' : '<button data-a="scarta">Scarta</button>'}<button class="pr" data-a="visto">${e.visto ? "Segna da vedere" : "Visto, avanti"}</button></div>`;
  if (d._det && TAB === "sintesi") esito(d, prezzo(d));
  $("#sc").scrollTop = su ? 0 : y;
}
async function apri(k, stato = "push") {
  const d = BYK[k]; if (!d) return;
  if (SEZ === "scad" || SEZ === "cmp") sezione("lotti", false);
  const prima = SEL; SEL = k; if (prima !== k) OFFERTA = null;
  document.body.classList.add("aperta"); $("#scheda").hidden = false; sessionStorage.setItem("as-sel", k);
  if (stato === "push") history[STRETTO.matches && !(history.state && history.state.k) ? "pushState" : "replaceState"]({k, su: STRETTO.matches}, "", "#" + d.id);
  for (const x of [prima, k]) if (x && BYK[x]) { const r = rigaEl(x); if (r) r.classList.toggle("sel", x === k); if (markers[x]) markers[x].setStyle(stile(BYK[x])); }
  while (!rigaEl(k) && SHOWN < LIST.length && LIST.indexOf(d) >= 0) altri();
  rigaEl(k)?.scrollIntoView({block: "nearest"});
  if (LARGO.matches && map && d.lat != null) { mappaPronta(); map.setView([d.lat, d.lon], Math.max(map.getZoom(), 11), {animate: false}); markers[k]?.bringToFront(); }
  scheda(true); if (!d._det) { await dettagli(d); if (SEL === k) scheda(true); }
}
function nascondi() {
  const k = SEL; SEL = null; document.body.classList.remove("aperta"); $("#scheda").hidden = true; $("#scheda").innerHTML = ""; sessionStorage.removeItem("as-sel");
  if (k && BYK[k]) { rigaEl(k)?.classList.remove("sel"); if (markers[k]) markers[k].setStyle(stile(BYK[k])); }
  mappaPronta();
}
function chiudi() { if (history.state && history.state.su) history.back(); else { history.replaceState(null, "", location.pathname + location.search); nascondi(); } }
addEventListener("popstate", ev => { if (ev.state && ev.state.k) apri(ev.state.k, "no"); else if (SEL) nascondi(); });
function accanto(n) { const i = LIST.indexOf(BYK[SEL]); const d = LIST[i + n]; if (i >= 0 && d) { apri(d.k); return true; } return false; }

function decidi(k, patch, t) {   // cambia la scelta, passa al lotto dopo e permette di annullare
  const prima = S[k] ? {...S[k]} : undefined; save(k, patch); aggiorna(k);
  toast(t, () => { if (prima) S[k] = prima; else delete S[k]; LS.set("as-stato", S); BYK[k]._vk = null; aggiorna(k); apri(k); });
  if (SEL === k && !accanto(1)) scheda();
}
const AZ = {
  chiudi, prec: () => accanto(-1), succ: () => accanto(1),
  tab: (d, v) => { TAB = v; scheda(); const t = $("#sc .tabs"); if ($("#sc").scrollTop > t.offsetTop) $("#sc").scrollTop = t.offsetTop; },
  fav: d => { save(d.k, {fav: !eff(d).fav}); aggiorna(d.k); if (SEL === d.k) scheda(); },
  cmp: d => { const i = CMP.indexOf(d.k); if (i >= 0) CMP.splice(i, 1); else if (CMP.length >= 4) return toast("Nel confronto stanno al massimo 4 lotti"); else CMP.push(d.k); LS.set("as-cmp", CMP); scheda(); testata(); toast(i >= 0 ? "Tolto dal confronto" : `Nel confronto: ${CMP.length} di 4`); },
  scarta: d => decidi(d.k, {st: "scartato"}, `${d.com} scartato`), rimetti: d => { save(d.k, {st: ""}); aggiorna(d.k); scheda(); },
  visto: d => { if (eff(d).visto) { save(d.k, {visto: false}); aggiorna(d.k); scheda(); } else decidi(d.k, {visto: true}, `${d.com} segnato come visto`); },
  st: (d, v) => { save(d.k, {st: v, ...(v ? {fav: true} : {})}); aggiorna(d.k); scheda(); },
  sf: (d, v) => { save(d.k, {sf: v}); aggiorna(d.k); scheda(); toast(v ? `Stato «${v}»: ora ${Math.round(V(d).p)} punti` : "Tornato allo stato stimato"); },
  vf: d => { save(d.k, {vf: !vfDi(d)}); aggiorna(d.k); scheda(); toast(vfDi(d) ? `Verificato: ora ${Math.round(V(d).p)} punti` : "Limite rimesso"); },
  pmdel: d => { save(d.k, {pm: 0}); aggiorna(d.k); scheda(); toast("Tornato alla stima automatica"); },
  cpx: (d, v) => { const c = [...cpDi(d)]; c.splice(+v, 1); save(d.k, {cp: c}); aggiorna(d.k); scheda(); },
  cpdel: d => { const c = cpDi(d); save(d.k, {cp: []}); aggiorna(d.k); scheda(); toast("Tolte: torni alla stima automatica", () => { save(d.k, {cp: c}); aggiorna(d.k); if (SEL === d.k) scheda(); }); },
  vai: (d, v) => { OFFERTA = +v; $("#cur").value = v; esito(d, +v); },
  foto: (d, v) => foto(d, +v), ics: d => scaricaIcs([d], `asta_${d.com}_${d.id}.ics`), lav: () => scenario(!LAV),
  vic: (d, k) => apri(k), mappa: d => { chiudi(); setTimeout(() => { pannello("map"); mappaPronta(); map.setView([d.lat, d.lon], 14, {animate: false}); markers[d.k]?.openTooltip(); }, 60); }
};
$("#scheda").addEventListener("click", ev => { const b = ev.target.closest("[data-a]"); if (b && BYK[SEL]) AZ[b.dataset.a](BYK[SEL], b.dataset.v); });
$("#scheda").addEventListener("submit", ev => { ev.preventDefault();
  if (ev.target.dataset.f === "cp") {
    const d = BYK[SEL], t = ev.submitter.value, L = Prezzi.leggi(ev.target.t.value).lista, gia = new Set(cpDi(d).map(x => x.p + "|" + x.mq)), n = L.filter(x => !gia.has(x.p + "|" + x.mq)).map(x => ({t, ...x})), prima = V(d);
    if (!n.length) return toast("Le hai già aggiunte");
    save(d.k, {cp: [...cpDi(d), ...n].slice(-80), pm: 0}); aggiorna(d.k); scheda(); const o = V(d);
    return toast(`${n.length} ${t === "v" ? "vendite" : "annunci"}: il valore passa da ${keur(prima.valore)} a ${keur(o.valore)}, ora ${Math.round(o.p)} punti`);
  }
  const v = Math.round(+ev.target.querySelector("input").value), d = BYK[SEL];
  if (!(v >= 200 && v <= 20000)) return toast("Scrivi un prezzo al metro tra 200 e 20.000 €");
  const prima = V(d).p; save(d.k, {pm: v}); aggiorna(d.k); scheda(); toast(`Con ${num(v)} €/mq passa da ${Math.round(prima)} a ${Math.round(V(d).p)} punti`); });
let ntm = null;
$("#scheda").addEventListener("input", ev => { const t = ev.target, k = SEL;
  if (t.id === "cur") { OFFERTA = Math.max(BYK[k].om, Math.round(t.value / 100) * 100); esito(BYK[k], OFFERTA); } else if (t.name === "t" && t.form) {
    const r = Prezzi.leggi(t.value), L = r.lista, e = L.map(x => x.p / x.mq).sort((a, b) => a - b), f = t.form;
    f.querySelector(".letti").textContent = L.length ? `Trovate ${L.length} case, da ${num(e[0])} a ${num(e[e.length - 1])} €/mq.${r.saltati ? ` ${r.saltati} saltate perché senza metri quadri.` : ""} Che prezzi sono?` : t.value.trim() ? "Non trovo un prezzo con i suoi metri quadri." : "";
    f.querySelectorAll("button").forEach(b => b.disabled = !L.length);
  } else if (t.id === "note") { clearTimeout(ntm); ntm = setTimeout(() => save(k, {note: t.value}), 300); } });
$("#scheda").addEventListener("change", ev => { const i = ev.target.dataset.ck; if (i === undefined) return;
  const s = new Set(eff(BYK[SEL]).ck); ev.target.checked ? s.add(+i) : s.delete(+i); save(SEL, {ck: [...s].sort((a, b) => a - b)}); ev.target.closest(".sez").querySelector("h3 small").textContent = `${s.size} di ${CK.length}`; });
$("#list").addEventListener("click", ev => { if (ev.target.closest("[data-azz]")) return azzera(); const r = ev.target.closest(".riga"); if (!r) return; ev.target.closest('[data-a="fav"]') ? AZ.fav(BYK[r.dataset.k]) : apri(r.dataset.k); });
$("#list").addEventListener("keydown", ev => { if (ev.key === "Enter" && ev.target.classList.contains("riga")) apri(ev.target.dataset.k); });
addEventListener("keydown", ev => {   // tastiera del PC: frecce per scorrere i lotti, Esc per chiudere
  if (ev.target.closest("input,textarea,select,dialog") || !SEL) return;
  if (ev.key === "Escape") chiudi(); else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); accanto(ev.key === "ArrowDown" ? 1 : -1); }
});

// ---------- foto a schermo intero ----------
function foto(d, i) {
  const f = d.foto || [], el = $("#foto"); if (!f.length) return;
  const mostra = n => { i = (i + n + f.length) % f.length; el.innerHTML = `<img src="${img(f[i], 1600)}" alt="Foto ${i + 1} di ${f.length}"><button data-n="x" aria-label="Chiudi">✕</button>${f.length > 1 ? '<button data-n="-1" aria-label="Precedente">‹</button><button data-n="1" aria-label="Successiva">›</button>' : ""}<p>${i + 1} di ${f.length}</p>`; };
  el.onclick = ev => { const n = ev.target.dataset.n; if (n === "x" || ev.target === el) el.close(); else if (n) mostra(+n); };
  el.onkeydown = ev => { if (ev.key === "ArrowRight") mostra(1); else if (ev.key === "ArrowLeft") mostra(-1); };
  let x0 = null; el.ontouchstart = ev => x0 = ev.touches[0].clientX; el.ontouchend = ev => { const dx = ev.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) mostra(dx < 0 ? 1 : -1); };
  mostra(0); el.showModal();
}

// ---------- scadenze e calendario ----------
const inScadenza = () => D.filter(d => { const g = giorni(d), e = eff(d); return g != null && g >= 0 && g <= 45 && e.st !== "scartato" && (e.fav || e.st); }).sort((a, b) => giorni(a) - giorni(b));
function pScadenze() {
  const L = inScadenza(), F2 = [[0, 7, "Entro una settimana"], [8, 14, "Entro due settimane"], [15, 30, "Entro un mese"], [31, 45, "Entro 45 giorni"]];
  $("#pagina").innerHTML = `<div class="ph"><h2>Scadenze</h2>${L.length ? '<button class="btn pr" id="ics">Metti tutte in calendario</button>' : ""}</div>
  ${L.length ? F2.map(([a, b, t]) => { const g = L.filter(d => giorni(d) >= a && giorni(d) <= b); return g.length ? sez(t, `<div class="scad">${g.map(d => { const v = V(d), e = eff(d), m = DATA.exec(d.term || d.asta); return `<button data-k="${esc(d.k)}"><span class="gg${urg(d) ? " u" : ""}"><b>${+m[3]}</b>${MESI[m[2] - 1]}</span><span><b>${esc(d.com)}</b><small>${quando(d)}${m[4] && m[4] !== "00" ? `, ore ${m[4]}:${m[5]}` : ""}${e.st ? ", " + esc(e.st) : ""}</small></span><span class="dx">fino a ${keur(v.max || null)}<small>checklist ${e.ck.length} di ${CK.length}</small></span></button>`; }).join("")}</div>`) : ""; }).join("") : '<div class="vuoto"><p>Qui trovi i termini per le offerte dei tuoi preferiti nei prossimi 45 giorni.</p></div>'}`;
  const b = $("#ics"); if (b) b.onclick = () => scaricaIcs(L, "scadenze_aste.ics");
}
const pvp = d => d.url || `https://pvp.giustizia.it/pvp/it/detail_annuncio.page?idAnnuncio=${d.id}`;
function scarica(testo, tipo, nome) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([testo], {type: tipo})); a.download = nome.replace(/[^\w.-]+/g, "_"); document.body.append(a); a.click(); a.remove(); }
function scaricaIcs(lotti, nome) {
  const ev = [], ora = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", x = s => String(s ?? "").replace(/[\\;,]/g, c => "\\" + c).replace(/\n/g, "\\n");
  const quandoIcs = (s, h) => { const m = DATA.exec(s || ""); return m ? `${m[1]}${m[2]}${m[3]}T${m[4] && m[4] + m[5] !== "0000" ? m[4] + m[5] : h}00` : null; };
  for (const d of lotti) for (const [t, tit, id, avviso] of [[quandoIcs(d.term, "1200"), `Termine offerte ${d.com} (min. ${keur(d.om)})`, "t", 1], [quandoIcs(d.asta, "1000"), `Asta ${d.com}`, "a", 0]]) if (t)
    ev.push("BEGIN:VEVENT", `UID:${id}-${d.id}@chefmoha`, `DTSTAMP:${ora}`, `DTSTART:${t}`, "DURATION:PT1H", `SUMMARY:${x(tit)}`, `DESCRIPTION:${x(`${d.ind || ""} ${d.com} (${d.prov})\nOfferta minima ${eur(d.om)}, il tuo massimo ${eur(V(d).max)}\n${pvp(d)}`)}`, `URL:${pvp(d)}`, `LOCATION:${x([d.ind, d.com, d.prov].filter(Boolean).join(", "))}`,
      ...(avviso ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${x(tit)}`, "TRIGGER:-P2D", "END:VALARM"] : []), "END:VEVENT");
  if (!ev.length) return toast("Nessuna data da esportare");
  scarica(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Chef Moha//aste//IT", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n"), "text/calendar", nome); toast("File pronto: aprilo con il calendario");
}

// ---------- confronto ----------
async function pConfronto() {
  const L = CMP.map(k => BYK[k]).filter(Boolean), el = $("#pagina");
  if (!L.length) { el.innerHTML = '<div class="ph"><h2>Confronto</h2></div><div class="vuoto"><p>Tocca «Confronta» nella scheda di due, tre o quattro lotti per vederli qui fianco a fianco.</p></div>'; return; }
  await Promise.all(L.map(dettagli));
  const R = [["Punteggio", (d, v) => v.p, 1, Math.round], ["Offri al massimo", (d, v) => v.max, 1, v => v ? keur(v) : "nessuna"], ["Offerta minima", d => d.om, -1, keur], ["Prezzo probabile", (d, v) => v.P, -1, keur], ["Spendi in tutto", (d, v) => v.cf, -1, keur], ["Vale", (d, v) => v.valore, 1, (x, d, v) => `${keur(x)}<small>${keur(v.lo)} – ${keur(v.hi)}</small>`],
    ["Guadagno netto", (d, v) => v.marg, 1, keur], ["Guadagni almeno il 20%", (d, v) => v.p20, 1, pct], ["Ci perdi", (d, v) => v.perdi, -1, pct], ["Vinci al tuo massimo", (d, v) => v.vinci, 1, pct], ["Rendimento da affitto", (d, v) => v.rend, 1, pct],
    ["Superficie", d => d.mq, 1, v => Math.round(v) + " mq"], ["Costo al metro", (d, v) => d.mq ? v.cf / d.mq : null, -1, v => num(v) + "\u00a0€/mq"], ["Rivendita", d => d.liq && d.liq.mesi_max, -1, (x, d) => `${d.liq.mesi_min}–${x} mesi`], ["Aste andate deserte", d => d.nprec, 0, String], ["Scade tra", d => giorni(d), 0, v => v + " giorni"],
    ["Occupazione", d => d.occ], ["Vincoli", d => d.vinc || "nessuno trovato"], ["A favore", d => d.pro.join(", ")], ["Contro", d => d.contro.join(", ")]];
  el.innerHTML = `<div class="ph"><h2>Confronto</h2><button class="btn" data-svuota>Svuota</button></div><div class="cmpw"><table class="cmp"><thead><tr><th></th>${L.map(d => `<td><button class="lk" data-k="${esc(d.k)}">${esc(d.com)}</button> <small>${esc(d.prov)}</small><button class="btn ic" data-rm="${esc(d.k)}" aria-label="Togli ${esc(d.com)}">✕</button></td>`).join("")}</tr></thead><tbody>${R.map(([n, f, verso, fmt]) => {
    const x = L.map(d => f(d, V(d))), y = x.filter(z => typeof z === "number"), best = verso && y.length > 1 && Math.max(...y) !== Math.min(...y) ? (verso > 0 ? Math.max(...y) : Math.min(...y)) : null;
    return `<tr><th>${n}</th>${x.map((z, i) => `<td class="${z === best && best !== null ? "best" : ""}">${z == null ? "n.d." : fmt ? fmt(z, L[i], V(L[i])) : esc(z)}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div><p class="nota">In grassetto il migliore di ogni riga. Scenario «${LAV ? "con lavori" : "com'è"}».</p>`;
}
$("#pagina").addEventListener("click", ev => { const k = ev.target.closest("[data-k]"), r = ev.target.closest("[data-rm]");
  if (r || ev.target.closest("[data-svuota]")) { CMP = r ? CMP.filter(x => x !== r.dataset.rm) : []; LS.set("as-cmp", CMP); pConfronto(); testata(); } else if (k) apri(k.dataset.k); });

// ---------- giro sopralluoghi: percorso su Google Maps tra i preferiti (dal piu' vicino) ----------
function giro() {
  const pts = LIST.filter(d => d.lat != null).sort((a, b) => (giorni(a) ?? 999) - (giorni(b) ?? 999)).slice(0, 10), dist = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180));
  const vai = da => { const rest = [...pts], o = []; let c = da; while (rest.length) { rest.sort((a, b) => dist(c, a) - dist(c, b)); o.push(c = rest.shift()); }
    const x = d => `${d.lat},${d.lon}`; open(`https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${x(o[o.length - 1])}${o.length > 1 ? "&waypoints=" + encodeURIComponent(o.slice(0, -1).map(x).join("|")) : ""}`, "_blank", "noopener"); };
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => vai({lat: p.coords.latitude, lon: p.coords.longitude}), () => vai(pts[0]), {timeout: 5000, maximumAge: 6e5}); else vai(pts[0]);
}

// ---------- navigazione ----------
function pannello(p) { $("#app").dataset.pane = p; testata(); mappaPronta(); }
function sezione(v, disegna = true) {
  const m = v === "mappa"; if (m) v = SEZ === "preferiti" ? "preferiti" : "lotti";
  const pag = v === "scad" || v === "cmp", cambia = SEZ !== v; SEZ = v;
  if (SEL && disegna) { history.replaceState(null, "", location.pathname + location.search); nascondi(); }
  $("#pagina").hidden = !pag; document.body.classList.toggle("inpagina", pag);
  $("#app").dataset.pane = m ? "map" : "list";
  if (pag) { $("#pagina").scrollTop = 0; v === "scad" ? pScadenze() : pConfronto(); testata(); } else if (cambia) render(true); else testata();
  mappaPronta();
}
$$("#nav button, #tabbar button").forEach(b => b.onclick = () => sezione(b.dataset.v));
$("#stati").onclick = ev => { const b = ev.target.closest("[data-s]"); if (!b) return; STATO = b.dataset.s; LS.set("as-vista", STATO); render(true); $("#stati [aria-selected=true]")?.scrollIntoView({inline: "nearest", block: "nearest"}); };
$("#attivi").onclick = ev => { if (ev.target.closest("[data-azz]")) azzera(); else { const b = ev.target.closest("[data-t]"); if (b) togliFiltro(b.dataset.t); } };
$("#quanti").onclick = ev => ev.target.id === "giro" && giro();
$("#ord").innerHTML = ORD.map(o => `<option value="${o[0]}">${o[1]}</option>`).join("");
$("#ord").onchange = ev => { F.ord = ev.target.value; filtra(false); };
let qtm = null; $("#q").oninput = ev => { clearTimeout(qtm); qtm = setTimeout(() => { F.q = ev.target.value; filtra(); }, 200); };
function scenario(on) {
  LAV = on; LS.set("as-lav", LAV); $$("#lav button").forEach(b => b.setAttribute("aria-pressed", (b.dataset.l === "1") === LAV));
  render(false); if (SEL) scheda(); if (SEZ === "cmp") pConfronto(); if (SEZ === "scad") pScadenze();
}
$("#lav").onclick = ev => { const b = ev.target.closest("button"); if (b) { scenario(b.dataset.l === "1"); toast(LAV ? "Conti con i lavori: la rivendi rinnovata" : "Conti senza lavori: la rivendi com'è"); } };

// ---------- fogli: filtri e menu ----------
$$("dialog.foglio").forEach(d => d.addEventListener("click", ev => { if (ev.target === d || ev.target.closest("[data-x]")) d.close(); }));
function foglioFiltri() {
  const reg = [...new Set(D.map(d => d.reg).filter(Boolean))].sort(), prov = [...new Set(D.filter(d => !F.reg || d.reg === F.reg).map(d => d.prov).filter(Boolean))].sort();
  const sel = (k, t, a) => `<label>${t}<select data-k="${k}"><option value="">Tutte</option>${a.map(x => `<option${F[k] === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
  $("#filtri").innerHTML = `<div class="fh"><h2>Filtri</h2><button class="btn ic" data-x aria-label="Chiudi">✕</button></div>
  <div class="scelta">${QUICK.map(x => `<button data-q="${x[0]}" aria-pressed="${Q.has(x[0])}">${x[1]}</button>`).join("")}<button data-omi aria-pressed="${!!F.omi}">Con superficie nota</button></div>
  <div class="due">${sel("reg", "Regione", reg)}${sel("prov", "Provincia", prov)}<label>Spesa totale fino a<input type="number" inputmode="numeric" data-k="cmax" step="5000" placeholder="€" value="${F.cmax || ""}"></label><label>Punteggio da<input type="number" inputmode="numeric" data-k="pmin" min="0" max="100" placeholder="0" value="${F.pmin || ""}"></label></div>
  ${Object.entries(OPZ).map(([k, o]) => `<fieldset><legend>${o[0]}</legend><div class="scelta">${o[1].map(x => `<button data-o="${k}" data-v="${x[0]}" aria-pressed="${F[k] === x[0]}">${x[1]}</button>`).join("")}</div></fieldset>`).join("")}
  <div class="ff"><button class="btn" data-azz>Togli tutti</button><button class="btn pr" data-x>Mostra ${num(LIST.length)} lotti</button></div>`;
}
$("#filtBtn").onclick = () => { foglioFiltri(); $("#filtri").showModal(); };
$("#filtri").addEventListener("click", ev => { const b = ev.target.closest("button"); if (!b || b.dataset.x !== undefined) return;
  if (b.dataset.q) Q.has(b.dataset.q) ? Q.delete(b.dataset.q) : Q.add(b.dataset.q); else if (b.dataset.o) F[b.dataset.o] = F[b.dataset.o] === b.dataset.v ? "" : b.dataset.v; else if (b.dataset.omi !== undefined) F.omi = !F.omi; else if (b.dataset.azz !== undefined) { azzera(); return foglioFiltri(); }
  const y = $("#filtri").scrollTop; filtra(); foglioFiltri(); $("#filtri").scrollTop = y; });
$("#filtri").addEventListener("change", ev => { const k = ev.target.dataset.k; if (!k) return; F[k] = ev.target.value; if (k === "reg") delete F.prov; filtra(); foglioFiltri(); });
function collaudo() {   // errori misurati dalla run (collaudo.py) su prezzi che il calcolo non aveva visto
  const c = COL, p = x => Math.round(100 * x) + "%"; if (!c.vendite && !c.periti) return "";
  const b = (n, e, o, t) => `<div class="mis"><b>${n}</b><span class="lin"><i style="width:${p(e * 1.6)}"></i></span><em>${p(e)}</em><span class="lin o"><i style="width:${p(o * 1.6)}"></i></span><em>${p(o)}</em><small>${t}</small></div>`;
  return `<fieldset><legend>Quanto è affidabile</legend><p class="nota">Errore medio dei nostri prezzi (arancio) e delle quotazioni OMI da sole (grigio), su case che il calcolo non aveva visto.</p>
  ${c.vendite ? b("Vendite vere", c.vendite.errore_medio, c.vendite.omi_errore, `${c.vendite.vendite} atti di vendita citati in ${c.vendite.lotti} perizie. Le case si sono vendute in mediana al ${p(c.vendite.rapporto)} della nostra stima.`) : ""}
  ${c.periti ? b("Periti dei tribunali", c.periti.errore, c.periti.omi, `${c.periti.n} tabelle di stima.`) : ""}
  ${c.forbice ? `<p class="nota">Forbice del valore: il perito ci cade dentro ${Math.round(100 * c.forbice.dentro)} volte su 100, ne aspettavamo 68.</p>` : ""}${c.aste ? `<p class="nota">All'asta: ${c.aste.n} case citate dai periti sono state aggiudicate in mediana al ${p(c.aste.mediana)} della stima.</p>` : ""}</fieldset>`;
}
function foglioMenu() {
  const v = Object.values(S), n = f => v.filter(f).length, t = document.documentElement.dataset.tema;
  $("#menu").innerHTML = `<div class="fh"><h2>Menu</h2><button class="btn ic" data-x aria-label="Chiudi">✕</button></div>
  <fieldset><legend>Tema</legend><div class="temi">${TEMI.map(([k, nome, c]) => `<button data-tema-k="${k}" aria-pressed="${k === t}"><i>${c.map(x => `<b style="background:${x}"></b>`).join("")}</i>${nome}</button>`).join("")}</div></fieldset>
  <fieldset><legend>Le tue scelte</legend><p class="nota">Su questo dispositivo: ${n(x => x.fav)} preferiti, ${n(x => x.visto)} visti, ${n(x => x.st === "scartato")} scartati, ${n(x => x.note)} con note, ${n(x => x.pm || (x.cp || []).length)} prezzi verificati. Copia il backup nella cartella AsteScout del PC per portarle nella classifica e nell'Excel.</p>
  <div class="lks"><button class="btn" data-exp>Salva backup</button><label class="btn">Ripristina backup<input type="file" id="imp" accept="application/json,.json" hidden></label></div></fieldset>
  <fieldset><legend>Come leggere i numeri</legend><dl class="aiuto"><dt>Punteggio</dt><dd>Da 65 in su è un'occasione, da 50 interessante, da 35 al limite. Pesa soprattutto la probabilità di guadagnare almeno il 20% netto.</dd><dt>Vale</dt><dd>Mette insieme i prezzi OMI di zona e la stima del perito. Il valore vero sta nella forbice circa 2 volte su 3.</dd><dt>Spendi in tutto</dt><dd>Prezzo d'asta probabile, imposte, spese, arretrati, IMU, condominio e utenze fino alla rivendita. Lavori solo se scegli «Con lavori».</dd><dt>Offri al massimo</dt><dd>Oltre quella cifra il guadagno scende sotto il 20%, contando un valore prudente.</dd><dt>Da verificare</dt><dd>Lotti che diventano un'occasione se i controlli vanno bene: gli annunci confermano i prezzi OMI, o il problema segnalato in perizia si risolve. Con un punto dubbio aperto il punteggio non supera 64.</dd></dl><p class="nota">Stime automatiche, non consulenza: prima di offrire leggi perizia e avviso.</p></fieldset>
  ${collaudo()}<p class="nota">Dati del ${esc(AGG)}. <button class="lk" data-ricarica>Cerca dati nuovi</button></p>`;
}
$("#menuBtn").onclick = () => { foglioMenu(); $("#menu").showModal(); };
$("#menu").addEventListener("click", ev => { const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.temaK) { tema(b.dataset.temaK); foglioMenu(); } else if (b.dataset.exp !== undefined) backup(); else if (b.dataset.ricarica !== undefined) location.reload(); });
function backup() {
  const lotti = {}, o = new Date();
  for (const d of D) { const l = S[d.k]; if (l && (l.fav !== undefined || l.st !== undefined || l.note || l.visto || l.sf !== undefined || l.pm !== undefined || (l.cp || []).length || l.vf !== undefined || (l.ck || []).length))
    lotti[d.k] = {id: d.id, comune: d.com, fav: !!l.fav, stato: l.st || "", note: l.note || "", visto: !!l.visto, ...(l.sf !== undefined ? {sf: l.sf} : {}), ...(l.pm !== undefined ? {pm: l.pm} : {}), ...((l.cp || []).length ? {cp: l.cp, pmc: Math.round((BYK[d.k] && mieiPrezzi(BYK[d.k]) || {}).pm || 0) || undefined} : {}), ...(l.vf !== undefined ? {vf: l.vf} : {}), ...((l.ck || []).length ? {ck: l.ck} : {}), ts: l.ts}; }
  scarica(JSON.stringify({versione: 1, esportato: o.toISOString(), lotti}, null, 1), "application/json", `decisioni_tablet_${o.getFullYear()}-${String(o.getMonth() + 1).padStart(2, "0")}-${String(o.getDate()).padStart(2, "0")}.json`);
  toast(`Backup di ${Object.keys(lotti).length} lotti salvato nei Download`);
}
$("#menu").addEventListener("change", async ev => { if (ev.target.id !== "imp") return;
  try {
    const j = JSON.parse(await ev.target.files[0].text()); let n = 0;
    for (const [k, l] of Object.entries(j.lotti || {})) {
      const c = S[k] || {}; if (c.ts && l.ts && c.ts > l.ts) continue;   // vince la modifica piu' recente
      S[k] = {...c, fav: !!l.fav, st: l.stato || undefined, note: l.note || c.note, visto: l.visto || c.visto, ...(l.sf !== undefined ? {sf: l.sf} : {}), ...(l.pm !== undefined ? {pm: l.pm} : {}), ...(l.cp ? {cp: l.cp} : {}), ...(l.vf !== undefined ? {vf: l.vf} : {}), ...(l.ck ? {ck: l.ck} : {}), ts: l.ts || c.ts}; n++;
    }
    LS.set("as-stato", S); D.forEach(d => d._vk = null); render(); foglioMenu(); toast(`${n} lotti ripristinati`);
  } catch (e) { toast("Questo file non è un backup valido"); } });

// ---------- tema ----------
function tema(t) {
  document.documentElement.dataset.tema = t; LS.set("as-tema2", t);
  const cs = getComputedStyle(document.documentElement), g = v => cs.getPropertyValue(v).trim();
  PAL = [g("--s1"), g("--s2"), g("--s3"), g("--s4")]; SFONDO = g("--bg"); INK = g("--ink");
  if (leg) leg.innerHTML = [["Occasione", 3], ["Interessante", 2], ["Al limite", 1], ["Debole", 0]].map(x => `<span><i style="background:${PAL[x[1]]}"></i>${x[0]}</span>`).join("");
  $('meta[name="theme-color"]').content = SFONDO;
  for (const k in markers) if (BYK[k]) markers[k].setStyle(stile(BYK[k]));
}

// ---------- avvio ----------
async function avvia() {
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}   // chiede ad Android di non cancellare le scelte
  creaMappa(); tema(LS.get("as-tema2", "ardesia"));
  let j = window.DATI;
  if (!j) try { j = await (await fetch("dati.json", {cache: "no-store"})).json(); } catch (e) { $("#agg").textContent = ""; $("#list").innerHTML = '<div class="vuoto"><p>Non riesco a caricare i dati. Apri l\'app una volta con internet: poi funziona anche senza.</p></div>'; return; }
  if ((j.mod || 1) < 6) { $("#list").innerHTML = '<div class="vuoto"><p>I dati sono della versione precedente: si aggiornano con la prossima run del PC.</p></div>'; return; }
  D = j.lotti; COL = j.col || {}; AGG = j.agg; NB = j.nb || 40; PAR = j.par;
  for (const d of D) { BYK[d.k] = d; d.com = d.com || "Comune da verificare"; d.prov = d.prov || ""; d.occ = d.occ || "n.d."; }
  CMP = CMP.filter(k => BYK[k]);
  const m = /(\d+)\/(\d+)\/(\d+) (\d+):(\d+)/.exec(AGG), eta = m ? Math.floor((Date.now() - new Date(m[3], m[2] - 1, m[1], m[4], m[5])) / 864e5) : 0;
  $("#agg").textContent = m ? `Dati del ${+m[1]} ${MESI[m[2] - 1]}` : ""; $("#agg").title = AGG;
  const av = [!navigator.onLine && "Sei senza internet: vedi gli ultimi dati salvati.", eta >= 5 && `Dati di ${eta} giorni fa: la run sul PC non è partita.`].filter(Boolean).join(" ");
  $("#avviso").textContent = av; $("#avviso").hidden = !av;
  const cur = LS.get("as-keys-cur", null);
  if (!cur || cur.agg !== AGG) { if (cur) LS.set("as-keys-prev", cur.keys); LS.set("as-keys-cur", {agg: AGG, keys: D.map(d => d.k)}); }
  const prev = LS.get("as-keys-prev", null), pv = new Set(prev || []); NEW = new Set(prev ? D.filter(d => !pv.has(d.k)).map(d => d.k) : []);
  if (F.sl) { Q.add("sl"); delete F.sl; }
  if (F.ord === "sconto") F.ord = "p";
  if (STATO === "preferiti") { SEZ = "preferiti"; STATO = "davedere"; } if (!STATI.some(s => s[0] === STATO)) STATO = "davedere";
  $("#q").value = F.q || ""; $$("#lav button").forEach(b => b.setAttribute("aria-pressed", (b.dataset.l === "1") === LAV));
  render(true);
  // riparti dal lotto aperto (Android puo' aver chiuso la pagina) o da quello nel link
  const id = +location.hash.slice(1), h = id && D.find(d => d.id === id), k = h ? h.k : sessionStorage.getItem("as-sel");
  if (k && BYK[k]) { history.replaceState(null, "", location.pathname + location.search); apri(k); }
  if (!window.DATI && LS.get("as-det-agg", "") !== AGG + "|6") setTimeout(async () => {   // scarica le schede in sottofondo: cosi' ci sono anche offline
    for (let b = 0; b < NB && navigator.onLine; b++) { try { await fetch(`det/${b}.json`); } catch (e) { return; } await new Promise(r => setTimeout(r, 400)); if (b === NB - 1) LS.set("as-det-agg", AGG + "|6"); } }, 6000);
}
addEventListener("resize", () => { clearTimeout(qtm); qtm = setTimeout(mappaPronta, 150); });
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {   // versione nuova dell'app: ricarica una volta da sola
  const primo = !navigator.serviceWorker.controller; let fatto = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!primo && !fatto) { fatto = true; location.reload(); } });
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
avvia();
window.AS = {get LIST() { return LIST; }, get D() { return D; }, BYK, V, conto, apri, chiudi, sezione, verifiche, get PAR() { return PAR; }};   // per i test automatici
}
