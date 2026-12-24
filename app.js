/* Primer Premier 5 Mobile - core UI: menus, GeneTank, Search Criteria, Results, Direct Select */
(function () {
  'use strict';
  var E = window.PP5Engine, D = window.PP5_DATA;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var f1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); };

  var state = {
    seq: '', name: '—', header: '',
    strand: 'sense', group: 10, highlight: null, showHeader: false,
    findPat: '', findHits: [], findIdx: -1,
    results: null, resTab: 'pair', sel: 0, pick: 'sense',
    cur: { sense: null, anti: null, pair: null },
    winFocus: 0, winOffset: 0, resAllOpen: false,
    searching: false, abort: false, elapsed: 0, graph: null
  };

  /* ---------------- generic helpers ---------------- */
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('on'); }, 2000);
  }
  function copy(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast((label || '内容') + ' 已复制'); },
        function () { fallbackCopy(text, label); });
    } else fallbackCopy(text, label);
  }
  function fallbackCopy(text, label) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast((label || '内容') + ' 已复制'); }
    catch (e) { toast('复制失败，请手动选择'); }
    document.body.removeChild(ta);
  }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); document.body.removeChild(a); }, 500);
    toast('已导出 ' + name);
  }
  function save() {
    try { localStorage.setItem('pp5m_seq', state.seq); localStorage.setItem('pp5m_name', state.name); localStorage.setItem('pp5m_header', state.header); } catch (e) { /* private mode */ }
  }
  function switchPage(p, opts) {
    $$('.page').forEach(function (x) { x.classList.toggle('on', x.id === 'page-' + p); });
    var tab = (p === 'edit' || p === 'multi') ? 'result' : p;
    $$('#tabbar button').forEach(function (b) { b.classList.toggle('on', b.dataset.p === tab); });
    /* Switching to a page acts like clicking its taskbar button: reopen its closed windows. */
    if (!opts || opts.reopen !== false) {
      $$('#page-' + p + ' .win.closed').forEach(function (w) { w.classList.remove('closed', 'min'); });
      syncWinDock();
    }
    $$('.win.max').forEach(unmaxWin);
    window.scrollTo(0, 0);
  }

  /* ---------------- modal dialog ---------------- */
  function openDlg(title, bodyHtml, buttons) {
    $('#dlgTitle').textContent = title; $('#dlgBody').innerHTML = bodyHtml;
    var foot = $('#dlgFoot'); foot.innerHTML = '';
    (buttons || [{ label: '关闭' }]).forEach(function (b) {
      var el = document.createElement('button'); el.className = 'btn sm' + (b.primary ? ' primary' : ''); el.textContent = b.label;
      el.addEventListener('click', function () { if (b.fn) { if (b.fn() === false) return; } closeDlg(); });
      foot.appendChild(el);
    });
    $('#dlgOverlay').classList.add('on'); $('#dlgBody').scrollTop = 0;
  }
  function closeDlg() { $('#dlgOverlay').classList.remove('on'); }

  /* ---------------- GeneTank page ---------------- */
  function wrap60(s) { return s.replace(/(.{60})/g, '$1\n'); }
  function setSeq(raw, name, header) {
    var seq = E.cleanSeq(raw);
    state.seq = seq;
    state.name = name || (seq ? 'My Sequence' : '—');
    state.header = header || (seq ? '>' + state.name + '  ' + seq.length + ' bp' : '');
    state.results = null; state.cur = { sense: null, anti: null, pair: null }; state.sel = 0; state.structSel = null;
    state.findHits = []; state.findIdx = -1; state.highlight = null;
    $('#seqInput').value = seq;
    $('#seqTag').textContent = seq.length ? seq.length + ' bp' : '未载入';
    renderSeqStats(); renderSeqView(); renderResults(); save();
  }
  function renderSeqStats() {
    var s = state.seq, p = readParams();
    $('#stLen').textContent = s.length || 0;
    $('#stGC').textContent = s.length ? f1(E.gc(s)) + '%' : '0%';
    $('#stTm').textContent = s.length ? f1(E.tmProduct(s.length, E.gc(s), p)) : '—';
    $('#stName').textContent = state.name.length > 8 ? state.name.slice(0, 7) + '…' : state.name;
    $('#stName').title = state.name;
    $('#seqHeader').textContent = state.header || '';
    if ($('#aboutSeq')) $('#aboutSeq').textContent = s.length ? state.name + ' · ' + s.length + ' bp' : '未载入';
  }
  function baseSpan(b) { return 'ACGT'.indexOf(b) >= 0 ? 'b' + b : ''; }
  /* GeneTank sequence view width: 60 bases per line on phones / tablets,
     80 on desktop where the right column is wide enough. */
  var _seqWrap = 0;
  function seqWrapCols() { return (window.innerWidth || 390) >= 1024 ? 80 : 60; }
  function renderSeqView() {
    var seq = state.seq, box = $('#seqView'), W = seqWrapCols();
    _seqWrap = W;
    if (!seq) { box.innerHTML = '<span class="hint">载入序列后在此显示</span>'; $('#findOut').textContent = ''; return; }
    var g = state.group || 0, lines = [], i, j, chunk, shown;
    shown = state.strand === 'anti' ? E.revcomp(seq) : seq;
    var mk = state.highlight;
    function lineHtmlOf(str, offset, complement) {
      var h = '';
      for (j = 0; j < str.length; j++) {
        var idx = offset + j, b = str[j], cls = baseSpan(b);
        if (mk && !complement && idx >= mk.start && idx < mk.start + mk.len) h += '<mark class="' + cls + '">' + esc(b) + '</mark>';
        else h += '<span class="' + cls + '">' + esc(b) + '</span>';
        if (g && (j + 1) % g === 0 && j + 1 < str.length) h += ' ';
      }
      return h;
    }
    for (i = 0; i < seq.length; i += W) {
      chunk = shown.substr(i, W);
      var num = String(i + 1);
      lines.push('<span class="pos">' + (state.strand === 'anti' ? '-' : '') + num.padStart(5, ' ') + '</span>  ' + lineHtmlOf(chunk, i, false));
      if (state.strand === 'both') {
        var comp = '';
        for (j = 0; j < chunk.length; j++) comp += E.CMP[chunk[j]] || 'N';
        lines.push('<span class="pos">       </span>  ' + lineHtmlOf(comp, i, true));
      }
    }
    box.innerHTML = lines.join('\n');
  }
  function scrollToHighlight() {
    var box = $('#seqView'), m = box.querySelector('mark');
    if (m && m.scrollIntoView) m.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function findPattern(next) {
    var pat = E.cleanSeq($('#findInput').value).toUpperCase(), seq = state.seq;
    if (!pat) { state.highlight = null; state.findHits = []; renderSeqView(); $('#findOut').textContent = ''; return; }
    if (!seq) { toast('请先载入序列'); return; }
    if (pat !== state.findPat || !state.findHits.length) {
      state.findPat = pat; state.findHits = []; state.findIdx = -1;
      for (var i = 0; i + pat.length <= seq.length; i++) {
        var ok = true;
        for (var k = 0; k < pat.length; k++) if (!(E.BASES[pat[k]] || 'ACGT').includes(seq[i + k])) { ok = false; break; }
        if (ok) state.findHits.push(i + 1);
      }
    }
    if (!state.findHits.length) {
      state.highlight = null; renderSeqView();
      $('#findOut').textContent = '未找到匹配 ' + pat + '（支持 IUB 简并码，如 GGWCC）'; return;
    }
    state.findIdx = next ? (state.findIdx + 1) % state.findHits.length : 0;
    var pos = state.findHits[state.findIdx];
    state.highlight = { start: pos - 1, len: pat.length };
    if (state.strand === 'anti') { state.strand = 'sense'; setSeg('#segStrand', 'sense'); }
    renderSeqView(); scrollToHighlight();
    $('#findOut').textContent = '第 ' + (state.findIdx + 1) + ' / ' + state.findHits.length + ' 处 · 位置 ' + pos +
      '（全部：' + state.findHits.slice(0, 20).join(', ') + (state.findHits.length > 20 ? ' …' : '') + '）';
  }
  function gotoPosition() {
    var pos = parseInt($('#gotoInput').value, 10), n = state.seq.length;
    if (!n) { toast('请先载入序列'); return; }
    if (isNaN(pos) || pos < 1 || pos > n) { toast('位置需在 1 – ' + n + ' 之间'); return; }
    if (state.strand === 'anti') { state.strand = 'sense'; setSeg('#segStrand', 'sense'); }
    state.highlight = { start: pos - 1, len: Math.min(10, n - pos + 1) };
    renderSeqView();
    var box = $('#seqView'); box.scrollTop = Math.max(0, Math.floor((pos - 1) / 60) * 19.4 - 30);
    $('#findOut').textContent = '当前位置 ' + pos + ' – ' + (pos + state.highlight.len - 1) + '（黄色高亮）';
  }
  function translateNow() {
    var seq = state.seq, out = $('#transOut');
    if (!seq) { out.innerHTML = '请先在 GeneTank 载入 DNA 序列。'; return; }
    var v = $('#selFrame').value, rc = v.indexOf('rc') === 0, frame = parseInt(rc ? v.slice(2) : v, 10);
    var s = rc ? E.revcomp(seq) : seq, aa = E.translate(s, frame);
    var lines = [], i;
    for (i = 0; i < aa.length; i += 60) lines.push(String(i + 1).padStart(5, ' ') + '  ' + aa.substr(i, 60));
    out.innerHTML = '<div class="hint" style="margin-bottom:3px">Reading Frame ' + (rc ? '-' : '+') + (frame + 1) +
      ' · 长度 ' + aa.length + ' aa（标准密码子表 codon.tbl）</div><div class="seqview" style="max-height:200px;color:#000080;font-weight:700">' +
      esc(lines.join('\n')) + '</div>';
  }
  function toDnaNow() {
    var prot = ($('#proteinInput').value || '').toUpperCase().replace(/[^ACDEFGHIKLMNPQRSTVWY*]/g, '');
    var out = $('#toDnaOut');
    if (!prot) { out.innerHTML = '请输入单字母氨基酸序列（A C D E F G H I K L M N P Q R S T V W Y，* 为终止）。'; return; }
    var dna = E.toDNA(prot);
    out.innerHTML = '<div>简并 DNA（每个氨基酸取最简并密码子，可作引物模板）：</div>' +
      '<div class="mono" style="word-break:break-all;background:#fff;border:1px solid #808080;padding:3px 4px;margin:3px 0">' + dna + '</div>' +
      '<button class="btn tiny" id="btnUseDna">载入到 GeneTank 作为碱基位置模板</button>';
    $('#btnUseDna').addEventListener('click', function () { setSeq(dna, 'FromProtein'); switchPage('seq'); toast('已载入简并 DNA 序列'); });
  }

  /* ---------------- parameters ---------------- */
  function segVal(sel) { var b = $(sel + ' button.on'); return b ? b.dataset.v : null; }
  function swVal(key) { return !!$('.sw[data-sw="' + key + '"].on'); }
  function num(id) { var el = $(id); var v = el ? parseFloat(el.value) : 0; return isNaN(v) ? 0 : v; }
  function setSeg(id, v) { $$('button', $(id)).forEach(function (b) { b.classList.toggle('on', b.dataset.v === String(v)); }); }
  function readParams() {
    return {
      target: segVal('#segTarget'), type: $('#selType').value, typeAuto: swVal('typeAuto'),
      mode: segVal('#segMode'), stringency: parseInt(segVal('#segStringency'), 10),
      from: num('#pFrom'), to: num('#pTo'), minProduct: num('#pMinProduct'), maxProduct: num('#pMaxProduct'),
      minLen: num('#pMinLen'), maxLen: num('#pMaxLen'), minTm: num('#pMinTm'), maxTm: num('#pMaxTm'),
      minGC: num('#pMinGC'), maxGC: num('#pMaxGC'),
      clamp: swVal('clamp'), dinuc: swVal('dinuc'), struct: swVal('struct'), falseCheck: swVal('falseCheck'),
      useTm: swVal('useTm'), useGC: swVal('useGC'), maxRun: num('#pMaxRun'),
      na: num('#pNa'), mg: num('#pMg'), conc: num('#pConc'), temp: num('#pTemp'),
      maxPairs: num('#pMaxPairs'), nn: $('#selNN') ? $('#selNN').value : 'breslauer'
    };
  }
  function applyParams(p) {
    [['#pFrom', 'from'], ['#pTo', 'to'], ['#pMinProduct', 'minProduct'], ['#pMaxProduct', 'maxProduct'],
     ['#pMinLen', 'minLen'], ['#pMaxLen', 'maxLen'], ['#pMinTm', 'minTm'], ['#pMaxTm', 'maxTm'],
     ['#pMinGC', 'minGC'], ['#pMaxGC', 'maxGC'], ['#pNa', 'na'], ['#pMg', 'mg'], ['#pConc', 'conc'],
     ['#pTemp', 'temp'], ['#pMaxPairs', 'maxPairs'], ['#pMaxRun', 'maxRun']].forEach(function (x) {
      if (p[x[1]] !== undefined && $(x[0])) $(x[0]).value = p[x[1]];
    });
    if ($('#selNN') && p.nn) $('#selNN').value = p.nn;
    if (p.target) setSeg('#segTarget', p.target);
    if (p.mode) setSeg('#segMode', p.mode);
    if (p.stringency) setSeg('#segStringency', p.stringency);
    if (p.type) $('#selType').value = p.type;
    if (p.target) setSeg('#segTarget', p.target);
    if (p.mode) setSeg('#segMode', p.mode);
    ['clamp', 'dinuc', 'struct', 'falseCheck', 'useTm', 'useGC', 'typeAuto'].forEach(function (k) {
      var el = $('.sw[data-sw="' + k + '"]'); if (el && p[k] !== undefined) el.classList.toggle('on', !!p[k]);
    });
    syncDerived();
  }
  function syncDerived() {
    var p = readParams(), s = E.STRINGENCY[p.stringency] || E.STRINGENCY[3];
    $('#naEq').textContent = f1(E.saltK(p) * 1000) + ' mM';
    $('#tmDiffOut').textContent = f1(E.effective(p).tmDiff);
    $('#modeHint').textContent = p.mode === 'auto'
      ? '自动模式：从当前严格度开始，以 25 bp 引物平均 Tm（Tave）为中心展开 Tm/GC 窗口；若无结果自动逐级放宽。'
      : '手动模式：严格使用上方设定的参数窗口（停用的判据不参与筛选）。';
    $('#strHint').textContent = s.name + '：Tm = Tave ± ' + s.tm + ' ℃；GC = 50 ± ' + (s.gc / 2) + ' %；最大 ΔTm ' + s.tmDiff +
      ' ℃；发夹/二聚体 ΔG 阈值 ' + s.dg + ' kcal/mol；错配位点 ≤ ' + s.falseMax + '。';
    renderSeqStats();
  }
  /* Startup defaults: product 80-220 bp, primer 18-22 bp, GC 40-70 %.
     Kept in sync with the value= attributes in index.html and E.DEFAULTS. */
  var STARTUP_PRESET = {
    target: 'pair', type: 'pcr', typeAuto: true, mode: 'auto', stringency: 3,
    from: 1, to: 0, minProduct: 80, maxProduct: 220, minLen: 18, maxLen: 22,
    minTm: 47, maxTm: 72, minGC: 40, maxGC: 70, na: 50, mg: 1.5, conc: 250, temp: 25,
    maxPairs: 100, maxRun: 4, nn: 'breslauer',
    clamp: true, dinuc: true, struct: true, falseCheck: true, useTm: true, useGC: true
  };
  function applyStartupPreset() {
    applyParams(STARTUP_PRESET);
    toast('已恢复启动默认值 · 80–220 bp / 18–22 bp / GC 40–70 %');
  }
  function applyPP5Preset() {
    applyParams({
      target: 'pair', type: 'pcr', typeAuto: true, mode: 'manual', stringency: 3,
      from: 1, to: 0, minProduct: 100, maxProduct: 500, minLen: 18, maxLen: 25,
      minTm: 47, maxTm: 72, minGC: 30, maxGC: 70, na: 50, mg: 1.5, conc: 250, temp: 25,
      maxPairs: 100, maxRun: 4, nn: 'breslauer',
      clamp: true, dinuc: true, struct: true, falseCheck: true, useTm: true, useGC: true
    });
    toast('已载入 PP5 原版参数（100–500 / 18–25 / GC 30–70）· 请载入相同模板序列');
  }
  function validate(p) {
    if (p.minLen > p.maxLen) { toast('引物长度最小值不能大于最大值'); return false; }
    if (p.useTm && p.minTm > p.maxTm) { toast('Tm 区间设置有误'); return false; }
    if (p.useGC && p.minGC > p.maxGC) { toast('GC% 区间设置有误'); return false; }
    if (p.target === 'pair' && p.minProduct > p.maxProduct) { toast('产物长度区间设置有误'); return false; }
    return true;
  }

  /* ---------------- search ---------------- */
  var tick = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
  function prog(pct, text) { $('#progBar').style.width = pct + '%'; $('#progPct').textContent = Math.round(pct) + '%'; if (text) $('#progText').textContent = text; }
  function buildCandidates(seq, p, from, to, out, basePct, span) {
    var chunk = 60, i = from;
    return (function next() {
      if (state.abort) return Promise.resolve(false);
      var end = Math.min(i + chunk, to);
      E.scanRange(seq, p, i, end, out);
      i = end;
      prog(basePct + span * (i - from) / Math.max(1, to - from), '候选扫描 ' + i + ' / ' + to + ' bp · 已找到 ' + out.length + ' 条');
      if (i < to) return tick().then(next);
      return Promise.resolve(true);
    })();
  }
  async function runSearch() {
    if (state.searching) return;
    var p = readParams(), seq = state.seq;
    if (seq.length < Math.max(60, p.target === 'pair' ? Math.min(p.maxProduct, 500) : 60)) { toast('请先载入足够长的模板序列'); switchPage('seq'); return; }
    if (!validate(p)) return;
    state.searching = true; state.abort = false;
    $('#overlay').classList.add('on'); prog(2, '正在计算所有可能引物的热力学参数');
    var t0 = Date.now(), from = Math.max(0, p.from - 1), to = Math.min(seq.length - p.minLen, (p.to || seq.length) - p.minLen);
    if (to <= from) { toast('搜索范围过小'); $('#overlay').classList.remove('on'); state.searching = false; return; }
    var sense = [], anti = [], pairs = [], str = p.stringency, usedParams = null;
    var autoLevels = [];
    if (p.mode === 'auto') { for (var s = str; s >= 1; s--) autoLevels.push(s); } else autoLevels = [str];
    for (var li = 0; li < autoLevels.length; li++) {
      var cur = E.autoCriteria(seq, Object.assign({}, p, { stringency: autoLevels[li] }));
      var raw = [];
      prog(4, '严格度 ' + autoLevels[li] + ' / 5 · 扫描候选');
      if (!await buildCandidates(seq, cur, from, to, raw, 5, 70)) break;
      // split: raw candidates are sense primers; their reverse complements are anti-sense primers
      var ae = E.effective(cur); ae.template = seq;
      sense = []; anti = [];
      for (var k = 0; k < raw.length; k++) {
        sense.push(raw[k]);
        var a = raw[k]._anti;
        if (a === undefined) {
          a = E.evaluate(E.revcomp(raw[k].seq), cur, ae, raw[k].start, 'minus');
          if (a) { a.start = raw[k].start; a.end = raw[k].end; }
          raw[k]._anti = a || null;
        }
        if (a) anti.push(a);
      }
      prog(82, '配对与评分中 · ' + sense.length + ' × ' + anti.length + ' 条候选');
      await tick();
      pairs = cur.target === 'pair' ? E.pairCandidates(seq, cur, sense, anti, Math.max(10, cur.maxPairs)) : [];
      var okCount = cur.target === 'pair' ? pairs.length : cur.target === 'sense' ? sense.length : cur.target === 'anti' ? anti.length : (sense.length + anti.length);
      if (okCount) { str = autoLevels[li]; usedParams = cur; break; }
      if (state.abort) break;
    }
    prog(100, '搜索完成');
    state.elapsed = Date.now() - t0;
    var byRating = function (x, y) { return y.rating - x.rating; };
    sense = sense.slice().sort(byRating); anti = anti.slice().sort(byRating);
    state.results = {
      pairs: pairs, sense: sense.slice(0, 100), anti: anti.slice(0, 100),
      senseAll: sense, antiAll: anti,
      params: Object.assign({}, usedParams || p, { stringency: str }), str: str
    };
    await tick();
    $('#overlay').classList.remove('on'); state.searching = false;
    var tg = (usedParams || p).target;
    state.resTab = tg === 'pair' ? 'pair' : tg === 'anti' ? 'anti' : 'sense';
    $$('#resTabs button').forEach(function (x) { x.classList.toggle('on', x.dataset.v === state.resTab); });
    state.sel = 0; state.cur = { sense: null, anti: null, pair: null }; state.winOffset = 0; state.structSel = null;
    var items = state.resTab === 'pair' ? pairs : state.resTab === 'sense' ? state.results.sense : state.results.anti;
    if (items.length) selectFromList(0, true);
    renderResults(); switchPage('result');
    toast('搜索完成 · ' + (pairs.length || (sense.length + anti.length)) + ' 条结果 · 严格度 ' + str + '/5');
  }

  /* ---------------- current primer selection ---------------- */
  function setPick(strand, silent) {
    state.pick = strand === 'anti' ? 'anti' : 'sense';
    $('#tbS').classList.toggle('on', state.pick === 'sense');
    $('#tbA').classList.toggle('on', state.pick === 'anti');
    var ds = $('#dsInput'), pr = state.cur[state.pick];
    if (ds) ds.value = pr ? pr.seq : '';
    if (!silent) { renderMain(); updateNav(); }
  }
  function recomputePair() {
    var s = state.cur.sense, a = state.cur.anti, p = readParams();
    state.cur.pair = (s && a) ? E.makePair(state.seq, p, s, a) : null;
    return state.cur.pair;
  }
  function selectPrimer(strand, c, focus) {
    state.structSel = null;
    state.cur[strand] = c;
    recomputePair();
    if (focus !== false) { state.winFocus = c.end + 3; state.winOffset = 0; }
    setPick(strand, true);
  }
  function mismatchPositions(primer, template, site, strand) {
    var target = strand === 'anti' ? E.revcomp(primer) : primer, out = [], k;
    for (k = 0; k < target.length; k++) {
      var a = target[k], b = template[site.start + k] || '';
      var ok = a === b || (E.CMP[a] ? (E.BASES[E.CMP[a]] || '').indexOf(b) >= 0 : false);
      if (!ok) out.push(site.start + k + 1);
    }
    return out;
  }
  function pickNearest(pos) {
    if (!state.seq) return;
    var r = state.results;
    if (!r) { toast('请先搜索，或在 Direct Select 输入引物后按 Go'); return; }
    var list = state.pick === 'sense' ? (r.senseAll || r.sense) : (r.antiAll || r.anti);
    if (!list || !list.length) { toast('该链没有候选引物'); return; }
    var best = null, bd = 1e9;
    for (var i = 0; i < list.length; i++) {
      var c = list[i], d;
      if (pos >= c.start + 1 && pos <= c.end) d = 0;
      else d = Math.min(Math.abs(pos - (c.start + 1)), Math.abs(pos - c.end));
      if (d < bd || (d === bd && best && c.rating > best.rating)) { bd = d; best = c; }
    }
    if (!best) return;
    state.sel = -1;
    selectPrimer(state.pick, best, true);
    renderResults();
    toast('已选 ' + (state.pick === 'sense' ? 'Sense' : 'Anti-sense') + ' 引物 · 位置 ' + (best.start + 1) + '–' + best.end +
      ' · Tm ' + f1(best.tm) + ' ℃ · Rating ' + Math.round(best.rating));
  }
  function directSelect(str) {
    var s = E.cleanSeq(str);
    if (s.length < 8) { toast('请输入至少 8 个碱基的引物序列'); return; }
    if (!state.seq) { toast('请先在 GeneTank 载入模板序列'); switchPage('seq'); return; }
    var p = readParams(), strand = state.pick;
    var site = E.findBinding(s, state.seq, strand);
    var alt = strand === 'sense' ? 'anti' : 'sense';
    var site2 = E.findBinding(s, state.seq, alt);
    if (site2 && (!site || (site.mismatches > 0 && site2.score > site.score))) { strand = alt; site = site2; }
    var noHit = false;
    if (!site) {
      // fall back: keep current anchored position (edit-style analysis)
      toast('模板上未找到结合位点，仅做单引物分析');
      site = { start: 0, end: s.length, mismatches: 0 };
      noHit = true;
    }
    var cand = E.describe(s, p, { template: state.seq, bindPos: noHit ? -1 : site.start, bindOrient: strand === 'sense' ? 'plus' : 'minus' });
    cand.start = site.start; cand.end = site.end; cand.mismatches = site.mismatches;
    cand.mmPos = mismatchPositions(s, state.seq, site, strand);
    state.sel = -1;
    selectPrimer(strand, cand, true);
    renderResults();
    toast('Direct Select · ' + (strand === 'sense' ? 'Sense' : 'Anti-sense') + ' · 位置 ' + (site.start + 1) + '–' + site.end +
      (site.mismatches ? ' · ' + site.mismatches + ' 个错配' : ' · 完全匹配'));
  }
  function selectFromList(i, quiet) {
    var r = state.results; if (!r) return;
    var tab = state.resTab, items = tab === 'pair' ? r.pairs : tab === 'sense' ? r.sense : r.anti;
    var x = items[i]; if (!x) return;
    state.sel = i;
    state.structSel = null;
    if (tab === 'pair') {
      state.cur = { sense: x.sense, anti: x.anti, pair: x };
      setPick('anti', true);
      state.winFocus = x.anti.end + 3; state.winOffset = 0;
    } else if (tab === 'sense') selectPrimer('sense', x, true);
    else selectPrimer('anti', x, true);
    if (!quiet) renderResults();
  }

  /* ---------------- sequential primer browsing ----------------
     Step through the current result tab (Primer Pairs / Sense / Anti-sense)
     one item at a time, in rating order, with wrap-around. */
  function navItems() {
    var r = state.results; if (!r) return [];
    return state.resTab === 'pair' ? r.pairs : state.resTab === 'sense' ? r.sense : r.anti;
  }
  function navMetaText(x) {
    if (!x) return '';
    if (state.resTab === 'pair') return 'Rating ' + Math.round(x.rating) + ' · 产物 ' + x.product + ' bp';
    return 'Rating ' + Math.round(x.rating) + ' · ' + (x.start + 1) + '–' + x.end + ' · Tm ' + f1(x.tm) + '℃';
  }
  function scrollResRow(i) {
    var box = $('#resList'), row = box && box.querySelector('.resrow[data-i="' + i + '"]');
    if (row) box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2);
  }
  function updateNav() {
    var items = navItems(), total = items.length;
    var idx = (state.sel >= 0 && state.sel < total) ? state.sel : -1;
    var pos = $('#navPos'), meta = $('#navMeta');
    var c = state.cur[state.pick];
    if (c) {
      /* The walk bar always shows the real primer window on the template. */
      if (pos) pos.textContent = (c.start + 1) + ' – ' + c.end + ' bp (' + c.len + ' nt)';
      if (meta) meta.textContent = (state.pick === 'sense' ? 'Sense' : 'Anti-sense') +
        ' · Tm ' + f1(c.tm) + '℃ · GC ' + f1(c.gc) + '% · Rating ' + Math.round(c.rating) +
        (idx >= 0 ? ' · 结果 #' + (idx + 1) + '/' + total : ' · 手动位置');
    } else {
      if (pos) pos.textContent = (total && idx >= 0) ? '第 ' + (idx + 1) + ' / ' + total + ' 条' : '0 / 0';
      if (meta) meta.textContent = total ? '点 ◀ ▶ 沿序列逐碱基移动引物' : '尚未载入序列 / 搜索';
    }
    ['#btnPrevPrimer', '#btnNextPrimer'].forEach(function (s) { var b = $(s); if (b) b.disabled = !state.seq; });
    var jump = $('#navJump'), jrow = $('#navJumpRow');
    if (jump) { jump.max = Math.max(1, total); jump.disabled = !total; if (total && idx >= 0) jump.value = idx + 1; }
    var pj = $('#navPosJump'), ln = $('#navLen');
    if (pj) { pj.max = Math.max(1, state.seq.length || 1); pj.disabled = !state.seq; if (c && document.activeElement !== pj) pj.value = c.start + 1; }
    if (ln) { ln.disabled = !state.seq; if (c && document.activeElement !== ln) ln.value = c.len; }
    if (jrow) jrow.style.display = (state.seq || total) ? '' : 'none';
  }
  function stepPrimer(delta) {
    var items = navItems(), total = items.length;
    if (!total) { toast('请先执行搜索，再逐条浏览引物'); return; }
    var cur = state.sel;
    if (cur < 0 || cur >= total) {
      /* A Direct Select / Edit primer is active: try to locate it in the list. */
      var c = state.cur[state.resTab === 'pair' ? 'anti' : state.resTab];
      cur = -1;
      if (c) {
        for (var i = 0; i < total; i++) {
          var t = state.resTab === 'pair' ? items[i].anti : items[i];
          if (t && t.seq === c.seq && t.start === c.start) { cur = i; break; }
        }
      }
      if (cur < 0) cur = delta > 0 ? -1 : total; // step onto first / last
    }
    var ni = cur + delta;
    if (ni >= total) ni = 0;
    if (ni < 0) ni = total - 1;
    selectFromList(ni);
    scrollResRow(ni);
    toast((delta > 0 ? '下一条' : '上一条') + ' · 第 ' + (ni + 1) + ' / ' + total + ' 条 · ' + navMetaText(items[ni]));
  }
  function jumpPrimer() {
    var items = navItems(), total = items.length, v = parseInt($('#navJump').value, 10);
    if (!total || isNaN(v)) { toast('请先执行搜索'); return; }
    var i = Math.max(1, Math.min(total, v)) - 1;
    selectFromList(i); scrollResRow(i);
    toast('跳到第 ' + (i + 1) + ' / ' + total + ' 条 · ' + navMetaText(items[i]));
  }

  /* ---------------- single-base primer walking ----------------
     PP5 "Edit Primer" behaviour: slide the current primer window along the
     template one base at a time (1-20 -> 2-21 -> 3-22 ...), and recompute
     Tm / GC / dG / Rating / hairpin / dimer / false priming for the new
     window. The other primer of the pair is kept, so the product is re-scored
     as well. This is a position walk, NOT a step through the result list. */
  function walkPrimer(pos, len, strand) {
    var seq = state.seq, p = readParams();
    if (!seq) { toast('请先在 GeneTank 载入模板序列'); switchPage('seq'); return false; }
    len = Math.max(8, Math.min(70, len || 20));
    var maxStart = Math.max(0, seq.length - len);
    pos = Math.max(0, Math.min(maxStart, pos));
    var sub = seq.substr(pos, len);
    var primerSeq = strand === 'anti' ? E.revcomp(sub) : sub;
    var c = E.describe(primerSeq, p, {
      template: seq, bindPos: pos, bindOrient: strand === 'anti' ? 'minus' : 'plus'
    });
    c.start = pos; c.end = pos + len; c.mismatches = 0; c.mmPos = [];
    state.sel = -1;                 // manual position, no longer a result-list item
    selectPrimer(strand, c, true); // refresh Direct Select, pair, sequence pane, structure matrix
    renderResults();
    updateNav();
    return true;
  }
  function shiftPrimer(delta, step) {
    var strand = state.pick, c = state.cur[strand];
    if (!c) {
      var items = navItems();
      if (items.length) { selectFromList(0); setPick(strand, true); c = state.cur[strand]; }
    }
    if (!c || !state.seq) { toast('请先在结果列表选择引物，或在 Direct Select 输入引物'); return; }
    var bp = step || 1, len = c.len, n = state.seq.length;
    var pos = c.start + delta * bp;
    if (pos < 0) { toast('已到序列 5′ 端（第 1 位）'); pos = 0; }
    if (pos > n - len) { toast('已到序列 3′ 端（最后起始位 ' + (n - len + 1) + '）'); pos = n - len; }
    if (!walkPrimer(pos, len, strand)) return;
    var nc = state.cur[strand];
    toast((delta > 0 ? '▶ +' : '◀ −') + bp + ' bp · ' + (nc.start + 1) + '–' + nc.end +
      ' · Tm ' + f1(nc.tm) + '℃ · GC ' + f1(nc.gc) + '% · Rating ' + Math.round(nc.rating));
  }
  function jumpPos() {
    var v = parseInt($('#navPosJump').value, 10);
    if (isNaN(v)) { toast('请输入引物起始位置'); return; }
    var strand = state.pick, c = state.cur[strand];
    var lv = parseInt($('#navLen').value, 10);
    var len = lv || (c ? c.len : 20);
    var pos = v - 1;
    if (pos < 0) { toast('起始位置最小为 1'); pos = 0; }
    if (pos > state.seq.length - len) { toast('超出模板末端，已自动对齐'); pos = state.seq.length - len; }
    walkPrimer(pos, len, strand);
  }
  function setWalkLen() {
    var v = parseInt($('#navLen').value, 10);
    if (isNaN(v)) return;
    var strand = state.pick, c = state.cur[strand];
    walkPrimer(c ? c.start : 0, v, strand);
  }

  /* ---------------- sequence pane with ruler & translation ---------------- */
  function lineHtml(cells) {
    var out = '', i, j, ch, cls;
    for (i = 0; i < cells.length;) {
      ch = cells[i][0]; cls = cells[i][1] || '';
      j = i + 1;
      while (j < cells.length && (cells[j][1] || '') === cls) { ch += cells[j][0]; j++; }
      out += cls ? '<span class="' + cls + '">' + esc(ch) + '</span>' : esc(ch);
      i = j;
    }
    return out;
  }
  function blankCells(n) { var a = [], i; for (i = 0; i < n; i++) a.push([' ', '']); return a; }
  function cell(v, cls) { return [v, cls || '']; }

  function minimap(n, sense, anti, start, end) {
    var h = '<div class="minimap" id="mmap" title="点击小地图跳转"><span class="mmlab">(1)</span><div class="mmbar" id="mmbar">';
    h += '<i class="mmwin" style="left:' + ((start - 1) / n * 100).toFixed(2) + '%;width:' + Math.max(1, (end - start + 1) / n * 100).toFixed(2) + '%"></i>';
    if (sense && anti && anti.end > sense.start) {
      var l = sense.start / n * 100;
      var w = Math.max(2, (anti.end - sense.start)) / n * 100;
      h += '<i class="mmprod" style="left:' + l.toFixed(2) + '%;width:' + Math.min(100 - l, w).toFixed(2) + '%"></i>';
    }
    if (sense) h += '<b class="mmup" style="left:' + ((sense.start + 1) / n * 100).toFixed(2) + '%">▲' + (sense.start + 1) + '</b>';
    if (anti) h += '<b class="mmdn" style="left:' + (anti.end / n * 100).toFixed(2) + '%">' + anti.end + '▼</b>';
    return h + '</div><span class="mmlab">(' + n + ')</span></div>';
  }

  /* Visible base columns of the Results sequence pane.
     Phone keeps the tuned 44 columns; tablets use the full width; on desktop
     the pane lives in the left column of the split Results layout. */
  var _seqSpan = 0;
  function seqCols() {
    var w = window.innerWidth || 390, span;
    if (w < 700) span = 44;
    else if (w < 1024) span = Math.floor((w - 100) / 7.6);
    else {
      var page = Math.min(w, 1360) - 44;
      var left = (page - 16) * (1.62 / 2.5);
      span = Math.floor((left - 64) / 7.6);
    }
    return Math.max(44, Math.min(108, span));
  }

  function buildSeqPane(seq, sense, anti) {
    var n = seq.length, span = seqCols(), cols, start, end, tpl, c, pos, cells, rows = [];
    _seqSpan = span;
    var focus = state.winFocus || (anti ? anti.end : (sense ? sense.end : Math.min(n, span)));
    start = Math.round(focus - span * 0.62) + (state.winOffset || 0);
    if (start < 1) start = 1;
    if (start + span - 1 > n) start = Math.max(1, n - span + 1);
    end = Math.min(n, start + span - 1); cols = end - start + 1;
    tpl = seq.slice(start - 1, end);
    function putLabel(cs, at, txt) {
      for (var k = 0; k < txt.length; k++)
        if (at + k >= 0 && at + k < cs.length && cs[at + k][0] === ' ') cs[at + k] = [txt[k], 'lb'];
    }
    function mmSet(p) { if (!p) return false; for (var i = 0; i < p.length; i++) if (p[i] === pos) return true; return false; }
    // sense primer row: 5'->3' identical to template
    if (sense && sense.end >= start && sense.start + 1 <= end) {
      var s0 = sense.start + 1, s1 = sense.end, sCells = blankCells(cols);
      for (pos = Math.max(s0, start); pos <= Math.min(s1, end); pos++)
        sCells[pos - start] = [tpl[pos - start], mmSet(sense.mmPos) ? 'mm' : 'sb'];
      putLabel(sCells, s0 - start - 3, "5'");
      putLabel(sCells, s1 - start + 1, "3'");
      rows.push('<span class="lb">   </span>' + lineHtml(sCells));
    }
    // anti-sense primer row: 3'->5', complementary to template, plus pairing bars
    if (anti && anti.end >= start && anti.start + 1 <= end) {
      var a0 = anti.start + 1, a1 = anti.end;
      cells = blankCells(cols);
      for (pos = Math.max(a0, start); pos <= Math.min(a1, end); pos++) {
        var col = pos - start;
        cells[col] = [E.CMP[tpl[col]] || 'N', mmSet(anti.mmPos) ? 'mm' : 'ra'];
      }
      putLabel(cells, a0 - start - 1, "3'");
      putLabel(cells, a1 - start + 1, "5'");
      rows.push('<span class="lb">   </span>' + lineHtml(cells));
      cells = blankCells(cols);
      for (pos = Math.max(a0, start); pos <= Math.min(a1, end); pos++) cells[pos - start] = [mmSet(anti.mmPos) ? '×' : '|', mmSet(anti.mmPos) ? 'mm' : 'bar'];
      rows.push('<span class="lb">   </span>' + lineHtml(cells));
    }
    // template row (clickable cells)
    var tplHtml = '';
    for (c = 0; c < cols; c++) tplHtml += '<span class="cell" data-pos="' + (start + c) + '">' + esc(tpl[c] || ' ') + '</span>';
    rows.push('<span class="lb">5\' </span>' + tplHtml + '<span class="lb"> 3\'</span>');
    // ruler ticks + numbers every 10 bp
    cells = blankCells(cols);
    for (c = 0; c < cols; c++) cells[c] = ['|', 'tk'];
    rows.push('<span class="lb">   </span>' + lineHtml(cells));
    cells = blankCells(cols);
    for (c = 0; c < cols; c++) {
      pos = start + c;
      if (pos % 10 === 0) {
        var ns = String(pos);
        for (var k = 0; k < ns.length && c + k < cols; k++) cells[c + k] = [ns[k], 'nm'];
      }
    }
    rows.push('<span class="lb">   </span>' + lineHtml(cells));
    // amino-acid translation for the displayed window
    cells = blankCells(cols);
    for (c = 0; c + 2 < cols; c += 3) {
      var aa = E.CODON[tpl.substr(c, 3)];
      if (aa && aa !== '*') cells[c + 1] = [aa, 'aa'];
    }
    rows.push('<span class="lb">   </span>' + lineHtml(cells));
    var wc = state.cur[state.pick];
    var navTag = wc ? (wc.start + 1) + '–' + wc.end + ' (' + wc.len + ' nt) · ' : '';
    var bar = '<div class="panebar"><button class="btn tiny" data-bp="-1" title="引物窗口左移 1 bp">◀</button>' +
      '<button class="btn tiny" data-shift="-20">◀ 20</button><button class="btn tiny" data-shift="-6">◀ 6</button>' +
      '<span class="sp"></span>' + navTag + start + ' – ' + end + ' / ' + n + ' bp<span class="sp"></span>' +
      '<button class="btn tiny" data-shift="6">6 ▶</button><button class="btn tiny" data-shift="20">20 ▶</button>' +
      '<button class="btn tiny" data-bp="1" title="引物窗口右移 1 bp">▶</button></div>';
    return '<div class="seqpane">' + minimap(n, sense, anti, start, end) + bar + '<div class="seqpre">' + rows.join('\n') + '</div></div>';
  }
  /* ---------------- Results window rendering ---------------- */
  function propGrid(rows) {
    var h = '<table class="g pgrid"><colgroup>' +
      '<col style="width:15.56%"><col style="width:8.61%"><col style="width:8.89%"><col style="width:8.89%"><col style="width:7.22%">' +
      '<col style="width:6.11%"><col style="width:11.11%"><col style="width:11.11%"><col style="width:14.17%"><col style="width:8.33%"></colgroup>' +
      '<tr><th class="rh"></th><th>Rating</th><th>Seq No</th><th>Length</th>' +
      '<th>Tm<br>[°C]</th><th>GC%</th><th>ΔG<br>[kcal/mol]</th><th>Activity<br>[µg/OD]</th><th>Degeneracy</th><th>Ta Opt<br>[°C]</th></tr>';
    rows.forEach(function (r) {
      h += '<tr><td class="rowh">' + r[0] + '</td>';
      r[1].forEach(function (c) { h += '<td' + (c[1] ? ' class="' + c[1] + '"' : '') + '>' + c[0] + '</td>'; });
      h += '</tr>';
    });
    return h + '</table>';
  }
  function structGrid(s, a, dgCross, sel, fl) {
    function sc(found, na, kind, strand) {
      if (na) return '<td class="sbtn na">—</td>';
      var down = sel && sel.kind === kind && sel.strand === strand ? ' down' : '';
      return '<td class="sbtn' + (found ? ' found' : '') + down + '" data-struct="' + kind + '" data-strand="' + strand + '">' + (found ? 'Found' : 'None') + '</td>';
    }
    // PC marks False Priming "Found" whenever a stable mismatched site (Most Stable Site, dG < -1) exists
    var fs = fl ? fl.sense : !!(s && s.falseCount > 2), fa = fl ? fl.anti : !!(a && a.falseCount > 2);
    var h = '<table class="g sgrid"><tr><th></th><th>Hairpin</th><th>Dimer</th><th>False<br>Priming</th><th>Cross<br>Dimer</th></tr>';
    if (s) h += '<tr><td class="rowh">Sense</td>' + sc(s.dgHair < -1, false, 'hairpin', 'sense') + sc(s.dgDimer < -1, false, 'dimer', 'sense') + sc(fs, false, 'false', 'sense') + sc(dgCross < -1, false, 'cross', 'sense') + '</tr>';
    if (a) h += '<tr><td class="rowh">Anti-sense</td>' + sc(a.dgHair < -1, false, 'hairpin', 'anti') + sc(a.dgDimer < -1, false, 'dimer', 'anti') + sc(fa, false, 'false', 'anti') + sc(dgCross < -1, false, 'cross', 'anti') + '</tr>';
    return h + '</table>';
  }
  /* PC Results window "Most Stable Site" panel: the most stable mismatched (mis-priming) duplex
     of the current primers on the template - dG, PCR product size and the mismatch alignment. */
  function mostStablePanel(s, a, st) {
    if (!state.seq || (!s && !a) || !st) return '';
    var who = st.primer === 'sense' ? 'Sense 引物' : 'Anti-sense 引物';
    var fwd = st.orient === 'plus';
    var prodTxt = st.product ? String(st.product) : '0';
    var tp = st.threePrime ? ' (3\' Site)' : '';
    var foot = st.mm === 0
      ? st.pairs + ' 个碱基完全配对（脱靶的完全同源拷贝，不是目标位点）' + (st.threePrime ? ' · 3\' 端已配对（−1）' : '') + ' · 点击查看错配报告'
      : st.pairs + ' 个碱基配对 / ' + st.mm + ' 个错配' + (st.threePrime ? ' · 3\' 端已配对（−1）' : '') + ' · 竖线 | 为互补配对，冒号 : 为错配 · 点击查看错配引发报告';
    return '<div class="mss" data-msst="' + st.primer + '">' +
      '<div class="msst">Most Stable Site: <span>最稳定结合位点 · ' + who + ' · ' + (fwd ? '结合反义链，向右延伸' : '结合正义链，向左延伸') + '</span></div>' +
      '<div class="mssg">ΔG = <b>' + f1(st.dg) + '</b>' + tp + ' [kcal/mol]; Product = <b>' + prodTxt + '</b></div>' +
      '<div class="structview">' + esc(E.siteDiagram(st, st.seq.length)) + '</div>' +
      '<div class="mssfoot">' + foot + '</div></div>';
  }
  function structNote(s, a, dgCross, fl) {
    var f = [];
    if ((s && s.dgHair < -1) || (a && a.dgHair < -1)) f.push('Hairpin');
    if ((s && s.dgDimer < -1) || (a && a.dgDimer < -1)) f.push('Dimer');
    if ((fl && (fl.sense || fl.anti)) || (!fl && ((s && s.falseCount > 2) || (a && a.falseCount > 2)))) f.push('False Priming');
    if (a && dgCross < -1) f.push('Cross Dimer');
    return f.length ? f.join(', ') + ' Found' : 'No Hairpins Found';
  }
  function dgBadge(v) {
    if (!v || v > -1) return '<span class="badge ok">无</span>';
    return '<span class="badge ' + (v < -6 ? 'bad' : 'warn') + '">' + f1(v) + ' kcal/mol</span>';
  }
  function structRows(c) {
    return '<h4>Secondary Structures · 二级结构</h4><table class="table"><tr><th>结构</th><th>ΔG / 判定</th></tr>' +
      '<tr><td>Hairpin 发夹' + (c.hairpin && c.hairpin.stem ? '（' + c.hairpin.stem + ' bp 茎）' : '') + '</td><td>' + dgBadge(c.dgHair) + '</td></tr>' +
      '<tr><td>Self Dimer 自身二聚体</td><td>' + dgBadge(c.dgDimer) + '</td></tr>' +
      '<tr><td>False Priming 错配引发</td><td>' + (c.falseCount > 2 ? '<span class="badge warn">' + f1(c.falseCount) + ' 个潜在位点</span>' : '<span class="badge ok">无显著位点</span>') + '</td></tr>' +
      '<tr><td>3\' 端五聚体稳定性</td><td>' + f1(c.stability) + ' kcal/mol</td></tr>' +
      '<tr><td>GC Clamp</td><td>' + (c.clamp ? '<span class="badge ok">有</span>' : '<span class="badge warn">无</span>') + '</td></tr>' +
      '<tr><td>简并度 / 最大连续碱基</td><td>' + c.degeneracy + ' / ' + c.run + '</td></tr></table>';
  }
  function primerTable(x) {
    return '<h4>Primer Properties</h4><table class="table"><tr><th>项目</th><th>Sense</th><th>Anti-sense</th></tr>' +
      '<tr><td>序列 5\'→3\'</td><td colspan="2" style="font-family:var(--mono);font-size:11px;word-break:break-all">' + x.sense.seq + '<br>' + x.anti.seq + '</td></tr>' +
      '<tr><td>位置 (bp)</td><td>' + (x.sense.start + 1) + '–' + x.sense.end + '</td><td>' + (x.anti.start + 1) + '–' + x.anti.end + '</td></tr>' +
      '<tr><td>Seq No（原版列）</td><td>' + (x.sense.start + 1) + '</td><td>' + x.anti.end + '</td></tr>' +
      '<tr><td>长度 (bp)</td><td>' + x.sense.len + '</td><td>' + x.anti.len + '</td></tr>' +
      '<tr><td>Tm (℃)</td><td>' + f1(x.sense.tm) + '</td><td>' + f1(x.anti.tm) + '</td></tr>' +
      '<tr><td>GC (%)</td><td>' + f1(x.sense.gc) + '</td><td>' + f1(x.anti.gc) + '</td></tr>' +
      '<tr><td>ΔG (kcal/mol)</td><td>' + f1(x.sense.dg) + '</td><td>' + f1(x.anti.dg) + '</td></tr>' +
      '<tr><td>Activity (µg/OD)</td><td>' + f1(x.sense.activity) + '</td><td>' + f1(x.anti.activity) + '</td></tr>' +
      '<tr><td>Rating</td><td>' + f1(x.sense.rating) + '</td><td>' + f1(x.anti.rating) + '</td></tr>' +
      '<tr><td>Degeneracy / MW</td><td>' + x.sense.degeneracy + ' / ' + f1(x.sense.mw) + '</td><td>' + x.anti.degeneracy + ' / ' + f1(x.anti.mw) + '</td></tr></table>';
  }
  function pairDetail(x) {
    var bar = '<h4>PCR 产物与退火温度</h4><table class="table">' +
      '<tr><td>产物长度 Product Length</td><td>' + x.product + ' bp</td></tr>' +
      '<tr><td>产物 GC%</td><td>' + f1(x.gcProduct) + '</td></tr>' +
      '<tr><td>Tm (Product, Wetmur)</td><td>' + f1(x.tmProduct) + ' ℃</td></tr>' +
      '<tr><td>Ta Opt (Rychlik)</td><td>' + f1(x.taOpt) + ' ℃</td></tr>' +
      '<tr><td>Tm 差 / 交叉二聚体</td><td>' + f1(x.tmDiff) + ' ℃ / ' + f1(x.dgCross) + '</td></tr>' +
      '<tr><td>引物结合位置</td><td>' + (x.from + 1) + ' – ' + x.to + '</td></tr></table>';
    var map = '<h4>序列图示</h4><div style="font-family:var(--mono);font-size:11px;background:#fff;border:2px solid;border-color:#808080 #fff #fff #808080;padding:6px;overflow-x:auto;white-space:pre">' +
      '5\' …<span class="bG">' + x.sense.seq.slice(0, 6) + '</span>▶ [<span style="color:var(--blue)">' + x.product + ' bp 产物</span> ◀<span class="bC">' + x.anti.seq.slice(-6) + '</span>]… 3\'</div>';
    return primerTable(x) + bar + map + structRows(x.sense) +
      '<div class="row" style="margin-top:10px">' +
      '<button class="btn sm ghost grow" data-copy="pair">复制引物对</button>' +
      '<button class="btn sm ghost grow" data-copy="prod">复制产物</button></div>' +
      '<div class="hint" style="margin-top:8px">产物序列（前 160 bp）：<span style="font-family:var(--mono);word-break:break-all">' + esc(x.productSeq.slice(0, 160)) + (x.productSeq.length > 160 ? '…' : '') + '</span></div>';
  }
  function singleDetail(c, tag) {
    return '<h4>Primer Properties</h4><table class="table">' +
      '<tr><td>序列 5\'→3\'</td><td style="font-family:var(--mono);font-size:11px;word-break:break-all">' + c.seq + '</td></tr>' +
      '<tr><td>位置 / 长度</td><td>' + (c.start + 1) + '–' + c.end + ' / ' + c.len + ' bp</td></tr>' +
      '<tr><td>Tm / GC%</td><td>' + f1(c.tm) + ' ℃ / ' + f1(c.gc) + '%</td></tr>' +
      '<tr><td>ΔG (kcal/mol)</td><td>' + f1(c.dg) + '</td></tr>' +
      '<tr><td>Activity (µg/OD)</td><td>' + f1(c.activity) + '</td></tr>' +
      '<tr><td>Rating / Degeneracy / MW</td><td>' + f1(c.rating) + ' / ' + c.degeneracy + ' / ' + f1(c.mw) + '</td></tr></table>' +
      structRows(c) +
      '<button class="btn sm ghost block" style="margin-top:10px" data-copy="single' + tag + '">复制此引物</button>';
  }

  /* ---------------- NCBI Primer-BLAST verification ---------------- */
  /* NCBI's own "Save search parameters" bookmark URL (index.cgi?LINK_LOC=bookmark&...) pre-fills
     the Primer-BLAST form server-side. Confirmed against the live page: INPUT_SEQUENCE (FASTA),
     PRIMER_LEFT_INPUT / PRIMER_RIGHT_INPUT, PRIMER_PRODUCT_MIN / MAX and ORGANISM all land in the
     form fields, so one click opens the verification page ready to press "Get Primers". */
  var NCBI_DEF = { min: 80, max: 200, organism: 'Palaemon carinicauda (taxid:392227)' };
  function ncbiSettings() {
    try {
      var s = JSON.parse(localStorage.getItem('pp5_ncbi') || '{}');
      return {
        min: (parseInt(s.min, 10) > 0) ? parseInt(s.min, 10) : NCBI_DEF.min,
        max: (parseInt(s.max, 10) > 0) ? parseInt(s.max, 10) : NCBI_DEF.max,
        organism: s.organism || NCBI_DEF.organism
      };
    } catch (e) { return { min: NCBI_DEF.min, max: NCBI_DEF.max, organism: NCBI_DEF.organism }; }
  }
  function saveNcbiSettings(o) { try { localStorage.setItem('pp5_ncbi', JSON.stringify(o)); } catch (e) { } }
  function ncbiUrl(s, a, cfg) {
    var tpl = state.seq || '', name = (state.name || 'PCR_Template').replace(/[^A-Za-z0-9_.-]+/g, '_');
    var fasta = '>' + name + '  ' + tpl.length + ' bp\n' + wrap60(tpl);
    return 'https://www.ncbi.nlm.nih.gov/tools/primer-blast/index.cgi?' + [
      'LINK_LOC=bookmark',
      'INPUT_SEQUENCE=' + encodeURIComponent(fasta),
      'PRIMER_LEFT_INPUT=' + encodeURIComponent(s ? s.seq : ''),
      'PRIMER_RIGHT_INPUT=' + encodeURIComponent(a ? a.seq : ''),
      'PRIMER_PRODUCT_MIN=' + cfg.min,
      'PRIMER_PRODUCT_MAX=' + cfg.max,
      'ORGANISM=' + encodeURIComponent(cfg.organism)
    ].join('&');
  }
  function ncbiCheck() {
    if (!state.seq) { toast('请先在 GeneTank 载入 PCR 模板序列'); switchPage('seq'); return; }
    var s = state.cur.sense, a = state.cur.anti;
    if (!s && !a) { toast('请先在结果列表 / Direct Select 选择引物'); switchPage('result'); return; }
    var cfg = ncbiSettings(), url = ncbiUrl(s, a, cfg);
    var win = null;
    try { win = window.open(url, '_blank', 'noopener'); } catch (e) { }
    if (win) {
      toast('已打开 NCBI Primer-BLAST：模板 ' + state.seq.length + ' bp · 引物 ' +
        (s ? '正向 ' + s.len + ' nt' : '—') + ' / ' + (a ? '反向 ' + a.len + ' nt' : '—') +
        ' · ' + cfg.min + '–' + cfg.max + ' bp · ' + cfg.organism);
      return;
    }
    // popup blocked / WebView without window.open: give an explicit link + copyable URL
    openDlg('NCBI Primer-BLAST 验证',
      '<div class="notice">浏览器阻止了自动跳转。点击下方链接打开已预填的 Primer-BLAST 页面；' +
      '模板、引物、产物 ' + cfg.min + '–' + cfg.max + ' bp 与物种 ' + esc(cfg.organism) + ' 均已写入链接。</div>' +
      '<div style="margin:6px 2px"><a class="lnk" href="' + esc(url) + '" target="_blank" rel="noopener">打开 NCBI Primer-BLAST（已预填）▸</a></div>' +
      '<div class="hint">若链接过长被拦截，可复制后在浏览器地址栏打开。</div>',
      [{ label: '复制链接', fn: function () { copy(url, 'Primer-BLAST 链接'); return false; } }, { label: '关闭' }]);
  }

  function renderMain() {
    var panel = $('#resPanel'); if (!panel) return;
    var seq = state.seq, cur = state.cur, s = cur.sense, a = cur.anti, pair = cur.pair;
    if (!s && !a) {
      if (!state.results) { panel.innerHTML = ''; return; }
      panel.innerHTML = '<div class="hint" style="padding:12px 8px">在下方结果列表点击一行，或直接点击序列窗中的碱基选择该位置最近的引物；也可以在 Direct Select 输入引物序列后按 Go。</div>';
      return;
    }
    var dgCross = pair ? pair.dgCross : 0, rows = [];
    // Most Stable Site (mismatched product) + per-primer False Priming flags, scanned once per render
    var ms = null, fl = { sense: !!(s && s.falseCount > 2), anti: !!(a && a.falseCount > 2) };
    if (seq) {
      try {
        var pp = readParams();
        ms = E.mostStableSite(seq, pp, s, a);
        if (ms && ms.dg < -1) {
          fl[ms.primer] = true;
          var oTag = ms.primer === 'sense' ? 'anti' : 'sense', oC = oTag === 'sense' ? s : a;
          if (oC && !fl[oTag] && E.bestMismatch) { var bo = E.bestMismatch(seq, pp, oC, oTag === 'sense' ? 'plus' : 'minus'); if (bo && bo.dg < -1) fl[oTag] = true; }
        }
      } catch (e) { ms = null; }
    }
    if (s) rows.push(['Sense', [cell(Math.round(s.rating), 'hot'), cell(s.start + 1), cell(s.len), cell(f1(s.tm)), cell(f1(s.gc)), cell(f1(s.dg)), cell(f1(s.activity)), cell(s.degeneracy), cell('–', 'na')]]);
    if (a) rows.push(['Anti-sense', [cell(Math.round(a.rating), 'hot'), cell(a.end), cell(a.len), cell(f1(a.tm)), cell(f1(a.gc)), cell(f1(a.dg)), cell(f1(a.activity)), cell(a.degeneracy), cell('–', 'na')]]);
    if (pair) rows.push(['Product', [cell(Math.round(pair.rating), 'hot'), cell('–', 'na'), cell(pair.product), cell(f1(pair.tmProduct)), cell(f1(pair.gcProduct)), cell('–', 'na'), cell('–', 'na'), cell('–', 'na'), cell(f1(pair.taOpt))]]);
    var pickP = state.pick === 'sense' ? s : a;
    var dsVal = pickP ? pickP.seq : '';
    var html = '<div class="dsrow"><label for="dsInput">Direct Select:</label><input id="dsInput" spellcheck="false" autocomplete="off" value="' + esc(dsVal) + '" placeholder="输入引物 5\'→3\' 后按 Go"><button class="btn tiny" id="dsGo">Go</button><button class="btn tiny" id="btnNcbi" title="NCBI Primer-BLAST 验证：自动填入模板、引物、产物 80–200 bp 与物种">NCBI 验证</button></div>';
    html += buildSeqPane(seq, s, a);
    html += '<div class="gridwrap">' + propGrid(rows) + '</div>';
    html += '<div class="structbox"><div class="gridwrap">' + structGrid(s, a, dgCross, state.structSel, fl) + '</div><div class="structside"><div class="structnote">' + structNote(s, a, dgCross, fl) + '</div><button class="btn tiny" data-all="1">' + (state.resAllOpen ? 'Less' : 'All') + '</button></div></div>';
    // clicking a matrix cell shows that cell's own structure in the panel below (like the PC Results window);
    // with no cell selected the panel keeps showing the global Most Stable Site
    var sd = state.structSel && PP5.structCellDetail ? PP5.structCellDetail(state.structSel.kind, state.structSel.strand, s, a) : '';
    html += sd || mostStablePanel(s, a, ms);
    var detail = pair ? pairDetail(pair) : singleDetail(pickP || s, state.pick);
    html += '<div class="allsec' + (state.resAllOpen ? ' on' : '') + '" id="resAll">' + detail + '</div>';
    panel.innerHTML = html;
  }

  function renderResults() {
    var r = state.results, tab = state.resTab, box = $('#resList'), win = $('#resWin');
    var hasCur = !!(state.cur.sense || state.cur.anti);
    if (!r && !hasCur) {
      $('#resEmpty').style.display = ''; $('#resTools').style.display = 'none'; win.style.display = 'none';
      box.innerHTML = ''; $('#resSummary').textContent = ''; renderMain(); updateNav(); return;
    }
    win.style.display = '';
    var items = r ? (tab === 'pair' ? r.pairs : tab === 'sense' ? r.sense : r.anti) : [];
    if (r) {
      var p = r.params;
      $('#resSummary').innerHTML = '共 <b>' + items.length + '</b> 条 · ' + (p.nn === 'breslauer' ? 'Breslauer 原版' : 'SantaLucia 现代') +
        (p.tave !== undefined ? ' · Tave ' + f1(p.tave) + '℃' : '') +
        ' · 严格度 ' + r.str + '/5 · ' + p.minLen + '–' + p.maxLen + ' bp · Tm ' + p.minTm + '–' + p.maxTm +
        ' ℃ · GC ' + p.minGC + '–' + p.maxGC + '% · 产物 ' + p.minProduct + '–' + p.maxProduct + ' bp · 用时 ' + (state.elapsed / 1000).toFixed(1) + ' s';
      $('#resTools').style.display = items.length ? 'flex' : 'none';
    } else {
      $('#resSummary').innerHTML = 'Direct Select / 编辑结果（未执行搜索）';
      $('#resTools').style.display = 'flex';
    }
    $('#resEmpty').style.display = items.length ? 'none' : (r ? '' : 'none');
    if (!items.length) { box.innerHTML = ''; renderMain(); updateNav(); return; }
    if (state.sel >= items.length) state.sel = 0;
    var idx = state.sel;
    if (tab === 'pair') {
      box.innerHTML = items.map(function (x, i) {
        return '<div class="resrow' + (i === idx ? ' sel' : '') + '" data-i="' + i + '"><b>#' + (i + 1) + '</b>' +
          '<span class="lr">' + Math.round(x.rating) + '</span>' +
          '<span class="lseq">' + esc(x.sense.seq) + ' / ' + esc(x.anti.seq) + '</span>' +
          '<span class="lmeta">' + x.product + ' bp</span></div>';
      }).join('');
    } else {
      box.innerHTML = items.map(function (x, i) {
        return '<div class="resrow' + (i === idx ? ' sel' : '') + '" data-i="' + i + '"><b>#' + (i + 1) + '</b>' +
          '<span class="lr">' + Math.round(x.rating) + '</span>' +
          '<span class="lseq">' + esc(x.seq) + '</span>' +
          '<span class="lmeta">' + (x.start + 1) + '–' + x.end + ' · ' + x.len + ' nt · ' + f1(x.tm) + '℃</span></div>';
      }).join('');
    }
    renderMain();
    updateNav();
  }
  function setResTab(v, keepSel) {
    state.resTab = v;
    $$('#resTabs button').forEach(function (x) { x.classList.toggle('on', x.dataset.v === v); });
    var r = state.results;
    if (r) {
      var items = v === 'pair' ? r.pairs : v === 'sense' ? r.sense : r.anti;
      if (items.length) { state.sel = keepSel ? Math.min(state.sel, items.length - 1) : 0; selectFromList(state.sel, true); }
    }
    renderResults();
  }
  function copyResult(attr) {
    var cur = state.cur, s = cur.sense, a = cur.anti, pair = cur.pair;
    if (attr === 'pair' && pair) copy('Sense: 5\'-' + pair.sense.seq + '-3\'\nAnti-sense: 5\'-' + pair.anti.seq + '-3\'\nProduct: ' + pair.product + ' bp', '引物对');
    else if (attr === 'prod' && pair) copy(pair.productSeq, '产物序列');
    else if (attr.indexOf('singlesense') === 0 && s) copy(s.seq, 'Sense 引物');
    else if (attr.indexOf('singleanti') === 0 && a) copy(a.seq, 'Anti-sense 引物');
  }
  function exportResults(kind) {
    var r = state.results;
    if (!r) { toast('尚无搜索结果'); return; }
    var p = r.params, out = '';
    if (kind === 'csv') {
      out = 'Rank,Rating,Sense(5-3),Anti-sense(5-3),Sense Tm,Anti Tm,Sense GC%,Anti GC%,Sense Len,Anti Len,Product bp,Ta Opt,Tm Product,dG Cross,False S,False A\n';
      r.pairs.forEach(function (x, i) {
        out += [i + 1, f1(x.rating), x.sense.seq, x.anti.seq, f1(x.sense.tm), f1(x.anti.tm), f1(x.sense.gc), f1(x.anti.gc),
          x.sense.len, x.anti.len, x.product, f1(x.taOpt), f1(x.tmProduct), f1(x.dgCross), f1(x.sense.falseCount), f1(x.anti.falseCount)].join(',') + '\n';
      });
      download('PP5_primer_pairs.csv', out, 'text/csv;charset=utf-8');
    } else {
      out = 'Primer Premier 5 · Mobile — Search Results\n' +
        '序列: ' + state.name + ' (' + state.seq.length + ' bp)\n' +
        'Search For: ' + p.target + ' / Type: ' + p.type + ' / Mode: ' + p.mode +
        '\n参数: 长度 ' + p.minLen + '-' + p.maxLen + ' / Tm ' + p.minTm + '-' + p.maxTm + ' / GC ' + p.minGC + '-' + p.maxGC +
        ' / 产物 ' + p.minProduct + '-' + p.maxProduct + ' / 严格度 ' + r.str + '\n' +
        '单价离子 ' + p.na + ' mM, Mg2+ ' + p.mg + ' mM, 核酸 ' + p.conc + ' pM, Na+ equiv ' + f1(E.saltK(p) * 1000) + ' mM\n' +
        '热力学参数集: ' + (p.nn === 'breslauer' ? 'Breslauer 1986 (PP5 原版)' : 'SantaLucia 1998 (现代)') + '\n\n';
      r.pairs.slice(0, 30).forEach(function (x, i) {
        out += '[' + (i + 1) + '] Rating ' + f1(x.rating) + '  Product ' + x.product + ' bp  Ta Opt ' + f1(x.taOpt) + ' C\n' +
          '  Sense 5\'-' + x.sense.seq + '-3\'  Tm ' + f1(x.sense.tm) + '  GC ' + f1(x.sense.gc) + '%  pos ' + (x.sense.start + 1) + '  dG ' + f1(x.sense.dg) + '\n' +
          '  Anti  5\'-' + x.anti.seq + '-3\'  Tm ' + f1(x.anti.tm) + '  GC ' + f1(x.anti.gc) + '%  pos ' + (x.anti.start + 1) + '  dG ' + f1(x.anti.dg) + '\n' +
          '  Hairpin ' + f1(x.sense.dgHair) + '/' + f1(x.anti.dgHair) + '  SelfDimer ' + f1(x.sense.dgDimer) + '/' + f1(x.anti.dgDimer) +
          '  CrossDimer ' + f1(x.dgCross) + '  Tm(Product) ' + f1(x.tmProduct) + '\n\n';
      });
      out += '结果仅供科研参考，实验前请自行复核。\n';
      download('PP5_search_report.txt', out);
    }
  }

  /* ---------------- menu bar ---------------- */
  var MENUS = {
    file: { title: '文件 File', items: [
      { l: '新建序列  New Sequence', a: 'new' },
      { l: '载入示例序列  Open Demo (DemoTNF)', a: 'demo' },
      { l: '粘贴序列  Paste Sequence', a: 'paste' },
      { l: '保存序列  Save (.seq)', a: 'save' },
      null,
      { l: '偏好设置…  Preferences', a: 'prefs' },
      { l: '简并碱基  Degenerate Bases', a: 'goto-codes' },
      { l: '打印当前页  Print', a: 'print' }
    ] },
    edit: { title: '编辑 Edit', items: [
      { l: '剪切  Cut', a: 'cut' },
      { l: '复制  Copy', a: 'copy' },
      { l: '粘贴  Paste', a: 'editpaste' },
      { l: '清空  Clear', a: 'clear' },
      null,
      { l: '查找…  Find', a: 'focus-find' },
      { l: '查找下一个  Find Next', a: 'find-next' },
      { l: '转到位置…  Go To Position', a: 'goto-pos' }
    ] },
    view: { title: '查看 View', items: [
      { l: '正义链  Sense Strand', a: 'strand-sense' },
      { l: '反义链  Anti-sense Strand', a: 'strand-anti' },
      { l: '双链  ds DNA', a: 'strand-both' },
      null,
      { l: '分组 10 bp  Grouping 10', a: 'group-10' },
      { l: '分组 3 bp  Grouping 3', a: 'group-3' },
      null,
      { l: '显示标题  Show Header', a: 'show-header' }
    ] },
    func: { title: '功能 Function', items: [
      { l: 'GeneTank  序列窗口', a: 'goto-seq' },
      { l: 'Primer Design  Search Criteria', a: 'goto-search' },
      { l: 'Search Results  搜索结果', a: 'goto-result' },
      { l: '引物左移 1 bp  −1 bp (←)', a: 'primer-prev' },
      { l: '引物右移 1 bp  +1 bp (→)', a: 'primer-next' },
      { l: '上一条结果  Previous Result', a: 'result-prev' },
      { l: '下一条结果  Next Result', a: 'result-next' },
      { l: 'Edit Primer  编辑引物', a: 'open-edit' },
      { l: 'Multiplex / Nested Primers', a: 'goto-multi' },
      null,
      { l: 'Primer Database  引物数据库', a: 'goto-db' },
      { l: 'Synthesis Order Form  订购单', a: 'goto-order' },
      null,
      { l: 'Restriction Enzymes  酶切分析', a: 'goto-enzyme' },
      { l: 'Motifs  基序分析', a: 'goto-motif' },
      null,
      { l: 'NCBI Primer-BLAST 验证（自动填表）', a: 'ncbi-check' },
      { l: 'Primer-BLAST 验证设置…', a: 'ncbi-prefs' }
    ] },
    report: { title: '报告 Report', items: [
      { l: 'Hairpin  发夹报告', a: 'rp-hairpin' },
      { l: 'Dimer  二聚体报告', a: 'rp-dimer' },
      { l: 'False Priming  错配引发报告', a: 'rp-false' },
      { l: 'Cross Dimer  交叉二聚体', a: 'rp-cross' },
      { l: 'Internal Stability  引物内部稳定性', a: 'rp-instab' },
      { l: 'Optical Activity  光吸收活性', a: 'rp-optical' },
      { l: 'Hybridization Time  杂交时间', a: 'rp-hybrid' },
      null,
      { l: 'Melting Temp (Tm) 曲线', a: 'rp-tm' },
      { l: 'GC % 曲线', a: 'rp-gc' },
      { l: 'Internal Stability 序列曲线', a: 'rp-seqstab' }
    ] },
    window: { title: '窗口 Window', items: [
      { l: 'GeneTank', a: 'goto-seq' },
      { l: 'Search Criteria', a: 'goto-search' },
      { l: 'Search Results', a: 'goto-result' },
      { l: 'Edit Primer', a: 'open-edit' },
      { l: 'Multiplex / Nested Primers', a: 'goto-multi' },
      { l: 'Restriction Enzyme Analysis', a: 'goto-enzyme' },
      { l: 'Motif Analysis', a: 'goto-motif' },
      { l: 'Primer Database', a: 'goto-db' },
      { l: 'Synthesis Order Form', a: 'goto-order' },
      { l: '关于 / 帮助', a: 'goto-about' },
      null,
      { l: '重新打开全部窗口  Restore All Windows', a: 'win-restore-all' }
    ] },
    help: { title: '帮助 Help', items: [
      { l: '检查更新  Check for Updates', a: 'check-update' },
      { l: '关于本应用', a: 'goto-about' },
      { l: '附录 A · 公式与算法', a: 'goto-formula' },
      { l: '附录 B · 简并碱基表', a: 'goto-codes' },
      { l: '附录 C · 氨基酸符号', a: 'goto-aa' },
      { l: '免责声明', a: 'goto-about' }
    ] }
  };
  function closeMenu() {
    $('#menudrop').classList.remove('on'); $('#menuMask').classList.remove('on');
    $$('#menubar button').forEach(function (b) { b.classList.remove('on'); });
  }
  function openMenu(name, btn) {
    var m = MENUS[name]; if (!m) return;
    var drop = $('#menudrop'), h = '<div class="mh">' + m.title + '</div>';
    m.items.forEach(function (it) {
      if (!it) { h += '<div class="ms"></div>'; return; }
      h += '<div class="mi" data-act="' + it.a + '">' + esc(it.l) + '</div>';
    });
    drop.innerHTML = h;
    var r = $('#menubar').getBoundingClientRect(), ar = $('.app').getBoundingClientRect();
    var br = (btn && btn.getBoundingClientRect) ? btn.getBoundingClientRect() : null;
    var mw = Math.min(window.innerWidth >= 700 ? 300 : 270, window.innerWidth - 12);
    drop.style.top = r.bottom + 'px';
    var wantLeft = br ? br.left - 4 : ar.left + 2;
    drop.style.left = Math.max(4, Math.min(wantLeft, window.innerWidth - mw - 6)) + 'px';
    drop.style.width = mw + 'px';
    drop.classList.add('on'); $('#menuMask').classList.add('on');
    $$('#menubar button').forEach(function (b) { b.classList.toggle('on', b === btn); });
  }
  function openPanel(name) {
    switchPage('tool');
    $$('#page-tool .panel').forEach(function (p) { p.classList.toggle('on', p.id === 'panel-' + name); });
    var el = $('#panel-' + name);
    if (el && el.scrollIntoView) setTimeout(function () { el.scrollIntoView({ block: 'start' }); }, 30);
  }
  function editFieldOp(op) {
    var el = document.activeElement, target = (el && /^(INPUT|TEXTAREA)$/.test(el.tagName)) ? el : $('#editSeq');
    if (!target) return;
    var st = target.selectionStart || 0, en = target.selectionEnd || 0, v = target.value;
    var sel = v.slice(st, en);
    if (op === 'copy') { if (sel) copy(sel, '选区'); else toast('请先选中文本'); return; }
    if (op === 'cut') { if (!sel) { toast('请先选中文本'); return; } copy(sel, '选区'); target.value = v.slice(0, st) + v.slice(en); target.dispatchEvent(new Event('input')); return; }
    if (op === 'paste') {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) {
          target.value = v.slice(0, st) + t + v.slice(en); target.dispatchEvent(new Event('input')); toast('已粘贴');
        }).catch(function () { toast('请长按输入框手动粘贴'); });
      } else toast('请长按输入框手动粘贴');
      return;
    }
    if (op === 'clear') { target.value = ''; target.dispatchEvent(new Event('input')); toast('已清空'); }
  }
  function menuAct(act) {
    var a = act;
    if (a === 'new') { switchPage('seq'); setSeq('', ''); toast('新建空序列'); return; }
    if (a === 'demo') { switchPage('seq'); loadDemo(); return; }
    if (a === 'paste') { $('#btnPaste').click(); return; }
    if (a === 'save') {
      if (!state.seq) { toast('没有可保存的序列'); return; }
      download((state.name || 'sequence').replace(/[^\w.-]+/g, '_') + '.seq', '>' + state.name + '\n' + wrap60(state.seq) + '\n');
      return;
    }
    if (a === 'prefs') { PP5.Tools.openPrefs(); return; }
    if (a === 'print') { window.print(); return; }
    if (a === 'cut' || a === 'copy' || a === 'editpaste' || a === 'clear') { editFieldOp(a === 'editpaste' ? 'paste' : a); return; }
    if (a === 'focus-find') { switchPage('seq'); $('#findInput').focus(); return; }
    if (a === 'find-next') { switchPage('seq'); findPattern(true); return; }
    if (a === 'goto-pos') { switchPage('seq'); $('#gotoInput').focus(); return; }
    if (a.indexOf('strand-') === 0) { switchPage('seq'); state.strand = a.slice(7); setSeg('#segStrand', state.strand); renderSeqView(); return; }
    if (a === 'group-10' || a === 'group-3') { switchPage('seq'); state.group = a === 'group-10' ? 10 : 3; setSeg('#segGroup', String(state.group)); renderSeqView(); return; }
    if (a === 'show-header') { state.showHeader = !state.showHeader; $('#seqHeader').classList.toggle('on', state.showHeader); return; }
    if (a === 'goto-seq') { switchPage('seq'); return; }
    if (a === 'goto-search') { switchPage('search'); return; }
    if (a === 'goto-result') { switchPage('result'); renderResults(); return; }
    if (a === 'primer-prev' || a === 'primer-next') {
      switchPage('result'); renderResults(); shiftPrimer(a === 'primer-prev' ? -1 : 1); return;
    }
    if (a === 'result-prev' || a === 'result-next') {
      switchPage('result'); renderResults(); stepPrimer(a === 'result-prev' ? -1 : 1); return;
    }
    if (a === 'open-edit') { PP5.Edit.open(state.pick); return; }
    if (a === 'goto-multi') { PP5.Multi.open(); return; }
    if (a === 'goto-db') { openPanel('db'); PP5.DB.render(); return; }
    if (a === 'goto-order') { openPanel('order'); PP5.Order.renderList(); return; }
    if (a === 'goto-enzyme') { openPanel('enzyme'); return; }
    if (a === 'goto-motif') { openPanel('motif'); return; }
    if (a === 'win-restore-all') { restoreAllWins(); return; }
    if (a === 'ncbi-check') { ncbiCheck(); return; }
    if (a === 'ncbi-prefs') { PP5.Tools.openNcbiPrefs(); return; }
    if (a === 'goto-about') { switchPage('about'); return; }
    if (a === 'check-update') { switchPage('about'); PP5.Tools.checkUpdate(); return; }
    if (a === 'goto-formula') { switchPage('about'); var el = $('#sec-formula'); if (el) el.scrollIntoView(); return; }
    if (a === 'goto-codes') { openPanel('codes'); return; }
    if (a === 'goto-aa') { openPanel('codes'); var t = $('#aaTable'); if (t) t.scrollIntoView(); return; }
    if (a.indexOf('rp-') === 0) { PP5.Tools.reportAction(a.slice(3)); return; }
  }

  /* ---------------- desktop-style window controls ----------------
     Minimize collapses to the title bar, Maximize pins the window over the
     content area, Close hides it and adds a taskbar chip for reopening. */
  function winTitle(w) {
    return w.dataset.wtitle || ($('.winbar b', w) || {}).textContent || '窗口';
  }
  function syncWinDock() {
    var dock = $('#winDock'); if (!dock) return;
    dock.innerHTML = '';
    $$('.win.closed').forEach(function (w) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = '＋ ' + winTitle(w);
      b.title = '重新打开 ' + winTitle(w);
      b.addEventListener('click', function () { openWin(w); });
      dock.appendChild(b);
    });
  }
  function unmaxWin(w) {
    if (!w.classList.contains('max')) return;
    w.classList.remove('max'); w.style.top = ''; w.style.bottom = '';
    var mb = $('[data-wb="max"]', w);
    if (mb) { mb.textContent = '□'; mb.title = '最大化 / 还原'; }
    if (!$('.win.max')) document.body.classList.remove('win-max');
  }
  function maxWin(w) {
    if (w.classList.contains('max')) { unmaxWin(w); return; }
    $$('.win.max').forEach(unmaxWin);
    w.classList.remove('min', 'closed');
    var mn = $('[data-wb="min"]', w);
    if (mn) { mn.textContent = '−'; mn.title = '最小化'; }
    var tb = $('.topbar').getBoundingClientRect(), bar = $('#tabbar').getBoundingClientRect();
    w.style.top = tb.bottom + 'px';
    w.style.bottom = Math.max(0, window.innerHeight - bar.top) + 'px';
    w.classList.add('max');
    var mb = $('[data-wb="max"]', w);
    if (mb) { mb.textContent = '❐'; mb.title = '还原'; }
    document.body.classList.add('win-max');
    syncWinDock(); w.scrollTop = 0;
  }
  function openWin(w) {
    unmaxWin(w);
    w.classList.remove('closed', 'min');
    var mn = $('[data-wb="min"]', w);
    if (mn) { mn.textContent = '−'; mn.title = '最小化'; }
    var pg = w.closest('.page');
    if (pg) switchPage(pg.id.slice(5), { reopen: false });
    syncWinDock();
    toast('已重新打开 ' + winTitle(w));
  }
  function restoreAllWins() {
    $$('.win.max').forEach(unmaxWin);
    $$('.win').forEach(function (w) {
      w.classList.remove('closed', 'min');
      var mn = $('[data-wb="min"]', w), mb = $('[data-wb="max"]', w);
      if (mn) { mn.textContent = '−'; mn.title = '最小化'; }
      if (mb) { mb.textContent = '□'; mb.title = '最大化 / 还原'; }
    });
    syncWinDock(); toast('已还原全部窗口');
  }
  function winAction(act, w) {
    if (!w) return;
    if (act === 'min') {
      unmaxWin(w);
      var on = !w.classList.contains('min');
      w.classList.toggle('min', on);
      var mn = $('[data-wb="min"]', w);
      if (mn) { mn.textContent = on ? '▢' : '−'; mn.title = on ? '还原' : '最小化'; }
      if (on) toast('已最小化 ' + winTitle(w) + ' · 点标题栏或 ▢ 还原');
    } else if (act === 'max') {
      maxWin(w);
    } else if (act === 'close') {
      unmaxWin(w); w.classList.remove('min'); w.classList.add('closed');
      var mn2 = $('[data-wb="min"]', w);
      if (mn2) { mn2.textContent = '−'; mn2.title = '最小化'; }
      syncWinDock();
      toast('已关闭 ' + winTitle(w) + ' · 点底部任务栏或「窗口」菜单重新打开');
      if (w.id === 'winEdit' || w.id === 'winMulti') switchPage('result');
    }
  }

  /* ---------------- events ---------------- */
  function loadDemo() {
    setSeq(D.demo.seq, 'HUMTNFAA'); toast('已载入示例序列 DemoTNF.aln · ' + D.demo.seq.length + ' bp');
    renderSeqView(); syncDerived();
  }
  function bind() {
    /* window controls (minimize / maximize-restore / close) */
    document.addEventListener('click', function (ev) {
      var i = ev.target.closest('[data-wb]');
      if (i) { var w = i.closest('.win'); if (w) winAction(i.dataset.wb, w); return; }
      var bar = ev.target.closest('.winbar');
      if (bar && bar.parentElement && bar.parentElement.classList.contains('min')) {
        winAction('min', bar.parentElement);
      }
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') $$('.win.max').forEach(unmaxWin);
      var t = ev.target && ev.target.tagName;
      if (/INPUT|TEXTAREA|SELECT/.test(t) || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      var pg = $('.page.on');
      if (pg && pg.id === 'page-result' && !$('#dlgOverlay').classList.contains('on')) {
        if (ev.key === 'ArrowLeft') { ev.preventDefault(); shiftPrimer(-1); }
        else if (ev.key === 'ArrowRight') { ev.preventDefault(); shiftPrimer(1); }
        else if (ev.key === 'PageUp') { ev.preventDefault(); shiftPrimer(-1, 10); }
        else if (ev.key === 'PageDown') { ev.preventDefault(); shiftPrimer(1, 10); }
      }
    });
    /* responsive: when the viewport crosses a layout breakpoint (rotate,
       resize, split view) re-render the sequence panes for the new width */
    var rsT = 0;
    window.addEventListener('resize', function () {
      clearTimeout(rsT);
      rsT = setTimeout(function () {
        var ae = document.activeElement;
        if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
        var wp = seqWrapCols(), sp = seqCols();
        if (wp !== _seqWrap) renderSeqView();
        if (sp !== _seqSpan && (state.cur.sense || state.cur.anti)) renderResults();
      }, 180);
    });
    /* menus */
    $('#menubar').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-menu]'); if (!b) return;
      var drop = $('#menudrop');
      if (drop.classList.contains('on') && b.classList.contains('on')) { closeMenu(); return; }
      openMenu(b.dataset.menu, b);
    });
    $('#menudrop').addEventListener('click', function (ev) {
      var it = ev.target.closest('.mi'); if (!it) return;
      closeMenu(); menuAct(it.dataset.act);
    });
    $('#menuMask').addEventListener('click', closeMenu);
    $('#menudrop').addEventListener('scroll', function () { /* keep open while scrolling */ });
    $('#dlgX').addEventListener('click', closeDlg);
    $('#dlgOverlay').addEventListener('click', function (ev) { if (ev.target === this) closeDlg(); });

    /* tabs */
    $('#tabbar').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-p]'); if (!b) return;
      switchPage(b.dataset.p);
      if (b.dataset.p === 'result') renderResults();
      if (b.dataset.p === 'tool') PP5.Tools.onShow();
    });
    $('#btnGoAbout').addEventListener('click', function () { switchPage('about'); });

    /* generic segments / switches / inputs */
    $$('.seg').forEach(function (seg) {
      seg.addEventListener('click', function (ev) {
        var b = ev.target.closest('button'); if (!b || !seg.contains(b)) return;
        if (seg.id === 'segStrand') { state.strand = b.dataset.v; setSeg('#segStrand', state.strand); renderSeqView(); return; }
        if (seg.id === 'segGroup') { state.group = parseInt(b.dataset.g, 10); setSeg('#segGroup', b.dataset.g); renderSeqView(); return; }
        if (seg.id === 'segMultiTab') return; // handled in primers.js
        if (seg.id === 'segEnzMode' || seg.id === 'segMotifMode' || seg.id === 'segGraph' || seg.id === 'segEditStrand') {
          setSeg('#' + seg.id, b.dataset.v);
          if (seg.id === 'segEditStrand') { PP5.Edit.onStrand(); return; }
          if (seg.id === 'segEnzMode') { PP5.Tools.analyzeEnzymes(); return; }
          if (seg.id === 'segMotifMode') { PP5.Tools.analyzeMotifs(); return; }
          if (seg.id === 'segGraph') { PP5.Tools.drawGraph(); return; }
          return;
        }
        setSeg('#' + seg.id, b.dataset.v);
        syncDerived();
      });
    });
    $$('.sw').forEach(function (b) {
      b.addEventListener('click', function () { b.classList.toggle('on'); syncDerived(); });
    });
    $$('#page-search input, #page-search select').forEach(function (x) { x.addEventListener('change', syncDerived); x.addEventListener('input', function () { if (x.id === 'selNN') syncDerived(); }); });

    /* GeneTank */
    $('#btnDemo').addEventListener('click', loadDemo);
    $('#btnClear').addEventListener('click', function () { setSeq('', ''); $('#findOut').textContent = ''; toast('已清空'); });
    $('#btnPaste').addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) {
          var head = (t.match(/^>\s*(.+)/) || [])[1]; setSeq(t, head ? head.trim() : 'Pasted', head ? '>' + head.trim() : '');
        }).catch(function () { toast('请长按输入框手动粘贴'); $('#seqInput').focus(); });
      } else { toast('请长按输入框手动粘贴'); $('#seqInput').focus(); }
    });
    $('#seqInput').addEventListener('input', function () {
      var raw = this.value, head = (raw.match(/^>\s*(.+)/) || [])[1];
      state.seq = E.cleanSeq(raw); state.name = head ? head.trim() : (state.seq ? 'My Sequence' : '—');
      state.header = head ? '>' + head.trim() : (state.seq ? '>' + state.name : '');
      state.results = null; state.cur = { sense: null, anti: null, pair: null }; state.structSel = null;
      renderSeqStats(); renderSeqView(); renderResults(); save();
      $('#seqTag').textContent = state.seq.length ? state.seq.length + ' bp' : '未载入';
    });
    $('#btnRevComp').addEventListener('click', function () {
      if (!state.seq) { toast('请先载入序列'); return; }
      setSeq(E.revcomp(state.seq), state.name + ' (RC)'); toast('已转为反向互补');
    });
    $('#btnFind').addEventListener('click', function () { findPattern(false); });
    $('#btnFindNext').addEventListener('click', function () { findPattern(true); });
    $('#findInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); findPattern(false); } });
    $('#btnGoto').addEventListener('click', gotoPosition);
    $('#gotoInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); gotoPosition(); } });
    $('#btnSpeak').addEventListener('click', function () {
      if (!state.seq) { toast('请先载入序列'); return; }
      if (!window.speechSynthesis) { toast('当前浏览器不支持语音朗读'); return; }
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); toast('已停止朗读'); return; }
      var u = new SpeechSynthesisUtterance(state.seq.slice(0, 300).split('').join(' '));
      u.lang = 'en-US'; u.rate = 1.15; speechSynthesis.speak(u);
      toast('朗读前 300 个碱基（复刻原版 Speaker / Voice readback）');
    });
    $('#btnTranslate').addEventListener('click', translateNow);
    $('#btnToDNA').addEventListener('click', toDnaNow);

    /* Search */
    $('#btnSearch').addEventListener('click', runSearch);
    $('#btnPresetDefault').addEventListener('click', applyStartupPreset);
    $('#btnPresetPP5').addEventListener('click', applyPP5Preset);
    $('#btnPrefs').addEventListener('click', function () { PP5.Tools.openPrefs(); });
    $('#btnAbort').addEventListener('click', function () { state.abort = true; toast('正在中止…'); });

    /* Results */
    $('#resTabs').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-v]'); if (!b) return;
      state.results ? setResTab(b.dataset.v) : (state.resTab = b.dataset.v, $$('#resTabs button').forEach(function (x) { x.classList.toggle('on', x === b); }));
    });
    $('#tbS').addEventListener('click', function () { setPick('sense'); });
    $('#tbA').addEventListener('click', function () { setPick('anti'); });
    $('#tbSearch').addEventListener('click', function () { switchPage('search'); });
    $('#tbResults').addEventListener('click', function () { renderResults(); toast('Results 已刷新'); });
    $('#tbEdit').addEventListener('click', function () { PP5.Edit.open(state.pick); });
    $('#tbMulti').addEventListener('click', function () { PP5.Multi.open(); });
    $('#resList').addEventListener('click', function (ev) {
      var row = ev.target.closest('.resrow[data-i]'); if (!row) return;
      selectFromList(parseInt(row.dataset.i, 10));
    });
    $('#btnPrevPrimer').addEventListener('click', function () { shiftPrimer(-1); });
    $('#btnNextPrimer').addEventListener('click', function () { shiftPrimer(1); });
    $('#navPosGo').addEventListener('click', jumpPos);
    $('#navPosJump').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') jumpPos(); });
    $('#navLen').addEventListener('change', setWalkLen);
    $('#navLen').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') setWalkLen(); });
    $('#navJumpGo').addEventListener('click', jumpPrimer);
    $('#navJump').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') jumpPrimer(); });
    $('#resPanel').addEventListener('click', function (ev) {
      var cp = ev.target.closest('[data-copy]');
      if (cp) { ev.stopPropagation(); copyResult(cp.dataset.copy); return; }
      var all = ev.target.closest('[data-all]');
      if (all) { state.resAllOpen = !state.resAllOpen; var sec = $('#resAll'); if (sec) { sec.classList.toggle('on', state.resAllOpen); all.textContent = state.resAllOpen ? 'Less' : 'All'; } return; }
      var bp = ev.target.closest('[data-bp]');
      if (bp) { shiftPrimer(parseInt(bp.dataset.bp, 10)); return; }
      var sh = ev.target.closest('[data-shift]');
      if (sh) { state.winOffset += parseInt(sh.dataset.shift, 10); renderMain(); return; }
      var st = ev.target.closest('[data-struct]');
      if (st) {
        if (st.classList.contains('na')) return;
        var curSel = state.structSel;
        if (curSel && curSel.kind === st.dataset.struct && curSel.strand === st.dataset.strand) state.structSel = null; // click again -> back to Most Stable Site
        else state.structSel = { kind: st.dataset.struct, strand: st.dataset.strand };
        renderMain();
        return;
      }
      var sr = ev.target.closest('[data-sreport]');
      if (sr) { var parts = sr.dataset.sreport.split(','); PP5.structReport(parts[0], parts[1]); return; }
      var mss = ev.target.closest('[data-msst]');
      if (mss) { PP5.structReport('false', mss.dataset.msst); return; }
      var go = ev.target.closest('#dsGo');
      if (go) { directSelect($('#dsInput').value); return; }
      if (ev.target.closest('#btnNcbi')) { ncbiCheck(); return; }
      var cellEl = ev.target.closest('.cell[data-pos]');
      if (cellEl) { pickNearest(parseInt(cellEl.dataset.pos, 10)); return; }
      var mm = ev.target.closest('#mmap');
      if (mm) {
        var bar = $('#mmbar'), rect = bar.getBoundingClientRect();
        var frac = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
        state.winFocus = Math.round(1 + frac * (state.seq.length - 1)); state.winOffset = 0; renderMain();
      }
    });
    $('#resPanel').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && ev.target && ev.target.id === 'dsInput') { ev.preventDefault(); directSelect(ev.target.value); }
    });
    $('#btnExport').addEventListener('click', function () { exportResults('csv'); });
    $('#btnExportTxt').addEventListener('click', function () { exportResults('txt'); });

    /* tools accordion */
    $$('.listitem[data-panel]').forEach(function (it) {
      it.addEventListener('click', function () {
        var p = $('#panel-' + it.dataset.panel);
        var open = p.classList.contains('on'); p.classList.toggle('on', !open);
      });
    });
    $('#enzCount').textContent = D.enzymes.length;
    $('#motifCount').textContent = D.motifs.length;
    $('#aboutEnz').textContent = D.enzymes.length;
    $('#aboutMotif').textContent = D.motifs.length;
    $$('[data-panel]').forEach(function (it) {});
    syncWinDock();
    syncDerived();
    renderResults();
    try {
      var saved = localStorage.getItem('pp5m_seq');
      if (saved) setSeq(saved, localStorage.getItem('pp5m_name') || 'My Sequence', localStorage.getItem('pp5m_header') || '');
    } catch (e) { /* ignore */ }
  }

  /* ---------------- export API ---------------- */
  window.PP5 = {
    E: E, D: D, state: state, $: $, $$: $$, esc: esc, f1: f1, toast: toast, copy: copy, download: download,
    switchPage: switchPage, setSeq: setSeq, readParams: readParams, applyParams: applyParams, syncDerived: syncDerived,
    applyStartupPreset: applyStartupPreset, STARTUP_PRESET: STARTUP_PRESET,
    setSeg: setSeg, segVal: segVal, swVal: swVal, num: num,
    renderSeqView: renderSeqView, renderSeqStats: renderSeqStats,
    renderResults: renderResults, renderMain: renderMain, selectFromList: selectFromList, setResTab: setResTab,
    stepPrimer: stepPrimer, jumpPrimer: jumpPrimer, navItems: navItems, updateNav: updateNav,
    shiftPrimer: shiftPrimer, walkPrimer: walkPrimer, jumpPos: jumpPos, setWalkLen: setWalkLen,
    selectPrimer: selectPrimer, recomputePair: recomputePair, setPick: setPick, mismatchPositions: mismatchPositions,
    buildSeqPane: buildSeqPane, propGrid: propGrid, structGrid: structGrid, structRows: structRows, cell: cell,
    seqCols: seqCols, seqWrapCols: seqWrapCols,
    openDlg: openDlg, closeDlg: closeDlg, openPanel: openPanel, menuAct: menuAct, openMenu: openMenu, closeMenu: closeMenu,
    winAction: winAction, restoreAllWins: restoreAllWins, syncWinDock: syncWinDock,
    ncbiCheck: ncbiCheck, ncbiSettings: ncbiSettings, saveNcbiSettings: saveNcbiSettings, ncbiUrl: ncbiUrl,
    f2: function (v) { return (Math.round(v * 100) / 100).toFixed(2); }
  };
  bind();
})();
