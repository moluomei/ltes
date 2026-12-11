/* ==========================================================================
   LTES M0 — calc.js
   Pure domain-layer functions (no DOM): SnapshotInheritor,
   DensityCalculator, DomainWeightCalculator, ImplicitResolver.
   Selectors (state-based queries) live in selectors.js.
   ========================================================================== */
(function (global) {
  'use strict';

  const U = global.LTES = global.LTES || {};
  const util = U.util;
  const M = U.model;

  /* ---------- SnapshotInheritor ---------- */

  function resolveSnapshot(inputRefs, nodes) {
    if (!Array.isArray(inputRefs) || inputRefs.length === 0) return null;
    const snaps = [];
    for (let i = 0; i < inputRefs.length; i++) {
      const n = nodes.find(function (x) { return x.id === inputRefs[i]; });
      if (!n || !n.resourceSnapshot) continue; // 上级为隐性点（无快照）→ 跳过
      snaps.push(n.resourceSnapshot);
    }
    if (snaps.length === 0) return null;
    if (snaps.length === 1) return { energy: snaps[0].energy, time: snaps[0].time, money: snaps[0].money };
    return {
      energy: snaps.reduce(function (a, s) { return a + s.energy; }, 0) / snaps.length,
      time: snaps.reduce(function (a, s) { return a + s.time; }, 0) / snaps.length,
      money: snaps.reduce(function (a, s) { return a + s.money; }, 0) / snaps.length
    };
  }

  function defaultSnapshot(inputRefs, nodes) {
    return resolveSnapshot(inputRefs, nodes);
  }

  /* ---------- DensityCalculator ---------- */

  function computeDensity(nodeId, edges, nodes) {
    const node = (nodes || []).find(function (n) { return n.id === nodeId; });
    if (!node || node.nodeType === 'implicit') {
      return { edgeCount: 0, crossDomainEdgeCount: 0, citedByCount: 0 };
    }
    let edgeCount = 0;
    let crossDomainEdgeCount = 0;
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (e.fromId !== nodeId && e.toId !== nodeId) continue;
      edgeCount++;
      if (e.isCrossDomain) crossDomainEdgeCount++;
    }
    let citedByCount = 0;
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (e.toId !== nodeId) continue;
      const from = (nodes || []).find(function (n) { return n.id === e.fromId; });
      if (from && from.nodeType === 'acquisition') citedByCount++;
    }
    return { edgeCount: edgeCount, crossDomainEdgeCount: crossDomainEdgeCount, citedByCount: citedByCount };
  }

  function isPivot(density, thresholds) {
    return density.edgeCount >= thresholds.edgeCount &&
      density.crossDomainEdgeCount >= thresholds.crossDomainEdgeCount &&
      density.citedByCount >= thresholds.citedByCount;
  }

  /* ---------- DomainWeightCalculator ---------- */

  function weightOf(node, settings) {
    // 隐性点接通后，按 resolvedType 取显性权重
    const key = (node.isImplicit === false && node.resolvedType) ? node.resolvedType : node.nodeType;
    if (settings.domainWeightsByUser && Object.prototype.hasOwnProperty.call(settings.domainWeightsByUser, key)) {
      return settings.domainWeightsByUser[key];
    }
    if (settings.domainWeightDefaults && Object.prototype.hasOwnProperty.call(settings.domainWeightDefaults, key)) {
      return settings.domainWeightDefaults[key];
    }
    if (key === 'implicit') return settings.implicitWeight;
    return 0;
  }

  function isUndeterminedNode(node) {
    if (!Array.isArray(node.domains) || node.domains.length === 0) return true;
    return node.domains.indexOf('未定') !== -1;
  }

  function computeDomainWeights(nodes, settings) {
    const weights = {};
    let total = 0;
    let undetermined = 0;
    for (let i = 0; i < nodes.length; i++) {
      const w = weightOf(nodes[i], settings);
      total += w;
      if (isUndeterminedNode(nodes[i])) {
        undetermined += w;
        continue;
      }
      for (let j = 0; j < nodes[i].domains.length; j++) {
        const d = nodes[i].domains[j];
        if (d === '未定') continue;
        if (!Object.prototype.hasOwnProperty.call(weights, d)) weights[d] = 0;
        weights[d] += w;
      }
    }
    // 归一化：分母为总权重之和
    const out = { weights: {}, undetermined: undetermined / total };
    for (const d in weights) out.weights[d] = weights[d] / total;
    return out;
  }

  /* ---------- ImplicitResolver ---------- */

  function createImplicitPlaceholder() {
    return {
      id: util.uuid(),
      nodeType: 'implicit',
      domains: ['未定'],
      statement: '',
      detail: '',
      inputRefs: [],
      resourceSnapshot: null,
      isImplicit: true,
      resolvedAt: null,
      resolvedByEdgeId: null,
      sourceRef: null,
      createdAt: Date.now()
    };
  }

  function resolveImplicit(implicitId, edge, nodes) {
    const node = nodes.find(function (n) { return n.id === implicitId; });
    if (!node || node.isImplicit !== true) return node;
    const otherId = edge.fromId === implicitId ? edge.toId : edge.fromId;
    const other = nodes.find(function (n) { return n.id === otherId; });
    if (other && other.nodeType !== 'implicit') {
      node.resolvedType = other.nodeType;
      node.domains = other.domains.slice();
    }
    node.isImplicit = false;
    node.resolvedAt = edge.createdAt;
    node.resolvedByEdgeId = edge.id;
    return node;
  }

  U.Calc = {
    resolveSnapshot: resolveSnapshot,
    defaultSnapshot: defaultSnapshot,
    computeDensity: computeDensity,
    isPivot: isPivot,
    computeDomainWeights: computeDomainWeights,
    createImplicitPlaceholder: createImplicitPlaceholder,
    resolveImplicit: resolveImplicit
  };
})(window);
