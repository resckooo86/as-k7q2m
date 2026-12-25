// Valutazione di un lotto: gemella di astescout/valuation.py (valuta). Se cambi una formula qui, cambiala anche la':
// tests/test_parita.py controlla che i due diano gli stessi numeri su tutti i lotti.
const Valuta = (() => {
  const ZG = Array.from({length: 15}, (_, i) => (i - 7) / 2);
  function interp(pts, x) {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
    }
    return pts[pts.length - 1][1];
  }
  function ncdf(x) {
    const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z);
    const e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
    return x >= 0 ? 0.5 * (1 + e) : 0.5 * (1 - e);
  }
  // domanda degli altri offerenti: mediana ~63% del valore, abbassata da ogni asta gia' deserta
  function domanda(vm, par, V) {
    const m = Math.log(Math.max(V, 1) * par.kw) + (vm.sh || 0), a = par.sw * Math.sqrt(par.rho), b = par.sw * Math.sqrt(1 - par.rho);
    const lh = (vm.ho || []).map(Math.log);
    let w = ZG.map(z => { let p = Math.exp(-z * z / 2); for (const h of lh) p *= Math.max(1e-9, ncdf((h - m - a * z) / b)); return p; });
    const t = w.reduce((s, x) => s + x, 0);
    w = w.map(x => x / t);
    return {w, m, a, b, ez: w.reduce((s, x, i) => s + x * ZG[i], 0)};
  }
  function quota(dom, x) {   // probabilita' che nessun altro paghi piu' di x
    if (x <= 0) return 0;
    const lx = Math.log(x); let s = 0;
    for (let i = 0; i < ZG.length; i++) s += dom.w[i] * ncdf((lx - dom.m - dom.a * ZG[i]) / dom.b);
    return s;
  }
  function prezzoQ(vm, par, dom, q) {
    const om = vm.om;
    if (q <= quota(dom, om)) return om;
    let lo = 0, hi = 4;
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (quota(dom, om * Math.exp(m)) < q) lo = m; else hi = m; }
    return om + par.th * (om * Math.exp((lo + hi) / 2) - om);
  }
  function calcola(vm, par, o = {}) {   // o: {lav, voto, pm, vp, P, soloOmi, verificato}
    const mq = vm.mq, lav = !!o.lav, pm = o.pm || vm.pm || null, om = vm.om;
    let B = vm.B, PL = vm.PL;
    if (pm && mq) { const rap = Math.min(B && PL ? PL / B : par.po, par.pr); B = pm * (1 - (vm.tt ?? par.tt)); PL = B * rap; }
    const auto = o.voto == null, v = auto ? vm.vo : o.voto;
    let eurLav = interp(par.lav, v);
    if (vm.st && auto) eurLav = Math.max(eurLav, par.str);
    const E = vm.E, vE = vm.vE;
    let O = null, vO = null, ratio = 1, lavori = 0;
    if (B) {
      const e = v <= 4 ? B * interp(par.sf, v) : B + (PL - B) * Math.min(1, v - 4);
      const al = vm.al || 0; O = mq * e + al; ratio = (mq * PL + al) / O; lavori = mq * eurLav * (1 + par.imp);
      vO = (pm ? o.vp || par.vpm : vm.vz) + vm.vq + (auto ? vm.vs : 0);
    }
    let w, l, varr, gap = null;
    const due = !!(O && E && !o.soloOmi && (!pm || o.vp));
    if (due) {
      w = vE / (vO + vE);
      l = w * Math.log(O) + (1 - w) * Math.log(E);
      varr = 1 / (1 / vO + 1 / vE) + w * (1 - w) * Math.max(0, Math.log(O / E) ** 2 - vO - vE); gap = O / E;
    } else if (O) { w = 1; l = Math.log(O); varr = vO; gap = E ? O / E : null; }
    else { w = 0; l = Math.log(E); varr = vE + 0.02; }
    varr += par.vcom;
    const peggio = due ? Math.min(1, Math.min(O, E) / Math.exp(l)) : Math.exp(-0.5 * Math.sqrt(varr));
    const sh2 = par.sw ** 2 * par.rho, l0 = l, peso = varr / (varr + sh2) * Math.sqrt(sh2);
    let ez = 0;
    if (vm.ho && vm.ho.length) {
      ez = Math.min(0, domanda(vm, par, Math.exp(l)).ez); l += peso * ez;
      const tetto = Math.log(4 * Math.min(...vm.ho));
      if (l > tetto) { l = tetto; varr += 0.06; }
    }
    // se la vinci al prezzo probabile, nessun altro la pagava di piu': il valore atteso scende un po' (A66)
    const dom = domanda(vm, par, Math.exp(l)), solo = quota(dom, om), Pv = Math.max(om, prezzoQ(vm, par, dom, 0.5 + solo / 2));
    const vinc = peso * Math.min(0, domanda({...vm, ho: [...(vm.ho || []), Pv]}, par, Math.exp(l0)).ez - ez);
    l += vinc;
    const va = Math.exp(l), vp = va * ratio, lv = lav ? lavori : 0;
    if (lav) varr += par.vlav;
    const sig = Math.sqrt(varr), valore = lav ? vp : va;
    const P = o.P != null ? o.P : Pv;
    const mesi = (lav ? vm.m1 : vm.m0) + vm.mx, mens = vm.cm + vm.ut + vm.im / 12, re = vm.re;
    const imp = p => Math.max(0.09 * (re ? re * 1.05 * 120 : p), 1000) + 100;
    const spese = vm.sp + vm.ar + vm.sa;
    const can = vm.ca * (lav ? 1 : Math.min(1, interp(par.sf, v))) * (O ? Math.min(1, va / O) : 1);
    const netto = can * (1 - par.sfa / 12) * (1 - par.ced) - vm.im - vm.cm * 12 * par.cq - can * par.man;
    const conto = (p, val = valore, extra = 0) => {
      const i = imp(p), det = mens * (mesi + extra), cf = p + i + spese + lv + det, vendita = val * (1 - par.cv);
      const tasse = par.tp * Math.max(0, vendita - (p + i + vm.sp + vm.sa + lv)), marg = vendita - cf - tasse, ca = p + i + spese + lv + mens * (vm.ma + vm.mx);
      return {imp: i, det, cf, tasse, marg, ca, roi: cf ? marg / cf : null, rend: ca ? netto / ca : null};
    };
    const bis = (ok, lo, hi, n) => { for (let i = 0; i < n; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } return lo; };
    const x = conto(P);
    const r = {P, va, vp, vinc: 1 - Math.exp(vinc), fonti: Math.exp(l0) * (lav ? ratio : 1), valore, lavori, lv, mesi, mens, spese, cvend: valore * par.cv, netto, canone: can, eur_mq: mq ? valore / mq : null, B, PL,
      O, E, w, gap, sig, lo: valore * Math.exp(-sig), hi: valore * Math.exp(sig), solo, ...x, sconto: 1 - x.cf / valore};
    const top = Math.max(valore, x.cf) * 6;
    r.pari = bis(y => conto(P, y).marg < 0, 0, top, 26);
    r.duro = conto(P, valore * (1 - par.dv), par.dm).marg;   // vendi peggio e piu' tardi
    const v20 = bis(y => conto(P, y).roi < par.tm, 0, top, 26);
    r.p20 = ncdf((Math.log(valore) - Math.log(v20)) / sig);
    r.p20b = ncdf((Math.log(valore * peggio) - Math.log(v20)) / sig);
    r.perdi = ncdf((Math.log(r.pari) - Math.log(valore)) / sig);
    r.roia = x.roi * 12 / mesi;
    const tetto = ok => ok(0) ? Math.floor(bis(ok, 0, Math.max(valore, 1000) * 2, 24) / 100) * 100 : 0;
    const prud = valore * Math.exp(-0.5 * sig);
    r.pmf = tetto(p => conto(p, prud).roi >= par.tm);
    r.pma = netto > 0 ? tetto(p => conto(p).rend >= par.tr) : 0;
    r.max = Math.max(r.pmf, r.pma);
    r.vinci = r.max >= om ? quota(dom, r.max) : 0;
    r.strat = [[lav ? "flip con lavori" : "flip com'è", x.roi >= par.tm], ["affitto", x.rend >= par.tr]].filter(z => z[1]).map(z => z[0]).join(" + ") || "nessuna sopra i target";
    if (vm.sl != null) {
      const k = par.w, cl = z => Math.max(0, Math.min(1, z)), aff = cl((x.rend - 0.04) / 0.05) * (1 - r.perdi);
      r.voci = {guadagno: k.guadagno * Math.max(0.65 * r.p20 + 0.35 * r.p20b, 0.85 * aff),
        roi: k.roi * Math.max(cl(r.roia / 0.80), 0.7 * cl(x.rend / 0.10) * (1 - r.perdi)),
        importo: k.importo * cl(Math.log(1 + Math.max(0, x.marg) / 5000) / Math.log(13)),
        vincibile: k.vincibile * r.vinci, liquidita: k.liquidita * vm.sl, rischio: k.rischio * vm.pr};
      const tot = Object.values(k).reduce((a, b) => a + b, 0), p = Math.round(1000 * Object.values(r.voci).reduce((a, b) => a + b, 0) / tot) / 10;
      r.p = vm.cap != null && !(o.verificato && vm.cap > 30) ? Math.min(p, vm.cap) : p;
    }
    r.vinciCon = X => X < om ? 0 : quota(dom, X);   // per il calcolatore: probabilita' di vincere offrendo fino a X
    r.prezzoMax = () => prezzoQ(vm, par, dom, 0.5 + solo / 2 + 0.35 * (1 - solo));
    r.prezzoA = q => prezzoQ(vm, par, dom, q);
    return r;
  }
  return {calcola, interp};
})();
if (typeof module !== "undefined") module.exports = Valuta;
