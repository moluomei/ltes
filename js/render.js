/* ==========================================================================
   LTES M0 — render.js
   SvgRenderer（第一版主实现）+ 领域占比 SVG 环形图 + 回看时间轴数据组装。
   TOKENS：从 LRAS 设计令牌对齐后的取值。
   ========================================================================== */
(function (global) {
  'use strict';

  const U = global.LTES = global.LTES || {};
  const util = U.util;
  const M = U.model;
  const S = U.Selectors;
  const L = U.Layout;

  const TOKENS = {
    color: {
      source: '#4f7ea8',
      sourceFill: '#eef5fb',
      acquisition: '#b07a2a',
      acquisitionFill: '#fbf6ea',
      output: '#6a8a5a',
      outputFill: '#f3f8f0',
      implicit: '#9a948a',
      implicitFill: '#f6f5f2',
      pivotGlow: '#b5462f',
      edge: '#8a8f89',
      crossDomainEdge: '#b5462f',
      text: '#2a2825',
      textMute: '#6f6c66'
    },
    size: { source: 18, acquisition: 20, output: 20, implicit: 10, pivotScale: 1.45 },
    opacity: { implicit: 0.55 }
  };

  function esc(s) { return util.escapeHtml(String(s)); }

  function nodeLabel(n) {
    const s = (n.statement || M.nodeTypeLabel(n.nodeType) || '').trim();
    return s.length > 10 ? s.slice(0, 10) + '…' : s;
  }

  function nodeShape(tag, x, y, r, fill, stroke, extra) {
    const ex = extra || '';
    if (tag === 'source') {
      return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"' + ex + '></circle>';
    }
    if (tag === 'output') {
      return '<rect x="' + (x - r) + '" y="' + (y - r) + '" width="' + (r * 2) + '" height="' + (r * 2) + '" rx="5" transform="rotate(45 ' + x + ' ' + y + ')" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"' + ex + '></rect>';
    }
    // acquisition / implicit default: rounded rect
    return '<rect x="' + (x - r * 1.15) + '" y="' + (y - r * 0.8) + '" width="' + (r * 2.3) + '" height="' + (r * 1.6) + '" rx="7" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"' + ex + '></rect>';
  }

  function renderTree(container, state, options) {
    const svg = container.querySelector('svg');
    if (!svg) return;
    const nodes = S.getFilteredTree(state);
    const nodeIds = {};
    nodes.forEach(function (n) { nodeIds[n.id] = true; });
    const edges = state.edges.filter(function (e) { return nodeIds[e.fromId] && nodeIds[e.toId]; });
    const opts = (options && typeof options === 'object') ? options : { zoom: options };
    const spread = opts.spread || (state.settings && state.settings.layoutSpread) || 'balanced';
    const zoom = typeof opts.zoom === 'number' ? opts.zoom : 1;

    const wrap = container.closest ? (container.closest('.canvas-wrap') || container) : container;
    const rect = wrap.getBoundingClientRect ? wrap.getBoundingClientRect() : { width: 980, height: 620 };
    const viewW = Math.floor(rect.width || 980);
    const viewH = Math.floor(rect.height || 620);
    // 画布内容比可视窗口更大，留出上下左右拖拽平移的余量
    const width = Math.max(viewW + 240, 1100);
    const height = Math.max(viewH + 200, 720, Math.floor(width * 0.62));
    const layout = L.computeLayout(nodes, { width: width, height: height, edges: edges, spread: spread });
    const positions = layout.positions;
    const W = layout.size.w;
    const H = layout.size.h;
    const z = typeof zoom === 'number' && zoom > 0 ? zoom : 1;
    const dispW = Math.round(W * z);
    const dispH = Math.round(H * z);
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('width', String(dispW));
    svg.setAttribute('height', String(dispH));
    svg.style.minWidth = dispW + 'px';
    svg.style.height = dispH + 'px';

    const pivotIds = {};
    S.getPivotNodes(state).forEach(function (n) { pivotIds[n.id] = true; });

    let defs = '<defs>' +
      '<filter id="pivotGlowFilter" x="-30%" y="-30%" width="160%" height="160%">' +
      '<feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="' + TOKENS.color.pivotGlow + '" flood-opacity="0.35"/>' +
      '</filter>' +
      '</defs>';

    let edgePaths = '';
    edges.forEach(function (e) {
      const a = positions[e.fromId];
      const b = positions[e.toId];
      if (!a || !b) return;
      const d = L.edgePathD(a, b);
      const hasImplicitEndpoint = nodes.some(function (n) { return n.isImplicit === true && (n.id === e.fromId || n.id === e.toId); });
      const cls = 'edge' + (e.isCrossDomain ? ' cross' : '') + (hasImplicitEndpoint ? ' implicit' : '');
      edgePaths += '<path d="' + d + '" class="' + cls + '" fill="none"></path>';
    });

    let nodeEls = '';
    nodes.forEach(function (n) {
      const p = positions[n.id];
      if (!p) return;
      const isPivot = !!pivotIds[n.id];
      const baseR = TOKENS.size[n.nodeType] || 16;
      const r = baseR * (n.isImplicit === true ? 0.75 : 1) * (isPivot ? TOKENS.size.pivotScale : 1);
      const stroke = n.isImplicit ? TOKENS.color.implicit : (n.nodeType === 'source' ? TOKENS.color.source : (n.nodeType === 'output' ? TOKENS.color.output : TOKENS.color.acquisition));
      const fill = n.isImplicit ? TOKENS.color.implicitFill : (n.nodeType === 'source' ? TOKENS.color.sourceFill : (n.nodeType === 'output' ? TOKENS.color.outputFill : TOKENS.color.acquisitionFill));
      const selected = state.ui && state.ui.selectedNodeId === n.id;
      let cls = 'node ' + (n.nodeType || 'acquisition');
      if (n.isImplicit === true) cls += ' isImplicit';
      if (isPivot) cls += ' isPivot';
      if (selected) cls += ' isSelected';
      const label = nodeLabel(n);
      const haloR = r + (isPivot ? 10 : 7);

      nodeEls += '<g class="' + cls + '" data-node-id="' + esc(n.id) + '" transform="translate(0,0)">';
      // hit area
      nodeEls += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (r + 14).toFixed(1) + '" fill="transparent" stroke="none"></circle>';
      if (isPivot) {
        nodeEls += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (haloR + 6).toFixed(1) + '" fill="' + TOKENS.color.pivotGlow + '" opacity="0.08"></circle>';
      }
      if (n.isImplicit === true) {
        nodeEls += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (haloR).toFixed(1) + '" fill="none" stroke="' + TOKENS.color.implicit + '" stroke-width="1" stroke-dasharray="4 4" opacity="0.7"></circle>';
      }
      if (selected) {
        nodeEls += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (haloR + 2).toFixed(1) + '" fill="none" stroke="' + TOKENS.color.pivotGlow + '" stroke-width="1.4" opacity="0.75"></circle>';
      }
      const extra = (n.isImplicit === true ? ' stroke-dasharray="4 3" opacity="0.9"' : '') + (isPivot ? ' filter="url(#pivotGlowFilter)"' : '');
      nodeEls += nodeShape(n.nodeType, p.x, p.y, r, fill, stroke, extra);
      nodeEls += '<text x="' + p.x.toFixed(1) + '" y="' + (p.y + r + 16).toFixed(1) + '" text-anchor="middle" font-size="11" font-family="Noto Sans SC, sans-serif" fill="' + (n.isImplicit ? TOKENS.color.textMute : TOKENS.color.text) + '">' + esc(label) + '</text>';
      if (isPivot) {
        nodeEls += '<text x="' + p.x.toFixed(1) + '" y="' + (p.y - r - 10).toFixed(1) + '" text-anchor="middle" font-size="9" font-family="Noto Sans SC, sans-serif" fill="' + TOKENS.color.pivotGlow + '" letter-spacing="0.05em">支点</text>';
      }
      nodeEls += '<title>' + esc((n.statement || M.nodeTypeLabel(n.nodeType)) + (n.domains && n.domains.length ? ' · ' + n.domains.join('/') : '')) + '</title>';
      nodeEls += '</g>';
    });

    const style =
      '.edge{stroke:' + TOKENS.color.edge + ';stroke-width:1.4;opacity:.7}' +
      '.edge.cross{stroke:' + TOKENS.color.crossDomainEdge + ';stroke-width:1.8;opacity:.85}' +
      '.edge.implicit{stroke-dasharray:5 4;opacity:.55}' +
      '.node{cursor:pointer}' +
      '.node text{pointer-events:none;user-select:none}' +
      '.node:hover text{fill:' + TOKENS.color.pivotGlow + '}';

    svg.innerHTML = defs + '<g class="edges">' + edgePaths + '</g><g class="nodes">' + nodeEls + '</g><style>' + style + '</style>';

    const groups = svg.querySelectorAll('g[data-node-id]');
    groups.forEach(function (el) {
      el.addEventListener('click', function () {
        const id = el.getAttribute('data-node-id');
        state.ui.selectedNodeId = id;
        if (global.LTES && global.LTES.Bindings) global.LTES.Bindings.refresh();
      });
    });
  }

  function renderDomainChart(container, weights) {
    // 极小环形图 + "未定 X%" 标注（派生数据，不作判断）
    const w = 220;
    const h = 220;
    const cx = w / 2;
    const cy = h / 2;
    const r = 82;
    const inner = 52;
    const palette = ['#b5462f', '#4f7ea8', '#6a8a5a', '#b07a2a', '#7a6a8a', '#8a6a5a', '#5a7a7a'];
    const entries = Object.keys(weights.weights || {}).map(function (k) { return { k: k, v: weights.weights[k] }; }).filter(function (e) { return e.v > 0; });
    let acc = -Math.PI / 2;
    let paths = '';
    let legend = '';
    entries.forEach(function (e, idx) {
      const a0 = acc;
      const a1 = acc + e.v * Math.PI * 2;
      acc = a1;
      const large = e.v > 0.5 ? 1 : 0;
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      const ix0 = cx + inner * Math.cos(a1), iy0 = cy + inner * Math.sin(a1);
      const ix1 = cx + inner * Math.cos(a0), iy1 = cy + inner * Math.sin(a0);
      const color = palette[idx % palette.length];
      paths += '<path d="M ' + x0 + ' ' + y0 + ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x1 + ' ' + y1 + ' L ' + ix0 + ' ' + iy0 + ' A ' + inner + ' ' + inner + ' 0 ' + large + ' 0 ' + ix1 + ' ' + iy1 + ' Z" fill="' + color + '" opacity="0.85"></path>';
      legend += '<div style="display:flex;align-items:center;gap:8px;font-size:11px;color:var(--ink-soft);margin:2px 0;"><span style="width:8px;height:8px;border-radius:2px;background:' + color + ';flex:0 0 auto;"></span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(e.k) + '</span><span style="font-family:var(--font-mono);color:var(--ink-mute);">' + Math.round(e.v * 100) + '%</span></div>';
    });
    const und = weights.undetermined || 0;
    if (entries.length === 0) {
      paths = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="1.5"></circle>' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + inner + '" fill="var(--surface)" stroke="var(--line)" stroke-width="1"></circle>' +
        '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" font-size="11" fill="var(--ink-mute)" font-family="var(--font-sans)">暂无数据</text>';
    } else {
      paths = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="var(--sunken)" stroke="var(--line)" stroke-width="1"></circle>' + paths +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + inner + '" fill="var(--surface)" stroke="var(--line)" stroke-width="1"></circle>';
    }
    const svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true">' + paths + '</svg>';
    const wrap = container.querySelector('.domain-chart') || container;
    wrap.innerHTML = svg;
    const meta = container.querySelector('.domain-meta');
    let legendEl = meta ? meta.querySelector('.domain-legend') : null;
    if (legend) {
      if (!legendEl) {
        legendEl = document.createElement('div');
        legendEl.className = 'domain-legend';
        if (meta) meta.appendChild(legendEl);
      }
      if (legendEl) legendEl.innerHTML = legend;
    } else if (legendEl) {
      legendEl.innerHTML = '';
    }
    const note = container.querySelector('#domainUndNote');
    if (note) {
      const pct = und * 100;
      const label = (pct > 0 && pct < 1) ? '<1%' : (Math.round(pct) + '%');
      note.textContent = '未定 ' + label + '（极小标注，无警示）';
    }
  }

  function renderReplay(container, data) {
    const body = container.querySelector('#replayBody') || container;
    if (!data) {
      body.innerHTML = '<p class="micro">选择一个支点查看时间轴。</p>';
      return;
    }
    function row(when, kind, label) {
      return '<div class="replay-item">' +
        '<div class="replay-when">' + esc(when) + '</div>' +
        '<div class="replay-kind">' + esc(kind) + '</div>' +
        '<div class="replay-label">' + esc(label) + '</div>' +
        '</div>';
    }
    let html = '<div class="micro" style="margin-bottom:10px">';
    html += '节点：<strong style="color:var(--ink);font-weight:600">' + esc(data.node.statement || M.nodeTypeLabel(data.node.nodeType)) + '</strong>';
    html += ' · 创建时间：' + (data.node.createdAt ? util.fmtTime(data.node.createdAt) : '—');
    html += '</div>';
    html += '<div class="replay-timeline">';
    html += row(data.node.createdAt ? util.fmtTime(data.node.createdAt) : '—', '当前节点', data.node.statement || M.nodeTypeLabel(data.node.nodeType));
    data.beforeInputs.forEach(function (n) {
      html += row(n.createdAt ? util.fmtTime(n.createdAt) : '—', '之前输入', n.statement || M.nodeTypeLabel(n.nodeType));
    });
    data.implicitHistory.forEach(function (n) {
      const kind = n.isImplicit ? '隐性点（未接通）' : '隐性点（已接通）';
      const when = (n.resolvedAt ? util.fmtTime(n.resolvedAt) : (n.createdAt ? util.fmtTime(n.createdAt) : '—'));
      const label = (n.statement || M.nodeTypeLabel(n.nodeType)) + (n.resolvedAt ? ' · 接通于 ' + util.fmtTime(n.resolvedAt) : '');
      html += row(when, kind, label);
    });
    data.afterEdges.forEach(function (e) {
      const otherId = e.fromId === data.node.id ? e.toId : e.fromId;
      const dir = e.toId === data.node.id ? '被连接' : '连接到';
      html += row(e.createdAt ? util.fmtTime(e.createdAt) : '—', '之后连接', dir + ' ' + otherId.slice(0, 8) + ' · ' + (e.relationNote || ''));
    });
    html += '</div>';
    if (!data.beforeInputs.length && !data.implicitHistory.length && !data.afterEdges.length) {
      html += '<p class="micro" style="margin-top:10px">暂无可并置的时间记录。</p>';
    }
    body.innerHTML = html;
  }

  U.Render = { TOKENS: TOKENS, renderTree: renderTree, renderDomainChart: renderDomainChart, renderReplay: renderReplay };
})(window);
