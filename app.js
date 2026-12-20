// Chef Moha: dati da dati.json (aggiornato dalla run del PC); decisioni e note salvate SOLO su questo dispositivo.
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => (v < 0 ? "−" : "") + String(Math.round(Math.abs(v))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const eur = v => v == null ? "n.d." : num(v) + " €";
const keur = v => v == null ? "n.d." : Math.abs(v) >= 1000 ? (v < 0 ? "−" : "") + (Math.abs(v) / 1000).toFixed(Math.abs(v) >= 100000 ? 0 : Math.abs(v) >= 10000 ? 0 : 1).replace(".", ",") + "k€" : num(v) + " €";
const dt = s => { const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(s || ""); return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] && m[4] !== "00:00" ? " " + m[4] : ""}` : (s || "n.d."); };
const pct = v => v == null ? "n.d." : Math.round(v * 100) + "%";
const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("Spazio locale non disponibile: le modifiche non verranno salvate"); } }
};
let S = LS.get("as-stato", {});        // {lotto_key: {fav, st, note, visto, sf, ck, ts}}
let D = [], BYK = {}, AGG = "", NEW = new Set(), VIEW = "davedere", LIST = [], SHOWN = 0, map = null, layer = null, markers = {}, fitNext = true;
let Q = new Set(LS.get("as-quick", [])), CMP = LS.get("as-cmp", []), MOD2 = false;   // MOD2: dati con margine al netto delle tasse
const PAGE = 30;
const LIV = ["pessimo", "da ristrutturare", "da sistemare", "discreto", "buono", "ottimo"];
// ---------- valutazione: gemella di valuation.valuta() (stessi parametri "par" e "vm" scritti dalla run) ----------
let PAR = null, LAV = LS.get("as-lav", false);   // LAV: scenario con lavori (interruttore globale)
function interp(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return pts[pts.length - 1][1];
}
function valuta(vm, o = {}) {
  const par = PAR, mq = vm.mq, P = o.P ?? vm.P, lav = !!o.lav, pm = o.pm !== undefined && o.pm !== null ? o.pm : vm.pm;
  let B = vm.B, PL = vm.PL;
  if (pm) { const rap = Math.min(B && PL ? PL / B : par.po, par.pr ?? 1.12); B = pm * (1 - par.tt); PL = B * rap; }
  const auto = o.voto == null, v = auto ? vm.vo : o.voto;
  let eurLav = interp(par.lav, v); if (vm.st && auto) eurLav = Math.max(eurLav, par.str);
  const eurVa = Math.min(v <= 4 ? B * interp(par.sf, v) : B + (PL - B) * Math.min(1, v - 4), Math.max(PL - eurLav * (1 + par.imp), B * (par.fmin ?? 0.35)));
  const va = mq * eurVa, vp = mq * PL;
  const lavori = mq * eurLav * (1 + par.imp), lv = lav ? lavori : 0, valore = lav ? vp : va;
  const mesi = (lav ? vm.m1 : vm.m0) + vm.mx, mens = vm.cm + vm.ut + vm.im / 12, re = vm.re;
  const imp = p => Math.max(0.09 * (re ? re * 1.05 * 120 : p), 1000) + 100;
  const spese = vm.sp + vm.ar + vm.sa, vendita = valore * (1 - par.cv);
  const can = vm.ca * (lav ? 1 : Math.min(1, interp(par.sf, v)));
  const netto = can * (1 - par.sfa / 12) * (1 - par.ced) - vm.im - vm.cm * 12 * par.cq - can * par.man;
  const conto = p => { const i = imp(p), det = mens * mesi, cf = p + i + spese + lv + det;
    const tasse = par.tp * Math.max(0, vendita - (p + i + vm.sp + vm.sa + lv)), marg = vendita - cf - tasse, ca = p + i + spese + lv + mens * (vm.ma + vm.mx);
    return {imp: i, det, cf, tasse, marg, ca, roi: cf ? marg / cf : null, rend: ca ? netto / ca : null}; };
  const x = conto(P);
  const out = {va, vp, valore, lavori, lv, mesi, mens, spese, cvend: valore * par.cv, netto, canone: can, eur_mq: valore / mq, B, PL, ...x, sconto: valore ? 1 - x.cf / valore : null};
  const bis = ok => { if (!ok(conto(0))) return 0; let lo = 0, hi = Math.max(valore, 1000) * 2;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (ok(conto(m))) lo = m; else hi = m; } return Math.floor(lo / 100) * 100; };
  out.pmf = bis(y => y.roi >= par.tm); out.pma = netto > 0 ? bis(y => y.rend >= par.tr) : 0;
  const st = [[lav ? "flip con lavori" : "flip com'è", out.roi >= par.tm], ["affitto", out.rend >= par.tr]].filter(z => z[1]).map(z => z[0]);
  out.strat = st.length ? st.join(" + ") : "nessuna sopra i target";
  if (vm.sb != null) { const w = par.w, cl = z => Math.max(0, Math.min(1, z));
    const pts = w.s * cl((out.sconto || 0) / 0.6) + w.t * cl((par.tmax - x.cf) / (par.tmax - 15000)) + w.r * cl(Math.max(x.roi / 0.4, x.rend / 0.12));
    let p = Math.round(1000 * (vm.sb + pts) / par.tw) / 10; if (vm.cap != null) p = Math.min(p, vm.cap); out.p = p; }
  return out;
}
const pmDi = d => { const s = S[d.k] || {}; return s.pm !== undefined ? s.pm : (d.vm && d.vm.pm) || null; };
const votoDi = d => { const sf = (S[d.k] || {}).sf ?? d.sfu ?? ""; return sf && PAR && PAR.liv[sf] != null ? PAR.liv[sf] : null; };
// numeri del lotto con le tue scelte: lavori si/no, stato visto dalle foto, prezzo verificato sugli annunci
function V(d, lav = LAV) {
  if (!d.vm || !PAR) return d;
  const sf = (S[d.k] || {}).sf ?? d.sfu ?? "", pm = pmDi(d), sig = `${lav ? 1 : 0}|${sf}|${pm || ""}`;
  if (d._vk === sig && lav === LAV) return d._v;
  const r = valuta(d.vm, {lav, voto: votoDi(d), pm: pm || 0});
  const v = {...d, p: r.p, costo: r.cf, sconto: r.sconto, marg: r.marg, roi: r.roi, rend: r.rend, pmf: r.pmf, pma: r.pma, tplus: r.tasse,
    strat: d.vm.cap != null ? "bloccata: " + (d.vinc || "vincolo") : r.strat, vatt: r.va, vpost: r.vp, valore: r.valore, clav: r.lavori,
    R: r, sfOn: !!sf, lav: sf || d.lav, pmOn: !!pm, lavOn: lav};
  if (lav !== LAV) return v;
  d._v = v; d._vk = sig; return v;
}
const TEMI = [["ardesia", "Ardesia (nero, grafite, arancio)", ["#0a0a0b", "#ff7a1a", "#e8c9a0"]], ["rosso", "Nero e rosso", ["#0E0E10", "#D00000", "#F3F3F4"]], ["carta", "Carta e inchiostro", ["#f5f1e8", "#1f3a5f", "#1d2430"]],
  ["notte", "Notte e ambra", ["#0b1220", "#f0a500", "#eef2fa"]], ["salvia", "Salvia e terracotta", ["#eef1ea", "#c0603a", "#4f6b4a"]],
  ["grafite", "Grafite e oro", ["#17181b", "#c9a45c", "#f1efe9"]], ["laguna", "Laguna", ["#f2f7f8", "#0f6e7a", "#14262b"]]];
// filtri rapidi (un tocco)
const QUICK = [["sl", "Shortlist", d => d.sl], ["rib", "Già ribassate", d => (d.nprec || 0) >= 1], ["lib", "Libere", d => d.occ === "libero"],
  ["foto", "Con foto", d => (d.nf || 0) > 0], ["nov", "Senza vincoli", d => !d.vinc], ["urg", "Termine ≤ 14 gg", d => d.gg != null && d.gg >= 0 && d.gg <= 14], ["pv", "Prezzo verificato", d => !!pmDi(d)]];
// checklist prima di offrire (salvata per lotto su questo dispositivo)
const CK = [["Perizia letta", "vincoli, conformità, occupazione, spese: le pagine segnalate qui sotto"],
  ["Foto viste o sopralluogo fatto", "stato reale, parti comuni, vicinato"],
  ["Spese condominiali chieste all'amministratore", "arretrate (anno in corso + precedente) e straordinarie già deliberate"],
  ["Occupazione verificata con il custode", "chi c'è, con quale titolo, tempi di liberazione"],
  ["Difformità e costi di sanatoria chiariti", "con un tecnico se la perizia parla di difformità"],
  ["Prezzo massimo deciso", "dal calcolatore: non superarlo durante la gara"],
  ["Cauzione pronta", "di solito il 10% del prezzo offerto, con le modalità dell'avviso"],
  ["Firma digitale e PEC pronte, avviso riletto", "termine offerte, modalità di gara, saldo prezzo"],
  ["Mutuo (se serve)", "delibera della banca prima dell'asta: il saldo va pagato entro il termine dell'avviso"]];
let DET = {}, NB = 40;
async function det(d) {   // scheda completa: caricata solo quando serve (det/NN.json)
  const b = d.id % NB;
  if (!DET[b]) DET[b] = fetch(`det/${b}.json`).then(r => r.json()).catch(() => { delete DET[b]; return {}; });
  const x = (await DET[b])[d.k];
  if (x && !d._det) { Object.assign(d, x); d._det = true; d._vk = null; }
  return d;
}

function toast(t, undo) {
  document.querySelectorAll(".toast").forEach(e => e.remove());
  const e = document.createElement("div"); e.className = "toast"; e.innerHTML = "<span></span>"; e.firstChild.textContent = t;
  if (undo) { const b = document.createElement("button"); b.textContent = "Annulla"; b.onclick = () => { undo(); e.remove(); }; e.append(b); }
  document.body.append(e); setTimeout(() => e.remove(), undo ? 5000 : 2600);
}
function save(k, patch) { S[k] = {...(S[k] || {}), ...patch, ts: new Date().toISOString()}; LS.set("as-stato", S); }
function eff(d) {   // il tablet vince; altrimenti quello che c'e' nell'Excel
  const l = S[d.k] || {}, dec = d.dec || "";
  return {fav: l.fav ?? ["seguo", "sopralluogo", "offerta"].includes(dec),
          st: l.st ?? (["scartato", "sopralluogo", "offerta"].includes(dec) ? dec : ""), note: l.note ?? "", visto: !!l.visto, ck: l.ck || []};
}
const inView = (d, v) => { const e = eff(d);
  if (v === "scartati") return e.st === "scartato";
  if (e.st === "scartato") return v === "tutti";
  if (v === "preferiti") return e.fav;
  if (v === "visti") return e.visto;
  if (v === "nuovi") return NEW.has(d.k) && !e.visto;
  if (v === "davedere") return !e.visto;
  return true; };
function counts() {
  let dv = 0, vi = 0, fa = 0, sc = 0, nu = 0;
  for (const d of D) { const e = eff(d); if (e.st === "scartato") { sc++; continue; } if (e.visto) vi++; else dv++; if (e.fav) fa++; if (NEW.has(d.k) && !e.visto) nu++; }
  $("#counts").innerHTML = `<span><b>${dv}</b>da vedere</span><span><b>${fa}</b>preferiti</span><span><b>${nu}</b>nuovi</span><span><b>${vi}</b>visti</span>`;
  const n = {davedere: dv, nuovi: nu, preferiti: fa, visti: vi, scartati: sc, cmp: CMP.length};
  document.querySelectorAll("#views button").forEach(b => { if (!b._t) b._t = b.textContent; b.innerHTML = esc(b._t) + (n[b.dataset.v] ? `<b>${n[b.dataset.v]}</b>` : ""); });
}

// ---------- mappa ----------
let PAL = ["#5c5c64", "#7c4a50", "#b0303b", "#D00000"], LINEA = "#0E0E10", INK = "#F3F3F4";
function leggiTema() { const cs = getComputedStyle(document.documentElement), g = v => cs.getPropertyValue(v).trim();
  PAL = [g("--s1"), g("--s2"), g("--s3"), g("--s4")]; LINEA = g("--bg"); INK = g("--ink"); legenda(); }
const colore = p => p >= 70 ? PAL[3] : p >= 55 ? PAL[2] : p >= 40 ? PAL[1] : PAL[0];
let legEl = null;
function legenda() { if (legEl) legEl.innerHTML = `<i style="background:${PAL[3]}"></i>70+<i style="background:${PAL[2]}"></i>55-69<i style="background:${PAL[1]}"></i>40-54<i style="background:${PAL[0]}"></i>&lt;40`; }
function initMap() {
  if (!window.L) { $("#map").innerHTML = '<p class="empty">Mappa non disponibile.</p>'; return; }
  map = L.map("map", {preferCanvas: true, renderer: L.canvas({tolerance: 10}), attributionControl: false, zoomSnap: .5}).setView([45.4, 9.6], 7);
  // Mappa OpenStreetMap (gratuita, senza chiave); il colore lo da' il tema (un solo filtro su tutto il livello, non tessera per tessera).
  // keepBuffer basso e niente aggiornamenti durante lo zoom: molta meno memoria sul tablet.
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom: 19, keepBuffer: 1, updateWhenZooming: false, updateWhenIdle: true}).addTo(map);
  L.control.attribution({prefix: false}).addAttribution('&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>').addTo(map);
  const Leg = L.Control.extend({onAdd() { legEl = L.DomUtil.create("div", "legend"); legenda(); return legEl; }});
  new Leg({position: "bottomleft"}).addTo(map);
  layer = L.layerGroup().addTo(map);
}
function stile(d) {
  const e = eff(d), c = e.st === "scartato" ? PAL[0] : colore(V(d).p || 0), sel = d.k === SEL;
  return {radius: sel ? 14 : e.fav ? 12 : d.sl ? 10 : 8, color: sel || e.fav ? INK : d.vinc ? "#f2705c" : LINEA, weight: sel ? 4 : e.fav ? 3 : d.vinc ? 2.5 : 1.5, fillColor: c, fillOpacity: e.visto ? .45 : .92};
}
function marker(d) {
  let m = markers[d.k];
  if (!m) {
    m = L.circleMarker([d.lat, d.lon], stile(d));
    m.bindTooltip(() => { const v = V(d); return `<b>${esc(d.com)}</b><br>${v.p ?? ""} punti · costo ${keur(v.costo)} · sconto ${pct(v.sconto)}${d.vinc ? `<br><span style="color:var(--bad)">${esc(d.vinc)}</span>` : ""}`; }, {direction: "top", offset: [0, -8]});
    m.on("click", ev => { L.DomEvent.stop(ev); apri(d.k, true); });
    m._k = d.k;
    markers[d.k] = m;
  } else m.setStyle(stile(d));
  return m;
}
function drawMap() {
  if (!layer) return;
  const keep = new Set(), pts = [];
  for (const d of LIST) { if (d.lat == null) continue; keep.add(d.k); const m = marker(d); if (!layer.hasLayer(m)) layer.addLayer(m); pts.push([d.lat, d.lon]); }
  layer.eachLayer(m => { if (!keep.has(m._k)) layer.removeLayer(m); });
  if (fitNext && pts.length) {
    const q = (v, f) => { v = v.slice().sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(f * (v.length - 1)))]; };
    const la = pts.map(p => p[0]), lo = pts.map(p => p[1]), t = pts.length > 20 ? .02 : 0;
    map.fitBounds([[q(la, t), q(lo, t)], [q(la, 1 - t), q(lo, 1 - t)]], {padding: [24, 24], maxZoom: 13});
  }
  fitNext = false;
}

// ---------- lista ----------
const val = id => $("#" + id).value;
function filtrati() {
  const q = val("q").trim().toLowerCase(), r = val("reg"), pv = val("prov"), cm = +val("cmax") || 0, pm = +val("pmin") || 0,
    co = val("conc"), lq = +val("liqf") || 0, om = $("#omi").checked, maxM = [0, 6, 9, 12][lq], lc = val("locf"), rd = val("roundf");
  const qf = QUICK.filter(x => Q.has(x[0])).map(x => x[2]);
  return D.filter(d => { const v = V(d); return inView(d, VIEW) && (!r || d.reg === r) && (!pv || d.prov === pv) && (!cm || (v.costo != null && v.costo <= cm))
    && (v.p || 0) >= pm && (!co || d.conc === co) && (!om || d.val === "OMI") && qf.every(f => f(d))
    && (!rd || (rd === "r" ? (d.nprec || 0) >= 1 : rd === "4" ? (d.nprec || 0) >= 3 : (d.nprec || 0) + 1 === +rd))
    && (!lc || (d.loc && (lc === "vac" ? d.loc.tipi.length : d.loc.tipi.includes(lc))))
    && (!maxM || (d.liq && d.liq.mesi_max <= maxM))
    && (!q || (d._t || (d._t = [d.com, d.ind, d.id, d.note, d.prov, d.reg, d.vinc].join(" ").toLowerCase())).includes(q) || (eff(d).note || "").toLowerCase().includes(q)); });
}
function ordina(a) {
  const f = {p: d => -(d.p || 0), sconto: d => -(d.sconto ?? -9), costo: d => d.costo ?? 1e12, gg: d => d.gg ?? 1e9,
    marg: d => -(d.marg ?? -1e12), rend: d => -(d.rend ?? -9), liq: d => d.liq ? d.liq.mesi_max : 99}[val("ord")];
  const k = d => f(V(d));
  return a.sort((x, y) => k(x) - k(y));
}
const LOCN = {mare: "mare", lago: "lago", montagna: "montagna"};
const img = (u, w) => `https://wsrv.nl/?url=${encodeURIComponent(u)}&w=${w}&output=jpg&q=78`;
const mono = s => (s || "?").split(/[\s'-]+/).filter(w => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "?";
function due(d) {
  if (d.gg == null) return "";
  const t = d.gg < 0 ? "termine passato" : d.gg === 0 ? "termine oggi" : d.gg === 1 ? "termine domani" : `termine fra ${d.gg} gg`;
  return `<span class="due${d.gg <= 7 ? " u" : d.gg <= 14 ? " w" : ""}">${t}</span>`;
}
// barra del prezzo: tutto quello che paghi (asta, imposte, spese, IMU e condominio, lavori se li scegli, vendita e tasse)
// contro il valore di mercato; quello che avanza e' il margine netto
function vbar(d) {
  const r = d.R;
  if (r && r.valore) {
    const segs = [["a", "asta", d.vm.P], ["i", "imposte", r.imp], ["s", "spese e arretrati", r.spese], ["h", "IMU, condominio, utenze", r.det],
      ["l", "lavori", r.lv], ["t", "vendita e tasse", r.cvend + r.tasse]].filter(x => x[2] > 0);
    const uscite = segs.reduce((t, x) => t + x[2], 0), tot = Math.max(r.valore, uscite), w = v => (100 * v / tot).toFixed(2) + "%";
    const g = r.marg;
    const tip = segs.map(x => `${x[1]} ${eur(x[2])}`).join(" · ") + ` · valore ${eur(r.valore)} · margine netto ${eur(g)}`;
    return `<div class="vbar" title="${esc(tip)}">
    <div class="tr">${segs.map(x => `<i class="${x[0]}" style="width:${w(x[2])}"></i>`).join("")}${g > 0 ? `<i class="g" style="width:${w(g)}"></i>` : ""}</div>
    <div class="vl"><span>costo <b>${keur(r.cf)}</b> tutto compreso${LAV ? " · lavori inclusi" : ""}</span><span>${LAV ? "rinnovato" : d.pmOn ? "valore (tuo prezzo)" : "valore com'è"} <b>${keur(r.valore)}</b> <span class="${g >= 0 ? "gd" : "bd"}">${g >= 0 ? "+" : ""}${keur(g)} netti</span></span></div>
    <div class="vk">${segs.map(x => `<span><i class="${x[0]}"></i>${x[1]} ${keur(x[2])}</span>`).join("")}</div></div>`;
  }
  if (d.stima && d.agg) {
    const tot = Math.max(d.stima, d.agg), w = v => (100 * v / tot).toFixed(2) + "%";
    return `<div class="vbar"><div class="tr"><i class="a" style="width:${w(d.agg)}"></i>${d.stima > d.agg ? `<i class="g" style="width:${w(d.stima - d.agg)}"></i>` : ""}</div>
    <div class="vl"><span>asta attesa <b>${keur(d.agg)}</b></span><span>stima del perito <b>${keur(d.stima)}</b> · superficie non trovata</span></div></div>`;
  }
  return "";
}
function card(d0) {
  const d = V(d0), e = eff(d0), p = d.p || 0, sc = p >= 70 ? "s3" : p >= 55 ? "s2" : "s1", tg = [];
  if (NEW.has(d.k)) tg.push('<span class="pill new">nuovo</span>');
  if (d.vinc) tg.push(`<span class="pill vin">⚠ ${esc(d.vinc)}</span>`);
  if (e.st && e.st !== "scartato") tg.push(`<span class="pill fav">${esc(e.st)}</span>`);
  if (d.sl) tg.push('<span class="pill">shortlist</span>');
  if (d.loc) d.loc.tipi.forEach(t => tg.push(`<span class="pill loc">${LOCN[t]}</span>`));
  if (d.sfOn) tg.push(`<span class="pill fav">stato tuo: ${esc(d.lav)}</span>`);
  if (d.pmOn) tg.push('<span class="pill ok">prezzo verificato</span>');
  if (d.anom && !d.pmOn) tg.push('<span class="pill red">prezzo anomalo: verifica mq e diritto</span>');
  if (d.liq) tg.push(`<span class="pill ${["poco liquido", "illiquido"].includes(d.liq.classe) ? "red" : ""}">rivendita ${d.liq.mesi_min}-${d.liq.mesi_max} mesi</span>`);
  tg.push(`<span class="pill ${d.conc === "alta" ? "red" : d.conc === "bassa" ? "ok" : ""}">concorrenza ${esc(d.conc || "n.d.")}</span>`);
  if (d.occ && d.occ !== "n.d.") tg.push(`<span class="pill ${d.occ.startsWith("occ") ? "red" : "ok"}">${esc(d.occ)}</span>`);
  if (d.dv) tg.push('<span class="pill red">da verificare</span>');
  if (d.perizia) tg.push(`<span class="pill">perizia letta${d.nl ? " · da rivedere" : ""}</span>`);
  if (e.ck.length) tg.push(`<span class="pill ${e.ck.length === CK.length ? "ok" : "fav"}">checklist ${e.ck.length}/${CK.length}</span>`);
  const b = (a, t, on, cls = "") => `<button data-a="${a}" class="${cls}${on ? " on" : ""}">${t}</button>`;
  const cov = d.f0 ? `<img loading="lazy" decoding="async" src="${img(d.f0, 240)}" alt="" onerror="this.remove()">` : "";
  const ncls = v => v == null ? "" : v > 0 ? " up" : " dn";
  const quarto = d.marg != null ? `<div><span class="k">Margine netto</span><span class="v${ncls(d.marg)}">${keur(d.marg)}</span></div>`
    : `<div><span class="k">Stima perito</span><span class="v">${keur(d.stima)}</span></div>`;
  return `<article class="c${e.visto ? " visto" : ""}${e.st === "scartato" ? " scart" : ""}${d.k === SEL ? " sel" : ""}${d.vinc ? " vinc" : ""}" data-k="${esc(d.k)}">
  <div class="hd"><div class="cov"><div class="mono">${esc(mono(d.com))}</div>${cov}<div class="ring ${sc}" style="--p:${Math.round(p)}"><b>${Math.round(p)}</b></div></div>
  <div class="tt"><div class="meta"><span>${(d.nprec || 0) + 1}ª asta${d.rib > 0.05 ? " · −" + Math.round(d.rib * 100) + "%" : ""}</span><span>${esc(dt(d.asta))}</span>${d.nf ? `<span>${d.nf} foto</span>` : ""}${due(d)}</div>
  <div class="t">${e.fav ? "★ " : ""}${esc(d.com)}<span class="pv">${esc(d.prov)}</span></div>
  <div class="addr">${esc(d.ind || "indirizzo non indicato")}${d.mq ? " · " + Math.round(d.mq) + " mq" : ""}</div></div></div>
  ${vbar(d)}
  <div class="nums"><div><span class="k">Offerta minima</span><span class="v">${keur(d.om)}</span></div><div><span class="k">Costo totale</span><span class="v">${keur(d.costo)}</span></div>
  <div><span class="k">Sconto mercato</span><span class="v${ncls(d.sconto)}">${pct(d.sconto)}</span></div>${quarto}</div>
  <div class="tags">${tg.join("")}</div>
  <div class="acts">${b("pc", "Pro e contro")}${b("fav", e.fav ? "★ Preferito" : "☆ Preferito", e.fav)}${b("sopralluogo", "Sopralluogo", e.st === "sopralluogo")}${b("offerta", "Offerta", e.st === "offerta")}
  ${b("cmp", CMP.includes(d.k) ? "⇄ In confronto" : "⇄ Confronta", CMP.includes(d.k))}
  ${e.st === "scartato" ? b("rimetti", "Rimetti in lista") : b("scartato", "Scarta")}${b("visto", e.visto ? "✓✓ Visto" : "✓✓ Segna visto", e.visto, "vis")}</div>
  <div class="slot"></div></article>`;
}
function it(k, v, f, cls) { return `<div class="it ${cls || ""}"><div class="k">${k}</div><div class="v">${v}</div>${f ? `<div class="f">${esc(f)}</div>` : ""}</div>`; }
function pres(d, k, nome) { const x = d.imm[k]; return x ? it(nome, x.v ? "sì" : "no", x.f, x.v ? "yes" : "no") : ""; }
const opt = (nome, x, fmt = v => esc(v)) => x ? it(nome, fmt(x.v), x.f) : "";
function procontro(d) {
  return `<div class="pc"><div class="pro"><h4>Pro · ${d.pro.length}</h4><div class="kw">${d.pro.map(x => `<span>${esc(x)}</span>`).join("") || '<span>nessuno evidente</span>'}</div></div>
  <div class="con"><h4>Contro · ${d.contro.length}</h4><div class="kw">${d.contro.map(x => `<span>${esc(x)}</span>`).join("") || "<span>nessuno evidente</span>"}</div></div></div>`;
}
function mailto(c, d) {
  const sub = `Richiesta informazioni - ${d.trib ? "Tribunale di " + d.trib + " - " : ""}RGE ${d.rge || ""} lotto ${d.lotto || ""} - ${d.com}`;
  const body = `Buongiorno ${c.nome || ""},\n\nsono interessato all'immobile in vendita in ${d.ind || ""}, ${d.com} (${d.prov}), procedura RGE ${d.rge || ""}, lotto ${d.lotto || ""} (annuncio PVP ${d.id}).\n\nPotrebbe gentilmente inviarmi:\n- foto aggiornate dell'immobile e delle parti comuni;\n- eventuali spese condominiali arretrate e straordinarie deliberate;\n- lo stato di occupazione e i tempi previsti per la liberazione;\n- le disponibilità per una visita.\n\nGrazie, cordiali saluti`;
  return `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`;
}
const leg = (x, k, fmt, male) => x ? `<div class="it ${male(x.v) ? "no" : "yes"}"${x.e ? ` title="${esc(x.e)}"` : ""}><div class="k">${esc(k)}</div><div class="v">${esc(fmt(x.v))}</div><div class="f">${esc(x.f)}</div></div>`
  : "";
// Il PVP invia le foto come "file da scaricare": per vederle qui passano dal servizio pubblico di immagini wsrv.nl,
// che le rimanda come immagini (anche ridotte, piu' leggere sul tablet).
function fotoSec(d) {
  const f = d.foto || [];
  if (!f.length) return "";
  return `<div class="sec"><h3>Foto <small>${f.length}</small></h3><div class="gal">${f.map((u, i) => `<button data-a="foto" data-i="${i}" aria-label="foto ${i + 1}"><img loading="lazy" decoding="async" src="${img(u, 480)}" alt="" onerror="this.closest('.gal').dataset.err=1;this.parentNode.remove()"></button>`).join("")}</div>
  <p class="nota">Tocca una foto per vederla a schermo intero. Se non compaiono, sono nella <a href="${esc(d.url)}" target="_blank" rel="noopener">galleria dell'annuncio PVP</a>.</p></div>`;
}
function lightbox(d, i) {
  const f = d.foto || []; if (!f.length) return;
  const el = document.createElement("div"); el.className = "lb";
  const show = () => { el.innerHTML = `<img src="${img(f[i], 1600)}" alt=""><button class="x" aria-label="chiudi">✕</button>${f.length > 1 ? '<button class="p" aria-label="precedente">‹</button><button class="n" aria-label="successiva">›</button>' : ""}<div class="cap">${i + 1} / ${f.length} · ${esc(d.com)} · <a href="${esc(d.url)}" target="_blank" rel="noopener">annuncio PVP</a></div>`; };
  const go = k => { i = (i + k + f.length) % f.length; show(); };
  el.onclick = ev => { const t = ev.target; if (t.classList.contains("p")) go(-1); else if (t.classList.contains("n")) go(1); else if (t.classList.contains("x") || t === el) { el.remove(); removeEventListener("keydown", kd); } };
  let x0 = null; el.addEventListener("touchstart", e => x0 = e.touches[0].clientX, {passive: true});
  el.addEventListener("touchend", e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); x0 = null; });
  const kd = e => { if (e.key === "Escape") { el.remove(); removeEventListener("keydown", kd); } else if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); };
  addEventListener("keydown", kd); show(); document.body.append(el);
}
function statoSec(d0) {
  const d = V(d0), I = d0.imm || {}, sf = (S[d0.k] || {}).sf ?? d0.sfu ?? "", st = I.stato;
  const b = LIV.map(l => `<button data-a="sf" data-l="${l}" class="${sf === l ? "on" : ""}">${l}</button>`).join("");
  return `<div class="sec"><h3>Stato e lavori</h3>
  <div>${st ? `Dalla perizia: <b>${esc(st.v)}</b> <span class="sub">(${esc(st.f)})</span>` : '<span class="sub">Stato non trovato nei documenti.</span>'}</div>
  ${st && st.prove && st.prove.length ? `<ul class="prove">${st.prove.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
  <div style="margin-top:8px">Lavori stimati: <b>${eur(d.clav)}</b> <span class="sub">(${d.sfOn ? "con lo stato scelto da te" : esc(d0.lavw || d0.lav || "")}${d0.lavmq != null && !d.sfOn ? ", " + d0.lavmq + " €/mq + 20% imprevisti" : ""}${LAV ? "" : "; non inclusi nel conto finché non scegli «Con lavori»"})</span></div>
  ${d0.vm ? `<p class="nota">Hai visto le foto? Scegli tu lo stato: il valore com'è, i lavori, il margine e il punteggio si ricalcolano subito.</p><div class="statof">${b}${sf ? '<button data-a="sf" data-l="">automatico</button>' : ""}</div>` : '<p class="nota">Senza superficie o valori OMI il calcolo dei lavori non è possibile.</p>'}</div>`;
}
// Storia del prezzo e prossima asta: se va deserta il giudice puo' ribassare fino a 1/4 (art. 591 c.p.c.)
function storiaSec(d) {
  if (!d.pb) return "";
  const st = (d.storia || []).map(([t, p]) => ({t, p})).concat([{t: d.asta, p: d.pb, ora: 1}]);
  const max = Math.max(...st.map(x => x.p)), nx = d.pb * 0.75;
  const riga = (x, i) => `<tr${x.ora ? ' class="big"' : ""}><td>${i + 1}ª asta · ${esc(dt(x.t))}</td><td><span class="hbar"><i style="width:${Math.round(x.p / max * 100)}%"></i></span>${eur(x.p)}</td></tr>`;
  return `<div class="sec"><h3>Storia del prezzo</h3><table class="kv">${st.map(riga).join("")}
  <tr><td>Se va deserta, ${st.length + 1}ª asta (stima)</td><td>base ~${eur(nx)} · min. ~${eur(nx * 0.75)}</td></tr></table>
  <p class="nota">Ribasso tipico del 25% a ogni asta deserta (art. 591 c.p.c.); il giudice può decidere un ribasso minore.${st.length > 1 ? ` Dal primo prezzo: −${Math.round((1 - d.pb / max) * 100)}%.` : ""}</p></div>`;
}
// Confronto con gli annunci: solo link a ricerche gia' impostate (nessuna lettura automatica dei portali) + il tuo prezzo verificato
const slugIt = x => (x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/'/g, "-").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function annunciSec(d0) {
  const d = V(d0), slug = slugIt(d.com);
  const mq = d.mq ? `&superficieMinima=${Math.round(d.mq * 0.7)}&superficieMassima=${Math.round(d.mq * 1.3)}` : "";
  const im = `https://www.immobiliare.it/vendita-case/${slug}/?criterio=rilevanza${mq}`;
  const imm = `https://www.immobiliare.it/mercato-immobiliare/${slugIt(d.reg)}/${slug}/`;
  const ig = `https://www.idealista.it/vendita-case/${slug}/`;
  const go = `https://www.google.com/search?q=${encodeURIComponent(`case in vendita ${d.com} ${d.ind || ""} ${d.mq ? Math.round(d.mq) + " mq" : ""}`)}`;
  const pm = pmDi(d0), r = d.R;
  const omiB = d0.vm && d0.vm.B ? d0.vm.B : null;
  return `<div class="sec"><h3>Verifica il prezzo sugli annunci</h3><div class="links" style="margin-top:0"><a href="${im}" target="_blank" rel="noopener">Immobiliare.it${d.mq ? ` · ${Math.round(d.mq * 0.7)}-${Math.round(d.mq * 1.3)} mq` : ""}</a><a href="${imm}" target="_blank" rel="noopener">Prezzi al mq del comune</a><a href="${ig}" target="_blank" rel="noopener">Idealista</a><a href="${go}" target="_blank" rel="noopener">Google</a></div>
  ${d0.vm ? `<div class="pmv"><label>Prezzo richiesto negli annunci simili <small>€/mq, stessa zona e taglio, in buono stato</small>
  <input type="number" inputmode="numeric" min="200" max="20000" step="50" data-a="pmin" value="${pm || ""}" placeholder="${omiB ? Math.round(omiB) : "es. 2500"}"></label>
  <button data-a="pmsave">Usa questo prezzo</button>${pm ? '<button data-a="pmdel">Torna alla stima OMI</button>' : ""}</div>
  <p class="nota">${pm ? `In uso il tuo prezzo: ${num(pm)} €/mq richiesti, meno ${Math.round(PAR.tt * 100)}% di trattativa = ${num(pm * (1 - PAR.tt))} €/mq in buono stato.` : `Ora la stima è OMI: ${omiB ? num(omiB) + " €/mq in buono stato" : "n.d."}${r ? `, ${num(r.va / d.mq)} €/mq com'è, ${num(r.vp / d.mq)} €/mq rinnovato` : ""}.`}
  ${d.eperito ? ` Stima del perito: ${num(d.eperito)} €/mq.` : ""} Il prezzo resta su questo dispositivo e va nel backup: col file sul PC entra anche nella classifica.</p>` : '<p class="nota">Senza superficie il prezzo al metro non si può usare.</p>'}</div>`;
}
function locSec(d) {
  const l = d.loc; if (!l) return "";
  const t = l.tipi.length ? l.tipi.map(x => LOCN[x]).join(" · ") : "nessuna (né mare, né lago, né montagna)";
  return `<div class="sec"><h3>Località</h3><div><b>${t}</b></div><div class="sub">Quota del centro del comune: ${l.alt ?? "n.d."} m · costa a ${l.mare_km ?? "n.d."} km · ${esc(l.lago || "lago")} a ${l.lago_km ?? "n.d."} km${d.geo === "indirizzo" || d.geo === "pvp" ? "" : " (distanze dal centro del comune)"}</div></div>`;
}

// ---------- calcolatore d'offerta: stessa formula della run (valuation.py), prezzo a scelta ----------
function calcola(d0, P) { return valuta(d0.vm, {lav: LAV, voto: votoDi(d0), pm: pmDi(d0) || 0, P}); }
function calcSec(d0) {
  if (!d0.vm || !d0.om) return "";
  const vm = d0.vm;
  return `<div class="sec"><h3>Calcolatore d'offerta <small>${LAV ? "con lavori" : "rivendita com'è"} · muovi il cursore</small></h3><div class="calc" data-calc="${esc(d0.k)}"></div>
  <p class="nota">Tutto compreso: imposte ${vm.re ? "col prezzo-valore (rendita " + eur(vm.re) + ")" : "9% sul prezzo (rendita non trovata)"}, spese di procedura, arretrati di condominio, ${LAV ? "lavori con il 20% di imprevisti, " : ""}IMU, condominio e utenze per ${(LAV ? vm.m1 : vm.m0) + vm.mx} mesi, costi di vendita ${Math.round(PAR.cv * 100)}% e tasse del ${Math.round(PAR.tp * 100)}% sulla plusvalenza. Cauzione: di solito il 10% del prezzo offerto, controlla l'avviso.</p></div>`;
}
function calcDraw(el, d0, P) {
  const d = V(d0), r = calcola(d0, P);
  const pf = el._pf, pa = el._pa, lo = el._lo, hi = el._hi;
  const verd = d0.vm.cap != null ? ["ko", "bloccato dal vincolo"] : r.roi >= PAR.tm ? ["ok", "flip nel target"] : r.rend >= PAR.tr ? ["ok", "affitto nel target"] : r.roi >= PAR.tm / 2 ? ["mid", "margine stretto"] : ["ko", "sotto i target"];
  const cls = v => v == null ? "" : v >= 0 ? " up" : " dn";
  const okp = pf > lo ? Math.max(0, Math.min(100, (pf - lo) / (hi - lo) * 100)) : 0;
  if (!el._built) {
    el.innerHTML = `<div class="bid"><div><div class="k">La tua offerta</div><div class="v m-b"></div></div><span class="verd"></span></div>
    <input type="range" data-a="bid" min="${lo}" max="${hi}" step="${el._step}" value="${P}" style="--okp:${okp}%" aria-label="offerta">
    <div class="scale"><span>${keur(lo)} offerta min.</span><span>${keur(hi)}</span></div>
    <div class="steps">${[["Offerta minima", d0.om], ["Asta attesa", d.agg], ["Prezzo base", d0.pb], ["Max flip", pf], ["Max affitto", pa]].filter(x => x[1] > 0).map(([t, v]) => `<button data-a="bidset" data-v="${Math.round(v)}">${t} · ${keur(v)}</button>`).join("")}</div>
    <div class="out"></div>`;
    el._built = true;
  }
  el.querySelector(".m-b").textContent = eur(P);
  const vd = el.querySelector(".verd"); vd.className = "verd " + verd[0]; vd.textContent = verd[1];
  el.querySelector(".out").innerHTML = [["Costo tutto compreso", eur(r.cf)], ["Margine netto", eur(r.marg), cls(r.marg)], ["ROI flip", pct(r.roi), cls(r.roi - PAR.tm)],
    ["Rendimento affitto", pct(r.rend), cls(r.rend - PAR.tr)], ["Imposte d'acquisto", eur(r.imp)], ["IMU, condominio, utenze", eur(r.det)],
    ["Costi di vendita", eur(r.cvend)], ["Tasse plusvalenza", eur(r.tasse)],
    ["Cauzione 10%", eur(P * 0.1)], ["Rilancio minimo", d0.ril ? eur(d0.ril) : "vedi avviso"], [`Max per flip ${Math.round(PAR.tm * 100)}%`, pf ? eur(pf) : "non raggiungibile"], [`Max per affitto ${Math.round(PAR.tr * 100)}%`, pa ? eur(pa) : "non raggiungibile"]]
    .map(([k, v, x]) => `<div><div class="k">${k}</div><div class="v${x || ""}">${v}</div></div>`).join("");
}
function calcInit(root) {
  root.querySelectorAll(".calc[data-calc]").forEach(el => {
    const d0 = BYK[el.dataset.calc]; if (!d0 || !d0.vm) return;
    const r0 = calcola(d0, d0.vm.P);
    el._pf = r0.pmf; el._pa = r0.pma;
    el._step = d0.ril && d0.ril <= 5000 ? Math.max(100, d0.ril) : 500;
    el._lo = Math.floor(d0.om / el._step) * el._step;
    el._hi = Math.ceil(Math.max(d0.pb || 0, el._pf, el._pa, d0.om * 1.6) * 1.12 / el._step) * el._step;
    el._built = false;
    const P = Math.min(el._hi, Math.max(el._lo, Math.round((V(d0).agg || d0.om) / el._step) * el._step));
    calcDraw(el, d0, P);
  });
}

function ckSec(d0) {
  const e = eff(d0), n = e.ck.length;
  return `<div class="sec"><h3>Prima di offrire <small>${n}/${CK.length}</small></h3><div class="prog"><div class="bar"><i style="width:${Math.round(n / CK.length * 100)}%"></i></div>${n}/${CK.length}</div>
  <div class="chk">${CK.map(([t, s], i) => `<label class="${e.ck.includes(i) ? "on" : ""}"><input type="checkbox" data-a="ck" data-i="${i}"${e.ck.includes(i) ? " checked" : ""}><span>${esc(t)}${i === 6 && d0.om ? ` · ~${eur(Math.max(d0.om, V(d0).agg || 0) * 0.1)}` : ""}<small>${esc(s)}</small></span></label>`).join("")}</div></div>`;
}
function vincSec(d) {
  if (!d.vincd && !d.vinc) return "";
  const v = d.vincd || {v: d.vinc};
  const blocca = /abitazione|usufrutto|coniugale/.test(v.v);
  return `<div class="alert"><b class="h">⚠ ${esc(v.v[0].toUpperCase() + v.v.slice(1))} opponibile</b>
  <p>${blocca ? "Chi compra diventa proprietario ma <b>non entra in casa</b> finché il diritto non si estingue (spesso alla morte del titolare), oppure compra solo un diritto a tempo. Niente flip, niente affitto: il punteggio è limitato a 30."
    : "Il contratto resta valido dopo l'asta: incassi il canone, ma per rivendere libero devi aspettare la scadenza. Il flip è calcolato con 36 mesi in più."}</p>
  ${v.e ? `<p><i>“…${esc(v.e)}…”</i> <span class="sub">(${esc(v.f)})</span></p>` : ""}
  <p class="sub">Trovato dalle regole automatiche: verifica nella perizia la data di trascrizione rispetto al pignoramento e la durata.</p></div>`;
}
function contoSec(d0) {
  const d = V(d0), r = d.R, tr = (k, v, big, f) => `<tr${big ? ' class="big"' : ""}><td>${k}${f ? `<small>${f}</small>` : ""}</td><td>${v}</td></tr>`;
  if (!r) return `<div class="sec"><h3>I numeri</h3><table class="kv">${tr("Aggiudicazione attesa", eur(d.agg))}${d.stima ? tr("Stima del perito", eur(d.stima)) : ""}${tr("Costo d'ingresso stimato", eur(d.costo), 1)}</table>
    <p class="sub">Superficie o valori di zona non trovati: il valore di mercato non si può calcolare. Se trovi la superficie nella perizia e il prezzo al metro negli annunci, il conto completo arriva con la prossima run.</p></div>`;
  const vm = d0.vm, alt = V(d0, !LAV), mesi = r.mesi;
  const sw = `<div class="seg" role="group"><button data-a="lav" data-v="0" class="${LAV ? "" : "on"}">Rivendo com'è</button><button data-a="lav" data-v="1" class="${LAV ? "on" : ""}">Con lavori</button></div>`;
  return `<div class="sec"><h3>Conto economico <small>${d.pmOn ? "col tuo prezzo verificato" : "stima da OMI"}</small></h3>${sw}<table class="kv">
  ${tr(LAV ? "Valore da rinnovato" : "Valore di mercato com'è", eur(r.valore), 1, `${num(r.eur_mq)} €/mq${LAV ? "" : " · stato " + esc(d.lav || "stimato")}`)}
  ${tr("Aggiudicazione attesa", eur(vm.P), 0, d.conc ? "concorrenza " + esc(d.conc) : "")}
  ${tr("Imposte d'acquisto", eur(r.imp), 0, vm.re ? "registro 9% sul valore catastale + 100 €" : "9% sul prezzo + 100 € (rendita non trovata)")}
  ${tr("Spese di procedura", eur(vm.sp))}${tr("Arretrati di condominio", eur(vm.ar), 0, d.imm && d.imm.arretrati_condominio ? "dalla perizia" : "stima: fino a 2 anni di spese")}
  ${vm.sa ? tr("Sanatoria difformità", eur(vm.sa)) : ""}
  ${tr(`IMU, condominio, utenze · ${mesi} mesi`, eur(r.det), 0, `IMU ${eur(vm.im)}/anno · condominio ${eur(vm.cm)}/mese · utenze ${eur(vm.ut)}/mese${vm.mx ? ` · ${vm.mx} mesi per liberarlo` : ""}`)}
  ${LAV ? tr("Lavori + 20% imprevisti", eur(r.lv), 0, esc(d.lav || "")) : tr("Lavori", "non inclusi", 0, `con i lavori: ${keur(r.lavori)} · tocca «Con lavori»`)}
  ${tr("Costo tutto compreso", eur(r.cf), 1)}
  ${tr(`Costi di vendita ${Math.round(PAR.cv * 100)}%`, eur(r.cvend))}${tr(`Tasse sulla plusvalenza ${Math.round(PAR.tp * 100)}%`, eur(r.tasse), 0, "rivendita entro 5 anni")}
  ${tr("Margine netto", `<b class="${r.marg >= 0 ? "gd" : "bd"}">${eur(r.marg)}</b> · ROI ${pct(r.roi)}`, 1)}
  ${tr("Rendimento netto affitto", pct(r.rend), 0, `canone ~${eur(r.canone / 12)}/mese`)}
  ${tr("Prezzo massimo d'offerta, flip", eur(r.pmf), 1)}${tr("Prezzo massimo d'offerta, affitto", eur(r.pma))}
  ${tr("Strategia", esc(d.strat || "n.d."))}</table>
  <p class="nota">${LAV ? "Rivendendolo com'è" : "Con i lavori"}: margine netto ${eur(alt.marg)}, punteggio ${Math.round(alt.p)}, costo ${keur(alt.costo)}.</p></div>`;
}
function dettaglio(d0) {
  const d = V(d0), e = eff(d0), o = d.omi, l = d.liq, I = d.imm || {};
  const mapsUrl = d.mapq ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(d.mapq) : d.lat != null ? `https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lon}` : null;
  const sv = d.lat != null ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${d.lat},${d.lon}` : null;
  const tr = (k, v, big) => `<tr${big ? ' class="big"' : ""}><td>${k}</td><td>${v}</td></tr>`;
  return `<div class="det">${vincSec(d)}
  <div class="sec"><h3>Pro e contro</h3>${procontro(d)}</div>
  ${fotoSec(d)}${calcSec(d0)}
  ${contoSec(d0)}${annunciSec(d0)}
  ${statoSec(d0)}
  <div class="sec"><h3>L'immobile</h3><div class="grid">
  ${d.mq ? it("Superficie", d.mq + " mq", (d.mqf || "") + (I.mq_alt ? " · altre letture: " + I.mq_alt.join(", ") : "")) : ""}${I.piano || d.piano_pvp ? it("Piano", I.piano ? esc(I.piano.v) : esc(d.piano_pvp), I.piano ? I.piano.f : "PVP") : ""}
  ${pres(d, "ascensore", "Ascensore")}${pres(d, "balcone", "Balcone / terrazzo")}${pres(d, "box", "Box / garage")}${pres(d, "posto_auto", "Posto auto")}
  ${pres(d, "cantina", "Cantina / solaio")}${pres(d, "esterno", "Giardino / cortile")}
  ${opt("Locali", I.locali)}${opt("Bagni", I.bagni)}${opt("Riscaldamento", I.riscaldamento)}${opt("Classe energetica", I.classe_energetica)}
  ${opt("Anno di costruzione", I.anno)}${opt("Stato", I.stato)}${d.occ && d.occ !== "n.d." ? it("Occupazione", esc(d.occ), "PVP") : ""}</div>
  ${d.probl.map(p => `<div class="prob"><b>${esc(p.n)}</b> <span class="sub">(${esc(p.f)})</span><br><i>“…${esc(p.e)}…”</i></div>`).join("")}
  ${d.flag ? `<div class="prob"><b>Dalla perizia, da verificare:</b> ${esc(d.flag)}</div>` : ""}
  <p class="sub">${d.perizia ? "Dati letti dalla descrizione PVP e dalla perizia (estrazione automatica, verifica sempre sul documento)." : "Dati letti solo dalla descrizione PVP: la perizia non è ancora stata scaricata."}</p></div>
  <div class="sec"><h3>Documenti e conformità</h3>${d.perizia ? `<div class="grid">
  ${leg(I.occupazione_perizia, "Occupazione (perizia)", v => v, v => v !== "libero")}${leg(I.conf_urbanistica, "Conformità urbanistica", v => v, v => v === "difforme")}
  ${leg(I.conf_catastale, "Conformità catastale", v => v, v => v === "difforme")}${leg(I.costo_regolarizzazione, "Costo per regolarizzare", v => eur(v), () => true)}
  ${leg(I.arretrati_condominio, "Spese condominiali arretrate", v => eur(v), () => true)}${leg(I.categoria, "Categoria catastale", v => v, () => false)}
  ${leg(I.rendita, "Rendita catastale", v => eur(v), () => false)}</div>
  ${I.abuso ? `<div class="prob"><b>Possibile abuso non sanabile</b> <span class="sub">(${esc(I.abuso.f)})</span><br><i>“…${esc(I.abuso.e)}…”</i></div>` : ""}
  ${d.csan ? `<p class="sub">Nel costo totale: ${eur(d.csan)} per regolarizzare.</p>` : ""}` : '<p class="sub">Perizia non ancora letta: verrà letta in automatico in una delle prossime run.</p>'}
  ${d.leggi && d.leggi.length ? `<div class="prob"><b>Da leggere a mano:</b> ${d.leggi.map(esc).join(" · ")}</div>` : (d.perizia ? '<p class="sub">Le regole hanno trovato tutto il necessario: nessuna lettura manuale richiesta.</p>' : "")}</div>
  ${storiaSec(d)}${ckSec(d0)}${locSec(d)}
  <div class="sec"><h3>Tempo di rivendita</h3>${l ? `<div><b>${l.mesi_min}-${l.mesi_max} mesi</b> stimati · mercato <b>${esc(l.classe)}</b>${l.taglia ? " · comune di taglia " + esc(l.taglia) : ""}</div>
  ${l.punteggio != null ? `<div class="bar"><i style="width:${Math.round(l.punteggio * 100)}%"></i></div>` : ""}<div class="sub">${(l.motivi || []).map(esc).join(" · ")}</div>
  <div class="sub">Il flip è calcolato con ${d.mflip || 9} mesi di detenzione.${l.fonte ? " Fonte: " + esc(l.fonte) + "." : ""}</div>` : '<span class="sub">Dati di compravendita non disponibili per questo comune.</span>'}</div>
  <div class="sec"><h3>Mercato di zona <small>OMI</small></h3>${o && o.min ? `<table class="kv">${tr("Vendita", `${num(o.min)}-${num(o.max)} €/mq`)}${o.lmin ? tr("Affitto", `${o.lmin}-${o.lmax} €/mq al mese`) : ""}
  ${o.omin ? tr("Vendita, stato ottimo", `${num(o.omin)}-${num(o.omax)} €/mq`) : ""}
  ${d.R ? tr("Usato nel conto", `${num(d.R.B)} €/mq buono stato · ${num(d.R.va / d.mq)} com'è · ${num(d.R.PL)} rinnovato`) : ""}
  ${d.fb && !d.pmOn ? tr("Come", `<span class="sub">${esc(d.fb)}</span>`) : d.pmOn ? tr("Come", "prezzo verificato da te sugli annunci") : ""}
  ${d.eperito ? tr("Stima del perito", `${num(d.eperito)} €/mq`) : ""}
  ${d.mq && d.costo ? tr("Il tuo costo al metro", `${num(d.costo / d.mq)} €/mq`) : ""}
  ${tr("Zona", `${esc(o.zona || "media del comune")} · ${esc(o.tip || "")}`)}${tr("Fonte", `OMI ${esc(o.sem || "")}, ${o.prec === "zona" ? "zona esatta" : "media comunale"}`)}</table>` : '<span class="sub">Quotazioni OMI non disponibili per questo comune.</span>'}</div>
  <div class="sec"><h3>L'asta</h3><table class="kv">${tr("Data asta", esc(dt(d.asta)))}${tr("Termine offerte", esc(dt(d.term)))}${tr("Prezzo base", eur(d.pb))}${tr("Offerta minima", eur(d.om))}
  ${d.ril ? tr("Rilancio minimo", eur(d.ril)) : ""}${d.mod ? tr("Modalità", esc(String(d.mod).toLowerCase())) : ""}
  ${tr("Aste precedenti", (d.nprec ?? 0) + " · ribasso " + pct(d.rib))}${tr("Concorrenza attesa", esc(d.conc || "n.d."))}${tr("Procedura", `${esc(d.trib || "")} · RGE ${esc(d.rge || "")} · lotto ${esc(d.lotto || "")}`)}</table>
  ${d.mot.length ? `<p class="sub">${d.mot.map(esc).join(" · ")}</p>` : ""}</div>
  <div class="sec"><h3>Contatti</h3>${d.cont.length ? d.cont.map(c => `<div class="contact"><b>${esc(c.ruolo)}</b><span>${esc(c.nome)}</span>
  ${c.email ? `<a href="${mailto(c, d)}">${esc(c.email)}</a><a href="${mailto(c, d)}">✉ Chiedi foto e info</a>` : ""}${c.tel ? `<a href="tel:${esc(c.tel)}">${esc(c.tel)}</a>` : ""}${c.visite ? '<span class="pill">gestisce le visite</span>' : ""}</div>`).join("")
  : '<span class="sub">Contatti non indicati sul PVP: sono nell\'avviso di vendita.</span>'}</div>
  <div class="sec"><h3>Le mie note</h3><textarea data-a="note" placeholder="Salvate su questo dispositivo">${esc(e.note)}</textarea>
  ${d.note || d.dec ? `<p class="sub">Dall'Excel: ${esc(d.dec || "")} ${esc(d.note || "")}</p>` : ""}</div>
  <div class="links"><a href="${esc(d.url)}" target="_blank" rel="noopener">Annuncio PVP</a>${mapsUrl ? `<a href="${mapsUrl}" target="_blank" rel="noopener">Google Maps</a>` : ""}${sv ? `<a href="${sv}" target="_blank" rel="noopener">Street View</a>` : ""}${d.term || d.asta ? '<button data-a="ics1">📅 Nel calendario</button>' : ""}</div>
  <details class="sec"><summary>Descrizione completa dal PVP</summary><p class="desc">${esc(d.desc)}</p></details></div>`;
}

// ---------- radar (numeri della vista) ----------
function radar() {
  const el = $("#radar");
  if (!LIST.length) { el.innerHTML = ""; return; }
  let best = null, near = null, sl = 0;
  for (const d0 of LIST) { const d = V(d0); if (d.sl) sl++; if (d.sconto != null && !d.vinc && !(d.anom && !d.pmOn) && (!best || d.sconto > V(best).sconto)) best = d0; if (d.gg != null && d.gg >= 0 && (!near || d.gg < near.gg)) near = d0; }
  const fav = D.filter(d => { const e = eff(d); return e.fav && e.st !== "scartato" && d.gg != null && d.gg >= 0 && d.gg <= 14; }).length;
  const med = (() => { const c = LIST.map(d => V(d).costo).filter(x => x != null).sort((a, b) => a - b); return c.length ? c[c.length >> 1] : null; })();
  el.innerHTML = `<div><span class="k">In questa vista</span><span class="v">${LIST.length}<small>lotti</small></span><span class="d">${sl} in shortlist · costo mediano ${keur(med)}</span></div>
  ${best ? `<div class="hot" data-go="${esc(best.k)}"><span class="k">Miglior sconto</span><span class="v">${pct(V(best).sconto)}</span><span class="d">${esc(best.com)} · ${keur(V(best).costo)}</span></div>` : "<div></div>"}
  ${near ? `<div data-go="${esc(near.k)}"><span class="k">Termine più vicino</span><span class="v">${near.gg}<small>gg</small></span><span class="d">${esc(near.com)} · ${esc(dt(near.term || near.asta))}</span></div>` : "<div></div>"}
  <div data-view="scad"><span class="k">Preferiti in scadenza</span><span class="v">${fav}<small>≤ 14 gg</small></span><span class="d">apri le scadenze →</span></div>`;
}
$("#radar").addEventListener("click", ev => { const t = ev.target.closest("[data-go],[data-view]"); if (!t) return; if (t.dataset.view) vista(t.dataset.view); else apri(t.dataset.go, true); });

function setLav(on, k) {
  LAV = !!on; LS.set("as-lav", LAV); D.forEach(x => x._vk = null); lavUi();
  render(); if (k && LIST.some(x => x.k === k)) apri(k, false);
  toast(LAV ? "Con lavori: costi dei lavori inclusi, valore da rinnovato" : "Rivendita com'è: niente lavori");
}
function lavUi() { const b = $("#lavBtn"); if (b) { b.classList.toggle("on", LAV); b.innerHTML = LAV ? "🔨 Con lavori" : "🔨 Lavori: no"; b.title = LAV ? "Conti con i lavori e valore da rinnovato. Tocca per toglierli" : "Conti per rivendere com'è. Tocca per aggiungere i lavori"; } }
let io = null;
function render() {
  LIST = ordina(filtrati()); SHOWN = 0;
  $("#list").innerHTML = LIST.length ? "" : `<p class="empty">Nessun lotto in questa vista${VIEW === "davedere" ? ": li hai visti tutti" : ""}.</p>`;
  more(); counts(); drawMap(); info(); fabs(); radar(); tray();
  $("#giro").hidden = VIEW !== "preferiti" || !LIST.some(d => d.lat != null);
}
function info() {   // quanti lotti si vedono e quali filtri li stanno nascondendo
  const nomi = {q: "ricerca", reg: "regione", prov: "provincia", cmax: "costo max", pmin: "punteggio min", conc: "concorrenza",
    liqf: "rivendita", locf: "località", roundf: "numero d'asta", omi: "solo con valore di mercato"};
  const att = Object.keys(nomi).filter(i => { const e = $("#" + i); return e.type === "checkbox" ? e.checked : e.value; }).map(i => nomi[i])
    .concat(QUICK.filter(x => Q.has(x[0])).map(x => x[1].toLowerCase()));
  const adv = Object.keys(nomi).filter(i => i !== "q" && (($("#" + i).type === "checkbox") ? $("#" + i).checked : $("#" + i).value)).length;
  $("#nfilt").textContent = adv || ""; $("#filtBtn").classList.toggle("on", !!adv);
  $("#info").innerHTML = `${LIST.length} lotti` + (att.length ? ` · filtri: ${att.join(", ")} <button id="azz">Azzera</button>` : "");
  const b = $("#azz"); if (b) b.onclick = () => $("#resetFiltri").click();
}
function more() {
  const pezzo = LIST.slice(SHOWN, SHOWN + PAGE); SHOWN += pezzo.length;
  $(".more")?.remove();
  $("#list").insertAdjacentHTML("beforeend", pezzo.map(card).join("") + (SHOWN < LIST.length ? '<div class="more"></div>' : ""));
  const s = $(".more"); if (s) { io = io || new IntersectionObserver(en => { if (en[0].isIntersecting) more(); }, {rootMargin: "600px"}); io.disconnect(); io.observe(s); }
}
function refreshCard(k) {
  const el = document.querySelector(`.c[data-k="${CSS.escape(k)}"]`), d = BYK[k];
  if (d) d._vk = null;
  if (el) {
    const open = !!el.querySelector(".det .grid");
    if (!inView(d, VIEW)) { el.remove(); LIST = LIST.filter(x => x.k !== k); SHOWN = Math.max(0, SHOWN - 1); }
    else { el.outerHTML = card(d); if (open) apri(k, false); }
  }
  if (markers[k]) { if (inView(d, VIEW)) markers[k].setStyle(stile(d)); else layer.removeLayer(markers[k]); }
  counts(); tray();
}
let SEL = null;
const cardEl = k => document.querySelector(`.c[data-k="${CSS.escape(k)}"]`);
// Scroll affidabile: le card fuori schermo hanno un'altezza stimata (content-visibility), quindi dopo il primo salto
// si corregge la posizione finche' la card non e' davvero in cima.
function vaiA(el) {
  let n = 0;
  const off = ($(".top")?.getBoundingClientRect().height || 0) + 10;
  const go = () => { const dy = el.getBoundingClientRect().top - off; if (Math.abs(dy) > 3) window.scrollBy(0, dy); if (++n < 12 && Math.abs(dy) > 3) requestAnimationFrame(go); };
  window.scrollTo(0, el.getBoundingClientRect().top + scrollY - off); requestAnimationFrame(go);
}
function seleziona(k) {
  const prima = SEL; SEL = k;
  if (prima && prima !== k) { const p = cardEl(prima); if (p) p.classList.remove("sel"); if (markers[prima] && BYK[prima]) markers[prima].setStyle(stile(BYK[prima])); }
  if (markers[k]) { markers[k].setStyle(stile(BYK[k])); markers[k].bringToFront(); }
  sessionStorage.setItem("as-sel", k); fabs();
}
async function apri(k, scroll) {
  if (scroll && $("#vlotti").hidden) vista(VIEW === "cmp" ? VIEW_PREV : VIEW);
  let el = cardEl(k);
  if (!el && scroll) {
    let i = LIST.findIndex(x => x.k === k);
    if (i < 0 && BYK[k] && VIEW !== "tutti") { vista("tutti"); i = LIST.findIndex(x => x.k === k); }
    if (i < 0) { toast("Questo lotto è nascosto dai filtri"); return; }
    while (SHOWN <= i) more();
    el = cardEl(k);
  }
  if (!el) return;
  seleziona(k); el.classList.add("sel");
  const slot = el.querySelector(".slot");
  if (!slot.querySelector(".det .grid")) { slot.innerHTML = '<div class="det"><p class="sub">Carico la scheda…</p></div>'; if (scroll) vaiA(el); await det(BYK[k]); slot.innerHTML = dettaglio(BYK[k]); calcInit(slot); }
  if (scroll) vaiA(el);
}
function toggleCmp(k) {
  const i = CMP.indexOf(k);
  if (i >= 0) CMP.splice(i, 1);
  else { if (CMP.length >= 4) { toast("Al massimo 4 lotti in confronto"); return false; } CMP.push(k); }
  LS.set("as-cmp", CMP); return true;
}
$("#list").addEventListener("click", ev => {
  const c = ev.target.closest(".c"); if (!c) return; const k = c.dataset.k, d = BYK[k];
  const b = ev.target.closest("button[data-a]");
  if (b) {
    const e = eff(d), a = b.dataset.a, prima = {...(S[k] || {})};
    const undo = () => { S[k] = prima; LS.set("as-stato", S); render(); };
    if (a === "pc") { const slot = c.querySelector(".slot"); if (slot.innerHTML) { slot.innerHTML = ""; return; } det(d).then(() => { slot.innerHTML = `<div class="det"><div class="sec">${procontro(d)}</div></div>`; }); return; }
    if (a === "foto") { lightbox(d, +b.dataset.i); return; }
    if (a === "bidset") { const el = b.closest(".calc"), r = el.querySelector("input[type=range]"); r.value = Math.min(+r.max, Math.max(+r.min, +b.dataset.v)); calcDraw(el, d, +b.dataset.v); return; }
    if (a === "ics1") { scaricaIcs([d], `asta_${d.com}_${d.id}.ics`); return; }
    if (a === "cmp") { if (toggleCmp(k)) { refreshCard(k); toast(CMP.includes(k) ? `In confronto (${CMP.length}/4)` : "Tolto dal confronto"); } return; }
    if (a === "lav") { setLav(b.dataset.v === "1", k); return; }
    if (a === "pmsave" || a === "pmdel") {
      const inp = c.querySelector('input[data-a="pmin"]'), v = a === "pmdel" ? 0 : Math.round(+(inp && inp.value) || 0);
      if (a === "pmsave" && !(v >= 200 && v <= 20000)) { toast("Scrivi un prezzo al metro tra 200 e 20.000 €"); return; }
      save(k, {pm: v}); d._vk = null; refreshCard(k);
      toast(v ? `Prezzo ${num(v)} €/mq: valore e punteggio ricalcolati` : "Tornato alla stima OMI"); return; }
    if (a === "sf") { save(k, {sf: b.dataset.l}); d._vk = null; refreshCard(k); toast(b.dataset.l ? `Stato «${b.dataset.l}»: numeri ricalcolati` : "Tornato alla stima automatica"); return; }
    if (a === "fav") save(k, {fav: !e.fav});
    else if (a === "visto") { save(k, {visto: !e.visto}); if (!e.visto) toast("Segnato come visto", undo); }
    else if (a === "rimetti") save(k, {st: ""});
    else { save(k, {st: e.st === a ? "" : a}); if (a === "scartato" && e.st !== a) toast("Scartato: lo ritrovi in «Scartati»", undo); }
    refreshCard(k); return;
  }
  if (ev.target.closest("a,textarea,summary,.det")) return;
  if (!ev.target.closest(".hd,.nums,.tags,.vbar")) return;
  const slot = c.querySelector(".slot");
  if (slot.querySelector(".det .grid")) { slot.innerHTML = ""; c.classList.remove("sel"); return; }
  slot.innerHTML = ""; apri(k, false);
  const m = markers[k]; if (m && map) { map.setView(m.getLatLng(), Math.max(map.getZoom(), 13), {animate: false}); m.openTooltip(); }
});
let ntm = null;
$("#list").addEventListener("input", ev => {
  const t = ev.target;
  if (t.dataset.a === "note") { clearTimeout(ntm); ntm = setTimeout(() => save(t.closest(".c").dataset.k, {note: t.value}), 400); }
  else if (t.dataset.a === "bid") { const el = t.closest(".calc"); calcDraw(el, BYK[el.dataset.calc], +t.value); }
});
$("#list").addEventListener("change", ev => {
  const t = ev.target; if (t.dataset.a !== "ck") return;
  const k = t.closest(".c").dataset.k, i = +t.dataset.i, ck = new Set(eff(BYK[k]).ck);
  t.checked ? ck.add(i) : ck.delete(i); save(k, {ck: [...ck].sort((a, b) => a - b)});
  t.closest("label").classList.toggle("on", t.checked);
  const sec = t.closest(".sec"), n = ck.size; sec.querySelector("h3 small").textContent = `${n}/${CK.length}`;
  sec.querySelector(".prog").innerHTML = `<div class="bar"><i style="width:${Math.round(n / CK.length * 100)}%"></i></div>${n}/${CK.length}`;
  if (n === CK.length) toast("Checklist completa: sei pronto per offrire");
});

// ---------- calendario (.ics) ----------
function icsDate(s, ora) { const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(s || ""); if (!m) return null;
  return m[4] && !(m[4] === "00" && m[5] === "00") ? `${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}00` : (ora ? `${m[1]}${m[2]}${m[3]}T${ora}00` : `${m[1]}${m[2]}${m[3]}`); }
const pvpUrl = d => d.url || `https://pvp.giustizia.it/pvp/it/detail_annuncio.page?idAnnuncio=${d.id}`;
const icsTxt = s => String(s ?? "").replace(/[\\;,]/g, c => "\\" + c).replace(/\n/g, "\\n");
function scaricaIcs(lotti, nome) {
  const ev = [], now = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  for (const d of lotti) {
    const t = icsDate(d.term, "1200"), a = icsDate(d.asta, "1000"), desc = `${d.ind || ""} ${d.com} (${d.prov})\nOfferta minima ${eur(d.om)} · prezzo base ${eur(d.pb)}\n${pvpUrl(d)}`;
    const one = (dtv, tit, uid, alarm) => { if (!dtv) return; const allday = dtv.length === 8;
      ev.push(["BEGIN:VEVENT", `UID:${uid}@chefmoha`, `DTSTAMP:${now}`, allday ? `DTSTART;VALUE=DATE:${dtv}` : `DTSTART:${dtv}`, allday ? "" : `DURATION:PT1H`,
        `SUMMARY:${icsTxt(tit)}`, `DESCRIPTION:${icsTxt(desc)}`, `URL:${pvpUrl(d)}`, `LOCATION:${icsTxt([d.ind, d.com, d.prov].filter(Boolean).join(", "))}`,
        ...(alarm ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsTxt(tit)}`, "TRIGGER:-P2D", "END:VALARM"] : []), "END:VEVENT"].filter(Boolean).join("\r\n")); };
    one(t, `Termine offerte · ${d.com} · ${keur(d.om)}`, `t-${d.id}`, true);
    one(a, `Asta · ${d.com}`, `a-${d.id}`, false);
  }
  if (!ev.length) { toast("Nessuna data da esportare"); return; }
  const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Chef Moha//aste//IT", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], {type: "text/calendar"})); a.download = nome.replace(/[^\w.-]+/g, "_");
  document.body.append(a); a.click(); a.remove(); toast(`${ev.length} eventi: aprili con il calendario`);
}

// ---------- scadenze ----------
function scadLotti() { return D.filter(d => { const e = eff(d); return d.gg != null && d.gg >= 0 && d.gg <= 45 && e.st !== "scartato" && (e.fav || d.sl || ["sopralluogo", "offerta"].includes(e.st)); }).sort((x, y) => x.gg - y.gg); }
function scad() {
  const a = scadLotti(), fasce = [[0, 6, "Entro 7 giorni"], [7, 13, "Fra 1 e 2 settimane"], [14, 20, "Fra 2 e 3 settimane"], [21, 30, "Fra 3 settimane e un mese"], [31, 45, "Oltre un mese"]];
  $("#scadb").innerHTML = a.length ? fasce.map(([x, y, t]) => { const g = a.filter(d => d.gg >= x && d.gg <= y); if (!g.length) return "";
    return `<div class="wk"><h4>${t} · ${g.length}</h4>${g.map(d => { const e = eff(d), m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(d.term || d.asta || "") || [];
      return `<div class="ev${d.gg <= 7 ? " u" : ""}" data-k="${esc(d.k)}"><div class="dd"><b>${+m[3] || "?"}</b><span>${MESI[(+m[2] || 1) - 1]}</span>${m[4] && m[4] !== "00:00" ? `<span>${m[4]}</span>` : ""}</div>
      <div><div class="nm">${e.fav ? "★ " : ""}${esc(d.com)}<small>${esc(d.prov)}</small></div><div class="sub">${esc(e.st || (d.sl ? "shortlist" : "preferito"))}${e.ck.length ? ` · checklist ${e.ck.length}/${CK.length}` : ""}${d.vinc ? ` · <span style="color:var(--bad)">${esc(d.vinc)}</span>` : ""}</div></div>
      <div class="r">${keur(d.om)}<div class="sub">${d.gg === 0 ? "oggi" : d.gg === 1 ? "domani" : `fra ${d.gg} gg`}</div></div></div>`; }).join("")}</div>`; }).join("")
    : '<p class="empty">Nessuna scadenza nei prossimi 45 giorni.</p>';
}
$("#scadb").addEventListener("click", ev => { const tr = ev.target.closest("[data-k]"); if (!tr) return; vista("tutti"); apri(tr.dataset.k, true); });
$("#ics").onclick = () => scaricaIcs(scadLotti(), "scadenze_aste.ics");

// ---------- confronto ----------
function tray() { const on = CMP.length > 0 && VIEW !== "cmp"; $("#tray").hidden = !on; document.body.classList.toggle("tray-on", on); $("#trayN").textContent = CMP.length; }
$("#trayGo").onclick = () => vista("cmp");
$("#trayCl").onclick = () => { const k = [...CMP]; CMP = []; LS.set("as-cmp", CMP); k.forEach(refreshCard); tray(); };
async function confronto() {
  const L = CMP.map(k => BYK[k]).filter(Boolean);
  if (!L.length) { $("#cmpb").innerHTML = '<p class="empty">Tocca «⇄ Confronta» su 2-4 lotti per vederli qui fianco a fianco.</p>'; return; }
  $("#cmpb").innerHTML = '<p class="sub">Carico le schede…</p>';
  await Promise.all(L.map(det));
  const V2 = L.map(V);
  const righe = [["Punteggio", d => d.p, "hi", v => Math.round(v)], ["Offerta minima", d => d.om, "lo", keur], ["Asta attesa", d => d.agg, "lo", keur],
    ["Costo totale", d => d.costo, "lo", keur], [LAV ? "Valore da rinnovato" : "Valore com'è", d => d.valore ?? d.vpost, "hi", keur], ["Sconto sul mercato", d => d.sconto, "hi", pct],
    ["Margine netto", d => d.marg, "hi", keur], ["ROI flip", d => d.roi, "hi", pct], ["Rendimento affitto", d => d.rend, "hi", pct],
    ["Prezzo max flip", d => d.pmf, "hi", keur], ["Superficie", d => d.mq, "hi", v => Math.round(v) + " mq"], ["Costo al metro", d => d.costo && d.mq ? d.costo / d.mq : null, "lo", v => num(v) + " €/mq"],
    ["Lavori", d => d.clav, "lo", (v, d) => keur(v) + " · " + (d.lav || "")], ["Aste precedenti", d => d.nprec, "hi", v => v],
    ["Rivendita (mesi)", d => d.liq ? d.liq.mesi_max : null, "lo", (v, d) => `${d.liq.mesi_min}-${v}`], ["Giorni al termine", d => d.gg, null, v => v],
    ["Concorrenza", d => d.conc, "tx"], ["Occupazione", d => d.occ, "tx"], ["Vincoli", d => d.vinc || "nessuno trovato", "tx"],
    ["Località", d => d.loc && d.loc.tipi.length ? d.loc.tipi.join(", ") : "—", "tx"], ["Strategia", d => d.strat, "tx"],
    ["Pro", d => (d.pro || []).join(" · "), "tx"], ["Contro", d => (d.contro || []).join(" · "), "tx"]];
  const head = `<tr><th></th>${L.map((d, i) => `<td>${d.f0 || (d.foto || [])[0] ? `<img src="${img(d.f0 || d.foto[0], 400)}" alt="" onerror="this.remove()">` : ""}${esc(d.com)} <span class="sub">${esc(d.prov)}</span>
    <div><button class="x" data-open="${esc(d.k)}">apri</button> <button class="x" data-rm="${esc(d.k)}">togli</button></div></td>`).join("")}</tr>`;
  const body = righe.map(([nome, f, dir, fmt]) => {
    const vs = V2.map(f), nums = vs.filter(v => typeof v === "number");
    const best = dir === "hi" ? Math.max(...nums) : dir === "lo" ? Math.min(...nums) : null, worst = dir === "hi" ? Math.min(...nums) : dir === "lo" ? Math.max(...nums) : null;
    return `<tr><th>${nome}</th>${vs.map((v, i) => { if (dir === "tx") return `<td class="tx">${esc(v ?? "n.d.")}</td>`;
      const c = nums.length > 1 && typeof v === "number" ? (v === best ? "best" : v === worst ? "worst" : "") : "";
      return `<td class="${c}">${v == null ? "n.d." : esc(fmt ? fmt(v, V2[i]) : v)}</td>`; }).join("")}</tr>`; }).join("");
  $("#cmpb").innerHTML = `<div class="tl-head"><p class="sub">Verde = migliore, rosso = peggiore sulla riga. Numeri ${LAV ? "con i lavori" : "per rivendere com'è"}, con lo stato e il prezzo che hai scelto tu, se li hai scelti.</p></div>
  <div class="cmpw"><table class="cmpt"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
}
$("#cmpb").addEventListener("click", ev => { const o = ev.target.closest("[data-open]"), r = ev.target.closest("[data-rm]");
  if (o) apri(o.dataset.open, true); else if (r) { toggleCmp(r.dataset.rm); counts(); confronto(); } });

// ---------- giro sopralluoghi: percorso su Google Maps tra i preferiti (vicino piu' vicino) ----------
$("#giro").onclick = () => {
  const pts = LIST.filter(d => d.lat != null).sort((a, b) => (a.gg ?? 999) - (b.gg ?? 999)).slice(0, 10);
  if (!pts.length) return;
  const dist = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180));
  const percorso = start => { const rest = [...pts], out = []; let cur = start;
    while (rest.length) { rest.sort((a, b) => dist(cur, a) - dist(cur, b)); cur = rest.shift(); out.push(cur); } return out; };
  const apriMaps = ord => { const c = d => `${d.lat},${d.lon}`, last = ord[ord.length - 1];
    const u = `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${c(last)}` + (ord.length > 1 ? `&waypoints=${encodeURIComponent(ord.slice(0, -1).map(c).join("|"))}` : "");
    window.open(u, "_blank", "noopener"); toast(`Percorso con ${ord.length} lotti${LIST.length > 10 ? " (i 10 con il termine più vicino)" : ""}`); };
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => apriMaps(percorso({lat: p.coords.latitude, lon: p.coords.longitude})),
    () => apriMaps(percorso(pts[0])), {timeout: 5000, maximumAge: 600000});
  else apriMaps(percorso(pts[0]));
};

// ---------- viste e filtri ----------
function vista(v) {
  document.querySelectorAll("#views button").forEach(x => { x.classList.toggle("on", x.dataset.v === v); if (x.dataset.v === v && x.scrollIntoView) x.scrollIntoView({block: "nearest", inline: "nearest"}); });
  const sc = v === "scad", cp = v === "cmp", lot = !sc && !cp;
  $("#vlotti").hidden = !lot; $("#quickbar").hidden = !lot; $("#filtri").hidden = !lot || !FILT_OPEN; $("#radar").hidden = !lot; $("#info").hidden = !lot;
  $("#scad").hidden = !sc; $("#cmp").hidden = !cp;
  if (sc) { scad(); tray(); return; }
  if (cp) { VIEW_PREV = VIEW; VIEW = "cmp"; tray(); confronto(); return; }
  VIEW = v; LS.set("as-vista", v); fitNext = true; render(); if (map) setTimeout(() => map.invalidateSize(), 50);
}
let VIEW_PREV = "davedere", FILT_OPEN = false;
document.querySelectorAll("#views button").forEach(b => b.onclick = () => vista(b.dataset.v));
function fillProv() { const r = val("reg"), s = $("#prov"), cur = s.value; s.length = 1;
  [...new Set(D.filter(d => !r || d.reg === r).map(d => d.prov).filter(Boolean))].sort().forEach(p => s.add(new Option(p, p))); s.value = cur; }
const FILTRI = ["q", "reg", "prov", "cmax", "pmin", "conc", "locf", "roundf", "liqf", "ord", "omi"];
function salvaFiltri() { const f = {}; FILTRI.forEach(j => { const e = $("#" + j); f[j] = e.type === "checkbox" ? e.checked : e.value; }); LS.set("as-filtri", f); LS.set("as-quick", [...Q]); }
let tmr = null;
FILTRI.forEach(i => $("#" + i).addEventListener(i === "q" || i === "cmax" || i === "pmin" ? "input" : "change", () => {
  clearTimeout(tmr);
  tmr = setTimeout(() => { if (i === "reg") fillProv(); fitNext = ["reg", "prov", "q"].includes(i); render(); salvaFiltri(); }, i === "q" ? 220 : 60);
}));
function quickUi() { $("#quick").innerHTML = QUICK.map(([k, t]) => `<button class="chip${Q.has(k) ? " on" : ""}" data-q="${k}">${t}</button>`).join(" "); }
$("#quick").addEventListener("click", ev => { const b = ev.target.closest("[data-q]"); if (!b) return; const k = b.dataset.q; Q.has(k) ? Q.delete(k) : Q.add(k); quickUi(); fitNext = true; render(); salvaFiltri(); });
$("#filtBtn").onclick = () => { FILT_OPEN = !FILT_OPEN; $("#filtri").hidden = !FILT_OPEN; };
$("#resetFiltri").onclick = () => { FILTRI.forEach(i => { const e = $("#" + i); if (e.type === "checkbox") e.checked = false; else e.value = i === "ord" ? "p" : ""; }); Q.clear(); quickUi(); LS.set("as-filtri", {}); LS.set("as-quick", []); fillProv(); fitNext = true; render(); };
$("#menuBtn").onclick = () => { $("#menu").hidden = !$("#menu").hidden; const v = Object.values(S);
  $("#statoLocale").textContent = `Su questo dispositivo: ${v.filter(x => x.fav).length} preferiti, ${v.filter(x => x.visto).length} visti, ${v.filter(x => x.st === "scartato").length} scartati, ${v.filter(x => x.note).length} note, ${v.filter(x => (x.ck || []).length).length} checklist iniziate, ${v.filter(x => x.pm).length} prezzi verificati.`; };
$("#exp").onclick = () => {
  const lotti = {};
  for (const d of D) { const l = S[d.k]; if (l && (l.fav !== undefined || l.st !== undefined || l.note || l.visto || l.sf !== undefined || l.pm !== undefined || (l.ck || []).length)) lotti[d.k] = {id: d.id, comune: d.com, fav: !!l.fav, stato: l.st || "", note: l.note || "", visto: !!l.visto, ...(l.sf !== undefined ? {sf: l.sf} : {}), ...(l.pm !== undefined ? {pm: l.pm} : {}), ...((l.ck || []).length ? {ck: l.ck} : {}), ts: l.ts}; }
  const a = document.createElement("a"), o = new Date();
  a.href = URL.createObjectURL(new Blob([JSON.stringify({versione: 1, esportato: o.toISOString(), lotti}, null, 1)], {type: "application/json"}));
  a.download = `decisioni_tablet_${o.getFullYear()}-${String(o.getMonth() + 1).padStart(2, "0")}-${String(o.getDate()).padStart(2, "0")}.json`;
  document.body.append(a); a.click(); a.remove();
  toast(`${Object.keys(lotti).length} lotti esportati: copia il file nella cartella AsteScout del PC`);
};
$("#imp").onchange = async ev => {   // ripristina un backup (file esportato da questo o da un altro dispositivo)
  try {
    const j = JSON.parse(await ev.target.files[0].text()); let n = 0;
    for (const [k, l] of Object.entries(j.lotti || {})) {
      const cur = S[k] || {};
      if (cur.ts && l.ts && cur.ts > l.ts) continue;   // vince la modifica piu' recente
      S[k] = {...cur, fav: !!l.fav, st: l.stato || undefined, note: l.note || cur.note, visto: l.visto || cur.visto, ...(l.sf !== undefined ? {sf: l.sf} : {}), ...(l.pm !== undefined ? {pm: l.pm} : {}), ...(l.ck ? {ck: l.ck} : {}), ts: l.ts || cur.ts}; n++;
    }
    LS.set("as-stato", S); D.forEach(d => d._vk = null); render(); toast(`${n} lotti ripristinati dal backup`);
  } catch (e) { toast("File di backup non valido"); }
  ev.target.value = "";
};
addEventListener("online", () => $("#off").hidden = true); addEventListener("offline", () => $("#off").hidden = false);

async function start() {
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}   // chiede ad Android di non cancellare i dati locali
  initMap(); quickUi();
  fetch("dati.json?probe=" + Date.now(), {method: "HEAD", cache: "no-store"}).then(r => { $("#off").hidden = r.ok; }).catch(() => { $("#off").hidden = false; });
  let j;
  try { j = await (await fetch("dati.json", {cache: "no-store"})).json(); }
  catch (e) { $("#agg").textContent = "dati non disponibili: apri l'app una volta con internet"; return; }
  D = j.lotti; AGG = j.agg; NB = j.nb || 40; MOD2 = (j.mod || 1) >= 2; PAR = j.par || null; lavUi(); if ($("#lavBtn")) $("#lavBtn").hidden = !PAR; D.forEach(d => { BYK[d.k] = d; d.imm = d.imm || {}; d.probl = d.probl || []; d.pro = d.pro || []; d.contro = d.contro || []; d.cont = d.cont || []; d.mot = d.mot || []; });
  CMP = CMP.filter(k => BYK[k]);
  $("#agg").textContent = "dati del " + AGG;
  const cur = LS.get("as-keys-cur", null);
  if (!cur || cur.agg !== AGG) { if (cur) LS.set("as-keys-prev", cur.keys); LS.set("as-keys-cur", {agg: AGG, keys: D.map(d => d.k)}); }
  const prev = LS.get("as-keys-prev", null); const pv = new Set(prev || []);
  NEW = new Set(prev ? D.map(d => d.k).filter(k => !pv.has(k)) : []);
  [...new Set(D.map(d => d.reg).filter(Boolean))].sort().forEach(r => $("#reg").add(new Option(r, r)));
  const f = LS.get("as-filtri", {});
  if (f.sl) { Q.add("sl"); quickUi(); }   // il vecchio "solo shortlist" ora e' un filtro rapido
  FILTRI.forEach(i => { if (f[i] === undefined) return; const e = $("#" + i); if (e.type === "checkbox") e.checked = f[i]; else if (i !== "prov") e.value = f[i]; });
  fillProv(); if (f.prov) $("#prov").value = f.prov;
  const v0 = LS.get("as-vista", "davedere");
  vista(["scad", "cmp"].includes(v0) ? "davedere" : v0);
  // se Android ha chiuso la pagina mentre usavi altre app, riparti dal lotto e dal punto in cui eri
  const ks = sessionStorage.getItem("as-sel"), y = +sessionStorage.getItem("as-y") || 0;
  if (ks && BYK[ks] && LIST.some(x => x.k === ks)) apri(ks, true); else if (y) window.scrollTo(0, y);
  // in sottofondo (senza leggerle) scarica le schede: cosi' restano disponibili anche offline
  if (LS.get("as-det-agg", "") !== AGG) setTimeout(async () => { for (let b = 0; b < NB; b++) { if (!navigator.onLine) break; try { await fetch(`det/${b}.json`); } catch (e) { break; } await new Promise(r => setTimeout(r, 400)); if (b === NB - 1) LS.set("as-det-agg", AGG); } }, 6000);
}
// ---------- temi ----------
function tema(t) { document.documentElement.dataset.tema = t; LS.set("as-tema2", t); leggiTema();
  document.querySelectorAll("#temi button").forEach(b => b.classList.toggle("on", b.dataset.t === t));
  for (const k in markers) if (BYK[k]) markers[k].setStyle(stile(BYK[k]));
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(); }
$("#temi").innerHTML = TEMI.map(([t, n, c]) => `<button data-t="${t}"><i>${c.map(x => `<b style="background:${x}"></b>`).join("")}</i>${n}</button>`).join("");
$("#temi").onclick = ev => { const b = ev.target.closest("button[data-t]"); if (b) tema(b.dataset.t); };
// ---------- pulsanti su/giu' ----------
let selVis = false, selIO = null;
function fabs() {
  $("#fabMap").hidden = scrollY < 500;
  $("#fabSel").hidden = !SEL || selVis || $("#vlotti").hidden || !cardEl(SEL);
  if (selIO) { selIO.disconnect(); const el = SEL && cardEl(SEL); if (el) selIO.observe(el); }
}
if ("IntersectionObserver" in window) selIO = new IntersectionObserver(en => { selVis = en[0].isIntersecting; fabs(); });
$("#fabMap").onclick = () => window.scrollTo(0, 0);
$("#fabSel").onclick = () => { const el = SEL && cardEl(SEL); if (el) vaiA(el); };
let ytm = null, fabUp = false;
addEventListener("scroll", () => { const up = scrollY >= 500; if (up !== fabUp) { fabUp = up; fabs(); } clearTimeout(ytm); ytm = setTimeout(() => sessionStorage.setItem("as-y", String(Math.round(scrollY))), 300); }, {passive: true});
if ("serviceWorker" in navigator) {   // quando arriva una versione nuova dell'app, ricarica una volta da sola
  const primo = !navigator.serviceWorker.controller; let ric = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!primo && !ric) { ric = true; location.reload(); } });
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
tema(LS.get("as-tema2", "ardesia"));
start();
$("#lavBtn") && ($("#lavBtn").onclick = () => setLav(!LAV));
window.AS = {markers: () => markers, LIST: () => LIST, layer: () => layer, V, apri, calcola, valuta, BYK: () => BYK, setPar: p => { PAR = p; }};   // solo per i test automatici
}
