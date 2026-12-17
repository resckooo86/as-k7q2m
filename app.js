// Chef Moha: dati da dati.json (aggiornato dalla run del PC); decisioni e note salvate SOLO su questo dispositivo.
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const eur = v => v == null ? "n.d." : num(v) + " €";
const dt = s => { const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(s || ""); return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] && m[4] !== "00:00" ? " " + m[4] : ""}` : (s || "n.d."); };
const pct = v => v == null ? "n.d." : Math.round(v * 100) + "%";
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("Spazio locale non disponibile: le modifiche non verranno salvate"); } }
};
let S = LS.get("as-stato", {});        // {lotto_key: {fav, st, note, visto, ts}}
let D = [], BYK = {}, AGG = "", NEW = new Set(), VIEW = "davedere", LIST = [], SHOWN = 0, map = null, layer = null, markers = {}, fitNext = true;
const PAGE = 30;
const LIV = ["pessimo", "da ristrutturare", "da sistemare", "discreto", "buono", "ottimo"];
const VK = ["p", "costo", "clav", "sconto", "marg", "roi", "rend", "pmf", "pma", "strat"];
// numeri del lotto con lo stato che hai scelto guardando le foto (se l'hai scelto): varianti calcolate dalla run
function V(d) {
  const sf = (S[d.k] || {}).sf ?? d.sfu ?? "";
  if (!sf || !d.sv || !d.sv[sf]) return d;
  if (d._vk !== sf) { d._v = {...d}; VK.forEach((k, i) => d._v[k] = d.sv[sf][i]); d._v.lav = sf; d._v.sfOn = true; d._vk = sf; }
  return d._v;
}
const TEMI = [["ardesia", "Ardesia (nero, grafite, arancio)", ["#0a0a0b", "#ff7a1a", "#e8c9a0"]], ["rosso", "Nero e rosso", ["#0E0E10", "#D00000", "#F3F3F4"]], ["carta", "Carta e inchiostro", ["#f5f1e8", "#1f3a5f", "#1d2430"]],
  ["notte", "Notte e ambra", ["#0b1220", "#f0a500", "#eef2fa"]], ["salvia", "Salvia e terracotta", ["#eef1ea", "#c0603a", "#4f6b4a"]],
  ["grafite", "Grafite e oro", ["#17181b", "#c9a45c", "#f1efe9"]], ["laguna", "Laguna", ["#f2f7f8", "#0f6e7a", "#14262b"]]];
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
          st: l.st ?? (["scartato", "sopralluogo", "offerta"].includes(dec) ? dec : ""), note: l.note ?? "", visto: !!l.visto};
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
  $("#counts").innerHTML = `<span><b>${dv}</b> da vedere</span><span><b>${vi}</b> visti</span><span><b>${fa}</b> preferiti</span><span><b>${sc}</b> scartati</span>` + (nu ? `<span><b>${nu}</b> nuovi</span>` : "");
}

// ---------- mappa ----------
let PAL = ["#5c5c64", "#7c4a50", "#b0303b", "#D00000"], LINEA = "#0E0E10", INK = "#F3F3F4";
function leggiTema() { const cs = getComputedStyle(document.documentElement), g = v => cs.getPropertyValue(v).trim();
  PAL = [g("--s1"), g("--s2"), g("--s3"), g("--s4")]; LINEA = g("--bg"); INK = g("--ink"); }
const colore = p => p >= 70 ? PAL[3] : p >= 55 ? PAL[2] : p >= 40 ? PAL[1] : PAL[0];
function initMap() {
  if (!window.L) { $("#map").innerHTML = '<p class="empty">Mappa non disponibile.</p>'; return; }
  map = L.map("map", {preferCanvas: true, renderer: L.canvas({tolerance: 10}), attributionControl: false, zoomSnap: .5}).setView([45.4, 9.6], 7);
  // Mappa OpenStreetMap (gratuita, senza chiave); il colore lo da' il tema (un solo filtro su tutto il livello, non tessera per tessera).
  // keepBuffer basso e niente aggiornamenti durante lo zoom: molta meno memoria sul tablet.
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom: 19, keepBuffer: 1, updateWhenZooming: false, updateWhenIdle: true}).addTo(map);
  L.control.attribution({prefix: false}).addAttribution('&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>').addTo(map);
  layer = L.layerGroup().addTo(map);
}
function stile(d) {
  const e = eff(d), c = e.st === "scartato" ? PAL[0] : colore(V(d).p || 0), sel = d.k === SEL;
  return {radius: sel ? 14 : e.fav ? 12 : d.sl ? 10 : 8, color: sel || e.fav ? INK : LINEA, weight: sel ? 4 : e.fav ? 3 : 1.5, fillColor: c, fillOpacity: e.visto ? .45 : .92};
}
function marker(d) {
  let m = markers[d.k];
  if (!m) {
    m = L.circleMarker([d.lat, d.lon], stile(d));
    m.bindTooltip(() => { const v = V(d); return `<b>${esc(d.com)}</b> · ${v.p ?? ""} pt<br>${eur(v.costo)} · sconto ${pct(v.sconto)}`; }, {direction: "top", offset: [0, -8]});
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
    co = val("conc"), lq = +val("liqf") || 0, sl = $("#sl").checked, om = $("#omi").checked, maxM = [0, 6, 9, 12][lq], lc = val("locf"), rd = val("roundf");
  return D.filter(d => { const v = V(d); return inView(d, VIEW) && (!r || d.reg === r) && (!pv || d.prov === pv) && (!cm || (v.costo != null && v.costo <= cm))
    && (v.p || 0) >= pm && (!co || d.conc === co) && (!sl || d.sl) && (!om || d.val === "OMI")
    && (!rd || (rd === "r" ? (d.nprec || 0) >= 1 : rd === "4" ? (d.nprec || 0) >= 3 : (d.nprec || 0) + 1 === +rd))
    && (!lc || (d.loc && (lc === "vac" ? d.loc.tipi.length : d.loc.tipi.includes(lc))))
    && (!maxM || (d.liq && d.liq.mesi_max <= maxM))
    && (!q || (d._t || (d._t = [d.com, d.ind, d.id, d.note, d.prov, d.reg].join(" ").toLowerCase())).includes(q) || (eff(d).note || "").toLowerCase().includes(q)); });
}
function ordina(a) {
  const f = {p: d => -(d.p || 0), sconto: d => -(d.sconto ?? -9), costo: d => d.costo ?? 1e12, gg: d => d.gg ?? 1e9,
    marg: d => -(d.marg ?? -1e12), rend: d => -(d.rend ?? -9), liq: d => d.liq ? d.liq.mesi_max : 99}[val("ord")];
  const k = d => f(V(d));
  return a.sort((x, y) => k(x) - k(y));
}
const LOCN = {mare: "🏖 mare", lago: "⛵ lago", montagna: "⛰ montagna"};
function card(d0) {
  const d = V(d0), e = eff(d0), sc = (d.p || 0) >= 70 ? "s3" : (d.p || 0) >= 55 ? "s2" : "s1", tg = [];
  if (NEW.has(d.k)) tg.push('<span class="pill new">nuovo</span>');
  if (e.fav) tg.push('<span class="pill fav">⭐ preferito</span>');
  if (e.st) tg.push(`<span class="pill ${e.st === "scartato" ? "red" : "fav"}">${esc(e.st)}</span>`);
  if (d.sl) tg.push('<span class="pill">shortlist</span>');
  tg.push(`<span class="pill${(d.nprec || 0) >= 1 ? " loc" : ""}">${(d.nprec || 0) + 1}ª asta${d.rib > 0.05 ? " · −" + Math.round(d.rib * 100) + "%" : ""}</span>`);
  if (d.loc) d.loc.tipi.forEach(t => tg.push(`<span class="pill loc">${LOCN[t]}</span>`));
  if (d.sfOn) tg.push(`<span class="pill fav">stato tuo: ${esc(d.lav)}</span>`);
  if (d.nf) tg.push(`<span class="pill">📷 ${d.nf}</span>`);
  if (d.liq) tg.push(`<span class="pill ${["poco liquido", "illiquido"].includes(d.liq.classe) ? "red" : ""}">rivendita ${d.liq.mesi_min}-${d.liq.mesi_max} mesi</span>`);
  tg.push(`<span class="pill ${d.conc === "alta" ? "red" : ""}">concorrenza ${esc(d.conc || "n.d.")}</span>`);
  if (d.occ !== "n.d.") tg.push(`<span class="pill ${d.occ.startsWith("occ") ? "red" : ""}">${esc(d.occ)}</span>`);
  if (d.dv) tg.push('<span class="pill red">da verificare</span>');
  if (d.perizia) tg.push(`<span class="pill">perizia letta${d.nl ? " · da rivedere" : ""}</span>`);
  const gg = d.gg == null ? "" : d.gg <= 14 ? `<span class="v red">${d.gg} gg</span>` : `<span class="v">${d.gg} gg</span>`;
  const b = (a, t, on, cls = "") => `<button data-a="${a}" class="${cls}${on ? " on" : ""}">${t}</button>`;
  return `<article class="c${e.visto ? " visto" : ""}${e.st === "scartato" ? " scart" : ""}${d.k === SEL ? " sel" : ""}" data-k="${esc(d.k)}">
  <div class="hd"><div class="score ${sc}">${d.p ?? ""}</div><div class="tt"><div class="t">${e.fav ? "⭐ " : ""}${esc(d.com)} <span class="sub">(${esc(d.prov)})</span></div>
  <div class="addr">${esc(d.ind || "indirizzo non indicato")}${d.mq ? " · " + d.mq + " mq" : ""}</div></div></div>
  <div class="nums"><div><span class="k">Offerta minima</span><span class="v">${eur(d.om)}</span></div><div><span class="k">Costo totale stimato</span><span class="v">${eur(d.costo)}</span></div>
  <div><span class="k">Sconto sul mercato</span><span class="v">${pct(d.sconto)}</span></div><div><span class="k">Asta · termine</span><span class="v">${esc(dt(d.asta))}</span>${gg}</div></div>
  <div class="tags">${tg.join("")}</div>
  <div class="acts">${b("pc", "Pro e contro")}${b("fav", e.fav ? "⭐ Preferito" : "☆ Preferito", e.fav)}${b("sopralluogo", "Sopralluogo", e.st === "sopralluogo")}${b("offerta", "Offerta", e.st === "offerta")}
  ${e.st === "scartato" ? b("rimetti", "Rimetti in lista") : b("scartato", "Scarta")}${b("visto", e.visto ? "✓✓ Visto" : "✓✓ Segna visto", e.visto, "vis")}</div>
  <div class="slot"></div></article>`;
}
function it(k, v, f, cls) { return `<div class="it ${cls || ""}"><div class="k">${k}</div><div class="v">${v}</div>${f ? `<div class="f">${esc(f)}</div>` : ""}</div>`; }
function pres(d, k, nome) { const x = d.imm[k]; return x ? it(nome, x.v ? "sì" : "no", x.f, x.v ? "yes" : "no") : ""; }
const opt = (nome, x, fmt = v => esc(v)) => x ? it(nome, fmt(x.v), x.f) : "";
function procontro(d) {
  return `<div class="pc"><div class="pro"><h4>Pro (${d.pro.length})</h4><div class="kw">${d.pro.map(x => `<span>${esc(x)}</span>`).join("") || '<span>nessuno evidente</span>'}</div></div>
  <div class="con"><h4>Contro (${d.contro.length})</h4><div class="kw">${d.contro.map(x => `<span>${esc(x)}</span>`).join("") || "<span>nessuno evidente</span>"}</div></div></div>`;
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
const img = (u, w) => `https://wsrv.nl/?url=${encodeURIComponent(u)}&w=${w}&output=jpg&q=78`;
function fotoSec(d) {
  const f = d.foto || [];
  if (!f.length) return "";
  return `<div class="sec"><h3>Foto · ${f.length}</h3><div class="gal">${f.map((u, i) => `<button data-a="foto" data-i="${i}" aria-label="foto ${i + 1}"><img loading="lazy" decoding="async" src="${img(u, 480)}" alt="" onerror="this.closest('.gal').dataset.err=1;this.parentNode.remove()"></button>`).join("")}</div>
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
  return `<div class="sec"><h3>Stato dell'immobile e lavori</h3>
  <div>${st ? `Dalla perizia: <b>${esc(st.v)}</b> <span class="sub">(${esc(st.f)})</span>` : '<span class="sub">Stato non trovato nei documenti.</span>'}</div>
  ${st && st.prove && st.prove.length ? `<ul class="prove">${st.prove.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
  <div style="margin-top:8px">Lavori stimati: <b>${eur(d.clav)}</b> <span class="sub">(${d.sfOn ? "con lo stato scelto da te" : esc(d0.lavw || d0.lav || "")}${d0.lavmq != null && !d.sfOn ? ", " + d0.lavmq + " €/mq + 20% imprevisti" : ""})</span></div>
  ${d0.sv ? `<p class="nota">Hai visto le foto? Scegli tu lo stato: costi, margine e punteggio si ricalcolano subito.</p><div class="statof">${b}${sf ? '<button data-a="sf" data-l="">automatico</button>' : ""}</div>` : '<p class="nota">Senza superficie o valori OMI il calcolo dei lavori non è possibile.</p>'}</div>`;
}
// Storia del prezzo e prossima asta: se va deserta il giudice puo' ribassare fino a 1/4 (art. 591 c.p.c.)
function storiaSec(d) {
  const st = (d.storia || []).map(([t, p]) => ({t, p})).concat(d.pb ? [{t: d.asta, p: d.pb, ora: 1}] : []);
  if (!d.pb) return "";
  const max = Math.max(...st.map(x => x.p)), nx = d.pb * 0.75;
  const riga = (x, i) => `<tr${x.ora ? ' class="big"' : ""}><td>${i + 1}ª asta · ${esc(dt(x.t))}</td><td><span class="hbar"><i style="width:${Math.round(x.p / max * 100)}%"></i></span>${eur(x.p)}</td></tr>`;
  return `<div class="sec"><h3>Storia del prezzo</h3><table class="kv">${st.map(riga).join("")}
  <tr><td>Se va deserta, ${st.length + 1}ª asta (stima)</td><td>prezzo base ~${eur(nx)} · offerta min. ~${eur(nx * 0.75)}</td></tr></table>
  <p class="nota">Ribasso tipico del 25% a ogni asta deserta (art. 591 c.p.c.); il giudice può decidere un ribasso minore.${st.length > 1 ? ` Dal primo prezzo: −${Math.round((1 - d.pb / max) * 100)}%.` : ""}</p></div>`;
}
// Confronto con gli annunci: solo link a ricerche già impostate (nessuna lettura automatica dei portali)
function annunciSec(d) {
  const slug = (d.com || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/'/g, "-").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const mq = d.mq ? `&superficieMinima=${Math.round(d.mq * 0.8)}&superficieMassima=${Math.round(d.mq * 1.2)}` : "";
  const im = `https://www.immobiliare.it/vendita-case/${slug}/?criterio=rilevanza${mq}`;
  const ig = `https://www.idealista.it/vendita-case/${slug}/`;
  const go = `https://www.google.com/search?q=${encodeURIComponent(`case in vendita ${d.com} ${d.ind || ""} ${d.mq ? Math.round(d.mq) + " mq" : ""}`)}`;
  return `<div class="sec"><h3>Confronta con gli annunci</h3><div class="links" style="margin-top:0"><a href="${im}" target="_blank" rel="noopener">Immobiliare.it${d.mq ? ` · ${Math.round(d.mq * 0.8)}-${Math.round(d.mq * 1.2)} mq` : ""}</a><a href="${ig}" target="_blank" rel="noopener">Idealista</a><a href="${go}" target="_blank" rel="noopener">Google</a></div>
  <p class="nota">I portali mostrano prezzi richiesti, di solito 10-25% sopra i prezzi di vendita reali (OMI). Valore dopo i lavori qui: ${d.epost ? num(d.epost) + " €/mq" : "n.d."}.</p></div>`;
}
function locSec(d) {
  const l = d.loc; if (!l) return "";
  const t = l.tipi.length ? l.tipi.map(x => LOCN[x]).join(" · ") : "nessuna (né mare, né lago, né montagna)";
  return `<div class="sec"><h3>Località</h3><div><b>${t}</b></div><div class="sub">Quota del centro del comune: ${l.alt ?? "n.d."} m · costa a ${l.mare_km ?? "n.d."} km · ${esc(l.lago || "lago")} a ${l.lago_km ?? "n.d."} km${d.geo === "indirizzo" || d.geo === "pvp" ? "" : " (distanze dal centro del comune)"}</div></div>`;
}
function dettaglio(d0) {
  const d = V(d0), e = eff(d0), o = d.omi, l = d.liq, I = d.imm || {};
  const mapsUrl = d.mapq ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(d.mapq) : d.lat != null ? `https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lon}` : null;
  const sv = d.lat != null ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${d.lat},${d.lon}` : null;
  const tr = (k, v, big) => `<tr${big ? ' class="big"' : ""}><td>${k}</td><td>${v}</td></tr>`;
  return `<div class="det">
  <div class="sec"><h3>Pro e contro</h3>${procontro(d)}</div>
  ${fotoSec(d)}${statoSec(d0)}
  <div class="sec"><h3>I numeri</h3><table class="kv">${tr("Aggiudicazione attesa", eur(d.agg))}${tr("Valore attuale (OMI min.)", eur(d.vatt))}${tr("Valore dopo i lavori", eur(d.vpost))}
  ${d.stima ? tr("Stima del perito", eur(d.stima)) : ""}${tr("Lavori (" + esc(d.lav || "n.d.") + ")", eur(d.clav))}${tr("Costo totale stimato", eur(d.costo), 1)}${tr("Margine flip", eur(d.marg) + " · ROI " + pct(d.roi))}
  ${tr("Rendimento netto affitto", pct(d.rend))}${tr("Prezzo massimo d'offerta, flip", eur(d.pmf), 1)}${tr("Prezzo massimo d'offerta, affitto", eur(d.pma), 1)}
  ${tr("Strategia consigliata", esc(d.strat || "n.d."))}</table>${d.val !== "OMI" ? '<p class="sub">Superficie non trovata: i valori di mercato non si possono calcolare. Il prezzo al metro di zona è qui sotto; la superficie è nella perizia.</p>' : ""}</div>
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
  ${storiaSec(d)}${annunciSec(d)}${locSec(d)}
  <div class="sec"><h3>Tempo di rivendita</h3>${l ? `<div><b>${l.mesi_min}-${l.mesi_max} mesi</b> stimati · mercato <b>${esc(l.classe)}</b>${l.taglia ? " · comune di taglia " + esc(l.taglia) : ""}</div>
  <div class="bar"><i style="width:${Math.round(l.punteggio * 100)}%"></i></div><div class="sub">${(l.motivi || []).map(esc).join(" · ")}</div>
  <div class="sub">Il flip è calcolato con ${d.mflip || 9} mesi di detenzione. Fonte: ${esc(l.fonte)}.</div>` : '<span class="sub">Dati di compravendita non disponibili per questo comune.</span>'}</div>
  <div class="sec"><h3>Mercato di zona (OMI)</h3>${o && o.min ? `<table class="kv">${tr("Vendita", `${num(o.min)}-${num(o.max)} €/mq`)}${o.lmin ? tr("Affitto", `${o.lmin}-${o.lmax} €/mq al mese`) : ""}
  ${o.omin ? tr("Vendita, stato ottimo", `${num(o.omin)}-${num(o.omax)} €/mq`) : ""}
  ${d.epost ? tr("Usato per il valore dopo i lavori", `${num(d.epost)} €/mq · ${esc(d.fpost || "")}`) : ""}
  ${d.eperito ? tr("Stima del perito", `${num(d.eperito)} €/mq`) : ""}
  ${tr("Zona", `${esc(o.zona || "media del comune")} · ${esc(o.tip || "")}`)}${tr("Fonte", `OMI ${esc(o.sem || "")}, ${o.prec === "zona" ? "zona esatta" : "media comunale"}`)}</table>` : '<span class="sub">Quotazioni OMI non disponibili per questo comune.</span>'}</div>
  <div class="sec"><h3>L'asta</h3><table class="kv">${tr("Data asta", esc(dt(d.asta)))}${tr("Termine offerte", esc(dt(d.term)))}${tr("Prezzo base", eur(d.pb))}${tr("Offerta minima", eur(d.om))}
  ${tr("Aste precedenti", (d.nprec ?? 0) + " · ribasso " + pct(d.rib))}${tr("Concorrenza attesa", esc(d.conc || "n.d."))}${tr("Procedura", `${esc(d.trib || "")} · RGE ${esc(d.rge || "")} · lotto ${esc(d.lotto || "")}`)}</table>
  ${d.mot.length ? `<p class="sub">${d.mot.map(esc).join(" · ")}</p>` : ""}</div>
  <div class="sec"><h3>Contatti</h3>${d.cont.length ? d.cont.map(c => `<div class="contact"><b>${esc(c.ruolo)}</b><span>${esc(c.nome)}</span>
  ${c.email ? `<a href="${mailto(c, d)}">${esc(c.email)}</a><a href="${mailto(c, d)}">✉ Chiedi foto e info</a>` : ""}${c.tel ? `<a href="tel:${esc(c.tel)}">${esc(c.tel)}</a>` : ""}${c.visite ? '<span class="pill">gestisce le visite</span>' : ""}</div>`).join("")
  : '<span class="sub">Contatti non indicati sul PVP: sono nell\'avviso di vendita.</span>'}</div>
  <div class="sec"><h3>Le mie note</h3><textarea data-a="note" placeholder="Salvate su questo dispositivo">${esc(e.note)}</textarea>
  ${d.note || d.dec ? `<p class="sub">Dall'Excel: ${esc(d.dec || "")} ${esc(d.note || "")}</p>` : ""}</div>
  <div class="links"><a href="${esc(d.url)}" target="_blank" rel="noopener">Annuncio PVP</a>${mapsUrl ? `<a href="${mapsUrl}" target="_blank" rel="noopener">Google Maps</a>` : ""}${sv ? `<a href="${sv}" target="_blank" rel="noopener">Street View</a>` : ""}</div>
  <details class="sec"><summary>Descrizione completa dal PVP</summary><p class="desc">${esc(d.desc)}</p></details></div>`;
}
let io = null;
function render() {
  LIST = ordina(filtrati()); SHOWN = 0;
  $("#list").innerHTML = LIST.length ? "" : `<p class="empty">Nessun lotto in questa vista${VIEW === "davedere" ? ": li hai visti tutti" : ""}.</p>`;
  more(); counts(); drawMap(); info(); fabs();
}
function info() {   // quanti lotti si vedono e quali filtri li stanno nascondendo
  const nomi = {q: "ricerca", reg: "regione", prov: "provincia", cmax: "costo max", pmin: "punteggio min", conc: "concorrenza",
    liqf: "rivendita", locf: "località", roundf: "numero d'asta", sl: "solo shortlist", omi: "solo con valore di mercato"};
  const att = Object.keys(nomi).filter(i => { const e = $("#" + i); return e.type === "checkbox" ? e.checked : e.value; }).map(i => nomi[i]);
  if (VIEW === "scad") { $("#info").innerHTML = ""; return; }
  $("#info").innerHTML = `${LIST.length} lotti in questa vista` + (att.length ? ` · filtri attivi: ${att.join(", ")} <button id="azz">Azzera</button>` : "");
  const b = $("#azz"); if (b) b.onclick = () => $("#resetFiltri").click();
}
function more() {
  const pezzo = LIST.slice(SHOWN, SHOWN + PAGE); SHOWN += pezzo.length;
  $(".more")?.remove();
  $("#list").insertAdjacentHTML("beforeend", pezzo.map(card).join("") + (SHOWN < LIST.length ? '<div class="more"></div>' : ""));
  const s = $(".more"); if (s) { io = io || new IntersectionObserver(en => { if (en[0].isIntersecting) more(); }, {rootMargin: "600px"}); io.disconnect(); io.observe(s); }
}
function refreshCard(k) {
  const el = document.querySelector(`.c[data-k="${CSS.escape(k)}"]`); if (!el) return;
  const open = !!el.querySelector(".det"), d = BYK[k];
  if (!inView(d, VIEW)) { el.remove(); LIST = LIST.filter(x => x.k !== k); SHOWN = Math.max(0, SHOWN - 1); }
  else { el.outerHTML = card(d); if (open) apri(k, false); }
  d._vk = null;
  if (markers[k]) { if (inView(d, VIEW)) markers[k].setStyle(stile(d)); else layer.removeLayer(markers[k]); }
  counts();
}
let SEL = null;
const cardEl = k => document.querySelector(`.c[data-k="${CSS.escape(k)}"]`);
// Scroll affidabile: le card fuori schermo hanno un'altezza stimata (content-visibility), quindi dopo il primo salto
// si corregge la posizione finche' la card non e' davvero in cima (prima a volte si fermava a meta' lista).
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
  let el = cardEl(k);
  if (!el && scroll) {
    const i = LIST.findIndex(x => x.k === k);
    if (i < 0) { toast("Questo lotto è nascosto dai filtri o dalla vista attuale"); return; }
    while (SHOWN <= i) more();
    el = cardEl(k);
  }
  if (!el) return;
  seleziona(k); el.classList.add("sel");
  const slot = el.querySelector(".slot");
  if (!slot.querySelector(".det .grid")) { slot.innerHTML = '<div class="det"><p class="sub">Carico la scheda…</p></div>'; if (scroll) vaiA(el); await det(BYK[k]); slot.innerHTML = dettaglio(BYK[k]); }
  if (scroll) vaiA(el);
}
$("#list").addEventListener("click", ev => {
  const c = ev.target.closest(".c"); if (!c) return; const k = c.dataset.k, d = BYK[k];
  const b = ev.target.closest("button[data-a]");
  if (b) {
    const e = eff(d), a = b.dataset.a, prima = {...(S[k] || {})};
    const undo = () => { S[k] = prima; LS.set("as-stato", S); render(); };
    if (a === "pc") { const slot = c.querySelector(".slot"); if (slot.innerHTML) { slot.innerHTML = ""; return; } det(d).then(() => { slot.innerHTML = `<div class="det"><div class="sec">${procontro(d)}</div></div>`; }); return; }
    if (a === "foto") { lightbox(d, +b.dataset.i); return; }
    if (a === "sf") { save(k, {sf: b.dataset.l}); d._vk = null; refreshCard(k); toast(b.dataset.l ? `Stato «${b.dataset.l}»: numeri ricalcolati` : "Tornato alla stima automatica"); return; }
    if (a === "fav") save(k, {fav: !e.fav});
    else if (a === "visto") { save(k, {visto: !e.visto}); if (!e.visto) toast("Segnato come visto", undo); }
    else if (a === "rimetti") save(k, {st: ""});
    else { save(k, {st: e.st === a ? "" : a}); if (a === "scartato" && e.st !== a) toast("Scartato: lo ritrovi in «Scartati»", undo); }
    refreshCard(k); return;
  }
  if (ev.target.closest("a,textarea,summary,.det")) return;
  if (!ev.target.closest(".hd,.nums,.tags")) return;
  const slot = c.querySelector(".slot");
  if (slot.querySelector(".det .grid")) { slot.innerHTML = ""; c.classList.remove("sel"); return; }
  slot.innerHTML = ""; apri(k, false);
  const m = markers[k]; if (m && map) { map.setView(m.getLatLng(), Math.max(map.getZoom(), 13), {animate: false}); m.openTooltip(); }
});
let ntm = null;
$("#list").addEventListener("input", ev => { const t = ev.target; if (t.dataset.a !== "note") return; clearTimeout(ntm); ntm = setTimeout(() => save(t.closest(".c").dataset.k, {note: t.value}), 400); });

// ---------- scadenze, viste, filtri ----------
function scad() {
  const a = D.filter(d => { const e = eff(d); return d.gg != null && d.gg >= 0 && d.gg <= 30 && e.st !== "scartato" && (e.fav || d.sl || ["sopralluogo", "offerta"].includes(e.st)); }).sort((x, y) => x.gg - y.gg);
  $("#scadb").innerHTML = a.length ? a.map(d => { const e = eff(d); return `<tr data-k="${esc(d.k)}"><td class="${d.gg <= 14 ? "urg" : ""}">${d.gg}</td><td>${esc(dt(d.term))}</td><td>${e.fav ? "⭐ " : ""}${esc(d.com)} (${esc(d.prov)})</td><td class="n">${eur(d.om)}</td><td>${esc(e.st || (d.sl ? "shortlist" : ""))}</td></tr>`; }).join("")
    : '<tr><td colspan="5" class="sub">Nessuna scadenza nei prossimi 30 giorni.</td></tr>';
}
$("#scadb").addEventListener("click", ev => { const tr = ev.target.closest("tr[data-k]"); if (!tr) return; vista("tutti"); apri(tr.dataset.k, true); });
function vista(v) {
  document.querySelectorAll("#views button").forEach(x => x.classList.toggle("on", x.dataset.v === v));
  const sc = v === "scad"; $("#vlotti").hidden = sc; $("#filtri").hidden = sc; $("#scad").hidden = !sc;
  if (sc) { scad(); return; }
  VIEW = v; LS.set("as-vista", v); fitNext = true; render(); if (map) setTimeout(() => map.invalidateSize(), 50);
}
document.querySelectorAll("#views button").forEach(b => b.onclick = () => vista(b.dataset.v));
function fillProv() { const r = val("reg"), s = $("#prov"), cur = s.value; s.length = 1;
  [...new Set(D.filter(d => !r || d.reg === r).map(d => d.prov).filter(Boolean))].sort().forEach(p => s.add(new Option(p, p))); s.value = cur; }
const FILTRI = ["q", "reg", "prov", "cmax", "pmin", "conc", "locf", "roundf", "liqf", "ord", "sl", "omi"];
let tmr = null;
FILTRI.forEach(i => $("#" + i).addEventListener(i === "q" || i === "cmax" || i === "pmin" ? "input" : "change", () => {
  clearTimeout(tmr);
  tmr = setTimeout(() => {
    if (i === "reg") fillProv();
    fitNext = ["reg", "prov", "q"].includes(i); render();
    const f = {}; FILTRI.forEach(j => { const e = $("#" + j); f[j] = e.type === "checkbox" ? e.checked : e.value; }); LS.set("as-filtri", f);
  }, i === "q" ? 220 : 60);
}));
$("#resetFiltri").onclick = () => { FILTRI.forEach(i => { const e = $("#" + i); if (e.type === "checkbox") e.checked = false; else e.value = i === "ord" ? "p" : ""; }); LS.set("as-filtri", {}); fillProv(); fitNext = true; render(); };
$("#menuBtn").onclick = () => { $("#menu").hidden = !$("#menu").hidden; const v = Object.values(S);
  $("#statoLocale").textContent = `Su questo dispositivo: ${v.filter(x => x.fav).length} preferiti, ${v.filter(x => x.visto).length} visti, ${v.filter(x => x.st === "scartato").length} scartati, ${v.filter(x => x.note).length} note.`; };
$("#exp").onclick = () => {
  const lotti = {};
  for (const d of D) { const l = S[d.k]; if (l && (l.fav !== undefined || l.st !== undefined || l.note || l.visto || l.sf !== undefined)) lotti[d.k] = {id: d.id, comune: d.com, fav: !!l.fav, stato: l.st || "", note: l.note || "", visto: !!l.visto, ...(l.sf !== undefined ? {sf: l.sf} : {}), ts: l.ts}; }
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
      S[k] = {...cur, fav: !!l.fav, st: l.stato || undefined, note: l.note || cur.note, visto: l.visto || cur.visto, ...(l.sf !== undefined ? {sf: l.sf} : {}), ts: l.ts || cur.ts}; n++;
    }
    LS.set("as-stato", S); D.forEach(d => d._vk = null); render(); toast(`${n} lotti ripristinati dal backup`);
  } catch (e) { toast("File di backup non valido"); }
  ev.target.value = "";
};
addEventListener("online", () => $("#off").hidden = true); addEventListener("offline", () => $("#off").hidden = false);

async function start() {
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}   // chiede ad Android di non cancellare i dati locali
  initMap();
  fetch("dati.json?probe=" + Date.now(), {method: "HEAD", cache: "no-store"}).then(r => { $("#off").hidden = r.ok; }).catch(() => { $("#off").hidden = false; });
  let j;
  try { j = await (await fetch("dati.json", {cache: "no-store"})).json(); }
  catch (e) { $("#agg").textContent = "dati non disponibili: apri l'app una volta con internet"; return; }
  D = j.lotti; AGG = j.agg; NB = j.nb || 40; D.forEach(d => { BYK[d.k] = d; d.imm = d.imm || {}; d.probl = d.probl || []; d.pro = d.pro || []; d.contro = d.contro || []; d.cont = d.cont || []; });
  $("#agg").textContent = "dati del " + AGG;
  const cur = LS.get("as-keys-cur", null);
  if (!cur || cur.agg !== AGG) { if (cur) LS.set("as-keys-prev", cur.keys); LS.set("as-keys-cur", {agg: AGG, keys: D.map(d => d.k)}); }
  const prev = LS.get("as-keys-prev", null); const pv = new Set(prev || []);
  NEW = new Set(prev ? D.map(d => d.k).filter(k => !pv.has(k)) : []);
  [...new Set(D.map(d => d.reg).filter(Boolean))].sort().forEach(r => $("#reg").add(new Option(r, r)));
  const f = LS.get("as-filtri", {});
  FILTRI.forEach(i => { if (f[i] === undefined) return; const e = $("#" + i); if (e.type === "checkbox") e.checked = f[i]; else if (i !== "prov") e.value = f[i]; });
  fillProv(); if (f.prov) $("#prov").value = f.prov;
  vista(LS.get("as-vista", "davedere") === "scad" ? "davedere" : LS.get("as-vista", "davedere"));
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
tema(LS.get("as-tema2", "ardesia"));
// ---------- pulsanti su/giu' ----------
let mapVis = true, selVis = false, selIO = null;
function fabs() {
  $("#fabMap").hidden = scrollY < 500;
  $("#fabSel").hidden = !SEL || selVis || $("#vlotti").hidden || !cardEl(SEL);
  if (selIO) { selIO.disconnect(); const el = SEL && cardEl(SEL); if (el) selIO.observe(el); }
}
if ("IntersectionObserver" in window) {
  new IntersectionObserver(en => { mapVis = en[0].isIntersecting; fabs(); }, {threshold: .15}).observe($("#map"));
  selIO = new IntersectionObserver(en => { selVis = en[0].isIntersecting; fabs(); });
}
$("#fabMap").onclick = () => window.scrollTo(0, 0);
$("#fabSel").onclick = () => { const el = SEL && cardEl(SEL); if (el) vaiA(el); };
let ytm = null;
let fabUp = false;
addEventListener("scroll", () => { const up = scrollY >= 500; if (up !== fabUp) { fabUp = up; fabs(); } clearTimeout(ytm); ytm = setTimeout(() => sessionStorage.setItem("as-y", String(Math.round(scrollY))), 300); }, {passive: true});
if ("serviceWorker" in navigator) {   // quando arriva una versione nuova dell'app, ricarica una volta da sola
  const primo = !navigator.serviceWorker.controller; let ric = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!primo && !ric) { ric = true; location.reload(); } });
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
start();
window.AS = {markers: () => markers, LIST: () => LIST, layer: () => layer, V, apri};   // solo per i test automatici
}
