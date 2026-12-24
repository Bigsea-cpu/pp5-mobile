/* Primer Premier 5 Mobile - thermodynamics & primer search engine
   Formulas transcribed from the bundled Primer5.hlp, Appendix A.
   UMD wrapper so the engine can also be unit-tested with node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PP5Engine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var R = 1.987; // cal/(K*mol)
  // Breslauer 1986 nearest-neighbor: dH (kcal/mol), dS (cal/(K*mol)), keyed 5'->3'.
  var NN = {
    AA: [-9.1, -24.0], TT: [-9.1, -24.0], AT: [-8.6, -23.9], TA: [-6.0, -16.9],
    CA: [-5.8, -12.9], TG: [-5.8, -12.9], GT: [-6.5, -17.3], AC: [-6.5, -17.3],
    CT: [-7.8, -20.8], AG: [-7.8, -20.8], GA: [-5.6, -13.5], TC: [-5.6, -13.5],
    CG: [-11.9, -27.8], GC: [-11.1, -26.7], GG: [-11.0, -26.6], CC: [-11.0, -26.6]
  };
  // SantaLucia 1998 (modern standard); the desktop PP5 used Breslauer 1986.
  var NN_SANTALUCIA = {
    AA: [-7.9, -22.2], TT: [-7.9, -22.2], AT: [-7.2, -20.4], TA: [-7.2, -21.3],
    CA: [-8.5, -22.7], TG: [-8.5, -22.7], GT: [-8.4, -22.4], AC: [-8.4, -22.4],
    CT: [-7.8, -21.0], AG: [-7.8, -21.0], GA: [-8.2, -22.2], TC: [-8.2, -22.2],
    CG: [-10.6, -27.2], GC: [-9.8, -24.4], GG: [-8.0, -19.9], CC: [-8.0, -19.9]
  };
  var BASES = {
    A: 'A', C: 'C', G: 'G', T: 'T', R: 'AG', Y: 'CT', S: 'GC', W: 'AT',
    K: 'GT', M: 'AC', B: 'CGT', D: 'AGT', H: 'ACT', V: 'ACG', N: 'ACGT'
  };
  var CMP = { A: 'T', T: 'A', G: 'C', C: 'G', R: 'Y', Y: 'R', S: 'S', W: 'W',
    K: 'M', M: 'K', B: 'V', V: 'B', D: 'H', H: 'D', N: 'N' };
  var IUB = [
    ['A', 'A', '腺嘌呤 Adenine'], ['C', 'C', '胞嘧啶 Cytosine'], ['G', 'G', '鸟嘌呤 Guanine'], ['T', 'T', '胸腺嘧啶 Thymine'],
    ['R', 'A/G', '嘌呤 Purine'], ['Y', 'C/T', '嘧啶 Pyrimidine'], ['S', 'G/C', '强配对 Strong'], ['W', 'A/T', '弱配对 Weak'],
    ['K', 'G/T', '酮基 Keto'], ['M', 'A/C', '氨基 Amino'], ['B', 'C/G/T', '非 A'], ['D', 'A/G/T', '非 C'],
    ['H', 'A/C/T', '非 G'], ['V', 'A/C/G', '非 T'], ['N', 'A/C/G/T', '任意 Any']
  ];
  // Appendix C - amino acid symbols
  var AA = [
    ['A', 'Ala', '丙氨酸 Alanine'], ['R', 'Arg', '精氨酸 Arginine'], ['N', 'Asn', '天冬酰胺 Asparagine'],
    ['D', 'Asp', '天冬氨酸 Aspartic acid'], ['C', 'Cys', '半胱氨酸 Cysteine'], ['Q', 'Gln', '谷氨酰胺 Glutamine'],
    ['E', 'Glu', '谷氨酸 Glutamic acid'], ['G', 'Gly', '甘氨酸 Glycine'], ['H', 'His', '组氨酸 Histidine'],
    ['I', 'Ile', '异亮氨酸 Isoleucine'], ['L', 'Leu', '亮氨酸 Leucine'], ['K', 'Lys', '赖氨酸 Lysine'],
    ['M', 'Met', '甲硫氨酸 Methionine'], ['F', 'Phe', '苯丙氨酸 Phenylalanine'], ['P', 'Pro', '脯氨酸 Proline'],
    ['S', 'Ser', '丝氨酸 Serine'], ['T', 'Thr', '苏氨酸 Threonine'], ['W', 'Trp', '色氨酸 Tryptophan'],
    ['Y', 'Tyr', '酪氨酸 Tyrosine'], ['V', 'Val', '缬氨酸 Valine'], ['*', 'Ter', '终止密码 Stop']
  ];
  var CODON = (function () {
    var b = 'TCAG', aas =
      'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
    var t = {}, k = 0, x, y, z;
    for (x = 0; x < 4; x++) for (y = 0; y < 4; y++) for (z = 0; z < 4; z++)
      t[b[x] + b[y] + b[z]] = aas[k++];
    return t;
  })();
  // degenerate codon per amino acid (for "To DNA" translation, as in PP5 Edit Primer)
  var DEG_CODON = (function () {
    var map = {}, seen = {}, k, c, aa, pos, letters, out, j, set;
    for (k in CODON) {
      aa = CODON[k];
      if (!map[aa]) { map[aa] = []; seen[aa] = 0; }
      var idx = seen[aa]++; map[aa].push(k);
    }
    var res = {};
    Object.keys(map).forEach(function (a) {
      letters = [];
      for (pos = 0; pos < 3; pos++) {
        set = {};
        map[a].forEach(function (cd) { set[cd[pos]] = 1; });
        var keys = Object.keys(set).sort().join('');
        var code = 'N';
        Object.keys(BASES).forEach(function (b) { if (BASES[b].split('').sort().join('') === keys) code = b; });
        if (keys === 'ACGT') code = 'N';
        letters.push(code);
      }
      res[a] = letters.join('');
    });
    return res;
  })();

  function revcomp(s) {
    var o = '', i;
    for (i = s.length - 1; i >= 0; i--) o += CMP[s[i]] || 'N';
    return o;
  }
  function cleanSeq(raw) {
    return String(raw || '')
      .split(/\r?\n/).filter(function (l) { return !/^\s*[>;]/.test(l); }).join('')
      .toUpperCase().replace(/U/g, 'T').replace(/[^ACGTURYKMSWBDHVN]/g, '');
  }
  function comp(x, y) {
    var c = CMP[x];
    return !!c && (c === 'N' || (BASES[c] || '').indexOf(y) >= 0);
  }
  function isModern(opt) { return !opt || opt.nn !== 'breslauer'; }
  function nn(di, opt) {
    return (isModern(opt) ? NN_SANTALUCIA : NN)[di] || null;
  }
  function stackHS(seq, opt) {
    var H = 0, S = 0, n = 0, i, v;
    for (i = 0; i < seq.length - 1; i++) {
      v = nn(seq.substr(i, 2), opt);
      if (v) { H += v[0]; S += v[1]; n++; }
    }
    if (!n) return null;
    if (isModern(opt)) { H += 0.2; S += -5.7; } // SantaLucia helix initiation
    return [H, S];
  }
  function gc(seq) {
    var g = 0, i;
    for (i = 0; i < seq.length; i++) if (seq[i] === 'G' || seq[i] === 'C') g++;
    return seq.length ? 100 * g / seq.length : 0;
  }
  function degenerateCount(seq) {
    var n = 1, i;
    for (i = 0; i < seq.length; i++) n *= (BASES[seq[i]] || 'ACGT').length;
    return n;
  }
  function saltK(p) { return (p.na + 4 * Math.sqrt(p.mg * 1000)) / 1000; } // M
  function saltTerm(K) { return 16.6 * Math.log10(K / (1 + 0.7 * K)); }
  function tmPrimer(seq, p) {
    var hs = stackHS(seq, p);
    if (!hs) return 0;
    var C = p.conc * 1e-12; // pM -> M
    if (isModern(p)) {
      // SantaLucia 1998: salt enters the entropy term, NOT the Freier 16.6*log term
      var S = hs[1] + 0.368 * (seq.length - 1) * Math.log(saltK(p));
      return hs[0] * 1000 / (S + R * Math.log(C / 4)) - 273.15;
    }
    // PP5 original: Breslauer 1986 stacks + Freier salt correction, transcribed from Primer5.hlp Appendix A.
    // IMPORTANT: the desktop executable adds a helix-initiation entropy of -15.1 cal/(K*mol) to the
    // denominator for Tm ONLY (the -15.1 double constant sits right next to 16.6/273.15/1.987 in
    // Primer Premier 5.exe, and the Tm routine sums S starting from 15.1 then subtracts it back for dG).
    // Omitting it (as the help text implies) makes every primer Tm ~12 C too high. dG is NOT affected.
    return hs[0] * 1000 / (hs[1] - 15.1 + R * Math.log(C / 4)) - 273.15 + saltTerm(saltK(p));
  }
  function dgStack(seq, tempC, opt) {
    var hs = stackHS(seq, opt);
    if (!hs) return 0;
    return hs[0] - (tempC + 273.15) * hs[1] / 1000;
  }
  function tmProduct(len, gcPct, p) { // Wetmur; PP5.exe divides 500 by the length with integer idiv
    return 81.5 + saltTerm(saltK(p)) + 0.41 * gcPct - Math.floor(500 / len);
  }
  function taOpt(tmP, tmProd) { return 0.3 * tmP + 0.7 * tmProd - 25; } // Rychlik
  function mw(ss) { // approximate ssDNA molecular weight
    var w = { A: 313.21, T: 304.2, G: 329.21, C: 289.18 }, m = 0, i;
    for (i = 0; i < ss.length; i++) m += w[ss[i]] || 307;
    return m - 61.96;
  }
  var EXT = { A: 15400, C: 7400, G: 11500, T: 8700 }; // M^-1 cm^-1, 260 nm
  // nearest-neighbour extinction coefficients at 260 nm (Tataurov, You & Owczarzy 2008).
  // PP5 prints 33.2 / 34.1 ug/OD for the 20-mer / 21-mer pair of the reference screenshot;
  // the dinucleotide model reproduces both (33.1 / 34.0) while the plain base-sum was ~11 % high.
  var EXT_NN = {
    AA: 27400, AC: 21200, AG: 25000, AT: 22800, CA: 21200, CC: 14600, CG: 18000, CT: 15200,
    GA: 25200, GC: 17600, GG: 21600, GT: 20000, TA: 23400, TC: 16200, TG: 19000, TT: 16800
  };
  function eps260(ss) {
    var e = 0, i, n = ss.length, d;
    if (n < 2) { for (i = 0; i < n; i++) e += EXT[ss[i]] || 10000; return e; }
    for (i = 0; i < n - 1; i++) { d = EXT_NN[ss.substr(i, 2)]; e += d === undefined ? (EXT[ss[i]] || 10000) + (EXT[ss[i + 1]] || 10000) - 12000 : d; }
    for (i = 1; i < n - 1; i++) e -= EXT[ss[i]] || 10000;
    return e;
  }
  function activity(ss) { // PP5 "Activity [ug/OD]" column
    var e = eps260(ss), m = 0, i;
    for (i = 0; i < ss.length; i++) m += ({ A: 313.21, T: 304.2, G: 329.21, C: 289.19 })[ss[i]] || 307;
    return e ? m / e * 1000 : 0;
  }
  function nmolPerOD(ss) { // nmol per A260 unit
    var e = eps260(ss);
    return e ? 1e6 / e : 0;
  }

  /* ---------- secondary structures: >=3 consecutive complementary bonds ---------- */
  function loopPenalty(loop) { return 1.3 + 0.35 * Math.log(loop / 3 + 1) * 3 + 0.12 * loop; }
  function bestStem(a, b, minStem, opt, threePrimeBonus, allowSelf) {
    // a and b aligned anti-parallel: a[i+k] pairs b[j-k].
    var n = a.length, m = b.length, i, j, L, dg, at3;
    var prev = new Int16Array(m + 1), cur = new Int16Array(m + 1), tmp;
    var best = 0, bestInfo = { dg: 0, stem: 0, aStart: -1, bEnd: -1, at3: false };
    for (i = n - 1; i >= 0; i--) {
      cur.fill(0);
      for (j = 0; j < m; j++) {
        if (!comp(a[i], b[j])) continue;
        L = 1 + (j > 0 ? prev[j - 1] : 0);
        cur[j] = L;
        if (L < minStem) continue;
        dg = dgStack(a.substr(i, L), opt.temp, opt);
        at3 = (i + L - 1 >= n - 1) || (j >= m - 1);
        if (at3 && threePrimeBonus) dg -= 1; // PP5: 3'-end structures penalised by 1
        if (dg < best) { best = dg; bestInfo = { dg: dg, stem: L, aStart: i, bEnd: j, at3: at3 }; }
      }
      tmp = prev; prev = cur; cur = tmp;
    }
    return bestInfo;
  }
  function hairpin(seq, opt) {
    var best = { dg: 0, stem: 0, loop: 0, at3: false }, n = seq.length, i, j, k, L, dg, loop, at3;
    for (i = 0; i < n - 6; i++) for (j = i + 6; j < n; j++) {
      if (!comp(seq[i], seq[j])) continue;
      L = 0;
      while (i + L < j - L && comp(seq[i + L], seq[j - L])) L++;
      if (L < 3) continue;
      loop = j - i - 2 * L + 1;
      if (loop < 3) continue;
      dg = dgStack(seq.substr(i, L), opt.temp, opt) + loopPenalty(loop);
      at3 = (j >= n - 1);
      if (at3) dg -= 1;
      if (dg < best.dg) best = { dg: dg, stem: L, loop: loop, at3: at3, i: i, j: j };
    }
    return best;
  }
  function hairpinAll(seq, opt) {
    var n = seq.length, i, j, L, dg, loop, at3, out = [], seen = {};
    for (i = 0; i < n - 6; i++) for (j = i + 6; j < n; j++) {
      if (!comp(seq[i], seq[j])) continue;
      L = 0;
      while (i + L < j - L && comp(seq[i + L], seq[j - L])) L++;
      if (L < 3) continue;
      loop = j - i - 2 * L + 1;
      if (loop < 3) continue;
      var key = i + ':' + j + ':' + L;
      if (seen[key]) continue; seen[key] = 1;
      dg = dgStack(seq.substr(i, L), opt.temp, opt) + loopPenalty(loop);
      at3 = (j >= n - 1);
      if (at3) dg -= 1;
      out.push({ dg: dg, stem: L, loop: loop, at3: at3, i: i, j: j });
    }
    out.sort(function (a, b) { return a.dg - b.dg; });
    return out.slice(0, 40);
  }
  function selfDimer(seq, opt) { return bestStem(seq, seq, 3, opt, true, true); }
  function crossDimer(a, b, opt) { return bestStem(a, b, 3, opt, true, false); }
  function dimerAll(a, b, opt) {
    // all anti-parallel alignments with a contiguous stem >= 3; sorted by dG
    var n = a.length, m = b.length, i, j, L, dg, at3, out = [], seen = {};
    var prev = new Int16Array(m + 1), cur = new Int16Array(m + 1), tmp;
    for (i = n - 1; i >= 0; i--) {
      cur.fill(0);
      for (j = 0; j < m; j++) {
        if (!comp(a[i], b[j])) continue;
        L = 1 + (j > 0 ? prev[j - 1] : 0);
        cur[j] = L;
        if (L < 3) continue;
        var key = i + ':' + j + ':' + L;
        if (seen[key]) continue; seen[key] = 1;
        dg = dgStack(a.substr(i, L), opt.temp, opt);
        at3 = (i + L - 1 >= n - 1) || (j >= m - 1);
        if (at3) dg -= 1;
        out.push({ dg: dg, stem: L, aStart: i, bEnd: j, at3: at3 });
      }
      tmp = prev; prev = cur; cur = tmp;
    }
    out.sort(function (x, y) { return x.dg - y.dg; });
    return out.slice(0, 30);
  }
  function falsePriming(primer, template, opt) {
    // Scan both strands for sites complementary to the primer 3' end.
    var w = primer.slice(-9), hits = [], i, pos, bonds, pat, c, extra = 0;
    if (w.length < 6) return { count: 0, dg: 0, sites: [] };
    var tpl = (template || '') + '|' + revcomp(template || '');
    for (bonds = 9; bonds >= 8; bonds--) {
      pat = revcomp(w.slice(-bonds)); i = 0;
      while ((pos = tpl.indexOf(pat, i)) !== -1) { hits.push(pos); i = pos + 1; if (hits.length > 40) break; }
      if (hits.length > 40) break;
    }
    for (bonds = 7; bonds >= 6; bonds--) {
      pat = revcomp(w.slice(-bonds)); i = 0; c = 0;
      while ((pos = tpl.indexOf(pat, i)) !== -1) { c++; i = pos + 1; if (c > 60) break; }
      extra += Math.min(c, 40) / 10;
    }
    // One strong hit is the intended binding site; only extra sites are false priming.
    return { count: Math.max(0, hits.length - 1) + extra, dg: dgStack(w, opt.temp, opt), sites: hits.slice(0, 8) };
  }
  function falseSitesAll(primer, template, opt) {
    // Every 3'-end match (>=6 consecutive bonds at the primer 3' end) on both strands.
    var out = [], tpl = template || '', n = tpl.length, rc = revcomp(tpl), i, bonds, pat, pos, strand, p;
    if (!primer || primer.length < 6) return out;
    var seen = {};
    for (bonds = Math.min(12, primer.length); bonds >= 6; bonds--) {
      pat = revcomp(primer.slice(-bonds));
      for (strand = 0; strand < 2; strand++) {
        var s = strand === 0 ? tpl : rc, k = 0;
        while ((pos = s.indexOf(pat, k)) !== -1 && out.length < 60) {
          var key = strand + ':' + pos;
          // on the anti-sense strand the primer 3' end sits at the left edge of the match
          var start1 = strand === 0 ? pos + 1 : n - (pos + 1) - primer.length + 1;
          if (!seen[key] || seen[key] < bonds) {
            seen[key] = bonds;
            var exist = null;
            for (i = 0; i < out.length; i++) if (out[i].key === key) { exist = out[i]; break; }
            var rec = { key: key, strand: strand === 0 ? 'sense' : 'anti', bonds: bonds, pos: strand === 0 ? pos + 1 : pos + 1, start: start1 };
            if (exist) { exist.bonds = bonds; exist.start = start1; } else out.push(rec);
          }
          k = pos + 1;
        }
      }
    }
    out.sort(function (a, b) { return b.bonds - a.bonds || a.pos - b.pos; });
    return out;
  }
  function maxRun(seq) {
    var m = 1, c = 1, i;
    for (i = 1; i < seq.length; i++) {
      c = seq[i] === seq[i - 1] ? c + 1 : 1;
      if (c > m) m = c;
    }
    return m;
  }
  function dinucRepeat(seq) {
    var i, d, c, m = 1;
    for (i = 0; i + 3 < seq.length; i += 2) {
      d = seq.substr(i, 2); c = 1;
      while (seq.substr(i + 2 * c, 2) === d) c++;
      if (c > m) m = c;
    }
    return m;
  }
  function pentamerStability(seq, opt) { // 3'-end 5mer stability (lower = better)
    return dgStack(seq.slice(-5), opt.temp, opt);
  }
  function internalStability(seq, opt) { // dG of every 5-mer along the oligo
    var out = [], i;
    for (i = 0; i + 5 <= seq.length; i++) out.push({ pos: i + 1, dg: dgStack(seq.substr(i, 5), opt.temp, opt) });
    return out;
  }

  var WEIGHTS = { hairpin: 1.4, dimer: 1.7, cross: 1.3, false: 1.5, tm: 1.7 };
  /* PP5 Rating Parameters (PREF.TBL): Dimer 1.7, Hairpin 1.4, False Priming 1.5, Cross Dimer 1.3,
     Tm difference 1.7 (cross-checked against the desktop output 77 / 75 / 69 for the DemoTNF pair
     at 866..885 / 975..994: 100 - 1.5*15.33 = 77.0, 100 - 1.5*16.99 = 74.5 -> 75). */
  function singleRating(c, p) {
    var r = 100
      - WEIGHTS.dimer * Math.abs(Math.min(0, c.dgDimer))
      - WEIGHTS.hairpin * Math.abs(Math.min(0, c.dgHair))
      - WEIGHTS.false * Math.abs(Math.min(0, c.falseDg || 0));
    return Math.max(0, Math.min(100, r));
  }
  function pairRating(s, a, dgCross) {
    return Math.max(0, Math.min(100,
      (s.rating + a.rating) / 2 - Math.abs(s.tm - a.tm) * WEIGHTS.tm - Math.abs(Math.min(0, dgCross)) * WEIGHTS.cross));
  }

  /* ---------- search criteria ---------- */
  var STRINGENCY = {
    5: { name: 'Very High', tm: 3, gc: 8, tmDiff: 2, dg: -2.5, falseMax: 0, run: 3, maxPairs: 30 },
    4: { name: 'High', tm: 4, gc: 12, tmDiff: 3, dg: -3.5, falseMax: 1, run: 4, maxPairs: 60 },
    3: { name: 'Medium', tm: 6, gc: 20, tmDiff: 5, dg: -5.0, falseMax: 2, run: 4, maxPairs: 100 },
    2: { name: 'Low', tm: 8, gc: 28, tmDiff: 7, dg: -7.0, falseMax: 4, run: 5, maxPairs: 150 },
    1: { name: 'Lowest', tm: 12, gc: 40, tmDiff: 9, dg: -9.0, falseMax: 8, run: 6, maxPairs: 200 }
  };
  /* Startup defaults requested for the mobile edition: product 80-220 bp,
     primer 18-22 bp, GC 40-70 %. Thermodynamics come from Primer5.hlp
     Preferences (250 pM, 50 mM Na+, 1.5 mM Mg2+, 25 C, 100 pairs) and the
     original used Breslauer 1986; original srchcrit.tbl shipped with
     product 100-500 bp, length 18-25 bp, GC 30-70 %. */
  var DEFAULTS = {
    minLen: 18, maxLen: 22, minTm: 47, maxTm: 72, minGC: 40, maxGC: 70,
    minProduct: 80, maxProduct: 220, from: 1, to: 0,
    na: 50, mg: 1.5, conc: 250, temp: 25, maxPairs: 100, maxRun: 4, nn: 'breslauer',
    stringency: 3, mode: 'auto', target: 'pair', type: 'pcr', typeAuto: true,
    clamp: true, dinuc: true, struct: true, falseCheck: true,
    useTm: true, useGC: true
  };
  function effective(p) {
    var s = STRINGENCY[p.stringency] || STRINGENCY[3], e = Object.assign({}, p);
    e.str = s;
    if (p.mode === 'auto') {
      e.autoTm = s.tm; e.autoGC = s.gc;
    }
    e.tmDiff = s.tmDiff;
    e.dgLimit = s.dg;
    e.falseMax = s.falseMax;
    e.runMax = Math.min(p.maxRun, s.run);
    if (p.typeAuto !== false) {
      if (p.type === 'seq') { e.minTm = Math.max(e.minTm, 55); e.minGC = Math.max(e.minGC, 45); }
      if (p.type === 'probe') { e.minTm = Math.max(e.minTm, 60); e.minGC = Math.max(e.minGC, 50); }
    }
    return e;
  }

  /* PP5 automatic search: average Tm (Tave) of all 25-mer primers in the range,
     Tm window = Tave +/- stringency half-width, GC window = 50 +/- width/2. */
  function averageTm(seq, p, from, to) {
    var L = Math.min(25, seq.length), lo = Math.max(0, from || 0);
    var hi = Math.min(seq.length - L, (to || seq.length) - L + 1);
    var tot = 0, n = 0, i;
    for (i = lo; i < hi; i++) { tot += tmPrimer(seq.substr(i, L), p); n++; }
    return n ? tot / n : 60;
  }
  function autoCriteria(seq, p) {
    if (p.mode !== 'auto') return p;
    var s = STRINGENCY[p.stringency] || STRINGENCY[3];
    var from = Math.max(0, p.from - 1), to = Math.min(seq.length, p.to || seq.length);
    var tave = averageTm(seq, p, from, to);
    var e = Object.assign({}, p, {
      minTm: Math.round((tave - s.tm) * 10) / 10,
      maxTm: Math.round((tave + s.tm) * 10) / 10,
      minGC: Math.max(0, 50 - s.gc / 2),
      maxGC: Math.min(100, 50 + s.gc / 2),
      tave: Math.round(tave * 10) / 10
    });
    return e;
  }

  /* Full property description of one oligo (no filtering). */
  function describe(seq, p, opt) {
    var o = opt || {}, e = o.e && o.e.str ? o.e : effective(p);
    var tm = tmPrimer(seq, p), gcv = gc(seq), L = seq.length;
    var hp = hairpin(seq, p);
    var sd = selfDimer(seq, p);
    var fp = p.falseCheck ? falsePriming(seq, o.template || e.template || '', p) : { count: 0, dg: 0, sites: [] };
    var c = {
      seq: seq, len: L, tm: tm, gc: gcv, dgHair: hp.dg, dgDimer: sd.dg,
      hairpin: hp, selfDimer: sd, falseCount: fp.count, falseSites: fp.sites || [],
      degeneracy: degenerateCount(seq), stability: pentamerStability(seq, p),
      dg: dgStack(seq, p.temp, p), activity: activity(seq), nmolOD: nmolPerOD(seq),
      clamp: /[GC]/.test(seq[L - 1]), run: maxRun(seq), mw: mw(seq),
      dinuc: dinucRepeat(seq), falseDg: 0
    };
    if (p.falseCheck !== false && o.template) {
      var bind = (o.bindPos !== undefined && o.bindPos !== null && o.bindPos >= 0) ? { pos: o.bindPos, orient: o.bindOrient || 'plus' } : null;
      var bd = bestMismatchDg(seq, o.template, p, bind);
      c.falseDg = bd ? bd.dg : 0;
    }
    c.rating = singleRating(c, p);
    return c;
  }

  function evaluate(seq, p, e, bindPos, bindOrient) {
    var tm = tmPrimer(seq, p), gcv = gc(seq), L = seq.length;
    if (p.useTm !== false && (tm < p.minTm || tm > p.maxTm)) return null;
    if (p.useGC !== false && (gcv < p.minGC || gcv > p.maxGC)) return null;
    var run = maxRun(seq);
    if (run > e.runMax) return null;
    if (p.clamp && !/^[GC]$/.test(seq[L - 1]) && gcv < 55) return null;
    if (p.dinuc && dinucRepeat(seq) >= 3) return null;
    var hp = p.struct ? hairpin(seq, p) : { dg: 0 };
    var sd = p.struct ? selfDimer(seq, p) : { dg: 0 };
    if (p.struct && (hp.dg < e.dgLimit * 1.7 || sd.dg < e.dgLimit * 1.7)) return null;
    var fp = p.falseCheck ? falsePriming(seq, e.template || '', p) : { count: 0, dg: 0 };
    if (p.falseCheck && fp.count > e.falseMax + 2) return null;
    var c = describe(seq, p, { e: e, template: e.template, bindPos: bindPos, bindOrient: bindOrient });
    c.start = -1; c.end = -1;
    return c;
  }

  /* Scan start positions [from,to); append passing candidates to out.
     One candidate per start: the shortest primer satisfying Tm / GC, as in PP5. */
  function scanRange(seq, p, from, to, out) {
    var e = effective(p);
    e.template = seq;
    var maxLen = p.maxLen, minLen = p.minLen, i, L, sub, c;
    for (i = from; i < to; i++) {
      if (i + minLen > seq.length) break;
      for (L = minLen; L <= maxLen && i + L <= seq.length; L++) {
        sub = seq.substr(i, L);
        c = evaluate(sub, p, e, i, 'plus');
        if (c) { c.start = i; c.end = i + L; out.push(c); break; }
      }
    }
    return out;
  }

  function makePair(seq, p, s, a) {
    if (!s || !a) return null;
    var prod = a.end - s.start;
    if (prod <= 0 || a.start < s.end) return null;
    var dg = crossDimer(s.seq, a.seq, p).dg;
    var r = pairRating(s, a, dg);
    var prodSeq = seq.substring(s.start, a.end);
    var gcp = gc(prodSeq), tmp = tmProduct(prod, gcp, p);
    return {
      kind: 'pair', sense: s, anti: a, rating: r, product: prod, dgCross: dg,
      tmDiff: Math.abs(s.tm - a.tm), from: s.start, to: a.end,
      productSeq: prodSeq, gcProduct: gcp, tmProduct: tmp,
      taOpt: taOpt(Math.min(s.tm, a.tm), tmp)
    };
  }

  function pairCandidates(seq, p, sense, anti, limit) {
    var e = effective(p), pairs = [], i, j, s, a, prod, dg, r;
    var byRating = function (x, y) { return y.rating - x.rating; };
    sense = sense.slice().sort(byRating).slice(0, 600);
    anti = anti.slice().sort(byRating).slice(0, 600);
    anti.sort(function (x, y) { return x.end - y.end; });
    var ends = anti.map(function (x) { return x.end; });
    function lowerBound(v) {
      var lo = 0, hi = ends.length;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (ends[mid] < v) lo = mid + 1; else hi = mid; }
      return lo;
    }
    var evaluated = 0;
    for (i = 0; i < sense.length && evaluated < 15000; i++) {
      s = sense[i];
      var lo = lowerBound(s.end + p.minProduct);
      for (j = lo; j < anti.length; j++) {
        a = anti[j];
        prod = a.end - s.start;
        if (prod > p.maxProduct) break;
        if (a.start < s.end) continue; // no overlap
        if (Math.abs(s.tm - a.tm) > e.tmDiff) continue;
        evaluated++;
        if (evaluated > 15000) break;
        dg = crossDimer(s.seq, a.seq, p).dg;
        if (p.struct && dg < e.dgLimit * 1.6) continue;
        r = pairRating(s, a, dg);
        pairs.push({
          kind: 'pair', sense: s, anti: a, rating: r, product: prod,
          dgCross: dg, tmDiff: Math.abs(s.tm - a.tm), from: s.start, to: a.end
        });
      }
    }
    pairs.sort(function (x, y) { return y.rating - x.rating; });
    return pairs.slice(0, limit).map(function (x) {
      var full = makePair(seq, p, x.sense, x.anti) || x;
      full.rating = x.rating;
      return full;
    });
  }

  /* ---------- primer-to-template binding (Direct Select / Edit Primer / Prime) ---------- */
  function bindCompare(target, template, start) {
    var L = target.length, k, mm = 0, p3 = 0, score = 0, a, b, ok;
    for (k = 0; k < L; k++) {
      a = target[k]; b = template[start + k] || '';
      ok = a === b || (CMP[a] ? (BASES[CMP[a]] || '').indexOf(b) >= 0 : false);
      if (ok) score += k >= L - 10 ? 2 : 1;
      else { mm++; if (k >= L - 5) p3++; score -= k >= L - 10 ? 3 : 1; }
    }
    return { mismatches: mm, p3: p3, score: score };
  }
  /* where does `primer` (5'->3' as synthesised) bind on the template?
     sense primer  -> matches the sense strand as-is
     anti primer   -> its reverse complement matches the sense strand */
  function bindingSites(primer, template, strand) {
    var target = strand === 'anti' ? revcomp(primer) : primer;
    var L = target.length, n = (template || '').length, out = [], i, sc;
    if (L < 4 || n < L) return out;
    for (i = 0; i + L <= n; i++) {
      sc = bindCompare(target, template, i);
      if (sc.mismatches <= Math.max(3, Math.floor(L * 0.2))) out.push({ start: i, end: i + L, mismatches: sc.mismatches, p3: sc.p3, score: sc.score, exact: sc.mismatches === 0 });
    }
    out.sort(function (a, b) { return b.score - a.score || a.start - b.start; });
    return out;
  }
  function findBinding(primer, template, strand) {
    var s = bindingSites(primer, template, strand);
    return s.length ? s[0] : null;
  }
  function primeNext(primer, template, strand, curStart) {
    var sites = bindingSites(primer, template, strand), i, cur = null;
    if (!sites.length) return null;
    for (i = 0; i < sites.length; i++) if (sites[i].start === curStart) { cur = sites[i]; break; }
    var curScore = cur ? cur.score : 1e9;
    var cand = sites.filter(function (s) { return s.score >= curScore - 0.0001; });
    cand.sort(function (a, b) { return a.start - b.start; });
    for (i = 0; i < cand.length; i++) if (cand[i].start > curStart) return cand[i];
    if (cand.length && cand[0].start !== curStart) return cand[0];
    return null;
  }

  /* ---------- sequence-wide profiles for the Report graphs ---------- */
  function tmProfile(seq, L, p) {
    var out = [], i;
    for (i = 0; i + L <= seq.length; i++) out.push(tmPrimer(seq.substr(i, L), p));
    return out;
  }
  function gcProfile(seq, L) {
    var out = [], i;
    for (i = 0; i + L <= seq.length; i++) out.push(gc(seq.substr(i, L)));
    return out;
  }
  function stabilityProfile(seq, p) {
    var out = [], i;
    for (i = 0; i + 5 <= seq.length; i++) out.push(dgStack(seq.substr(i, 5), p.temp, p));
    return out;
  }
  /* Wetmur-Davidson hybridisation half-time estimate:
     k = 3.5e5 * sqrt(L) (M-1 s-1) at ~0.4 M Na+, pseudo-first-order t1/2 = ln2 / (k*C) */
  function hybridizationTime(len, concUgMl, naEq) {
    var m = len * 325, C = (concUgMl / 1000) / m; // mol/L
    var saltF = naEq ? Math.pow(naEq / 400, 0.5) : 1;
    var k = 3.5e5 * Math.sqrt(len) * saltF;
    var t = Math.LN2 / (k * C);
    return { seconds: t, k: k, concM: C };
  }
  function toDNA(protein) {
    var out = '', i, aa;
    protein = String(protein || '').toUpperCase();
    for (i = 0; i < protein.length; i++) {
      aa = protein[i];
      out += DEG_CODON[aa] || 'NNN';
    }
    return out;
  }
  function translate(seq, frame, codon) {
    var tbl = codon || CODON, aa = '', i = frame || 0;
    for (; i + 2 < seq.length; i += 3) aa += tbl[seq.substr(i, 3)] || 'X';
    return aa;
  }

  /* ---------- mismatched sites (PP5 "Most Stable Site" / False Priming Sites report) ----------
     Slide a primer along both strands of the template and score every register like the desktop
     program does: stacked Watson-Crick pairs earn their Breslauer NN dG, isolated pairs ~0,
     a register that involves the primer 3' end gets the extra -1 kcal/mol, mismatches break the stack.
     orientation 'plus' : primer 5'->3' equals the sense strand at pos..pos+L-1 (binds antisense strand,
                         extends to the right; bottom strand shown 3'->5' is the antisense strand, coords pos+1..pos+L)
     orientation 'minus': primer 5'->3' is the reverse complement of sense[pos..pos+L-1] (binds the sense
                         strand, extends to the left; bottom strand is the sense strand, coords pos+L..pos+1) */
  function mismatchSites(primer, template, p, opt) {
    var out = [], L = primer.length, n = (template || '').length, pos, orient, k, o;
    if (L < 6 || n < L) return out;
    var temp = p && p.temp !== undefined ? p.temp : 25;
    for (orient = 0; orient < 2; orient++) {
      if (opt && opt.only === 'plus' && orient === 1) break;
      for (pos = 0; pos + L <= n; pos++) {
        var bottom = new Array(L), paired = new Array(L), mm = 0;
        for (k = 0; k < L; k++) {
          var tb = orient === 0 ? template[pos + k] : template[pos + L - 1 - k];
          var b = orient === 0 ? (CMP[tb] || 'N') : tb;
          bottom[k] = b;
          paired[k] = comp(primer[k], b);
          if (!paired[k]) mm++;
        }
        if (mm === L) continue;
        var dp = new Array(L), best = 0, bestEnd = -1;
        for (k = 0; k < L; k++) {
          if (!paired[k]) { dp[k] = 0; continue; }
          dp[k] = 0;
          if (k > 0 && paired[k - 1]) dp[k] = dp[k - 1] + dgStack(primer.substr(k - 1, 2), temp, p);
          if (dp[k] > 0) dp[k] = 0;
          var sc = dp[k] - (k === L - 1 ? 1 : 0);
          if (sc < best) { best = sc; bestEnd = k; }
        }
        // alignment window = from first to last paired base of the whole register
        var w0 = 0, w1 = L - 1;
        while (w0 < L && !paired[w0]) w0++;
        while (w1 >= 0 && !paired[w1]) w1--;
        out.push({
          orient: orient === 0 ? 'plus' : 'minus', pos: pos, start1: pos + 1, end1: pos + L,
          dg: best, mm: mm, pairs: L - mm, bottom: bottom.join(''), paired: paired.slice(w0, w1 + 1), w0: w0, w1: w1, runEnd: bestEnd
        });
      }
    }
    out.sort(function (a, b) { return a.dg - b.dg || a.mm - b.mm; });
    return out;
  }
  /* Fast allocation-free equivalent of ``mismatchSites(primer, template, p)[0]`` (mm > 0 only):
     returns { dg, mm, orient, pos } for the most stable mismatched register, or null.
     Used by the rating of every search candidate, so it must stay cheap (~0.2 ms for 1.6 kb). */
  var PBIT = { A: 1, C: 2, G: 4, T: 8 };
  function setMask(letters) {
    var m = 0, i;
    for (i = 0; i < letters.length; i++) m |= PBIT[letters[i]] || 0;
    return m;
  }
  function bestMismatchDg(primer, template, p, bind) {
    var L = primer.length, n = template ? template.length : 0;
    if (L < 6 || n < L) return null;
    var temp = p && p.temp !== undefined ? p.temp : 25;
    // intended target register of this primer on the template (excluded from the scan, like PP5 does)
    var skipPlus = bind && bind.orient !== 'minus' && bind.pos >= 0 ? bind.pos : -1;
    var skipMinus = bind && bind.orient === 'minus' && bind.pos >= 0 ? bind.pos : -1;
    var mask0 = new Int16Array(L), mask1 = new Int16Array(L), stack = new Float64Array(L), tb = new Uint8Array(n);
    var k, i, pos;
    for (k = 0; k < L; k++) {
      // plus strand: primer base must equal the sense base -> mask of the primer's own base set
      mask0[k] = setMask(BASES[primer[k]] || '');
      // minus strand: bottom base (sense strand) must complement the primer -> BASES[CMP[primer]]
      mask1[k] = setMask(BASES[CMP[primer[k]]] || '');
    }
    for (k = 0; k < L - 1; k++) stack[k] = dgStack(primer.substr(k, 2), temp, p);
    for (i = 0; i < n; i++) tb[i] = PBIT[template[i]] || 0;
    var dp = new Float64Array(L), best = 0, hOrient = '', hPos = -1, hMm = 0, h3 = false;
    // orient 0 (plus): primer 5'->3' identical to the sense strand at pos..pos+L-1
    for (pos = 0; pos + L <= n; pos++) {
      if (pos === skipPlus) continue;
      var mm = 0, loc = 0, prev = 0;
      for (k = 0; k < L; k++) {
        if (mask0[k] & tb[pos + k]) {
          var v = (k > 0 && prev) ? dp[k - 1] + stack[k - 1] : 0;
          if (v > 0) v = 0;
          dp[k] = v; prev = 1;
          var sc = v - (k === L - 1 ? 1 : 0);
          if (sc < loc) { loc = sc; h3 = (k === L - 1); }
        } else { dp[k] = 0; prev = 0; mm++; }
      }
      // PP5 keeps every register that can pair at all - including perfect off-target copies
      if (mm < L && loc < best) { best = loc; hOrient = 'plus'; hPos = pos; hMm = mm; }
    }
    // orient 1 (minus): primer 5'->3' is the reverse complement of sense[pos..pos+L-1]
    for (pos = 0; pos + L <= n; pos++) {
      if (pos === skipMinus) continue;
      var mm2 = 0, loc2 = 0, prev2 = 0, h3b = false;
      for (k = 0; k < L; k++) {
        if (mask1[k] & tb[pos + L - 1 - k]) {
          var v2 = (k > 0 && prev2) ? dp[k - 1] + stack[k - 1] : 0;
          if (v2 > 0) v2 = 0;
          dp[k] = v2; prev2 = 1;
          var sc2 = v2 - (k === L - 1 ? 1 : 0);
          if (sc2 < loc2) { loc2 = sc2; h3b = (k === L - 1); }
        } else { dp[k] = 0; prev2 = 0; mm2++; }
      }
      if (mm2 < L && loc2 < best) { best = loc2; hOrient = 'minus'; hPos = pos; hMm = mm2; h3 = h3b; }
    }
    return hPos < 0 ? null : { dg: best, mm: hMm, orient: hOrient, pos: hPos, start1: hPos + 1, end1: hPos + L, threePrime: h3 };
  }
  /* Most stable binding register of ONE primer on the template (exact off-target copies included,
     the primer's own target site excluded). `orient` = orientation of the intended binding:
     'plus' for a sense primer, 'minus' for an anti-sense primer; null = no exclusion. */
  function bestMismatch(seq, p, c, orient) {
    if (!seq || !c) return null;
    var o = orient === 'minus' ? 'minus' : 'plus';
    var bind = (c.start !== undefined && c.start !== null && c.start >= 0) ? { pos: c.start, orient: o } : null;
    var list = mismatchSites(c.seq, seq, p), i, st, b = null;
    for (i = 0; i < list.length; i++) {
      st = list[i];
      if (bind && st.orient === bind.orient && st.pos === bind.pos) continue; // own target site
      if (!b || st.dg < b.dg || (st.dg === b.dg && st.mm < b.mm)) b = st;
    }
    return b;
  }
  /* The single most stable site of a primer pair (PC: "Most Stable Site: dG = .. (3' Site); Product = ..").
     Verified against the desktop program: it reports sites where the primer's own 5'->3' sequence occurs on
     the sense strand (so the primer binds the antisense strand and extends to the right) - exact copies at
     other positions INCLUDED (dG = primer dG - 1 for the paired 3' end), only the intended target register
     excluded. Example (DemoTNF x2, sense at 94): PC shows 5' TGCCTCAGCCTCTTCTCATTCC 3' at (1694)-(1715),
     dG = -43.6 (3' Site); Product = 0 = -42.6 - 1.0. */
  function mostStableSite(seq, p, sense, anti) {
    if (!seq) return null;
    var best = null;
    function scan(c, tag) {
      if (!c) return;
      var list = mismatchSites(c.seq, seq, p, { only: 'plus' }), i, st, prod;
      for (i = 0; i < list.length; i++) {
        st = list[i];
        if (tag === 'sense' && c.start !== undefined && c.start >= 0 && st.pos === c.start) continue; // own target
        prod = 0;
        if (tag === 'sense' && anti && st.pos + c.len <= anti.end) prod = anti.end - st.pos;
        if (!best || st.dg < best.dg) {
          best = { primer: tag, seq: c.seq, pos: st.pos, start1: st.start1, end1: st.end1, orient: st.orient, dg: st.dg, mm: st.mm, pairs: st.pairs, bottom: st.bottom, paired: st.paired, w0: st.w0, w1: st.w1, product: prod, runEnd: st.runEnd, threePrime: st.w1 === c.len - 1 };
        }
        break; // list is sorted by dG, so this is the primer's most stable admissible site
      }
    }
    scan(sense, 'sense'); scan(anti, 'anti');
    return best;
  }
  /* text diagram of a mismatched site the way the PC panel draws it */
  function siteDiagram(st, len) {
    if (!st) return '';
    var L = len, bars = '', k, pre = "5'  ";
    var w0 = st.w0 || 0, w1 = st.w1 !== undefined ? st.w1 : w0 + ((st.paired && st.paired.length) || 0) - 1;
    for (k = 0; k < L; k++) {
      bars += st.paired && k >= w0 && k <= w1 ? (st.paired[k - w0] ? '|' : ':') : ' ';
    }
    var left = st.orient === 'plus' ? st.start1 : st.end1, right = st.orient === 'plus' ? st.end1 : st.start1;
    return pre + st.seq + "  3'\n" + new Array(pre.length + 1).join(' ') + bars + '\n' + "3'  (" + left + ') ' + st.bottom + ' (' + right + ")  5'";
  }

  return {
    NN: NN, NN_SANTALUCIA: NN_SANTALUCIA, BASES: BASES, CMP: CMP, IUB: IUB, CODON: CODON, DEG_CODON: DEG_CODON,
    AA: AA, WEIGHTS: WEIGHTS, STRINGENCY: STRINGENCY, DEFAULTS: DEFAULTS,
    revcomp: revcomp, cleanSeq: cleanSeq, comp: comp, gc: gc, mw: mw, activity: activity, nmolPerOD: nmolPerOD,
    degenerateCount: degenerateCount, saltK: saltK, saltTerm: saltTerm,
    tmPrimer: tmPrimer, dgStack: dgStack, tmProduct: tmProduct, taOpt: taOpt,
    hairpin: hairpin, hairpinAll: hairpinAll, selfDimer: selfDimer, crossDimer: crossDimer, dimerAll: dimerAll,
    falsePriming: falsePriming, falseSitesAll: falseSitesAll,
    mismatchSites: mismatchSites, bestMismatch: bestMismatch, bestMismatchDg: bestMismatchDg, mostStableSite: mostStableSite, siteDiagram: siteDiagram,
    maxRun: maxRun, dinucRepeat: dinucRepeat, pentamerStability: pentamerStability, internalStability: internalStability,
    singleRating: singleRating, pairRating: pairRating, effective: effective,
    averageTm: averageTm, autoCriteria: autoCriteria, describe: describe,
    evaluate: evaluate, scanRange: scanRange, pairCandidates: pairCandidates, makePair: makePair,
    bindCompare: bindCompare, bindingSites: bindingSites, findBinding: findBinding, primeNext: primeNext,
    tmProfile: tmProfile, gcProfile: gcProfile, stabilityProfile: stabilityProfile,
    hybridizationTime: hybridizationTime, toDNA: toDNA, translate: translate
  };
});
