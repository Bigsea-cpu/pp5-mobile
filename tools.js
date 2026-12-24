/* Primer Premier 5 Mobile - restriction enzymes, motifs, reports & graphs, preferences, appendices */
(function () {
  'use strict';
  var P = window.PP5, E = P.E, D = P.D, state = P.state;
  var $ = P.$, $$ = P.$$, esc = P.esc, f1 = P.f1, f2 = P.f2, toast = P.toast, copy = P.copy, download = P.download;

  var tstate = {
    enzSet: null,            // null = all enzymes in the table
    customEnz: [],
    enzLast: null, motifLast: null,
    graph: null
  };

  /* ================= helpers ================= */
  function allEnzymes() { return D.enzymes.concat(tstate.customEnz.map(function (e) { return [e.name, e.site]; })); }
  function curEnzymes() {
    var all = allEnzymes();
    if (!tstate.enzSet) return all;
    var set = {}; tstate.enzSet.forEach(function (n) { set[n] = 1; });
    var out = all.filter(function (e) { return set[e[0]]; });
    return out.length ? out : all;
  }
  function matchIUB(seq, pat, i) {
    for (var k = 0; k < pat.length; k++) if (!(E.BASES[pat[k]] || 'ACGT').includes(seq[i + k] || '')) return false;
    return true;
  }
  function findIUB(seq, pat) {
    var hits = [], i;
    for (i = 0; i + pat.length <= seq.length; i++) if (matchIUB(seq, pat, i)) hits.push(i);
    return hits;
  }
  /* cut positions (1-based, first base 3' of the cut) for one enzyme on the plus strand */
  function enzymeSites(seq, site) {
    var off = site.indexOf('^'), core = site.replace('^', ''), rc = E.revcomp(core), cuts = [], i, h;
    h = findIUB(seq, core);
    for (i = 0; i < h.length; i++) cuts.push(h[i] + off + 1);
    if (rc !== core) {
      h = findIUB(seq, rc);
      for (i = 0; i < h.length; i++) cuts.push(h[i] + core.length - off + 1);
    }
    cuts.sort(function (a, b) { return a - b; });
    return cuts;
  }
  function loadSets() {
    try {
      var e = localStorage.getItem('pp5m_enzset'); if (e) tstate.enzSet = JSON.parse(e);
      var c = localStorage.getItem('pp5m_custenz'); if (c) tstate.customEnz = JSON.parse(c) || [];
    } catch (err) { /* ignore */ }
  }
  function saveSets() {
    try { localStorage.setItem('pp5m_enzset', JSON.stringify(tstate.enzSet)); localStorage.setItem('pp5m_custenz', JSON.stringify(tstate.customEnz)); } catch (err) { /* ignore */ }
  }
  function enzSetInfo() {
    var n = curEnzymes().length;
    $('#enzSetInfo').innerHTML = '当前酶集：<b>' + (tstate.enzSet ? 'Selected Enzymes（已选 ' + n + ' 种）' : 'All Enzymes（全部 ' + n + ' 种）') + '</b>' +
      (tstate.customEnz.length ? ' · 其中自定义 ' + tstate.customEnz.length + ' 种' : '');
  }

  /* ================= Restriction Enzyme Analysis ================= */
  function chipList(arr, limit) {
    var h = '<div style="margin-top:4px">';
    arr.slice(0, limit || 120).forEach(function (e) { h += '<span class="chip">' + esc(e[0]) + '</span>'; });
    if (arr.length > (limit || 120)) h += '<span class="hint"> … 共 ' + arr.length + ' 种</span>';
    return h + '</div>';
  }
  function mapRows(items, seqLen, isEnz) {
    var h = '<div class="hint" style="margin-bottom:3px">序列全长 ' + seqLen + ' bp 的线性图谱，竖线为切点/位点位置（显示前 25 个）。</div>';
    items.slice(0, 25).forEach(function (it) {
      h += '<div class="maprow"><span class="mapname">' + esc(it.name) + '</span><div class="mapbar">';
      it.cuts.forEach(function (c) { var left = Math.min(99, Math.max(0, (c - 1) / seqLen * 100)); h += '<i style="left:' + left.toFixed(2) + '%"></i>'; });
      h += '</div><span class="mapn">' + it.cuts.length + '</span></div>';
    });
    return h;
  }
  function analyzeEnzymes() {
    var seq = state.seq, out = $('#enzOut');
    if (!seq) { out.innerHTML = '<div class="hint">请先在 GeneTank 载入序列。</div>'; return; }
    var set = curEnzymes(), q = ($('#enzFilter').value || '').trim().toUpperCase(), maxCuts = parseInt($('#enzMaxCuts').value, 10) || 50;
    var mode = P.segVal('#segEnzMode') || 'table';
    var cut = [], non = [], i, e, cuts;
    for (i = 0; i < set.length; i++) {
      e = set[i];
      if (q && e[0].toUpperCase().indexOf(q) < 0 && e[1].indexOf(q) < 0) continue;
      cuts = enzymeSites(seq, e[1]);
      if (cuts.length) cut.push({ name: e[0], site: e[1], cuts: cuts.slice(0, 50) }); else non.push(e);
    }
    cut.sort(function (a, b) { return a.cuts.length - b.cuts.length || a.name.localeCompare(b.name); });
    tstate.enzLast = { cut: cut, non: non };
    var h = '';
    if (mode === 'table') {
      var shown = cut.filter(function (x) { return x.cuts.length <= maxCuts; });
      h = '<div class="hint" style="margin-bottom:4px">当前酶集 ' + set.length + ' 种 · 有切点 <b>' + cut.length + '</b> 种 · 显示切点 ≤ ' + maxCuts + ' 的 <b>' + shown.length + '</b> 种（最多显示前 50 个切点）</div>';
      h += '<div class="tblwrap"><table class="table"><tr><th class="l">Enzyme</th><th class="l">Recognition</th><th>#Cuts</th><th class="l">切点位置 Cut positions</th></tr>';
      if (!shown.length) h += '<tr><td colspan="4" class="l" style="text-align:center;color:#606060">没有符合条件的酶（可提高「只显示切点 ≤」或检查酶集）</td></tr>';
      shown.forEach(function (x) {
        h += '<tr><td class="l"><b>' + esc(x.name) + '</b></td><td class="l mono">' + esc(x.site) + '</td><td>' + x.cuts.length + '</td><td class="l mono">' + x.cuts.slice(0, 12).join(', ') + (x.cuts.length > 12 ? ' …' : '') + '</td></tr>';
      });
      h += '</table></div>';
    } else if (mode === 'seq') {
      h = '<div class="hint" style="margin-bottom:4px">Sequence 视图：显示前 14 种酶的切点上下文（竖线 | 为切口）。</div>';
      cut.slice(0, 14).forEach(function (x) {
        var p0 = x.cuts[0] - 1, l = Math.max(0, p0 - 15), r = Math.min(seq.length, p0 + 15);
        var line = seq.slice(l, p0) + '<b style="color:#c00000">|</b>' + seq.slice(p0, r);
        h += '<div class="seqline"><b>' + esc(x.name) + '</b> <span class="mono">' + esc(x.site) + '</span> @' + x.cuts[0] + '：<span class="mono">' + line + '</span></div>';
      });
      if (!cut.length) h += '<div class="hint">没有酶切位点。</div>';
    } else if (mode === 'map') {
      h = mapRows(cut, seq.length);
      if (!cut.length) h += '<div class="hint">没有酶切位点。</div>';
    } else {
      h = '<div class="hint">Non-cutters · 当前酶集中不切割该序列的酶：<b>' + non.length + '</b> 种</div>' + chipList(non, 200);
    }
    out.innerHTML = h;
  }
  function openEnzSetDialog() {
    var all = allEnzymes(), set = {}; (tstate.enzSet || all.map(function (e) { return e[0]; })).forEach(function (n) { set[n] = 1; });
    var rows = all.map(function (e, i) {
      return '<label class="setrow" data-name="' + esc(e[0].toUpperCase()) + '" data-site="' + esc(e[1]) + '"><input type="checkbox" data-enz="' + esc(e[0]) + '"' + (set[e[0]] ? ' checked' : '') + '><span class="mono">' + esc(e[0]) + '</span><span class="hint">' + esc(e[1]) + '</span></label>';
    }).join('');
    P.openDlg('Select Enzymes · 选择当前酶集（' + all.length + ' 种）',
      '<div class="row" style="margin-bottom:4px"><input type="text" id="enzSetQ" class="grow" placeholder="筛选名称 / 位点"><button class="btn tiny" id="enzSetAll">全选当前</button><button class="btn tiny" id="enzSetNone">清空</button></div>' +
      '<div class="hint" style="margin-bottom:3px">勾选的酶构成 Selected Enzymes 酶集；全部勾选等于使用 All Enzymes。更改立即保存。</div>' +
      '<div id="enzSetList" class="setlist">' + rows + '</div>',
      [{ label: '取消' }, { label: 'OK', primary: true, fn: function () {
        var checked = $$('#enzSetList input:checked').map(function (c) { return c.dataset.enz; });
        tstate.enzSet = (checked.length === all.length || checked.length === 0) ? null : checked;
        saveSets(); enzSetInfo(); analyzeEnzymes(); toast('当前酶集：' + (tstate.enzSet ? checked.length + ' 种' : '全部'));
      } }]);
    var q = $('#enzSetQ');
    q.addEventListener('input', function () {
      var v = q.value.trim().toUpperCase();
      $$('#enzSetList .setrow').forEach(function (r) { r.style.display = (!v || r.dataset.name.indexOf(v) >= 0 || r.dataset.site.indexOf(v) >= 0) ? '' : 'none'; });
    });
    $('#enzSetAll').addEventListener('click', function () { $$('#enzSetList .setrow').forEach(function (r) { if (r.style.display !== 'none') r.querySelector('input').checked = true; }); });
    $('#enzSetNone').addEventListener('click', function () { $$('#enzSetList .setrow').forEach(function (r) { r.querySelector('input').checked = false; }); });
  }
  function openEnzFilterDialog() {
    P.openDlg('Filter Enzymes · 按性质筛选酶集',
      '<div class="grid2"><div class="field"><label class="f">识别位点长度 ≥</label><input type="number" id="efMin" value="4" min="4" max="12"></div>' +
      '<div class="field"><label class="f">识别位点长度 ≤</label><input type="number" id="efMax" value="6" min="4" max="12"></div></div>' +
      '<div class="field"><label class="f">名称包含（可空）</label><input type="text" id="efName" placeholder="如 Eco"></div>' +
      '<label class="ckline"><button class="sw on" data-sw="efLig"></button>仅保留可被连接酶连接的粘性末端 / 平末端（全部酶）</label>' +
      '<div class="hint" style="margin-top:5px">筛选结果会成为当前 Selected Enzymes 酶集，并可继续在「选择酶集」中手工增删。</div>',
      [{ label: '取消' }, { label: '生成酶集', primary: true, fn: function () {
        var lo = parseInt($('#efMin').value, 10) || 4, hi = parseInt($('#efMax').value, 10) || 6, nm = ($('#efName').value || '').toUpperCase();
        var names = allEnzymes().filter(function (e) {
          var len = e[1].replace('^', '').length;
          return len >= lo && len <= hi && (!nm || e[0].toUpperCase().indexOf(nm) >= 0);
        }).map(function (e) { return e[0]; });
        tstate.enzSet = names.length === allEnzymes().length ? null : names;
        saveSets(); enzSetInfo(); analyzeEnzymes(); toast('已生成酶集：' + names.length + ' 种');
      } }]);
  }
  function addCustomEnzyme() {
    P.openDlg('Add / Edit Enzyme · 自定义酶',
      '<div class="grid2"><div class="field"><label class="f">酶名 Name</label><input type="text" id="ceName" placeholder="如 MyEnz"></div>' +
      '<div class="field"><label class="f">识别位点（含 ^ 切口）</label><input type="text" id="ceSite" class="mono" placeholder="G^AATTC"></div></div>' +
      '<div class="hint">位点仅限 A C G T 及 IUB 简并码，用 ^ 标记切割位置（如 G^AATTC、ATGCA^T）。自定义酶会加入 All Enzymes 并保存到本机。</div>',
      [{ label: '取消' }, { label: '添加', primary: true, fn: function () {
        var n = ($('#ceName').value || '').trim(), s = ($('#ceSite').value || '').toUpperCase().replace(/\s+/g, '');
        if (!/^[A-Za-z0-9]+$/.test(n)) { toast('请输入合法的酶名'); return false; }
        if (!/^[ACGTURYKMSWBDHVN^]+$/.test(s) || s.indexOf('^') < 0) { toast('识别位点格式有误（需要 ^）'); return false; }
        if (allEnzymes().some(function (e) { return e[0] === n; })) { toast('同名酶已存在'); return false; }
        tstate.customEnz.push({ name: n, site: s });
        if (tstate.enzSet) tstate.enzSet.push(n);
        saveSets(); enzSetInfo(); analyzeEnzymes(); toast('已添加自定义酶 ' + n);
      } }]);
  }
  P.Tools = {};
  P.Tools.primerEnzymes = function (seq) {
    var out = [], set = curEnzymes(), i, cuts;
    for (i = 0; i < set.length; i++) {
      cuts = enzymeSites(seq, set[i][1]);
      if (cuts.length) out.push({ name: set[i][0], site: set[i][1], pos: cuts[0] });
    }
    out.sort(function (a, b) { return a.pos - b.pos || a.name.localeCompare(b.name); });
    return out.slice(0, 60);
  };

  /* ================= Motif Analysis ================= */
  function analyzeMotifs() {
    var seq = state.seq, out = $('#motifOut');
    if (!seq) { out.innerHTML = '<div class="hint">请先在 GeneTank 载入序列。</div>'; return; }
    var mode = P.segVal('#segMotifMode') || 'table', q = ($('#motifFilter').value || '').trim().toUpperCase();
    var maxSites = parseInt($('#motifMax').value, 10) || 20, hit = [], absent = [], i, m, fw, rv, sites;
    for (i = 0; i < D.motifs.length; i++) {
      m = D.motifs[i];
      if (q && m[0].toUpperCase().indexOf(q) < 0) continue;
      fw = findIUB(seq, m[1]); rv = findIUB(seq, E.revcomp(m[1]));
      sites = fw.map(function (x) { return { pos: x + 1, strand: '+' }; }).concat(rv.map(function (x) { return { pos: x + 1, strand: '-' }; }));
      sites.sort(function (a, b) { return a.pos - b.pos; });
      if (sites.length) hit.push({ name: m[0], site: m[1], desc: m[2] || '', sites: sites.slice(0, 50) }); else absent.push(m);
    }
    hit.sort(function (a, b) { return a.sites.length - b.sites.length || a.name.localeCompare(b.name); });
    tstate.motifLast = { hit: hit, absent: absent };
    var h = '';
    if (mode === 'table') {
      var shown = hit.filter(function (x) { return x.sites.length <= maxSites; });
      h = '<div class="hint" style="margin-bottom:4px">收录 ' + D.motifs.length + ' 个基序 · 命中 <b>' + hit.length + '</b> 个 · 显示位点数 ≤ ' + maxSites + ' 的 <b>' + shown.length + '</b> 个（+ 正义链，− 反义链）</div>';
      h += '<div class="tblwrap"><table class="table"><tr><th class="l">Motif</th><th class="l">Sequence</th><th>#</th><th class="l">位点位置 Sites</th></tr>';
      if (!shown.length) h += '<tr><td colspan="4" class="l" style="text-align:center;color:#606060">没有符合条件的基序</td></tr>';
      shown.forEach(function (x) {
        h += '<tr><td class="l"><b>' + esc(x.name) + '</b>' + (x.desc ? '<div class="hint" style="max-width:150px;white-space:normal">' + esc(x.desc) + '</div>' : '') + '</td><td class="l mono">' + esc(x.site) + '</td><td>' + x.sites.length + '</td><td class="l mono">' + x.sites.slice(0, 10).map(function (s) { return s.pos + s.strand; }).join(', ') + (x.sites.length > 10 ? ' …' : '') + '</td></tr>';
      });
      h += '</table></div>';
    } else if (mode === 'seq') {
      h = '<div class="hint" style="margin-bottom:4px">Sequence 视图：显示前 14 个命中基序的位点上下文。</div>';
      hit.slice(0, 14).forEach(function (x) {
        var s = x.sites[0], p0 = s.pos - 1, l = Math.max(0, p0 - 15), r = Math.min(seq.length, p0 + x.site.length + 12);
        var line = seq.slice(l, p0) + '<b style="background:#ffff00">' + seq.slice(p0, p0 + x.site.length) + '</b>' + seq.slice(p0 + x.site.length, r);
        h += '<div class="seqline"><b>' + esc(x.name) + '</b> <span class="mono">' + esc(x.site) + '</span> @' + s.pos + s.strand + '：<span class="mono">' + line + '</span></div>';
      });
      if (!hit.length) h += '<div class="hint">没有命中基序。</div>';
    } else if (mode === 'map') {
      h = mapRows(hit.map(function (x) { return { name: x.name, cuts: x.sites.map(function (s) { return s.pos; }) }; }), seq.length);
      if (!hit.length) h += '<div class="hint">没有命中基序。</div>';
    } else {
      h = '<div class="hint">Motifs Absent · 序列中未出现的基序：<b>' + absent.length + '</b> 个</div>' + chipList(absent, 220);
    }
    out.innerHTML = h;
  }

  /* ================= Graphs: Tm / GC% / Internal Stability ================= */
  function drawGraph() {
    var seq = state.seq, box = $('#graphOut');
    if (!seq || seq.length < 8) { box.innerHTML = '<div class="hint">请先载入足够长的序列。</div>'; return; }
    var mode = P.segVal('#segGraph') || 'tm', p = P.readParams(), vals, label, unit, step = 1;
    var L = Math.max(5, Math.min(60, parseInt($('#graphLen').value, 10) || 25));
    if (mode === 'stab') { vals = E.stabilityProfile(seq, p); L = 5; label = 'Internal Stability · 5-mer ΔG'; unit = 'kcal/mol'; }
    else if (mode === 'gc') { vals = E.gcProfile(seq, L); label = 'GC % · ' + L + '-mer'; unit = '%'; }
    else { vals = E.tmProfile(seq, L, p); label = 'Melting Temp · ' + L + '-mer'; unit = '℃'; }
    if (L > seq.length) { box.innerHTML = '<div class="hint">窗口长度大于序列长度。</div>'; return; }
    var n = vals.length, mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    if (mx - mn < 1e-6) { mx += 1; mn -= 1; }
    var pad = (mx - mn) * 0.08; mn -= pad; mx += pad;
    var W = 340, H = 132, xl = 40, xr = 8, yt = 8, yb = 22, iw = W - xl - xr, ih = H - yt - yb;
    function X(i) { return xl + (n === 1 ? iw / 2 : i / (n - 1) * iw); }
    function Y(v) { return yt + (1 - (v - mn) / (mx - mn)) * ih; }
    var pts = [], i;
    for (i = 0; i < n; i++) pts.push(X(i).toFixed(1) + ',' + Y(vals[i]).toFixed(1));
    var color = mode === 'tm' ? '#000080' : mode === 'gc' ? '#006000' : '#800000';
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" id="graphSvg">';
    svg += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#fff"/>';
    for (i = 0; i <= 3; i++) {
      var gv = mn + (mx - mn) * i / 3, gy = Y(gv);
      svg += '<line x1="' + xl + '" y1="' + gy.toFixed(1) + '" x2="' + (W - xr) + '" y2="' + gy.toFixed(1) + '" stroke="#c8c8c8" stroke-width="0.6"/>';
      svg += '<text x="' + (xl - 3) + '" y="' + (gy + 3).toFixed(1) + '" font-size="8" text-anchor="end" fill="#404040">' + gv.toFixed(1) + '</text>';
    }
    // highlight current primer window
    var cp = state.cur[state.pick] || state.cur.sense || state.cur.anti;
    if (cp && mode !== 'stab') {
      var x0 = X(Math.max(0, cp.start)), x1 = X(Math.min(n - 1, cp.end - 1));
      svg += '<rect x="' + x0.toFixed(1) + '" y="' + yt + '" width="' + Math.max(1, x1 - x0).toFixed(1) + '" height="' + ih + '" fill="rgba(200,0,0,0.16)"/>';
    } else if (cp && mode === 'stab') {
      var s0 = X(Math.max(0, cp.start)), s1 = X(Math.min(n - 1, cp.end - 1));
      svg += '<rect x="' + s0.toFixed(1) + '" y="' + yt + '" width="' + Math.max(1, s1 - s0).toFixed(1) + '" height="' + ih + '" fill="rgba(200,0,0,0.10)"/>';
    }
    svg += '<polyline fill="none" stroke="' + color + '" stroke-width="1.1" points="' + pts.join(' ') + '"/>';
    svg += '<line x1="' + xl + '" y1="' + yt + '" x2="' + xl + '" y2="' + (H - yb) + '" stroke="#000" stroke-width="0.8"/>';
    svg += '<line x1="' + xl + '" y1="' + (H - yb) + '" x2="' + (W - xr) + '" y2="' + (H - yb) + '" stroke="#000" stroke-width="0.8"/>';
    var ticks = [1, Math.round(n / 2), n];
    ticks.forEach(function (t, k) {
      var v = mode === 'stab' ? t : t + (mode === 'gc' || mode === 'tm' ? L - 1 : 0);
      svg += '<text x="' + X(t - 1).toFixed(1) + '" y="' + (H - 8) + '" font-size="8" text-anchor="' + (k === 0 ? 'start' : k === 2 ? 'end' : 'middle') + '" fill="#404040">' + v + '</text>';
    });
    svg += '</svg>';
    tstate.graph = { vals: vals, label: label, unit: unit, L: L, mode: mode, n: n, xl: xl, iw: iw, W: W };
    box.innerHTML = '<div class="hint" style="margin-bottom:2px">' + esc(label) + '（红线框 = 当前引物位置）</div><div class="chartbox">' + svg + '<div class="chartread" id="graphRead">点击 / 触摸曲线查看任意位置读数</div></div>';
  }
  function graphPoint(ev) {
    var g = tstate.graph, svg = $('#graphSvg'); if (!g || !svg) return;
    var rect = svg.getBoundingClientRect(), scale = g.W / rect.width, x = (ev.clientX - rect.left) * scale;
    var f = Math.min(1, Math.max(0, (x - g.xl) / g.iw)), idx = Math.round(f * (g.n - 1));
    var v = g.vals[idx];
    var posTxt = g.mode === 'stab' ? (idx + 1) + '–' + (idx + 5) : (idx + 1) + '–' + (idx + g.L);
    $('#graphRead').textContent = '位置 ' + posTxt + '（bp）：' + (g.mode === 'stab' ? f2(v) : f1(v)) + ' ' + g.unit;
  }

  /* ================= Optical Activity / Hybridization Time ================= */
  function computeOptical() {
    var s = state.cur.sense, a = state.cur.anti, c = state.cur[state.pick] || s || a, out = $('#opticalOut');
    var list = [];
    if (s) list.push(['Sense', s.seq]);
    if (a) list.push(['Anti-sense', a.seq]);
    if (!list.length && c) list.push([state.pick === 'sense' ? 'Sense' : 'Anti-sense', c.seq]);
    if (!list.length) { out.innerHTML = '当前没有选中的引物：请先在结果页选择引物。'; return; }
    var h = '<div class="tblwrap"><table class="table"><tr><th>引物</th><th>MW (g/mol)</th><th>nmol / A260</th><th>µg / A260</th><th>ε260 (M⁻¹cm⁻¹)</th></tr>';
    list.forEach(function (x) {
      var mw = E.mw(x[1]), nm = E.nmolPerOD(x[1]), ug = E.activity(x[1]), eps = mw / ug * 1000;
      h += '<tr><td class="l">' + x[0] + '</td><td>' + f1(mw) + '</td><td>' + f2(nm) + '</td><td>' + f2(ug) + '</td><td>' + Math.round(eps) + '</td></tr>';
    });
    h += '</table></div><div class="hint" style="margin-top:4px">A260 = 0.02 × 浓度(µg/mL)：1 OD 引物溶于 1 mL 水即为表中 µg/A260；nmol/A260 用于换算摩尔浓度（MW 与消光系数按碱基近似，与原版 Optical Activity 报告一致）。</div>';
    out.innerHTML = h;
  }
  function computeHyb() {
    var len = parseInt($('#hybLen').value, 10) || 20, conc = parseFloat($('#hybConc').value) || 100, p = P.readParams();
    var r = E.hybridizationTime(len, conc, E.saltK(p) * 1000), t = r.seconds, txt;
    if (t < 60) txt = t.toFixed(2) + ' 秒';
    else if (t < 3600) txt = (t / 60).toFixed(2) + ' 分钟';
    else if (t < 86400) txt = (t / 3600).toFixed(2) + ' 小时';
    else txt = (t / 86400).toFixed(2) + ' 天';
    $('#hybOut').innerHTML = '浓度 ' + conc + ' µg/mL ≈ ' + (r.concM * 1e6).toFixed(2) + ' µM（' + len + '-mer，MW≈' + (len * 325) + '）· 速率常数 k ≈ ' + r.k.toExponential(2) +
      ' M⁻¹s⁻¹ · 杂交半衰期 t½ ≈ <b>' + txt + '</b><div class="hint" style="margin-top:3px">按 Wetmur–Davidson 随机序列近似：k = 3.5×10⁵·√L·√([Na⁺]/0.4 M)，t½ = ln2/(k·C)。仅供估算。</div>';
  }

  /* ================= internal stability report for the current primer ================= */
  function internalReport() {
    var c = state.cur[state.pick] || state.cur.sense || state.cur.anti;
    if (!c) { toast('请先选择一条引物'); return; }
    var p = P.readParams(), list = E.internalStability(c.seq, p), h = '<div class="hint" style="margin-bottom:4px">' + (state.pick === 'sense' ? 'Sense' : 'Anti-sense') + ' 5\'-' + esc(c.seq) + '-3\' · 每个 5-mer 的 ΔG（kcal/mol，越负越稳定）；理想引物：5\' 端稳定、3\' 端不稳定。</div>';
    h += '<div class="tblwrap"><table class="table"><tr><th>位置</th><th>5-mer</th><th>ΔG kcal/mol</th></tr>';
    list.forEach(function (x) { var cls = x.dg <= -8 ? ' style="color:#c00000;font-weight:700"' : ''; h += '<tr><td>' + x.pos + '–' + (x.pos + 4) + '</td><td class="l mono">' + c.seq.substr(x.pos - 1, 5) + '</td><td' + cls + '>' + f2(x.dg) + '</td></tr>'; });
    h += '</table></div>';
    P.openDlg('Internal Stability Report', h, [{ label: '关闭' }]);
  }

  /* ================= Preferences dialog ================= */
  P.Tools.openPrefs = function () {
    var p = P.readParams(), W = E.WEIGHTS;
    P.openDlg('Preferences · 偏好设置',
      '<div class="sec-h">Search</div><div class="grid2">' +
      '<div class="field"><label class="f">Default Primer Length (bp)</label><input type="number" id="pfLen" value="' + p.minLen + '" min="8" max="70"></div>' +
      '<div class="field"><label class="f">Maximum Primer Length (bp)</label><input type="number" id="pfLen2" value="' + p.maxLen + '" min="8" max="70"></div>' +
      '<div class="field"><label class="f">Maximum Number of Pairs</label><input type="number" id="pfPairs" value="' + p.maxPairs + '" min="10" max="1000"></div>' +
      '<div class="field"><label class="f">PCR Product Size min (bp)</label><input type="number" id="pfProd1" value="' + p.minProduct + '" min="20"></div>' +
      '<div class="field"><label class="f">PCR Product Size max (bp)</label><input type="number" id="pfProd2" value="' + p.maxProduct + '" min="50"></div>' +
      '<div class="field"><label class="f">GC% min (%)</label><input type="number" id="pfGC1" value="' + p.minGC + '" min="0" max="100"></div>' +
      '<div class="field"><label class="f">GC% max (%)</label><input type="number" id="pfGC2" value="' + p.maxGC + '" min="0" max="100"></div>' +
      '<div class="field"><label class="f">Tm min (℃)</label><input type="number" id="pfTm1" value="' + p.minTm + '" min="20" max="95"></div>' +
      '<div class="field"><label class="f">Tm max (℃)</label><input type="number" id="pfTm2" value="' + p.maxTm + '" min="20" max="95"></div></div>' +
      '<div class="sec-h">Thermodynamics</div><div class="grid2">' +
      '<div class="field"><label class="f">Nucleic Acid Conc. (pM)</label><input type="number" id="pfConc" value="' + p.conc + '" min="1"></div>' +
      '<div class="field"><label class="f">Monovalent Ion (mM)</label><input type="number" id="pfNa" value="' + p.na + '" min="0" step="0.1"></div>' +
      '<div class="field"><label class="f">Free [Mg²⁺] (mM)</label><input type="number" id="pfMg" value="' + p.mg + '" min="0" step="0.1"></div>' +
      '<div class="field"><label class="f">Temperature for ΔG (℃)</label><input type="number" id="pfTemp" value="' + p.temp + '" min="4" max="60"></div></div>' +
      '<div class="hint">Total [Na⁺] equivalent = Na⁺ + 4·√(Mg²⁺×1000)（mM）</div>' +
      '<div class="sec-h">Rating Weights（原版 PREF.TBL：Dimer 1.7 · Hairpin 1.4 · False Priming 1.5 · Cross Dimer 1.3 · Tm 差 1.7）</div><div class="grid2">' +
      '<div class="field"><label class="f">Hairpin 发夹</label><input type="number" id="pfWH" value="' + W.hairpin + '" step="0.1" min="0"></div>' +
      '<div class="field"><label class="f">Dimer 自身二聚体</label><input type="number" id="pfWD" value="' + W.dimer + '" step="0.1" min="0"></div>' +
      '<div class="field"><label class="f">False Priming 错配</label><input type="number" id="pfWF" value="' + W.false + '" step="0.1" min="0"></div>' +
      '<div class="field"><label class="f">Cross Dimer 交叉</label><input type="number" id="pfWC" value="' + W.cross + '" step="0.1" min="0"></div>' +
      '<div class="field"><label class="f">Tm 差 (Pair)</label><input type="number" id="pfWT" value="' + W.tm + '" step="0.1" min="0"></div></div>' +
      '<div class="hint">单引物 Rating = 100 − (1.7·|ΔG Dimer| + 1.4·|ΔG Hairpin| + 1.5·|ΔG False Priming|)；对 = 两条单引物平均 − 1.7·|ΔTm| − 1.3·|ΔG Cross Dimer|。ΔG 取最稳定结构，未形成按 0 计。</div>' +
      '<div class="sec-h">NCBI Primer-BLAST 验证（自动填表默认值）</div><div class="grid2">' +
      '<div class="field"><label class="f">PCR product size Min (bp)</label><input type="number" id="pfNcbiMin" value="' + P.ncbiSettings().min + '" min="20"></div>' +
      '<div class="field"><label class="f">PCR product size Max (bp)</label><input type="number" id="pfNcbiMax" value="' + P.ncbiSettings().max + '" min="50"></div></div>' +
      '<div class="field"><label class="f">Organism（物种 / taxid）</label><input type="text" id="pfNcbiOrg" value="' + esc(P.ncbiSettings().organism) + '"></div>' +
      '<div class="hint">选择结果中的引物对后点 “NCBI 验证”（或 功能 → NCBI Primer-BLAST 验证），会用 NCBI 官方 bookmark 参数把模板 FASTA、正/反向引物、产物长度与物种一次性填入页面。</div>',
      [{ label: '取消' }, { label: 'OK', primary: true, fn: function () {
        var map = { pfLen: '#pMinLen', pfLen2: '#pMaxLen', pfPairs: '#pMaxPairs', pfProd1: '#pMinProduct', pfProd2: '#pMaxProduct',
          pfGC1: '#pMinGC', pfGC2: '#pMaxGC', pfTm1: '#pMinTm', pfTm2: '#pMaxTm',
          pfConc: '#pConc', pfNa: '#pNa', pfMg: '#pMg', pfTemp: '#pTemp' };
        Object.keys(map).forEach(function (k) { var v = parseFloat($('#' + k).value); if (!isNaN(v)) $(map[k]).value = v; });
        W.hairpin = parseFloat($('#pfWH').value) || 0; W.dimer = parseFloat($('#pfWD').value) || 0;
        W.false = parseFloat($('#pfWF').value) || 0; W.cross = parseFloat($('#pfWC').value) || 0;
        W.tm = parseFloat($('#pfWT').value) || 0;
        var nm = parseFloat($('#pfNcbiMin').value), nx = parseFloat($('#pfNcbiMax').value);
        P.saveNcbiSettings({ min: !isNaN(nm) ? nm : 80, max: !isNaN(nx) ? nx : 200, organism: $('#pfNcbiOrg').value || 'Palaemon carinicauda (taxid:392227)' });
        P.syncDerived(); toast('偏好设置已应用');
      } }]);
  };

  /* dedicated small dialog for the NCBI Primer-BLAST defaults (功能 → Primer-BLAST 验证设置) */
  P.Tools.openNcbiPrefs = function () {
    var c = P.ncbiSettings(), s = P.state;
    P.openDlg('NCBI Primer-BLAST 验证设置',
      '<div class="notice">选择引物后点 “NCBI 验证”，自动打开 NCBI 的 Primer-BLAST 页面并预填模板、两条引物、产物长度范围与物种（NCBI 官方 Save search parameters 书签参数）。</div>' +
      '<div class="sec-h">PCR product size</div><div class="grid2">' +
      '<div class="field"><label class="f">Min (bp)</label><input type="number" id="ncbiMin" value="' + c.min + '" min="20"></div>' +
      '<div class="field"><label class="f">Max (bp)</label><input type="number" id="ncbiMax" value="' + c.max + '" min="50"></div></div>' +
      '<div class="sec-h">Primer Pair Specificity Checking</div>' +
      '<div class="field"><label class="f">Organism</label><input type="text" id="ncbiOrg" value="' + esc(c.organism) + '"></div>' +
      '<div class="hint">当前模板：' + esc(s.name || '未载入') + ' · ' + (s.seq ? s.seq.length + ' bp' : '0 bp') +
      '　当前引物：' + (s.cur.sense ? esc(s.cur.sense.seq) : '—') + ' / ' + (s.cur.anti ? esc(s.cur.anti.seq) : '—') + '</div>',
      [{ label: '取消' },
       { label: '打开验证页', fn: function () { P.saveNcbiSettings(readNcbi()); P.ncbiCheck(); } },
       { label: 'OK', primary: true, fn: function () { P.saveNcbiSettings(readNcbi()); toast('验证默认值已保存'); } }]);
    function readNcbi() {
      return { min: parseFloat($('#ncbiMin').value) || 80, max: parseFloat($('#ncbiMax').value) || 200, organism: $('#ncbiOrg').value || 'Palaemon carinicauda (taxid:392227)' };
    }
  };

  /* ================= report actions from menu ================= */
  P.Tools.reportAction = function (kind) {
    var cp = state.cur[state.pick] || state.cur.sense || state.cur.anti;
    if (kind === 'hairpin' || kind === 'dimer' || kind === 'false' || kind === 'cross') {
      if (kind === 'cross') { P.structReport('cross', 'sense'); return; }
      if (!cp) { toast('请先选择一条引物（结果列表 / Direct Select / 点击序列）'); return; }
      P.structReport(kind, state.pick);
      return;
    }
    if (kind === 'instab') { internalReport(); return; }
    if (kind === 'optical') { P.openPanel('report'); computeOptical(); $('#opticalOut').scrollIntoView({ block: 'nearest' }); return; }
    if (kind === 'hybrid') { P.openPanel('report'); $('#hybLen').scrollIntoView({ block: 'center' }); return; }
    if (kind === 'tm' || kind === 'gc' || kind === 'seqstab') {
      P.openPanel('report');
      P.setSeg('#segGraph', kind === 'seqstab' ? 'stab' : kind);
      drawGraph();
      return;
    }
  };

  /* ================= appendices ================= */
  function renderCodes() {
    var h = '<div class="sec-h">附录 B · Degenerate Code 简并碱基</div><div class="tblwrap"><table class="table"><tr><th>码</th><th>碱基</th><th class="l">含义</th></tr>';
    E.IUB.forEach(function (x) { h += '<tr><td><b>' + x[0] + '</b></td><td class="mono">' + x[1] + '</td><td class="l">' + esc(x[2]) + '</td></tr>'; });
    h += '</table></div><div class="sec-h" id="aaTable" style="margin-top:10px">附录 C · Amino Acid Symbols 氨基酸符号</div><div class="tblwrap"><table class="table"><tr><th>1-letter</th><th>3-letter</th><th class="l">名称</th></tr>';
    E.AA.forEach(function (x) { h += '<tr><td><b>' + x[0] + '</b></td><td>' + x[1] + '</td><td class="l">' + esc(x[2]) + '</td></tr>'; });
    h += '</table></div><div class="sec-h" style="margin-top:10px">附录 D · Software Limits 软件限制</div><div class="tblwrap"><table class="table">' +
      '<tr><td class="l">识别位点长度 (Restriction Enzyme)</td><td>4 – 12 bp</td></tr>' +
      '<tr><td class="l">每种酶/基序最多显示切点/位点</td><td>50</td></tr>' +
      '<tr><td class="l">最大搜索引物对数</td><td>100（Preferences 可调至 1000）</td></tr>' +
      '<tr><td class="l">酶总数 / 基序总数（来自 data/*.tbl）</td><td>' + allEnzymes().length + ' / ' + D.motifs.length + '</td></tr></table></div>';
    $('#codesOut').innerHTML = h;
  }

  /* ================= Software Update (软件更新) ================= */
  var UPD_CFG_KEY = 'pp5m_update_cfg', UPD_STAGE_KEY = 'pp5m_staged_update', UPD_BOOT_KEY = 'pp5m_staged_boot';
  var APP_META = (function () {
    function mc(n) { var m = document.querySelector('meta[name="' + n + '"]'); return m ? (m.getAttribute('content') || '') : ''; }
    var notes = mc('pp5-notes').split('|').map(trim).filter(function (x) { return !!x; });
    return { version: trim(mc('pp5-version')) || '0.0.0', build: trim(mc('pp5-build')), channel: trim(mc('pp5-channel')) || 'stable', notes: notes };
  })();

  function trim(x) { return String(x == null ? '' : x).replace(/^\s+|\s+$/g, ''); }
  function cmpVer(a, b) {
    var x = String(a).replace(/^v/i, '').split(/[.\-+]/), y = String(b).replace(/^v/i, '').split(/[.\-+]/), i;
    for (i = 0; i < 4; i++) {
      var p = parseInt(x[i] || '0', 10) || 0, q = parseInt(y[i] || '0', 10) || 0;
      if (p !== q) return p > q ? 1 : -1;
    }
    return 0;
  }
  function fmtSize(n) {
    n = +n || 0;
    if (n >= 1048576) return (Math.round(n / 104857.6) / 10) + ' MB';
    if (n >= 1024) return (Math.round(n / 102.4) / 10) + ' KB';
    return n + ' B';
  }
  function fmtTime(ts) {
    var d = new Date(ts), p = function (v) { return (v < 10 ? '0' : '') + v; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function updCfg() {
    var c = { manifest: '', auto: true, ignored: '', lastCheck: 0, lastVersion: '', lastError: '', notified: '' };
    try {
      var o = JSON.parse(localStorage.getItem(UPD_CFG_KEY) || 'null');
      if (o && typeof o === 'object') Object.keys(c).forEach(function (k) { if (o[k] != null) c[k] = o[k]; });
    } catch (e) { /* ignore */ }
    return c;
  }
  function saveUpdCfg(c) { try { localStorage.setItem(UPD_CFG_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ } }
  function stageInfo() {
    try {
      var o = JSON.parse(localStorage.getItem(UPD_STAGE_KEY) || 'null');
      return (o && o.html && o.version) ? o : null;
    } catch (e) { return null; }
  }
  function metaTag(html, name) {
    var re = new RegExp('<meta\\b[^>]*name\\s*=\\s*["\']' + name + '["\'][^>]*>', 'i');
    var t = re.exec(html); if (!t) return '';
    var c = /content\s*=\s*["']([^"']*)["']/i.exec(t[0]); if (!c) return '';
    return c[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
  }
  function metaFromHtml(html) {
    return {
      version: trim(metaTag(html, 'pp5-version')).replace(/^v/i, ''),
      build: trim(metaTag(html, 'pp5-build')),
      channel: trim(metaTag(html, 'pp5-channel')) || 'stable',
      notes: metaTag(html, 'pp5-notes').split('|').map(trim).filter(Boolean)
    };
  }
  function fetchWithTimeout(url, opts, ms) {
    if (!window.fetch) return Promise.reject(new Error('浏览器不支持 fetch'));
    opts = opts || {};
    if (window.AbortController) {
      var ac = new AbortController();
      var t = setTimeout(function () { ac.abort(); }, ms || 12000);
      opts.signal = ac.signal;
      return fetch(url, opts).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
    }
    return fetch(url, opts);
  }
  function normManifest(j, base) {
    if (!j || typeof j !== 'object') throw new Error('更新清单内容为空');
    var ver = trim(j.version != null ? j.version : j.ver).replace(/^v/i, '');
    if (!/^\d+(\.\d+){0,3}$/.test(ver)) throw new Error('更新清单缺少合法的 version 字段（例如 "1.1.0"）');
    var notes = [];
    if (Array.isArray(j.notes)) notes = j.notes.map(function (x) { return trim(x); }).filter(Boolean);
    else if (j.notes) notes = String(j.notes).split(/\r?\n/).map(trim).filter(Boolean);
    var u = trim(j.url || j.file || j.download || '');
    if (u) { try { if (window.URL) u = new URL(u, base).href; } catch (e) { /* keep relative */ } }
    return {
      version: ver, build: trim(j.build || j.date || ''), channel: trim(j.channel || 'stable'),
      url: u, size: +j.size || 0, sha256: trim(j.sha256 || '').toLowerCase(),
      minVersion: trim(j.minVersion || '').replace(/^v/i, ''), notes: notes, manifestUrl: base
    };
  }
  function decodeUtf8(b) {
    if (window.TextDecoder) { try { return new TextDecoder('utf-8').decode(b); } catch (e) { /* fall through */ } }
    var s = '', CH = 8192, i;
    for (i = 0; i < b.length; i += CH) s += String.fromCharCode.apply(null, b.subarray(i, i + CH));
    try { return decodeURIComponent(escape(s)); } catch (e2) { return s; }
  }
  function sha256Hex(bytes) {
    try {
      if (!(window.crypto && crypto.subtle && crypto.subtle.digest)) return Promise.resolve(null);
      return crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
        var a = new Uint8Array(buf), h = '', i;
        for (i = 0; i < a.length; i++) h += (a[i] < 16 ? '0' : '') + a[i].toString(16);
        return h;
      }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  function saveBlob(name, blob) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); document.body.removeChild(a); }, 800);
  }
  function fetchBinary(url, onProg) {
    return fetchWithTimeout(url, { cache: 'no-store' }, 30000).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + '（安装包下载失败' + (r.status === 404 ? '：文件不存在' : '') + '）');
      var total = +(r.headers.get('content-length') || 0);
      if (!r.body || !r.body.getReader) {
        return r.arrayBuffer().then(function (ab) { if (onProg) onProg(1, ab.byteLength, ab.byteLength); return new Uint8Array(ab); });
      }
      var reader = r.body.getReader(), chunks = [], got = 0;
      function pump() {
        return reader.read().then(function (res) {
          if (res.done) {
            var out = new Uint8Array(got), off = 0;
            chunks.forEach(function (c) { out.set(c, off); off += c.length; });
            return out;
          }
          chunks.push(res.value); got += res.value.length;
          if (onProg) onProg(total ? Math.min(1, got / total) : 0, got, total);
          return pump();
        });
      }
      return pump();
    });
  }

  /* ---- About page card ---- */
  function renderUpdateCard() {
    var box = $('#updBody'); if (!box) return;
    var c = updCfg(), st = stageInfo();
    var cur = 'v' + APP_META.version;
    if ($('#appVer')) $('#appVer').textContent = cur;
    if ($('#footVer')) $('#footVer').textContent = cur;
    var newer = c.lastVersion && cmpVer(c.lastVersion, APP_META.version) > 0;
    var ignored = newer && c.ignored === c.lastVersion;
    var hasNew = newer && !ignored;
    var stagedNewer = !!(st && cmpVer(st.version, APP_META.version) > 0);
    var installed = !!(st && cmpVer(st.version, APP_META.version) === 0);
    var pillCls = 'upd-pill', pillTxt = '尚未检查';
    if (installed) { pillCls += ' installed'; pillTxt = '应用内更新已生效'; }
    else if (stagedNewer) { pillCls += ' installed'; pillTxt = '已暂存 v' + st.version; }
    else if (hasNew) { pillCls += ' new'; pillTxt = '发现新版本 v' + c.lastVersion; }
    else if (ignored) { pillTxt = '已忽略 v' + c.ignored; }
    else if (c.lastCheck && c.lastError) { pillTxt = '上次检查失败'; }
    else if (c.lastCheck) { pillTxt = '已是最新版本'; }
    var tag = $('#updTag'); if (tag) tag.textContent = cur + (installed ? ' · 应用内 v' + st.version : '');
    var h = '<div class="upd-cur"><div class="upd-curver"><b>' + esc(cur) + '</b><span>Build ' + esc(APP_META.build || '—') + ' · 通道 ' + esc(APP_META.channel) + ' · 单文件离线版</span></div><span class="' + pillCls + '">' + esc(pillTxt) + '</span></div>';
    h += '<div class="upd-actions">' +
      '<button class="btn sm primary" id="btnUpdCheck">检查更新</button>' +
      '<button class="btn sm" id="btnUpdFile">从文件更新</button>' +
      '<button class="btn sm" id="btnUpdSet">更新设置</button></div>';
    h += '<div class="upd-meta">更新源：' + (trim(c.manifest) ? esc(c.manifest) : '未设置（点「更新设置」填写 update.json 地址）') +
      '<br>上次检查：' + (c.lastCheck ? esc(fmtTime(c.lastCheck)) : '从未') + (c.lastVersion ? ' · 清单版本 v' + esc(c.lastVersion) : '') +
      ' · 自动检查：' + (c.auto === false ? '关闭' : '开启') + '</div>';
    if (stagedNewer) {
      h += '<div class="upd-staged"><span>已暂存 v' + esc(st.version) + (st.build ? '（' + esc(st.build) + '）' : '') + '，重启或载入后生效。</span><button class="btn tiny" id="btnUpdApply">立即载入</button></div>';
    } else if (installed) {
      h += '<div class="upd-staged"><span>新版 v' + esc(st.version) + ' 保存在本机浏览器中，打开即用；如已用新版文件替换原文件，会自动以文件为准。</span><button class="btn tiny" id="btnUpdRemove">移除应用内更新</button></div>';
    }
    if (APP_META.notes.length) {
      h += '<div class="upd-notes-cur"><b>本版本更新内容（v' + esc(APP_META.version) + '）</b><ul class="upd-notes">' +
        APP_META.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>';
    }
    box.innerHTML = h;
    syncUpdateBadge();
  }
  function syncUpdateBadge() {
    var c = updCfg(), st = stageInfo();
    var has = c.lastVersion && cmpVer(c.lastVersion, APP_META.version) > 0 && c.ignored !== c.lastVersion;
    if (st && cmpVer(st.version, APP_META.version) >= 0 && cmpVer(st.version, c.lastVersion || '0') >= 0) has = false;
    var d = $('#tabDot'); if (d) d.hidden = !has;
  }

  /* ---- update dialogs ---- */
  function updHeadHtml(m) {
    return '<div class="upd-head"><div class="upd-vers"><span class="from">v' + esc(APP_META.version) + '</span><span class="ar">→</span><span class="to">v' + esc(m.version) + '</span></div>' +
      '<div class="upd-sub">' + (m.build ? '发布日期 ' + esc(m.build) + ' · ' : '') + (m.size ? '安装包 ' + esc(fmtSize(m.size)) + ' · ' : '') + '通道 ' + esc(m.channel || 'stable') + '</div></div>' +
      (m.notes && m.notes.length ? '<div class="sec-h" style="margin-top:2px">更新内容</div><ul class="upd-notes">' +
        m.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>'
        : '<div class="hint">该版本未附更新说明。</div>');
  }
  function showUpdateDialog(m, source) {
    P.openDlg('发现新版本 v' + m.version,
      updHeadHtml(m) +
      '<div class="upd-card-note"><b>应用内更新</b>：把新版保存在本机浏览器并立即生效，以后每次打开自动使用新版，无需寻找文件；也可以点「下载文件」保存完整 HTML 替换原文件（长期使用推荐后者）。</div>' +
      '<div class="upd-prog" id="updProg"><div class="pbar"><i id="updBar"></i></div><small id="updProgTxt">准备下载…</small></div>' +
      '<div id="updMsg"></div>',
      [{ label: '稍后' },
       { label: '忽略此版本', fn: function () { var c = updCfg(); c.ignored = m.version; saveUpdCfg(c); renderUpdateCard(); toast('已忽略 v' + m.version); } },
       { label: '下载文件', fn: function () { setTimeout(function () { downloadUpdateFile(m); }, 60); } },
       { label: '立即更新', primary: true, fn: function () { runInstall(m, { source: 'net' }); return false; } }]);
  }
  function downloadUpdateFile(m) {
    if (!m.url) { P.openDlg('下载安装包', '<div class="upd-err">更新清单里没有提供安装包地址（url），无法下载。</div>', [{ label: '好' }]); return; }
    toast('正在下载新版…');
    fetchWithTimeout(m.url, { cache: 'no-store' }, 30000).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.blob();
    }).then(function (b) {
      var name = 'PrimerPremier5-Mobile-v' + m.version + '.html';
      saveBlob(name, b);
      toast('已保存 ' + name + '，替换原文件即可');
    }).catch(function (e) {
      P.openDlg('下载失败', '<div class="upd-err">' + esc(e && e.message || e) + '</div><div class="upd-meta">也可以在浏览器打开以下链接手动下载：<br>' + esc(m.url) + '</div>',
        [{ label: '关闭' }, { label: '复制链接', fn: function () { copy(m.url, '下载链接'); } }]);
    });
  }
  function applyStagedUpdate() {
    var st = stageInfo();
    if (!st) { toast('没有可载入的暂存更新'); return false; }
    try {
      sessionStorage.setItem(UPD_BOOT_KEY, st.version);
      document.open(); document.write(st.html); document.close();
      return true;
    } catch (e) {
      try { sessionStorage.removeItem(UPD_BOOT_KEY); } catch (e2) { /* ignore */ }
      P.openDlg('应用内更新失败', '<div class="upd-err">无法载入暂存的新版本：' + esc(e && e.message || e) + '</div><div class="upd-meta">请改用「下载文件」保存新版 HTML，替换原文件后重新打开。</div>', [{ label: '好' }]);
      return false;
    }
  }
  function removeStaged() {
    var st = stageInfo() || {};
    P.openDlg('移除应用内更新',
      '<div class="upd-card-note">将删除保存在本机浏览器里的应用内更新' + (st.version ? ' v' + esc(st.version) : '') + '，并重新载入磁盘上的文件版本。</div>',
      [{ label: '取消' }, { label: '移除并重启', primary: true, fn: function () {
        try { localStorage.removeItem(UPD_STAGE_KEY); sessionStorage.removeItem(UPD_BOOT_KEY); } catch (e) { /* ignore */ }
        toast('已移除应用内更新，正在重启…');
        setTimeout(function () { location.reload(); }, 500);
      } }]);
  }
  function runInstall(m, opts) {
    var bar = $('#updBar'), txt = $('#updProgTxt'), prog = $('#updProg'), msg = $('#updMsg'), foot = $('#dlgFoot');
    if (prog) prog.classList.add('on');
    if (foot) P.$$('#dlgFoot button').forEach(function (b) { b.disabled = true; });
    function setP(frac, t) { if (bar) bar.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%'; if (txt && t) txt.textContent = t; }
    function fail(err) {
      var text = String(err && err.message || err);
      var live = msg && $('#dlgOverlay').classList.contains('on') && document.body.contains(msg);
      if (live) {
        msg.innerHTML = '<div class="upd-err">更新失败：' + esc(text) + '</div>';
        if (txt) txt.textContent = '已中止';
        if (foot) P.$$('#dlgFoot button').forEach(function (b) { b.disabled = false; });
      } else {
        P.openDlg('更新失败', '<div class="upd-err">更新失败：' + esc(text) + '</div>', [{ label: '好' }]);
      }
    }
    function done(html, nbytes) {
      var v = metaTag(html, 'pp5-version').replace(/^v/i, '');
      if (!/^\d+(\.\d+){0,3}$/.test(v)) return fail(new Error('安装包缺少版本号信息（meta pp5-version），已拒绝安装'));
      if (v !== m.version) return fail(new Error('安装包版本（v' + v + '）与更新清单（v' + m.version + '）不一致，已拒绝安装'));
      try {
        localStorage.setItem(UPD_STAGE_KEY, JSON.stringify({
          version: m.version, build: m.build || '', notes: m.notes || [], size: nbytes || 0,
          sha256: m.sha256 || '', url: m.url || '', ts: Date.now(), html: html
        }));
      } catch (e) { return fail(new Error('本机浏览器存储空间不足，无法暂存新版。请改用「下载文件」保存到本地后替换原文件')); }
      setP(1, '更新已就绪，正在重新载入…');
      P.closeDlg();
      toast('已更新到 v' + m.version + '，正在载入…');
      setTimeout(applyStagedUpdate, 500);
    }
    if (opts.source === 'file') {
      setP(0.5, '正在校验并写入本机…');
      setTimeout(function () { setP(1, '正在写入本机…'); done(opts.html, opts.bytes); }, 150);
      return;
    }
    if (!m.url) return fail(new Error('更新清单里没有提供安装包地址（url），无法在线更新'));
    setP(0.02, '正在连接下载服务器…');
    fetchBinary(m.url, function (frac, got, total) {
      setP(frac, total ? '正在下载安装包… ' + fmtSize(got) + ' / ' + fmtSize(total) : '正在下载安装包… ' + fmtSize(got));
    }).then(function (bytes) {
      if (m.size && bytes.length !== m.size) throw new Error('安装包大小不符（清单 ' + m.size + ' 字节，实际 ' + bytes.length + ' 字节），已拒绝安装');
      setP(1, '正在校验完整性…');
      return sha256Hex(bytes).then(function (hex) {
        if (m.sha256 && hex && hex !== m.sha256) throw new Error('SHA-256 校验失败（实际 ' + hex.slice(0, 12) + '…），安装包可能已损坏或被篡改');
        done(decodeUtf8(bytes), bytes.length);
      });
    }).catch(function (err) {
      if (err && err.name === 'AbortError') fail(new Error('下载超时（30 秒），请检查网络后重试'));
      else fail(err);
    });
  }

  /* ---- check / settings / file ---- */
  function resetCheckBtn() {
    var btn = $('#btnUpdCheck'); if (btn) { btn.disabled = false; btn.textContent = '检查更新'; }
  }
  function updErrDialog(url, msg) {
    P.openDlg('检查更新',
      '<div class="upd-err">检查更新失败：' + esc(msg) + '</div>' +
      '<div class="upd-meta">更新源：' + esc(url || '未设置') + '<br>常见原因：设备离线；更新清单地址不可访问；服务器未返回 CORS 响应头（需 Access-Control-Allow-Origin）；以 file:// 打开时无法读取相对路径清单（请填 http/https 完整地址，或改用「从文件更新」）。</div>',
      [{ label: '关闭' }, { label: '从文件更新', fn: function () { setTimeout(uploadFromFile, 60); } }, { label: '更新设置', fn: function () { setTimeout(openUpdateSettings, 60); } }]);
  }
  P.Tools.checkUpdate = function (opts) {
    opts = opts || {};
    var c = updCfg();
    var url = trim(opts.manifestUrl != null ? opts.manifestUrl : c.manifest);
    if (!url) {
      if (opts.silent) return;
      openUpdateSettings();
      toast('请先填写更新源地址，或点「从文件更新」');
      return;
    }
    if (P.Tools._updBusy) return;
    P.Tools._updBusy = true;
    var btn = $('#btnUpdCheck'); if (btn) { btn.disabled = true; btn.textContent = '检查中…'; }
    fetchWithTimeout(url, { cache: 'no-store', redirect: 'follow' }, 12000).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + (r.status === 404 ? '（找不到更新清单 update.json）' : ''));
      return r.text();
    }).then(function (text) {
      var j;
      try { j = JSON.parse(text); } catch (e) { throw new Error('更新清单不是合法的 JSON'); }
      var m = normManifest(j, url);
      c = updCfg();
      c.lastCheck = Date.now(); c.lastError = ''; c.lastVersion = m.version;
      if (c.ignored && cmpVer(c.ignored, m.version) < 0) c.ignored = '';
      saveUpdCfg(c);
      P.Tools._updBusy = false; resetCheckBtn();
      renderUpdateCard();
      if (cmpVer(m.version, APP_META.version) > 0) {
        if (c.ignored === m.version) {
          if (!opts.silent) P.openDlg('检查更新', '<div class="upd-ok">发现新版本 v' + esc(m.version) + '，但它在「更新设置」中被忽略了。</div>' + updHeadHtml(m), [{ label: '好' }, { label: '更新设置', fn: function () { setTimeout(openUpdateSettings, 60); } }]);
          return;
        }
        if (opts.silent) {
          if (c.notified !== m.version) { c.notified = m.version; saveUpdCfg(c); toast('发现新版本 v' + m.version + ' · 点「关于」查看更新'); }
          return;
        }
        showUpdateDialog(m, 'net');
      } else {
        if (opts.silent) return;
        P.openDlg('检查更新',
          '<div class="upd-ok">当前已是最新版本 v' + esc(APP_META.version) + (APP_META.build ? '（Build ' + esc(APP_META.build) + '）' : '') + '。</div>' +
          '<div class="upd-meta">更新源：' + esc(url) + '<br>清单版本：v' + esc(m.version) + (m.build ? ' · ' + esc(m.build) : '') + '</div>',
          [{ label: '好' }]);
      }
    }).catch(function (err) {
      P.Tools._updBusy = false; resetCheckBtn();
      var c2 = updCfg(); c2.lastCheck = Date.now(); c2.lastError = String(err && err.message || err); saveUpdCfg(c2);
      renderUpdateCard();
      if (!opts.silent) updErrDialog(url, err && err.message || err);
    });
  };
  P.Tools.autoUpdateCheck = function () {
    var c = updCfg();
    if (c.auto === false || !trim(c.manifest)) { syncUpdateBadge(); return; }
    if (c.lastCheck && (Date.now() - c.lastCheck) < 12 * 3600 * 1000) { syncUpdateBadge(); return; }
    P.Tools.checkUpdate({ silent: true });
  };
  function uploadFromFile() {
    var inp = $('#updFile'); if (!inp) return;
    try { inp.value = ''; } catch (e) { /* ignore */ }
    inp.click();
  }
  function onFilePicked(ev) {
    var f = ev.target.files && ev.target.files[0]; if (!f) return;
    if (f.size > 8 * 1024 * 1024) {
      P.openDlg('从文件更新', '<div class="upd-err">文件过大（' + esc(fmtSize(f.size)) + '），不像是本应用的安装包。</div>', [{ label: '好' }]);
      return;
    }
    var rd = new FileReader();
    rd.onload = function () { inspectFile(String(rd.result || ''), f.name, f.size); };
    rd.onerror = function () { P.openDlg('从文件更新', '<div class="upd-err">无法读取该文件，请重试或换一个文件。</div>', [{ label: '好' }]); };
    rd.readAsText(f, 'utf-8');
  }
  function inspectFile(html, name, size) {
    var isApp = html.indexOf('PP5Engine') >= 0 && html.indexOf('id="page-seq"') >= 0;
    if (!isApp) {
      P.openDlg('从文件更新', '<div class="upd-err">「' + esc(name) + '」不是 Primer Premier 5 Mobile 的安装包（缺少应用标识）。</div><div class="upd-meta">请选择本应用的完整单文件 HTML（PrimerPremier5-Mobile.html）。</div>', [{ label: '好' }]);
      return;
    }
    var meta = metaFromHtml(html);
    if (!/^\d+(\.\d+){0,3}$/.test(meta.version)) {
      P.openDlg('从文件更新', '<div class="upd-err">文件里没有找到版本号（meta pp5-version），无法判断新旧。</div><div class="upd-meta">文件：' + esc(name) + ' · ' + esc(fmtSize(size)) + '</div>', [{ label: '好' }]);
      return;
    }
    var m = { version: meta.version, build: meta.build, channel: meta.channel, notes: meta.notes, size: size, url: '', sha256: '' };
    var cmp = cmpVer(m.version, APP_META.version);
    if (cmp > 0) {
      P.openDlg('从文件更新', updHeadHtml(m) +
        '<div class="upd-card-note">文件「' + esc(name) + '」比当前版本新。点「安装此版本」会把新版保存在本机浏览器并立即生效；也可以直接用它替换原文件。</div>' +
        '<div class="upd-prog" id="updProg"><div class="pbar"><i id="updBar"></i></div><small id="updProgTxt">准备写入…</small></div><div id="updMsg"></div>',
        [{ label: '取消' }, { label: '安装此版本', primary: true, fn: function () { runInstall(m, { source: 'file', html: html, bytes: size }); return false; } }]);
    } else if (cmp === 0) {
      P.openDlg('从文件更新', '<div class="upd-ok">文件版本 v' + esc(m.version) + ' 与当前运行版本相同，无需更新。</div>' + updHeadHtml(m),
        [{ label: '好' }, { label: '仍然载入此文件', fn: function () { runInstall(m, { source: 'file', html: html, bytes: size }); } }]);
    } else {
      P.openDlg('从文件更新', '<div class="upd-err">文件版本 v' + esc(m.version) + ' 低于当前版本 v' + esc(APP_META.version) + '，不建议降级。</div>' + updHeadHtml(m),
        [{ label: '好' }]);
    }
  }
  function genManifest() {
    var obj = {
      version: APP_META.version, build: APP_META.build, channel: APP_META.channel,
      url: 'https://example.com/pp5/PrimerPremier5-Mobile-v' + APP_META.version + '.html',
      size: 0, sha256: '', minVersion: '1.0.0', notes: APP_META.notes
    };
    download('update.json', JSON.stringify(obj, null, 2) + '\n', 'application/json');
    toast('已导出 update.json 模板，请填写 url / size / sha256');
  }
  function openUpdateSettings() {
    var c = updCfg();
    P.openDlg('更新设置',
      '<div class="sec-h">更新源（update.json 清单地址）</div>' +
      '<div class="field"><input type="text" id="updManifest" value="' + esc(c.manifest) + '" placeholder="https://example.com/pp5/update.json"></div>' +
      '<div class="hint">填写更新清单 JSON 的地址：可填 http(s):// 完整地址（推荐，GitHub / Gitee Raw 等带 CORS 的地址均可），或与页面同目录的相对路径（需通过 http/https 访问）。以 file:// 本地打开时填 https 完整地址，或直接用「从文件更新」。</div>' +
      '<div class="sec-h">行为</div>' +
      '<div class="switch"><span>启动时自动检查更新（每 12 小时最多一次）</span><button class="sw' + (c.auto !== false ? ' on' : '') + '" id="updSetAuto" type="button" aria-label="自动检查更新"></button></div>' +
      '<div class="field" style="margin-top:8px"><label class="f">忽略的版本（不再提示该版本，留空取消忽略）</label><input type="text" id="updIgnored" value="' + esc(c.ignored) + '" placeholder="例如 1.1.0"></div>' +
      '<div class="upd-card-note">维护者：点下方「生成 update.json」可导出当前版本的清单模板，填好新版安装包的 url、size（字节）和 sha256 后放到服务器，所有设备即可检查到更新。<br><button class="btn tiny" id="updGenBtn" type="button" style="margin-top:4px">生成 update.json</button></div>' +
      '<div class="upd-meta">当前版本 v' + esc(APP_META.version) + (APP_META.build ? ' · Build ' + esc(APP_META.build) : '') + ' · 通道 ' + esc(APP_META.channel) +
      '<br>上次检查：' + (c.lastCheck ? esc(fmtTime(c.lastCheck)) : '从未') + ' · 最近清单版本：' + (c.lastVersion ? 'v' + esc(c.lastVersion) : '—') + '</div>',
      [{ label: '取消' },
       { label: '从文件更新', fn: function () { setTimeout(uploadFromFile, 60); } },
       { label: '保存', primary: true, fn: function () {
         var cfg = updCfg();
         cfg.manifest = trim($('#updManifest').value);
         cfg.auto = $('#updSetAuto').classList.contains('on');
         cfg.ignored = trim($('#updIgnored').value).replace(/^v/i, '');
         saveUpdCfg(cfg); renderUpdateCard(); toast('更新设置已保存');
       } }]);
    var sw = $('#updSetAuto');
    if (sw) sw.addEventListener('click', function () { sw.classList.toggle('on'); });
  }
  P.Tools.UPDATE = { meta: APP_META, cfg: updCfg, saveCfg: saveUpdCfg, cmpVer: cmpVer, stage: stageInfo, render: renderUpdateCard, applyStaged: applyStagedUpdate, openSettings: openUpdateSettings, uploadFromFile: uploadFromFile, inspectFile: inspectFile };
  P.Tools.parseMeta = metaFromHtml;

  /* ================= Install to phone (PWA) / 离线版下载 ================= */
  var INST = (function () {
    var promptEvt = null;
    function standalone() {
      if (window.navigator && window.navigator.standalone === true) return true;
      return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    }
    function ua() { return (window.navigator && navigator.userAgent) || ''; }
    function isIOS() { return /iPad|iPhone|iPod/.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1); }
    function isAndroid() { return /Android/i.test(ua()); }
    function isWeChat() { return /MicroMessenger/i.test(ua()); }
    function isFile() { return location.protocol === 'file:'; }
    function isSingle() { return /PrimerPremier5-Mobile\.html$/i.test(location.pathname || ''); }
    function canInstallEnv() { return location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1'; }

    function downloadSingle() {
      if (isSingle()) { toast('当前已是离线单文件版，保存到手机即可离线打开'); return; }
      var a = document.createElement('a');
      a.href = 'PrimerPremier5-Mobile.html';
      a.download = 'PrimerPremier5-Mobile.html';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
      toast('开始下载离线版 HTML，保存后用浏览器即可离线打开');
    }

    function doPrompt() {
      if (!promptEvt) { openGuide(); return; }
      var e = promptEvt; promptEvt = null;
      try { e.prompt(); } catch (err) { openGuide(); return; }
      if (e.userChoice && e.userChoice.then) {
        e.userChoice.then(function (ch) {
          toast(ch && ch.outcome === 'accepted' ? '正在安装到手机，请稍候…' : '已取消安装，可稍后再装');
          renderCard();
        });
      }
      renderCard();
    }

    function guideSteps() {
      if (isWeChat()) return [
        '点右上角 <b>···</b>，选择「<b>在浏览器中打开</b>」（微信内置浏览器不能直接安装 APP）',
        '在手机浏览器里打开后，再点本页「安装到手机」，按下面 Android / iPhone 的步骤操作'
      ];
      if (isFile()) return [
        '当前是本地文件打开（file://），浏览器出于安全不允许安装。',
        '请改用在线版 <b>https://bigsea-cpu.github.io/pp5-mobile/</b> 打开后再安装；或者直接点下方「下载离线版 HTML」保存到手机用浏览器打开。'
      ];
      if (isIOS()) return [
        '用 <b>Safari</b> 打开本页（微信或其他浏览器里可能没有该选项）',
        '点浏览器底部中间的 <b>分享</b> 按钮（方框 + 向上箭头）',
        '在菜单里向下滑，点「<b>添加到主屏幕</b>」',
        '右上角点「<b>添加</b>」，桌面就会出现 PP5 图标，点开就是全屏 APP，断网也能用'
      ];
      if (isAndroid()) return [
        '用 <b>Chrome / Edge</b> 打开本页',
        '如果弹出「安装应用 / 添加到主屏幕」提示，直接点安装',
        '没弹出时：点右上角 <b>⋮</b> 菜单 →「<b>安装应用</b>」或「<b>添加到主屏幕</b>」→ 确认',
        '桌面会出现 PP5 图标，点开是独立窗口 APP（无地址栏），离线也能用'
      ];
      return [
        '电脑 Chrome / Edge：点地址栏右侧的「安装」图标，或右上角 <b>⋮</b> →「<b>安装 PP5 Mobile</b>」',
        'Android 手机：Chrome 右上角 <b>⋮</b> →「安装应用」或「添加到主屏幕」',
        'iPhone / iPad：Safari 底部「分享」→「添加到主屏幕」'
      ];
    }

    function openGuide() {
      var h = '<div class="inst-guide">';
      if (standalone()) h += '<div class="inst-ok">✅ 已安装：当前正以 APP 模式运行（独立窗口、无地址栏，可离线使用）。</div>';
      h += '<div class="sec-h">安装步骤</div><ol class="inst-steps">';
      guideSteps().forEach(function (s) { h += '<li>' + s + '</li>'; });
      h += '</ol><div class="hint">安装后桌面有 PP5 图标，全屏运行、不占空间，第一次打开后断网也能用。也可以点「下载离线版 HTML」（约 345 KB）存到手机，用浏览器直接打开。</div></div>';
      var btns = [{ label: '关闭' }, { label: '下载离线版 HTML', fn: downloadSingle }];
      if (promptEvt) btns.push({ label: '立即安装', primary: true, fn: function () { setTimeout(doPrompt, 80); } });
      P.openDlg('安装到手机 / 下载 APP', h, btns);
    }

    function renderCard() {
      var box = document.getElementById('instBody'); if (!box) return;
      var pill, st, sub;
      if (standalone()) { pill = '已安装'; st = '已安装 · 正以 APP 模式运行'; sub = '从桌面图标启动，独立窗口、无地址栏，离线也能用。'; }
      else if (promptEvt) { pill = '可安装'; st = '可一键安装到本机'; sub = '点「立即安装」，确认后桌面就会出现 PP5 图标。'; }
      else if (isWeChat()) { pill = '需浏览器打开'; st = '微信内不能直接安装'; sub = '点右上角 ··· → 在浏览器中打开，再安装到桌面。'; }
      else if (isIOS()) { pill = 'iOS'; st = '添加到 iPhone / iPad 主屏幕'; sub = 'Safari 底部「分享」→「添加到主屏幕」，即可像 APP 一样全屏使用。'; }
      else if (isAndroid()) { pill = 'Android'; st = '安装到 Android 手机'; sub = '浏览器右上角 ⋮ →「安装应用」或「添加到主屏幕」。'; }
      else if (isFile()) { pill = '离线文件'; st = '本地文件打开，无法安装'; sub = '请用在线版安装到桌面，或下载离线版 HTML 保存到手机。'; }
      else { pill = 'PWA'; st = '安装到手机 / 电脑桌面'; sub = 'Chrome / Edge 地址栏右侧点「安装」，或菜单里选「安装应用」。'; }
      var tag = document.getElementById('instTag'); if (tag) tag.textContent = pill;
      var h = '<div class="inst-head"><div class="inst-ico"><svg class="icon" style="width:26px;height:26px"><use href="#i-install"/></svg></div>' +
        '<div class="inst-txt"><b>把 PP5 装到手机，像 APP 一样用</b>' +
        '<div class="inst-st">' + esc(st) + '</div><div class="hint">' + esc(sub) + '</div></div></div>';
      h += '<div class="inst-btns">';
      if (!standalone()) {
        if (promptEvt) h += '<button class="btn sm primary" id="instGo" type="button">立即安装到手机</button>';
        else h += '<button class="btn sm primary" id="instGo" type="button">' + (isIOS() ? '查看安装步骤' : (isWeChat() || isFile() ? '怎么安装？' : '安装到手机')) + '</button>';
      }
      h += '<button class="btn sm" id="instDl" type="button">下载离线版 HTML</button>';
      if (!standalone() && promptEvt) h += '<button class="inst-more" id="instGuide" type="button">查看步骤</button>';
      h += '</div>';
      box.innerHTML = h;
    }

    window.addEventListener('beforeinstallprompt', function (e) {
      if (e && e.preventDefault) e.preventDefault();
      promptEvt = e || true;
      renderCard();
    });
    window.addEventListener('appinstalled', function () {
      promptEvt = null; renderCard(); toast('PP5 已安装到桌面，可从桌面图标启动');
    });
    if (window.matchMedia) {
      var mq = window.matchMedia('(display-mode: standalone)');
      if (mq.addEventListener) mq.addEventListener('change', renderCard);
    }
    if ('serviceWorker' in navigator && canInstallEnv()) {
      window.addEventListener('load', function () {
        try { navigator.serviceWorker.register('sw.js').catch(function () { }); } catch (e) { /* ignore */ }
      });
    }
    return { render: renderCard, sheet: openGuide, prompt: doPrompt, download: downloadSingle, standalone: standalone, canPrompt: function () { return !!promptEvt; } };
  })();
  P.Tools.INSTALL = INST;

  /* ================= events ================= */
  function bind() {
    loadSets(); enzSetInfo(); renderCodes();
    /* software update wiring */
    document.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('#btnUpdCheck,#btnUpdFile,#btnUpdSet,#btnUpdRemove,#btnUpdApply,#updGenBtn,#instGo,#instDl,#instGuide') : null;
      if (!t) return;
      if (t.id === 'instGo') { INST.canPrompt() ? INST.prompt() : INST.sheet(); return; }
      if (t.id === 'instDl') { INST.download(); return; }
      if (t.id === 'instGuide') { INST.sheet(); return; }
      if (t.id === 'btnUpdCheck') P.Tools.checkUpdate();
      else if (t.id === 'btnUpdFile') uploadFromFile();
      else if (t.id === 'btnUpdSet') openUpdateSettings();
      else if (t.id === 'btnUpdRemove') removeStaged();
      else if (t.id === 'btnUpdApply') applyStagedUpdate();
      else if (t.id === 'updGenBtn') genManifest();
    });
    var uf = $('#updFile'); if (uf) uf.addEventListener('change', onFilePicked);
    renderUpdateCard();
    INST.render();
    setTimeout(P.Tools.autoUpdateCheck, 1500);
    $('#btnEnzSet').addEventListener('click', openEnzSetDialog);
    $('#btnEnzFilter').addEventListener('click', openEnzFilterDialog);
    $('#btnEnz').addEventListener('click', analyzeEnzymes);
    $('#enzFilter').addEventListener('keydown', function (e) { if (e.key === 'Enter') analyzeEnzymes(); });
    $('#btnMotif').addEventListener('click', analyzeMotifs);
    $('#motifFilter').addEventListener('keydown', function (e) { if (e.key === 'Enter') analyzeMotifs(); });
    $('#btnGraph').addEventListener('click', drawGraph);
    $('#graphOut').addEventListener('click', function (ev) { var box = ev.target.closest('.chartbox'); if (box) graphPoint(ev); });
    $('#btnOptical').addEventListener('click', computeOptical);
    $('#btnHyb').addEventListener('click', computeHyb);
    // a small extra button to add custom enzymes lives in the enzyme-set dialog footer area via the panel
    var bar = $('#enzSetInfo');
    if (bar) {
      var b = document.createElement('button'); b.className = 'btn tiny'; b.textContent = '＋自定义酶'; b.id = 'btnAddEnz'; b.style.marginLeft = '6px';
      b.addEventListener('click', addCustomEnzyme);
      bar.parentNode.insertBefore(b, bar.nextSibling);
      bar.style.display = 'inline-block'; bar.style.marginBottom = '4px';
    }
  }
  P.Tools.analyzeEnzymes = analyzeEnzymes;
  P.Tools.analyzeMotifs = analyzeMotifs;
  P.Tools.drawGraph = drawGraph;
  P.Tools.openEnzSet = openEnzSetDialog;
  P.Tools.onShow = function () { enzSetInfo(); };
  bind();
})();
