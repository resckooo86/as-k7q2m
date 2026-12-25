// Prezzi incollati dall'utente: legge il testo copiato da una pagina (annunci, valori dichiarati dell'Agenzia delle Entrate)
// o righe scritte a mano "125000 85" e ne ricava prezzo e superficie. Nessun collegamento ai siti: lavora solo sul testo incollato.
const Prezzi = (() => {
  const n = s => +s.replace(/[.\s\u00a0'](?=\d{3})/g, "").replace(",", ".");
  const med = a => { const b = [...a].sort((x, y) => x - y), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2; };
  const MESE = {gen: 1, feb: 2, mar: 3, apr: 4, mag: 5, giu: 6, lug: 7, ago: 8, set: 9, ott: 10, nov: 11, dic: 12};
  // ISTAT, prezzi delle abitazioni esistenti, media 2025 = 100: riporta a oggi il prezzo di una vendita passata (prima del 2023 si usa il 2023)
  const ISTAT = {2023: 93.9, 2024: 95.5, 2025: 100, 2026: 103.6}, OGGI = 104.3;
  const aOggi = anno => !anno || anno >= 2027 ? 1 : OGGI / ISTAT[Math.max(2023, anno)];
  const NUM = "\\d{1,3}(?:[.\\u00a0' ]\\d{3})+(?:,\\d{1,2})?|\\d+(?:,\\d{1,2})?";
  const RE = new RegExp([
    `(?<um>(?:€|euro)?\\s*(?:${NUM})\\s*(?:€|euro)?\\s*(?:/|al\\s+)\\s*(?:m²|m2|mq|metro))`,          // prezzo al metro: da non confondere
    `(?<mese>(?:€|euro)?\\s*(?:${NUM})\\s*(?:€|euro)?\\s*(?:/\\s*mese|al mese|mensil\\w*|/\\s*anno))`,      // affitti e spese
    `(?<cat>\\b[A-FC]\\s?/?\\s?0?(?:1[01]|[1-9])\\b(?!\\s*(?:m²|m2|mq|local|bagn|€)))`,                      // categoria catastale
    `(?<sup>(?:${NUM})\\s*(?:m²|m2|mq|metri quadr\\w+)(?!\\w)|\\b(?:mq|m²)\\s*(?:${NUM}))`,
    `(?<vani>\\d{1,2}(?:[.,]5)?\\s*vani)`,
    `(?<eur>(?:€|euro)\\s*(?:${NUM})|(?:${NUM})[ \\t\\u00a0]*(?:€|euro\\b)(?![ \\t\\u00a0]*\\d))`,
    `(?<data>\\b(?:0?[1-9]|1[0-2])\\s*/\\s*20[12]\\d\\b|\\b(?:gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\\.?\\s+20[12]\\d\\b)`,
    `(?<num>\\d{1,3}(?:\\.\\d{3})+(?:,\\d{2})?|\\b\\d{5,7}\\b)`].join("|"), "gi");

  function leggi(testo) {
    const tk = [];
    for (const m of (testo || "").slice(0, 400000).matchAll(RE)) {
      const g = m.groups, k = Object.keys(g).find(x => g[x]), v = g[k];
      if (k === "um" || k === "mese") continue;
      if (k === "cat") { if (/^[a-f]/i.test(v)) tk.push({k, v: v[0].toUpperCase()}); continue; }
      if (k === "data") { const y = +/20\d\d/.exec(v)[0], a = /^[a-z]{3}/i.exec(v), q = a ? MESE[a[0].toLowerCase()] : parseInt(v); tk.push({k, v: y, m: q}); continue; }
      if (k === "vani") { tk.push({k, v: 0}); continue; }
      const x = n(/\d[\d.\u00a0' ]*(?:,\d{1,2})?/.exec(v)[0].trim());
      tk.push({k: k === "num" ? "eur" : k, v: x, sicuro: k === "eur"});
    }
    // se il testo ha importi con il simbolo dell'euro, i numeri nudi (codici, visite, particelle) non sono prezzi
    const conEuro = tk.some(t => t.sicuro && t.v >= 5000), T = tk.filter(t => t.k !== "eur" || (t.v >= 5000 && t.v <= 5e6 && (t.sicuro || !conEuro)));
    let saltati = 0; const out = [];
    const primo = T.find(t => t.k === "eur" || t.k === "sup"), prezzoPrima = !primo || primo.k === "eur";
    let c = null;
    const chiudi = () => {
      if (!c) return;
      const casa = c.sup.filter(s => s.cat === "A"), nude = c.sup.filter(s => !s.cat), mq = casa.length ? casa.reduce((a, s) => a + s.v, 0) : nude.length ? nude[0].v : 0;
      const p = c.eur.length ? Math.min(...c.eur) : 0;      // due prezzi per lo stesso annuncio: quello vecchio e quello ribassato
      if (p && mq >= 20 && mq <= 600 && p / mq >= 100 && p / mq <= 15000) out.push({p, mq, ...(c.anno ? {a: c.anno} : {})});
      else if (p) saltati++;
      c = null;
    };
    const nuovo = () => ({eur: [], sup: [], cat: null, anno: null});
    for (const t of T) {
      if (t.k === "eur") {
        if (c && (prezzoPrima ? c.sup.length || c.vani : c.eur.length && c.chiusa)) chiudi();
        c = c || nuovo(); c.eur.push(t.v);
      } else if (t.k === "sup") {
        if (!prezzoPrima && c && c.eur.length) chiudi();
        if (prezzoPrima && !c) continue;
        c = c || nuovo(); c.sup.push({v: t.v, cat: c.cat}); c.cat = null;
      } else if (t.k === "cat") { if (c) c.cat = t.v; }
      else if (t.k === "vani") { if (c) c.vani = true; }
      else if (t.k === "data") { if (c && !c.anno && !(prezzoPrima && c.sup.length)) c.anno = t.v; else if (!c || prezzoPrima) var prossimo = t.v; }
      if (t.k === "eur" && prossimo && c && !c.anno) { c.anno = prossimo; prossimo = null; }
    }
    chiudi();
    if (!out.length) for (const r of (testo || "").split(/\n/)) {     // righe a mano: "125000 85"
      const x = [...r.matchAll(/\d[\d.]*(?:,\d+)?/g)].map(m => n(m[0])), p = x.find(v => v >= 5000 && v <= 5e6), mq = x.find(v => v >= 20 && v <= 600);
      if (p && mq && p / mq >= 100 && p / mq <= 15000) { const a = x.find(v => v >= 2015 && v <= 2030 && Number.isInteger(v)); out.push({p, mq, ...(a ? {a} : {})}); }
    }
    const visti = new Set(), lista = out.filter(x => { const k = x.p + "|" + x.mq; return !visti.has(k) && visti.add(k); }).slice(0, 80);
    return {lista, saltati};
  }
  // cp: [{t: "v" venduta | "a" annuncio, p, mq, a: anno}]. Da' il prezzo al metro per QUESTA casa in buono stato e quanto e' incerto.
  // Vendite e annunci sono case in stato qualunque: si riportano al buono stato con la stessa curva del modello (stato tipico par.vt)
  function sintesi(cp, mq, vm, par) {
    if (!cp || !cp.length || !mq) return null;
    const g = s => Math.exp(par.tg[0] * Math.log(s / 90) + par.tg[1] * Math.max(0, Math.log(s / 180)) + par.tg[2] * Math.max(0, Math.log(45 / s)));
    const tt = vm.tt ?? par.tt, sf = Valuta.interp(par.sf, par.vt), gr = {};
    let lw = 0, w = 0;
    for (const [t, base] of [["v", .02], ["a", .035]]) {
      const L = cp.filter(x => x.t === t); if (!L.length) continue;
      const l = L.map(x => Math.log(x.p / x.mq * (t === "v" ? aOggi(x.a) : 1 - tt) * g(mq) / g(x.mq))), m = med(l);
      const disp = l.length >= 4 ? Math.max(.15, 1.4826 * med(l.map(x => Math.abs(x - m)))) : .35, va = base + disp * disp / l.length;
      gr[t] = {n: L.length, e: Math.exp(m), grezzo: med(L.map(x => x.p / x.mq))}; lw += m / va; w += 1 / va;
    }
    const e = Math.exp(lw / w);      // €/mq netti di una casa di questa taglia, stato tipico, prezzi di oggi
    return {e, pm: e / sf / (1 - tt), vp: Math.min(.15, Math.max(par.vpm, 1 / w)), n: cp.length, ...gr};
  }
  return {leggi, sintesi, aOggi};
})();
if (typeof module !== "undefined") { module.exports = Prezzi; if (typeof Valuta === "undefined") globalThis.Valuta = require("./valuta.js"); }
