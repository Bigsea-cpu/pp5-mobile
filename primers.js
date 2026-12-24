/* Primer Premier 5 Mobile - Edit Primer, structure reports, Multiplex/Nested, Primer Database, Order Form */
(function () {
  'use strict';
  var P = window.PP5, E = P.E, D = P.D, state = P.state;
  var $ = P.$, $$ = P.$$, esc = P.esc, f1 = P.f1, toast = P.toast, copy = P.copy, download = P.download;

  /* ================= ASCII structure diagrams ================= */
  function stashPut(arr, at, s) {
    for (var k = 0; k < s.length; k++) if (at + k >= 0 && at + k < arr.length && arr[at + k] === ' ') arr[at + k] = s[k];
  }
  /* primer aligned on the template (window around the binding site) */
  function alignView(tpl, start, primer, strand, pad) {
    var L = primer.length, n = tpl.length, a = Math.max(1, start - (pad || 4)), b = Math.min(n, start + L - 1 + (pad || 4)), cols = Math.max(1, b - a + 1);
    var top = [], bar = [], bot = [], i, col, pos, tc, pc;
    for (i = 0; i < cols; i++) { top.push(' '); bar.push(' '); bot.push(' '); }
    if (!n) { top = primer.split(''); return "5' " + primer + " 3'   (未载入模板)"; }
    for (i = 0; i < L; i++) {
      pos = start + i; if (pos < a || pos > b) continue;
      col = pos - a; tc = tpl[pos - 1] || ' ';
      bot[col] = tc;
      if (strand === 'anti') {
        pc = E.CMP[tc] || 'N';
        top[col] = pc;
        bar[col] = E.comp(primer[L - 1 - i] || '', tc) ? '|' : '×';
      } else {
        pc = primer[i];
        top[col] = pc;
        bar[col] = E.comp(pc, tc) ? '|' : '×';
      }
    }
    stashPut(top, start - a - 3, strand === 'anti' ? "3'" : "5'");
    stashPut(top, start + L - a + 1, strand === 'anti' ? "5'" : "3'");
    return '   ' + top.join('') + '\n   ' + bar.join('') + '\n5\' ' + bot.join('') + ' 3\'';
  }
  function hairpinView(seq, h) {
    var n = seq.length, top = seq.split(''), bot = [], bar = [], x, k;
    for (x = 0; x < n; x++) { bot.push(E.CMP[seq[x]] || 'N'); bar.push(' '); }
    for (k = 0; k < h.stem; k++) { bar[h.i + k] = '|'; bar[h.j - k] = '|'; }
    return "5' " + top.join('') + " 3'\n   " + bar.join('') + "\n3' " + bot.join('') + " 5'";
  }
  function dimerView(a, b, d) {
    var n = a.length, bot = [], bar = [], x, k, col;
    for (x = 0; x < n; x++) { bot.push(' '); bar.push(' '); }
    for (k = 0; k < d.stem; k++) {
      col = d.aStart + k;
      bot[col] = E.CMP[a[col]] || 'N';
      bar[col] = '|';
    }
    return "5' " + a + " 3'\n   " + bar.join('') + "\n3' " + bot.join('') + " 5'";
  }
  /* order a < b */
  function dgRow(label, dg) {
    var cls = dg < -6 ? 'bad' : dg < -1 ? 'warn' : 'ok';
    return '<tr><td class="l">' + label + '</td><td><span class="badge ' + cls + '">' + f1(dg) + ' kcal/mol</span></td></tr>';
  }

  /* Full structure report dialog for one primer (or a pair when kind === 'cross') */
  P.structReport = function (kind, strand, primerOverride) {
    var p = P.readParams(), tpl = state.seq, c = primerOverride || state.cur[strand || 'sense'];
    var html = '', i, list, items = [], title = '';
    if (kind === 'cross') {
      var s = primerOverride ? null : state.cur.sense, a = primerOverride ? null : state.cur.anti;
      if (primerOverride) { s = primerOverride; a = state.edit && state.edit.partner; }
      if (!s || !a) { toast('交叉二聚体需要同时有 Sense 与 Anti-sense 引物'); return; }
      list = E.dimerAll(s.seq, a.seq, p);
      html += '<div class="hint" style="margin-bottom:4px">Sense 5\'-' + s.seq + '-3\' （上） vs Anti-sense 5\'-' + a.seq + '-3\' （下，3\'→5\' 显示）；判定：≥3 个连续互补碱基。</div>';
      if (!list.length) html += '<div class="notice">未发现交叉二聚体（没有 ≥3 个连续互补碱基）。</div>';
      list.slice(0, 8).forEach(function (d, n) {
        items.push('<div class="sec-h">#' + (n + 1) + '  ΔG = ' + f1(d.dg) + ' kcal/mol · 茎 ' + d.stem + ' bp' + (d.at3 ? ' · 涉及 3\' 端（已 −1）' : '') + '</div><div class="structview">' + esc(dimerView(s.seq, a.seq, d)) + '</div>');
      });
      P.openDlg('Cross Dimer Report', html + items.join(''), [{ label: '复制', fn: function () { copy(items.join('\n').replace(/<[^>]+>/g, ''), '报告'); return false; } }, { label: '关闭' }]);
      return;
    }
    if (!c) { toast('没有选中的引物'); return; }
    if (kind === 'hairpin') {
      title = 'Hairpin Report';
      list = E.hairpinAll(c.seq, p);
      html += '<div class="hint" style="margin-bottom:4px">' + esc(c.seq) + ' · 环区 ≥3 nt，茎 ≥3 bp；3\' 端结构 ΔG 额外 −1 kcal/mol。</div>';
      if (!list.length) html += '<div class="notice">未发现发夹结构（没有满足 ≥3 个连续互补碱基的茎）。</div>';
      list.slice(0, 8).forEach(function (h, n) {
        items.push('<div class="sec-h">#' + (n + 1) + '  ΔG = ' + f1(h.dg) + ' kcal/mol · 茎 ' + h.stem + ' bp · 环 ' + h.loop + ' nt' + (h.at3 ? ' · 3\' 端' : '') + '</div><div class="structview">' + esc(hairpinView(c.seq, h)) + '</div>');
      });
    } else if (kind === 'dimer') {
      title = 'Dimer Report（自身二聚体）';
      list = E.dimerAll(c.seq, c.seq, p);
      html += '<div class="hint" style="margin-bottom:4px">' + esc(c.seq) + ' 与自身反向平行配对；连续互补 ≥3 bp 才计入。</div>';
      if (!list.length) html += '<div class="notice">未发现自身二聚体。</div>';
      list.slice(0, 8).forEach(function (d, n) {
        items.push('<div class="sec-h">#' + (n + 1) + '  ΔG = ' + f1(d.dg) + ' kcal/mol · 茎 ' + d.stem + ' bp' + (d.at3 ? ' · 涉及 3\' 端（已 −1）' : '') + '</div><div class="structview">' + esc(dimerView(c.seq, c.seq, d)) + '</div>');
      });
    } else if (kind === 'false') {
      title = 'False Priming Sites Report（错配位点 / 错配产物）';
      var mss = tpl ? E.mostStableSite(tpl, p, state.cur.sense, state.cur.anti) : null;
      if (mss) {
        html += '<div class="sec-h">Most Stable Site: ' + (mss.primer === 'sense' ? 'Sense 引物' : 'Anti-sense 引物') + ' · ΔG = ' + f1(mss.dg) + (mss.threePrime ? ' (3\' Site)' : '') + ' [kcal/mol]; Product = ' + mss.product + (mss.mm === 0 ? ' · 脱靶完全同源位点' : '') + '</div>' +
          '<div class="structview">' + esc(E.siteDiagram(mss, mss.seq.length)) + '</div>';
      }
      var ownBind = (c.start !== undefined && c.start !== null && c.start >= 0) ? { pos: c.start, orient: strand === 'anti' ? 'minus' : 'plus' } : null;
      list = tpl ? E.mismatchSites(c.seq, tpl, p).filter(function (x) {
        if (x.dg >= -1) return false;
        if (ownBind && x.orient === ownBind.orient && x.pos === ownBind.pos) return false; // own target site
        return true; // mismatched sites AND exact off-target copies, as PP5 reports
      }) : [];
      html += '<div class="hint" style="margin-bottom:4px">按最近邻堆叠能扫描 ' + esc(c.seq) + ' 在模板双链上的结合位点（竖线 | = 互补配对，冒号 : = 错配；3\' 端参与配对已按原版 −1 kcal/mol）；引物自身的目标位点已排除，模板上其它完全同源的脱靶位点同样计入（即 PC 的 Most Stable Site）。</div>';
      if (!list.length) { html += '<div class="notice">' + (tpl ? '未发现稳定的错配位点（ΔG < −1 kcal/mol）。' : '未载入模板序列，无法扫描错配位点。') + '</div>'; }
      else {
        html += '<table class="table" style="margin-bottom:5px"><tr><th>#</th><th>方向</th><th>位置</th><th>ΔG (kcal/mol)</th><th>配对 / 错配</th></tr>';
        list.slice(0, 12).forEach(function (s, n) {
          html += '<tr><td>' + (n + 1) + '</td><td>' + (s.orient === 'plus' ? '正向 →' : '反向 ←') + '</td><td>' + s.start1 + '–' + s.end1 + '</td><td>' + f1(s.dg) + '</td><td>' + s.pairs + ' / ' + s.mm + '</td></tr>';
        });
        html += '</table>';
        list.slice(0, 6).forEach(function (s, n) {
          var obj = { seq: c.seq, bottom: s.bottom, paired: s.paired, w0: s.w0, w1: s.w1, start1: s.start1, end1: s.end1, orient: s.orient };
          items.push('<div class="sec-h">#' + (n + 1) + '  ' + (s.orient === 'plus' ? '结合反义链（向右延伸）' : '结合正义链（向左延伸）') + ' · 位置 ' + s.start1 + '–' + s.end1 + ' · ΔG = ' + f1(s.dg) + ' kcal/mol · ' + (s.mm === 0 ? '完全匹配（脱靶）' : s.pairs + ' 对 / ' + s.mm + ' 错配') + '</div><div class="structview">' + esc(E.siteDiagram(obj, c.seq.length)) + '</div>');
        });
      }
    }
    P.openDlg(title, html + items.join(''), [{ label: '关闭' }]);
  };

  /* Inline detail for ONE cell of the Results structure matrix: PC shows the clicked cell's own
     structure in the panel below the matrix (Hairpin / Dimer / False Priming / Cross Dimer of the
     Sense or Anti-sense row) instead of a combined dialog. Returns HTML for the .mss panel. */
  P.structCellDetail = function (kind, strand, s, a) {
    var p = P.readParams(), tpl = state.seq, anti = strand === 'anti';
    var c = anti ? a : s, who = anti ? 'Anti-sense 引物' : 'Sense 引物';
    var label = '', dgTxt = '', info = [], dia = '', foot = '', none = '', d, list;
    if (kind === 'cross') {
      if (!s || !a) return '';
      list = E.dimerAll(s.seq, a.seq, p);
      label = 'Cross Dimer: <span>交叉二聚体 · ' + who + ' 行' + (list.length ? ' · 最稳定配对' : '') + '</span>';
      if (!list.length) none = '未发现交叉二聚体（没有 ≥3 个连续互补碱基）';
      else {
        d = list[0];
        dgTxt = f1(d.dg);
        info.push('茎 ' + d.stem + ' bp'); if (d.at3) info.push('涉及 3\' 端（已 −1）');
        if (d.dg >= -1) info.push('ΔG ≥ −1，矩阵按 None 计');
        dia = dimerView(s.seq, a.seq, d);
        foot = '上方 Sense 5\'-' + s.seq + '-3\'，下方 Anti-sense 5\'-' + a.seq + '-3\'（3\'→5\' 显示）；竖线 | 为互补配对';
      }
    } else if (!c) return '';
    else if (kind === 'hairpin') {
      list = E.hairpinAll(c.seq, p);
      label = 'Hairpin: <span>发夹结构 · ' + who + (list.length ? ' · 最稳定发夹' : '') + '</span>';
      if (!list.length) none = '未发现发夹结构（没有满足 ≥3 bp 茎 + ≥3 nt 环的结构）';
      else {
        d = list[0];
        dgTxt = f1(d.dg);
        info.push('茎 ' + d.stem + ' bp', '环 ' + d.loop + ' nt'); if (d.at3) info.push('3\' 端结构（已 −1）');
        if (d.dg >= -1) info.push('ΔG ≥ −1，矩阵按 None 计');
        dia = hairpinView(c.seq, d);
        foot = esc(c.seq) + ' 自身回折形成的发夹；竖线 | 为茎部互补配对 · 环区 ≥3 nt，茎 ≥3 bp';
      }
    } else if (kind === 'dimer') {
      list = E.dimerAll(c.seq, c.seq, p);
      label = 'Dimer: <span>自身二聚体 · ' + who + (list.length ? ' · 最稳定二聚体' : '') + '</span>';
      if (!list.length) none = '未发现自身二聚体（没有 ≥3 bp 的连续互补）';
      else {
        d = list[0];
        dgTxt = f1(d.dg);
        info.push('茎 ' + d.stem + ' bp'); if (d.at3) info.push('涉及 3\' 端（已 −1）');
        if (d.dg >= -1) info.push('ΔG ≥ −1，矩阵按 None 计');
        dia = dimerView(c.seq, c.seq, d);
        foot = esc(c.seq) + ' 与自身反向平行配对；连续互补 ≥3 bp 才计入';
      }
    } else if (kind === 'false') {
      var bm = tpl ? E.bestMismatch(tpl, p, c, anti ? 'minus' : 'plus') : null;
      label = 'False Priming: <span>错配引发位点 · ' + who + (bm && bm.dg < -1 ? ' · 最稳定结合位点' : '') + '</span>';
      if (!tpl) none = '未载入模板序列，无法扫描错配位点';
      else if (!bm || bm.dg >= -1) none = '未发现稳定的错配位点（ΔG < −1 kcal/mol）' + (bm ? '（最稳定仅 ' + f1(bm.dg) + '）' : '');
      else {
        var prod = 0;
        if (!anti) { if (bm.orient === 'plus' && a && bm.pos + c.len <= a.end) prod = a.end - bm.pos; }
        else { if (bm.orient === 'minus' && s && bm.pos >= s.end) prod = bm.pos + c.len - s.start; }
        dgTxt = f1(bm.dg);
        info.push('位置 ' + bm.start1 + '–' + bm.end1, bm.mm === 0 ? '完全匹配（脱靶拷贝）' : bm.pairs + ' 对 / ' + bm.mm + ' 错配');
        if (bm.w1 === c.len - 1) info.push('3\' 端已配对（−1）');
        info.push('Product = ' + prod);
        var obj = { seq: c.seq, bottom: bm.bottom, paired: bm.paired, w0: bm.w0, w1: bm.w1, start1: bm.start1, end1: bm.end1, orient: bm.orient };
        dia = E.siteDiagram(obj, c.seq.length);
        foot = (bm.orient === 'plus' ? '结合反义链，向右延伸' : '结合正义链，向左延伸') + ' · 竖线 | 为互补配对，冒号 : 为错配 · 引物自身目标位点已排除';
      }
    } else return '';
    var h = '<div class="mss" data-sreppanel="' + kind + ',' + strand + '">' +
      '<div class="msst">' + label + '</div>';
    if (none) h += '<div class="mssg"><b style="color:#1d7a1d">None</b> · ' + esc(none) + '</div>';
    else h += '<div class="mssg">ΔG = <b>' + dgTxt + '</b> [kcal/mol]' + (info.length ? ' · ' + esc(info.join(' · ')) : '') + '</div>' +
      '<div class="structview">' + esc(dia) + '</div>' +
      '<div class="mssfoot">' + foot + '</div>';
    h += '<div class="mssfoot" style="margin-top:2px"><button class="lnk" data-sreport="' + kind + ',' + strand + '">查看 ' + (anti ? 'Anti-sense' : 'Sense') + ' 行 ' + kind + ' 的完整报告（全部候选）▸</button></div>';
    return h + '</div>';
  };

  /* ================= Edit Primer ================= */
  var edit = { strand: 'sense', seq: '', start: null, end: null, analysis: null, stale: false, selKind: 'hairpin', partner: null };
  P.Edit = {};

  function renderEdit() {
    var out = $('#editOut'), c = edit.analysis;
    if (!c) { out.innerHTML = ''; return; }
    var p = P.readParams(), seq = state.seq, ed = edit;
    var sP = ed.strand === 'sense' ? c : state.cur.sense;
    var aP = ed.strand === 'anti' ? c : state.cur.anti;
    var pair = (sP && aP) ? E.makePair(seq, p, sP, aP) : null;
    var dgCross = pair ? pair.dgCross : 0;
    state.winFocus = c.end + 3; state.winOffset = 0;
    var html = '';
    if (seq) html += P.buildSeqPane(seq, sP, aP);
    else html += '<div class="hint" style="margin:4px">未载入模板序列：仅分析引物自身性质（不显示结合位置）。</div>';
    var rows = [];
    if (sP) rows.push(['Sense', [P.cell(Math.round(sP.rating), 'hot'), P.cell(sP.start + 1), P.cell(sP.len), P.cell(f1(sP.tm)), P.cell(f1(sP.gc)), P.cell(f1(sP.dg)), P.cell(f1(sP.activity)), P.cell(sP.degeneracy), P.cell(pair ? f1(pair.taOpt) : '–', pair ? '' : 'na')]]);
    if (aP) rows.push(['Anti-sense', [P.cell(Math.round(aP.rating), 'hot'), P.cell(aP.end), P.cell(aP.len), P.cell(f1(aP.tm)), P.cell(f1(aP.gc)), P.cell(f1(aP.dg)), P.cell(f1(aP.activity)), P.cell(aP.degeneracy), P.cell('–', 'na')]]);
    if (pair) rows.push(['Product', [P.cell(Math.round(pair.rating), 'hot'), P.cell('–', 'na'), P.cell(pair.product), P.cell(f1(pair.tmProduct)), P.cell(f1(pair.gcProduct)), P.cell('–', 'na'), P.cell('–', 'na'), P.cell('–', 'na'), P.cell(f1(pair.taOpt))]]);
    else rows.push([ed.strand === 'sense' ? 'Sense' : 'Anti', [P.cell(Math.round(c.rating), 'hot'), P.cell(ed.strand === 'sense' ? c.start + 1 : c.end), P.cell(c.len), P.cell(f1(c.tm)), P.cell(f1(c.gc)), P.cell(f1(c.dg)), P.cell(f1(c.activity)), P.cell(c.degeneracy), P.cell('–', 'na')]]);
    html += '<div class="gridwrap">' + P.propGrid(rows) + '</div>';
    html += '<div class="structbox"><div class="gridwrap">' + P.structGrid(sP, aP, dgCross, { kind: ed.selKind, strand: ed.strand }).replace(/data-struct/g, 'data-estruct') + '</div>' +
      '<div class="structside"><div class="structnote">' + '点击格子查看对应结构' + '</div><button class="btn tiny" data-ereport="1">Report</button></div></div>';
    html += '<div class="structview" id="editStructView">' + editStructText(c, ed.selKind, sP, aP) + '</div>';
    // enzyme sites in primer
    var enz = P.Tools.primerEnzymes(c.seq);
    html += '<div class="gridwrap" style="margin-top:0"><div class="hint" style="margin-bottom:3px">Restriction Enzyme Analysis · 引物内酶切位点（共 ' + enz.length + ' 个）</div>' +
      (enz.length ? '<div>' + enz.slice(0, 24).map(function (e) { return '<span class="chip">' + esc(e.name) + ' ' + esc(e.site) + ' @' + e.pos + '</span>'; }).join('') + (enz.length > 24 ? ' …' : '') + '</div>' : '<div class="hint">该引物内没有当前酶集酶切位点。</div>') + '</div>';
    html += '<div class="hint" style="margin:4px 6px 8px">序列编号：位置 ' + (c.start + 1) + '–' + c.end + ' · 与模板' + (c.mismatches ? ' <b style="color:#c00000">' + c.mismatches + ' 个错配</b>（红色 × 标出）' : '完全匹配') +
      ' · 点击矩阵格子切换下方结构图，Report 查看全部结构。</div>';
    out.innerHTML = html;
  }
  function editStructText(c, kind, sP, aP) {
    var p = P.readParams(), list, d;
    if (kind === 'hairpin') {
      list = E.hairpinAll(c.seq, p);
      if (!list.length) return '# Hairpin：未发现发夹结构（ΔG ≥ 0）';
      d = list[0];
      return '# Hairpin ΔG = ' + f1(d.dg) + ' kcal/mol · 茎 ' + d.stem + ' bp · 环 ' + d.loop + ' nt\n' + hairpinView(c.seq, d);
    }
    if (kind === 'dimer') {
      list = E.dimerAll(c.seq, c.seq, p);
      if (!list.length) return '# Self Dimer：未发现自身二聚体（没有 ≥3 bp 的连续互补）';
      d = list[0];
      return '# Self Dimer ΔG = ' + f1(d.dg) + ' kcal/mol · 茎 ' + d.stem + ' bp\n' + dimerView(c.seq, c.seq, d);
    }
    if (kind === 'false') {
      // same definition as the PC Results panel: most stable off-target site on the sense strand
      var ms = state.seq ? E.mostStableSite(state.seq, p, sP, aP) : null;
      if (ms) {
        return '# False Priming · Most Stable Site：' + (ms.primer === 'sense' ? 'Sense' : 'Anti-sense') + ' 引物 · 位置 ' + ms.start1 + '–' + ms.end1 +
          ' · ΔG = ' + f1(ms.dg) + (ms.threePrime ? " (3' Site)" : '') + ' kcal/mol; Product = ' + ms.product + (ms.mm === 0 ? ' · 脱靶完全同源拷贝' : '') +
          '\n' + E.siteDiagram(ms, ms.seq.length);
      }
      return '# False Priming：' + (state.seq ? '未发现稳定的脱靶位点（ΔG < 0）' : '未载入模板');
    }
    if (kind === 'cross') {
      if (!sP || !aP) return '# Cross Dimer：需要同时有 Sense 与 Anti-sense 引物';
      list = E.dimerAll(sP.seq, aP.seq, p);
      if (!list.length) return '# Cross Dimer：未发现交叉二聚体';
      d = list[0];
      return '# Cross Dimer ΔG = ' + f1(d.dg) + ' kcal/mol · 茎 ' + d.stem + ' bp\n' + dimerView(sP.seq, aP.seq, d);
    }
    return '';
  }

  function analyzeEdit(keepAnchor) {
    var s = E.cleanSeq($('#editSeq').value), st = $('#editStatus');
    if (s.length < 6) { st.textContent = '请输入至少 6 个碱基的引物序列。'; edit.analysis = null; $('#editOut').innerHTML = ''; return; }
    edit.seq = s; edit.stale = false;
    var p = P.readParams(), tpl = state.seq, site = null;
    if (tpl) {
      if (keepAnchor !== false && edit.start != null) {
        var target = edit.strand === 'anti' ? E.revcomp(s) : s;
        if (edit.start + s.length <= tpl.length) {
          var sc = E.bindCompare(target, tpl, edit.start);
          if (sc.mismatches <= Math.max(3, Math.floor(s.length * 0.25))) site = { start: edit.start, end: edit.start + s.length, mismatches: sc.mismatches, p3: sc.p3, score: sc.score };
        }
      }
      if (!site) site = E.findBinding(s, tpl, edit.strand);
      if (!site) site = { start: 0, end: s.length, mismatches: 0 };
    } else site = { start: 0, end: s.length, mismatches: 0 };
    edit.start = site.start; edit.end = site.end;
    var c = E.describe(s, p, { template: tpl, bindPos: tpl ? site.start : -1, bindOrient: edit.strand === 'anti' ? 'minus' : 'plus' });
    c.start = site.start; c.end = site.end; c.mismatches = site.mismatches;
    c.mmPos = P.mismatchPositions(s, tpl || '', site, edit.strand);
    edit.analysis = c;
    st.innerHTML = '已分析：<b>' + (edit.strand === 'sense' ? 'Sense' : 'Anti-sense') + '</b> · 长度 ' + c.len + ' bp · 位置 ' + (c.start + 1) + '–' + c.end +
      (tpl ? (c.mismatches ? ' · <b style="color:#c00000">' + c.mismatches + ' 个错配</b>' : ' · 与模板完全匹配') : ' · 未载入模板');
    renderEdit();
  }
  P.Edit.open = function (strand) {
    edit.strand = strand === 'anti' ? 'anti' : 'sense';
    var c = state.cur[edit.strand] || state.cur.sense || state.cur.anti || null;
    if (c) {
      if (state.cur[edit.strand] !== c) edit.strand = state.cur.sense === c ? 'sense' : 'anti';
      edit.seq = c.seq; edit.start = c.start; edit.end = c.end;
    } else { edit.seq = state.seq ? state.seq.substr(0, 20) : ''; edit.start = null; edit.end = null; }
    edit.stale = false; edit.selKind = 'hairpin'; edit.partner = null;
    P.setSeg('#segEditStrand', edit.strand);
    $('#editSeq').value = edit.seq;
    P.switchPage('edit');
    if (edit.seq) analyzeEdit(true); else { edit.analysis = null; $('#editOut').innerHTML = ''; $('#editStatus').textContent = '输入 / 粘贴引物序列后点击 Analyze 分析。'; }
  };
  P.Edit.onStrand = function () {
    var v = P.segVal('#segEditStrand');
    if (v === edit.strand) return;
    edit.strand = v;
    var c = state.cur[v];
    if (c) { edit.seq = c.seq; edit.start = c.start; edit.end = c.end; $('#editSeq').value = c.seq; analyzeEdit(true); }
    else if (edit.analysis) { edit.start = null; analyzeEdit(false); }
  };
  function editTransform(kind) {
    var s = E.cleanSeq($('#editSeq').value);
    if (!s) { toast('请先输入引物序列'); return; }
    var out = kind === 'rev' ? s.split('').reverse().join('') : kind === 'comp' ? s.split('').map(function (b) { return E.CMP[b] || 'N'; }).join('') : E.revcomp(s);
    $('#editSeq').value = out; edit.start = null; edit.stale = false;
    analyzeEdit(false);
    toast({ rev: '已反向', comp: '已互补', rc: '已反向互补' }[kind]);
  }

  /* ================= Multiplex / Nested ================= */
  var multi = { list: [], tab: 'pool' };
  P.Multi = {};
  function mKey(strand, c) { return strand + ':' + c.start + ':' + c.seq; }
  function multiHas(strand, c) { return multi.list.some(function (m) { return m.key === mKey(strand, c); }); }
  function multiToggle(strand, c) {
    var k = mKey(strand, c), i = multi.list.findIndex(function (m) { return m.key === k; });
    if (i >= 0) multi.list.splice(i, 1);
    else multi.list.push({ key: k, strand: strand, primer: c, name: (strand === 'sense' ? 'S' : 'A') + (strand === 'sense' ? c.start + 1 : c.end) });
    P.Multi.render();
  }
  function poolCandidates() {
    var r = state.results, out = [];
    if (!r) return out;
    (r.senseAll || r.sense).slice(0, 30).forEach(function (c) { out.push({ strand: 'sense', c: c }); });
    (r.antiAll || r.anti).slice(0, 30).forEach(function (c) { out.push({ strand: 'anti', c: c }); });
    out.sort(function (a, b) { return b.c.rating - a.c.rating; });
    return out;
  }
  P.Multi.render = function () {
    var pool = $('#multiPool'), sel = $('#multiSel'), out = $('#multiOut');
    $('#multiCount').textContent = multi.list.length;
    P.setSeg('#segMultiTab', multi.tab);
    pool.style.display = multi.tab === 'pool' ? '' : 'none';
    sel.style.display = multi.tab === 'sel' ? '' : 'none';
    // pool
    var cands = poolCandidates();
    if (!state.results) pool.innerHTML = '<div class="hint" style="padding:6px 2px">尚无搜索结果。请先搜索，或用「手动添加引物」录入实验室已有引物。</div>';
    else if (!cands.length) pool.innerHTML = '<div class="hint" style="padding:6px 2px">当前结果类型没有单条引物候选，请改用「引物对 / 单引物」搜索，或手动添加。</div>';
    else pool.innerHTML = cands.map(function (x) {
      var c = x.c, on = multiHas(x.strand, c);
      return '<div class="pickrow' + (on ? ' on' : '') + '" data-mpool="' + x.strand + ':' + c.start + ':' + c.seq + '">' +
        '<span class="badge ' + (x.strand === 'sense' ? 's' : 'a') + '">' + (x.strand === 'sense' ? 'S' : 'A') + '</span>' +
        '<span class="mini">#' + (x.strand === 'sense' ? c.start + 1 : c.end) + '</span>' +
        '<span class="mono">' + esc(c.seq) + '</span>' +
        '<span class="mini">' + c.len + 'nt · ' + f1(c.tm) + '℃ · ' + f1(c.gc) + '% · R' + Math.round(c.rating) + '</span>' +
        '<span class="mini">' + (on ? '✓ 已选' : '＋') + '</span></div>';
    }).join('');
    // selected
    var p = P.readParams();
    if (!multi.list.length) {
      sel.innerHTML = '<div class="hint" style="padding:6px 2px">尚未选择引物。在「候选引物池」点击引物即可选入；再次点击取消。</div>';
      out.innerHTML = '';
      return;
    }
    var h = '<div class="tblwrap"><table class="table"><tr><th>#</th><th>名称</th><th>链</th><th>序列 5\'→3\'</th><th>位置</th><th>长度</th><th>Tm</th><th>GC%</th><th>Rating</th><th></th></tr>';
    multi.list.forEach(function (m, i) {
      var c = m.primer;
      h += '<tr><td>' + (i + 1) + '</td><td>' + esc(m.name) + '</td><td>' + (m.strand === 'sense' ? 'Sense' : 'Anti') + '</td><td class="l mono">' + esc(c.seq) + '</td><td>' + (c.start + 1) + '–' + c.end + '</td><td>' + c.len + '</td><td>' + f1(c.tm) + '</td><td>' + f1(c.gc) + '</td><td>' + Math.round(c.rating) + '</td><td><button class="btn tiny" data-remove="' + i + '">移除</button></td></tr>';
    });
    h += '</table></div>';
    // cross dimer matrix
    var n = multi.list.length, dg = [], i, j, worst = 0, worstTxt = '';
    for (i = 0; i < n; i++) { dg.push([]); for (j = 0; j < n; j++) {
      if (i === j) { dg[i][j] = E.selfDimer(multi.list[i].primer.seq, p).dg; if (dg[i][j] < worst) { worst = dg[i][j]; worstTxt = multi.list[i].name + ' 自身二聚体'; } }
      else { dg[i][j] = E.crossDimer(multi.list[i].primer.seq, multi.list[j].primer.seq, p).dg; if (dg[i][j] < worst) { worst = dg[i][j]; worstTxt = multi.list[i].name + ' × ' + multi.list[j].name; } }
    } }
    h += '<div class="sec-h">Cross Dimers · 所选引物间交叉二聚体（ΔG kcal/mol，对角线为自身二聚体）</div><div class="tblwrap"><table class="g"><tr><th></th>';
    multi.list.forEach(function (m) { h += '<th>' + esc(m.name) + '</th>'; });
    h += '</tr>';
    for (i = 0; i < n; i++) {
      h += '<tr><td class="rowh">' + esc(multi.list[i].name) + '</td>';
      for (j = 0; j < n; j++) {
        var v = dg[i][j], cls = (v < -6 ? 'hot' : '');
        h += '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + (i === j ? '(' + f1(v) + ')' : (v < -1 ? f1(v) : '–')) + '</td>';
      }
      h += '</tr>';
    }
    h += '</table></div>';
    h += '<div class="hint" style="margin-top:5px">' + (worst < -1 ? '最强二聚体：<b style="color:#c00000">' + f1(worst) + ' kcal/mol</b>（' + worstTxt + '）。原版判定：至少 3 个连续互补碱基；建议选择几乎无交叉二聚体的组合。' : '所选引物之间没有稳定的交叉二聚体（全部 > −1 kcal/mol），适合多重 / 巢式 PCR。') + '</div>';
    sel.innerHTML = h;
    out.innerHTML = '';
  };
  P.Multi.open = function () { P.switchPage('multi'); multi.tab = 'pool'; P.Multi.render(); };
  P.Multi.addPrimer = function (strand, seq, pos, name) {
    var s = E.cleanSeq(seq);
    if (s.length < 8) { toast('引物至少 8 个碱基'); return false; }
    var p = P.readParams(), site = null;
    if (pos) { var st = Math.max(0, pos - 1); site = { start: st, end: st + s.length, mismatches: 0 }; }
    else site = (state.seq && E.findBinding(s, state.seq, strand)) || { start: 0, end: s.length, mismatches: 0 };
    var c = E.describe(s, p, { template: state.seq, bindPos: state.seq ? site.start : -1, bindOrient: strand === 'anti' ? 'minus' : 'plus' });
    c.start = site.start; c.end = site.end; c.mismatches = site.mismatches || 0;
    c.mmPos = P.mismatchPositions(s, state.seq || '', site, strand);
    multi.list.push({ key: 'm:' + Date.now() + ':' + Math.random(), strand: strand, primer: c, name: name || ('M' + (multi.list.length + 1)) });
    return true;
  };
  function multiReport() {
    if (!multi.list.length) { toast('请先选择引物'); return; }
    var p = P.readParams(), out = 'Primer Premier 5 · Multiplex / Nested Primers\n序列: ' + state.name + ' (' + state.seq.length + ' bp)\n\n';
    multi.list.forEach(function (m, i) {
      out += '[' + (i + 1) + '] ' + m.name + '  ' + (m.strand === 'sense' ? 'Sense' : 'Anti-sense') + '  ' + (m.primer.start + 1) + '-' + m.primer.end +
        '  Tm ' + f1(m.primer.tm) + '  GC ' + f1(m.primer.gc) + '%  5\'-' + m.primer.seq + '-3\'\n';
    });
    out += '\nCross dimers (kcal/mol):\n';
    multi.list.forEach(function (a) {
      out += '  ' + a.name + ': ' + multi.list.map(function (b) { return b.name + ' ' + (a === b ? '(' + f1(E.selfDimer(a.primer.seq, p).dg) + ')' : f1(E.crossDimer(a.primer.seq, b.primer.seq, p).dg)); }).join(' | ') + '\n';
    });
    download('PP5_multiplex_report.txt', out);
  }

  /* ================= Primer Database ================= */
  var DBKEY = 'pp5m_db', db = { active: 'Default', sets: { 'Default': [] } }, dbSel = -1;
  function dbLoad() {
    try { var raw = localStorage.getItem(DBKEY); if (raw) { var o = JSON.parse(raw); if (o && o.sets) { db = o; if (!db.sets[db.active]) db.active = Object.keys(db.sets)[0]; } } } catch (e) { /* ignore */ }
  }
  function dbSave() { try { localStorage.setItem(DBKEY, JSON.stringify(db)); } catch (e) { /* ignore */ } }
  function curSet() { return db.sets[db.active] || (db.sets[db.active] = []); }
  P.DB = {};
  P.DB.render = function () {
    var selEl = $('#dbSet');
    selEl.innerHTML = Object.keys(db.sets).map(function (k) { return '<option' + (k === db.active ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
    var list = curSet(), p = P.readParams();
    if (dbSel >= list.length) dbSel = -1;
    var h = '<div class="tblwrap"><table class="table"><tr><th>#</th><th>Name</th><th>链</th><th>Seq No</th><th>长度</th><th>Tm</th><th>GC%</th><th class="l">序列 5\'→3\'</th></tr>';
    if (!list.length) h += '<tr><td colspan="8" style="text-align:center;color:#606060">（空）点击「添加」录入引物，或用「导入当前」把当前结果引物存入</td></tr>';
    list.forEach(function (r, i) {
      h += '<tr class="dbrow' + (i === dbSel ? ' on' : '') + '" data-dbrow="' + i + '"><td>' + (i + 1) + '</td><td class="l">' + esc(r.name) + '</td><td>' + (r.strand === 'sense' ? 'Sense' : 'Anti') + '</td><td>' + (r.seqNo || '–') + '</td><td>' + r.seq.length + '</td><td>' + f1(E.tmPrimer(r.seq, p)) + '</td><td>' + f1(E.gc(r.seq)) + '</td><td class="l mono">' + esc(r.seq) + '</td></tr>';
    });
    h += '</table></div><div class="hint" style="margin-top:4px">集合「' + esc(db.active) + '」共 ' + list.length + ' 条 · 点击行选中后可编辑 / 删除 / 分析 / 订购。</div>';
    $('#dbOut').innerHTML = h;
  };
  function dbForm(r) {
    r = r || { name: '', strand: 'sense', seqNo: '', seq: '' };
    return '<div class="field"><label class="f">名称 Name</label><input type="text" id="dbfName" value="' + esc(r.name) + '" placeholder="如 TNF-F"></div>' +
      '<div class="grid2"><div class="field"><label class="f">链 Strand</label><select id="dbfStrand"><option value="sense"' + (r.strand === 'sense' ? ' selected' : '') + '>Sense</option><option value="anti"' + (r.strand === 'anti' ? ' selected' : '') + '>Anti-sense</option></select></div>' +
      '<div class="field"><label class="f">Seq No（5\' 端位置）</label><input type="number" id="dbfNo" value="' + (r.seqNo || '') + '" min="1"></div></div>' +
      '<div class="field"><label class="f">序列 5\'→3\'</label><textarea id="dbfSeq" spellcheck="false">' + esc(r.seq) + '</textarea></div>';
  }
  P.DB.addRecord = function (name, strand, seqNo, seq) {
    var s = E.cleanSeq(seq); if (s.length < 6) return false;
    curSet().push({ name: name || ('Primer ' + (curSet().length + 1)), strand: strand === 'anti' ? 'anti' : 'sense', seqNo: seqNo || '', seq: s });
    dbSave(); P.DB.render(); return true;
  };

  /* ================= Order Form ================= */
  var orderSel = {}, orderText = '';
  P.Order = {};
  P.Order.renderList = function () {
    var list = curSet(), p = P.readParams();
    var h = '<table class="table"><tr><th></th><th>Name</th><th>链</th><th class="l">序列 5\'→3\'</th><th>长度</th><th>Tm</th></tr>';
    if (!list.length) h += '<tr><td colspan="6" style="text-align:center;color:#606060">数据库中还没有引物，请先在 Primer Database 中添加或导入。</td></tr>';
    list.forEach(function (r, i) {
      h += '<tr><td><input type="checkbox" data-oid="' + i + '"' + (orderSel[i] ? ' checked' : '') + ' style="width:16px;height:16px;padding:0"></td><td>' + esc(r.name) + '</td><td>' + (r.strand === 'sense' ? 'Sense' : 'Anti') + '</td><td class="l mono">' + esc(r.seq) + '</td><td>' + r.seq.length + '</td><td>' + f1(E.tmPrimer(r.seq, p)) + '</td></tr>';
    });
    $('#ordList').innerHTML = h + '</table>';
  };
  function genOrder() {
    var list = curSet(), p = P.readParams(), picked = [];
    list.forEach(function (r, i) { if (orderSel[i]) picked.push(r); });
    if (!picked.length) { toast('请先勾选要订购的引物'); return null; }
    var d = new Date(), pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    var out = '================ Primer Premier 5 - Synthesis Order Form ================\n' +
      '订单日期 Date: ' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '\n' +
      '订购人 Name  : ' + ($('#ordName').value || '') + '\n' +
      '单位地址 Addr: ' + ($('#ordAddr').value || '') + '\n' +
      '联系电话 Tel : ' + ($('#ordPhone').value || '') + '\n' +
      '电子邮箱 Mail: ' + ($('#ordMail').value || '') + '\n' +
      '合成量 Scale : ' + $('#ordScale').value + '    纯化 Purification: ' + $('#ordPur').value + '\n' +
      '备注 Remarks : ' + ($('#ordRemark').value || '') + '\n' +
      '模板 Template: ' + state.name + ' (' + state.seq.length + ' bp)\n\n' +
      'No  Name                 Strand   Len   Tm(C)  GC%   序列 5\'->3\'\n' +
      '--------------------------------------------------------------------------\n';
    picked.forEach(function (r, i) {
      var nm = (r.name + '                    ').slice(0, 20);
      out += (i + 1 + '   ').slice(0, 4) + nm + ' ' + (r.strand === 'sense' ? 'Sense ' : 'Anti  ') + '  ' + ('  ' + r.seq.length).slice(-3) + '   ' + f1(E.tmPrimer(r.seq, p)).padStart(5, ' ') + '  ' + f1(E.gc(r.seq)).padStart(5, ' ') + '  ' + r.seq + '\n';
    });
    out += '--------------------------------------------------------------------------\n' +
      '合计 Total: ' + picked.length + ' 条引物 · 合成量 ' + $('#ordScale').value + ' · ' + $('#ordPur').value + '\n';
    return out;
  }

  /* ================= events / init ================= */
  function bind() {
    /* Edit Primer */
    $('#ebAnalyze').addEventListener('click', function () { analyzeEdit(true); });
    $('#ebOK').addEventListener('click', function () {
      if (!edit.analysis) { analyzeEdit(true); if (!edit.analysis) return; }
      state.cur[edit.strand] = edit.analysis;
      P.recomputePair();
      P.setPick(edit.strand, true);
      state.winFocus = edit.analysis.end + 3; state.winOffset = 0; state.sel = -1;
      P.switchPage('result'); P.renderResults();
      toast('已应用修改后的 ' + (edit.strand === 'sense' ? 'Sense' : 'Anti-sense') + ' 引物');
    });
    $('#ebPrime').addEventListener('click', function () {
      var s = E.cleanSeq($('#editSeq').value);
      if (!state.seq) { toast('需要先载入模板序列'); return; }
      if (s.length < 8) { toast('请输入引物序列'); return; }
      if (edit.start == null || edit.seq !== s) analyzeEdit(true);
      var site = E.primeNext(s, state.seq, edit.strand, edit.start);
      if (!site) { toast('模板上没有其他同等或更稳定的结合位点'); return; }
      edit.start = site.start; edit.end = site.end;
      analyzeEdit(true);
      toast('Prime → 位置 ' + (site.start + 1) + '–' + site.end + (site.mismatches ? ' · ' + site.mismatches + ' 个错配' : ' · 完全匹配'));
    });
    $('#editSeq').addEventListener('input', function () {
      edit.stale = true;
      $('#editStatus').textContent = '序列已修改 — 点击 Analyze 重新分析（或 OK 直接应用）。';
    });
    $('#ebCut').addEventListener('click', function () { var ta = $('#editSeq'); var sel = ta.value.slice(ta.selectionStart, ta.selectionEnd); if (!sel) { toast('请先选中要剪切的片段'); return; } copy(sel, '选区'); ta.value = ta.value.slice(0, ta.selectionStart) + ta.value.slice(ta.selectionEnd); edit.stale = true; $('#editStatus').textContent = '已剪切 — 点击 Analyze 重新分析。'; });
    $('#ebCopy').addEventListener('click', function () { var ta = $('#editSeq'); var sel = ta.value.slice(ta.selectionStart, ta.selectionEnd) || ta.value; copy(sel, '引物'); });
    $('#ebPaste').addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) { $('#editSeq').value = E.cleanSeq(t); edit.start = null; analyzeEdit(false); }).catch(function () { toast('请长按输入框手动粘贴'); });
      } else toast('请长按输入框手动粘贴');
    });
    $('#ebClear').addEventListener('click', function () { $('#editSeq').value = ''; edit.analysis = null; edit.start = null; $('#editOut').innerHTML = ''; $('#editStatus').textContent = '已清空 — 输入或粘贴新引物后点击 Analyze。'; });
    $('#ebRev').addEventListener('click', function () { editTransform('rev'); });
    $('#ebComp').addEventListener('click', function () { editTransform('comp'); });
    $('#ebRC').addEventListener('click', function () { editTransform('rc'); });
    $('#editOut').addEventListener('click', function (ev) {
      var st = ev.target.closest('[data-estruct]');
      if (st) { edit.selKind = st.dataset.estruct; renderEdit(); return; }
      var rp = ev.target.closest('[data-ereport]');
      if (rp) {
        if (!edit.analysis) return;
        edit.partner = null;
        if (edit.strand === 'sense') edit.partner = state.cur.anti; else edit.partner = state.cur.sense;
        // pass the edited primer as override; for cross use partner (edit.analysis is the sense partner)
        var kind = edit.selKind;
        var strands = { sense: edit.strand === 'sense' ? edit.analysis : state.cur.sense, anti: edit.strand === 'anti' ? edit.analysis : state.cur.anti };
        var curBak = state.cur;
        state.cur = { sense: strands.sense, anti: strands.anti, pair: curBak.pair };
        P.structReport(kind, edit.strand);
        state.cur = curBak;
      }
    });

    /* Multiplex */
    $('#segMultiTab').addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      multi.tab = b.dataset.v; P.Multi.render();
    });
    $('#multiPool').addEventListener('click', function (ev) {
      var row = ev.target.closest('[data-mpool]'); if (!row) return;
      var parts = row.dataset.mpool.split(':'), strand = parts[0], st = parseInt(parts[1], 10), seq = parts[2];
      var list = (state.results.senseAll || []).concat(state.results.antiAll || []);
      var c = list.filter(function (x) { return x.start === st && x.seq === seq; })[0];
      if (c) multiToggle(strand, c);
    });
    $('#multiSel').addEventListener('click', function (ev) {
      var rm = ev.target.closest('[data-remove]'); if (!rm) return;
      multi.list.splice(parseInt(rm.dataset.remove, 10), 1); P.Multi.render();
    });
    $('#mbAdd').addEventListener('click', function () {
      P.openDlg('Add Primer · 手动添加引物',
        '<div class="field"><label class="f">名称 Name</label><input type="text" id="mAddName" placeholder="如 TNF-NF"></div>' +
        '<div class="grid2"><div class="field"><label class="f">链 Strand</label><select id="mAddStrand"><option value="sense">Sense</option><option value="anti">Anti-sense</option></select></div>' +
        '<div class="field"><label class="f">Seq No（5\' 位置，可空）</label><input type="number" id="mAddPos" min="1"></div></div>' +
        '<div class="field"><label class="f">序列 5\'→3\'</label><textarea id="mAddSeq" spellcheck="false" placeholder="输入引物序列"></textarea></div>',
        [{ label: '取消' }, { label: 'OK', primary: true, fn: function () {
          var ok = P.Multi.addPrimer($('#mAddStrand').value, $('#mAddSeq').value, parseInt($('#mAddPos').value, 10) || 0, $('#mAddName').value.trim());
          if (!ok) return false;
          multi.tab = 'sel'; P.Multi.render(); toast('已添加引物并分析交叉二聚体');
        } }]);
    });
    $('#mbFromPair').addEventListener('click', function () {
      var add = 0, s = state.cur.sense, a = state.cur.anti;
      if (s && !multiHas('sense', s)) { multiToggle('sense', s); add++; }
      if (a && !multiHas('anti', a)) { multiToggle('anti', a); add++; }
      if (!add) toast('请先在结果页选中引物对');
      else { multi.tab = 'sel'; P.Multi.render(); }
    });
    $('#mbClear').addEventListener('click', function () { multi.list = []; P.Multi.render(); });
    $('#mbToDB').addEventListener('click', function () {
      if (!multi.list.length) { toast('请先选择引物'); return; }
      multi.list.forEach(function (m) { P.DB.addRecord(m.name, m.strand, m.strand === 'sense' ? m.primer.start + 1 : m.primer.end, m.primer.seq); });
      toast('已存入 Primer Database 集合「' + db.active + '」');
    });
    $('#mbReport').addEventListener('click', multiReport);

    /* Database */
    $('#dbSet').addEventListener('change', function () { db.active = this.value; dbSel = -1; dbSave(); P.DB.render(); });
    $('#dbNewSet').addEventListener('click', function () {
      P.openDlg('New Primer Set', '<div class="field"><label class="f">新集合名称</label><input type="text" id="dbNewName" value="Project-' + (Object.keys(db.sets).length + 1) + '"></div>',
        [{ label: '取消' }, { label: 'OK', primary: true, fn: function () {
          var n = ($('#dbNewName').value || '').trim(); if (!n) return false;
          if (db.sets[n]) { toast('集合已存在'); return false; }
          db.sets[n] = []; db.active = n; dbSel = -1; dbSave(); P.DB.render(); toast('已新建集合 ' + n);
        } }]);
    });
    $('#dbDelSet').addEventListener('click', function () {
      if (Object.keys(db.sets).length <= 1) { toast('至少保留一个集合'); return; }
      var n = db.active;
      P.openDlg('Delete Set', '<div class="notice">确定删除集合「' + esc(n) + '」及其中的 ' + curSet().length + ' 条引物？</div>',
        [{ label: '取消' }, { label: '删除', primary: true, fn: function () { delete db.sets[n]; db.active = Object.keys(db.sets)[0]; dbSel = -1; dbSave(); P.DB.render(); toast('已删除'); } }]);
    });
    $('#dbAdd').addEventListener('click', function () {
      P.openDlg('Add Primer to Database', dbForm(null), [{ label: '取消' }, { label: 'OK', primary: true, fn: function () {
        var s = E.cleanSeq($('#dbfSeq').value); if (s.length < 6) { toast('请输入至少 6 个碱基'); return false; }
        P.DB.addRecord($('#dbfName').value.trim() || ('Primer ' + (curSet().length + 1)), $('#dbfStrand').value, $('#dbfNo').value, s); toast('已添加');
      } }]);
    });
    $('#dbEdit').addEventListener('click', function () {
      var r = curSet()[dbSel]; if (!r) { toast('请先点击选中一行'); return; }
      P.openDlg('Edit Primer Record', dbForm(r), [{ label: '取消' }, { label: 'OK', primary: true, fn: function () {
        var s = E.cleanSeq($('#dbfSeq').value); if (s.length < 6) { toast('请输入至少 6 个碱基'); return false; }
        r.name = $('#dbfName').value.trim() || r.name; r.strand = $('#dbfStrand').value; r.seqNo = $('#dbfNo').value; r.seq = s;
        dbSave(); P.DB.render(); toast('已保存');
      } }]);
    });
    $('#dbDel').addEventListener('click', function () {
      var r = curSet()[dbSel]; if (!r) { toast('请先点击选中一行'); return; }
      P.openDlg('Delete Primer', '<div class="notice">确定删除引物「' + esc(r.name) + '」？</div>',
        [{ label: '取消' }, { label: '删除', primary: true, fn: function () { curSet().splice(dbSel, 1); dbSel = -1; dbSave(); P.DB.render(); toast('已删除'); } }]);
    });
    $('#dbImport').addEventListener('click', function () {
      var n = 0, s = state.cur.sense, a = state.cur.anti;
      if (s) { P.DB.addRecord('S-' + (s.start + 1), 'sense', s.start + 1, s.seq); n++; }
      if (a) { P.DB.addRecord('A-' + a.end, 'anti', a.end, a.seq); n++; }
      if (!n) toast('当前没有选中的引物'); else toast('已导入 ' + n + ' 条引物到「' + db.active + '」');
    });
    $('#dbAnalyze').addEventListener('click', function () {
      var r = curSet()[dbSel]; if (!r) { toast('请先点击选中一行'); return; }
      var p = P.readParams(), site = state.seq ? E.findBinding(r.seq, state.seq, r.strand) : null;
      if (!site) site = { start: 0, end: r.seq.length, mismatches: 0 };
      var c = E.describe(r.seq, p, { template: state.seq, bindPos: state.seq ? site.start : -1, bindOrient: r.strand === 'anti' ? 'minus' : 'plus' });
      c.start = site.start; c.end = site.end; c.mismatches = site.mismatches || 0; c.mmPos = P.mismatchPositions(r.seq, state.seq || '', site, r.strand);
      state.sel = -1; P.selectPrimer(r.strand, c, true); P.switchPage('result'); P.renderResults();
      toast('已用当前模板分析「' + r.name + '」· 位置 ' + (c.start + 1) + '–' + c.end);
    });
    $('#dbOrder').addEventListener('click', function () { P.openPanel('order'); P.Order.renderList(); });
    $('#dbOut').addEventListener('click', function (ev) {
      var row = ev.target.closest('[data-dbrow]'); if (!row) return;
      dbSel = parseInt(row.dataset.dbrow, 10); P.DB.render();
    });

    /* Order */
    $('#ordList').addEventListener('change', function (ev) {
      var cb = ev.target.closest('[data-oid]'); if (!cb) return;
      orderSel[cb.dataset.oid] = cb.checked;
    });
    $('#ordGen').addEventListener('click', function () {
      var t = genOrder(); if (!t) return; orderText = t;
      $('#orderOut').innerHTML = '<div class="structview" style="white-space:pre">' + esc(t) + '</div>';
      toast('订单已生成');
    });
    $('#ordExport').addEventListener('click', function () {
      if (!orderText) { orderText = genOrder(); if (!orderText) return; $('#orderOut').innerHTML = '<div class="structview" style="white-space:pre">' + esc(orderText) + '</div>'; }
      download('PP5_order_form.txt', orderText);
    });
    $('#ordPrint').addEventListener('click', function () {
      if (!orderText) { orderText = genOrder(); if (!orderText) return; }
      $('#orderOut').innerHTML = '<div class="structview" style="white-space:pre">' + esc(orderText) + '</div>';
      window.print();
    });
    dbLoad(); P.DB.render();
  }
  bind();
})();
