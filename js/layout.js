/* ==========================================================================
   LTES M0 — layout.js
   LayoutEngine: 弱中心力导向布局（折中方案）。
   - 语义无中心：不设唯一根节点，不按层级环固定位置。
   - 弱层级：inputRefs / 显性边提供局部牵引，整体作为松散网络分布。
   - 确定性：初始位置由节点 id 派生，刷新结果稳定（ui 不持久化）。
   ========================================================================== */
(function (global) {
  'use strict';

  const U = global.LTES = global.LTES || {};

  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function computeLayout(nodes, opts) {
    const options = opts || {};
    const w = Math.max(860, Number(options.width) || 980);
    const h = Math.max(520, Number(options.height) || 620);
    const cx = w / 2;
    const cy = h / 2;
    const edges = Array.isArray(options.edges) ? options.edges : [];
    const spread = options.spread === 'compact' ? 'compact' : (options.spread === 'loose' ? 'loose' : 'balanced');
    const preset = spread === 'compact'
      ? { init: 0.07, repulsion: 0.52, spring: 0.72, center: 0.012, minDist: 72, temp: 0.08 }
      : (spread === 'loose'
        ? { init: 0.22, repulsion: 1.75, spring: 1.4, center: 0.0005, minDist: 124, temp: 0.2 }
        : { init: 0.12, repulsion: 0.9, spring: 0.96, center: 0.0032, minDist: 90, temp: 0.12 });

    const positions = {};
    const ids = [];
    const byId = {};
    nodes.forEach(function (n) { byId[n.id] = n; });

    // 初始位置：确定性的松散螺旋，不表达中心语义，只避免重叠
    const ordered = nodes.slice().sort(function (a, b) {
      return (a.createdAt || 0) - (b.createdAt || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    const golden = Math.PI * (3 - Math.sqrt(5));
    ordered.forEach(function (n, i) {
      ids.push(n.id);
      const hs = hashStr(String(n.id));
      const angle = i * golden + ((hs % 360) / 360) * 0.5;
      const radius = 30 + Math.sqrt(i + 1) * Math.min(w, h) * preset.init;
      positions[n.id] = {
        x: cx + Math.cos(angle) * radius + (((hs >> 8) % 40) - 20),
        y: cy + Math.sin(angle) * radius + (((hs >> 16) % 40) - 20)
      };
    });

    // 构建连边（显性边 + inputRefs 兜底），去重
    const linkMap = {};
    function addLink(a, b, weight) {
      if (!a || !b || a === b || !byId[a] || !byId[b]) return;
      const key = a < b ? (a + '|' + b) : (b + '|' + a);
      if (!linkMap[key] || weight > linkMap[key].weight) linkMap[key] = { a: a, b: b, weight: weight };
    }
    edges.forEach(function (e) { addLink(e.fromId, e.toId, 1); });
    nodes.forEach(function (n) {
      (n.inputRefs || []).forEach(function (ref) { addLink(n.id, ref, 0.7); });
    });
    const links = Object.keys(linkMap).map(function (k) { return linkMap[k]; });

    // 力导向迭代（少量、确定性）
    const iterations = Math.min(240, 100 + ids.length * 8);
    const area = w * h;
    const k = Math.sqrt(area / Math.max(1, ids.length)) * 0.9;
    const repulsion = k * k * preset.repulsion;
    const springLen = Math.max(80, Math.min(190, k * preset.spring));

    for (let iter = 0; iter < iterations; iter++) {
      const disp = {};
      ids.forEach(function (id) { disp[id] = { x: 0, y: 0 }; });
      const temp = Math.max(0.8, (1 - iter / iterations) * Math.min(w, h) * preset.temp);

      // 斥力
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const a = positions[ids[i]];
          const b = positions[ids[j]];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          let dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 0.01) { dx = ((hashStr(ids[i] + ids[j]) % 20) - 10) || 1; dy = ((hashStr(ids[j] + ids[i]) % 20) - 10) || -1; dist = Math.sqrt(dx * dx + dy * dy); }
          const force = repulsion / (dist * dist);
          const ux = dx / dist;
          const uy = dy / dist;
          disp[ids[i]].x += ux * force;
          disp[ids[i]].y += uy * force;
          disp[ids[j]].x -= ux * force;
          disp[ids[j]].y -= uy * force;
        }
      }

      // 引力（连边）
      links.forEach(function (link) {
        const a = positions[link.a];
        const b = positions[link.b];
        if (!a || !b) return;
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const target = springLen / (0.75 + link.weight * 0.35);
        const force = ((dist - target) * (0.012 * link.weight));
        const ux = dx / dist;
        const uy = dy / dist;
        disp[link.a].x -= ux * force * dist;
        disp[link.a].y -= uy * force * dist;
        disp[link.b].x += ux * force * dist;
        disp[link.b].y += uy * force * dist;
      });

      // 弱中心引力：仅防止漂出画布，不制造语义中心
      ids.forEach(function (id) {
        const p = positions[id];
        disp[id].x += (cx - p.x) * preset.center;
        disp[id].y += (cy - p.y) * preset.center;
      });

      // 应用位移
      ids.forEach(function (id) {
        const p = positions[id];
        const d = disp[id];
        const len = Math.sqrt(d.x * d.x + d.y * d.y) || 0.01;
        const step = Math.min(len, temp);
        p.x += (d.x / len) * step;
        p.y += (d.y / len) * step;
      });
    }

    // 碰撞避让 + 边界
    for (let pass = 0; pass < 30; pass++) {
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const a = positions[ids[i]];
          const b = positions[ids[j]];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
          const minDist = preset.minDist;
          if (dist < minDist) {
            const push = (minDist - dist) / 2;
            const ux = dx / dist;
            const uy = dy / dist;
            a.x -= ux * push; a.y -= uy * push;
            b.x += ux * push; b.y += uy * push;
          }
        }
      }
      ids.forEach(function (id) {
        const p = positions[id];
        p.x = Math.max(70, Math.min(w - 70, p.x));
        p.y = Math.max(55, Math.min(h - 55, p.y));
      });
    }

    return { positions: positions, size: { w: w, h: h } };
  }

  function edgePathD(p1, p2) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const nx = -dy / len;
    const ny = dx / len;
    const curve = Math.min(70, Math.max(18, len * 0.16));
    // 确定性弯曲方向，避免同一直线重叠感过强
    const sign = ((Math.round(p1.x + p2.x + p1.y + p2.y)) % 2 === 0) ? 1 : -1;
    const cxp = mx + nx * curve * sign;
    const cyp = my + ny * curve * sign;
    return 'M ' + p1.x.toFixed(1) + ' ' + p1.y.toFixed(1) + ' Q ' + cxp.toFixed(1) + ' ' + cyp.toFixed(1) + ' ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1);
  }

  U.Layout = { computeLayout: computeLayout, edgePathD: edgePathD };
})(window);
