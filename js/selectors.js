/* ==========================================================================
   LTES M0 — selectors.js
   State-based selectors: getDensity / getPivotNodes / getDomainWeights /
   getFilteredTree / getNodeDetail / getReplayData.
   ========================================================================== */
(function (global) {
  'use strict';

  const U = global.LTES = global.LTES || {};
  const C = U.Calc;

  function getNode(state, id) {
    return state.nodes.find(function (n) { return n.id === id; });
  }

  function getEdgesOf(state, id) {
    return state.edges.filter(function (e) { return e.fromId === id || e.toId === id; });
  }

  function getDensity(state, nodeId) {
    return C.computeDensity(nodeId, state.edges, state.nodes);
  }

  function getPivotNodes(state) {
    return state.nodes.filter(function (n) {
      if (n.nodeType === 'implicit') return false;
      return C.isPivot(C.computeDensity(n.id, state.edges, state.nodes), state.settings.pivotThresholds);
    });
  }

  function getDomainWeights(state) {
    return C.computeDomainWeights(state.nodes, state.settings);
  }

  function isImplicitNode(node) {
    return node.nodeType === 'implicit' || node.isImplicit === true;
  }

  function getFilteredTree(state) {
    let nodes = state.nodes.slice();
    const filters = state.ui.filters;
    if (filters.domains && filters.domains.length > 0) {
      nodes = nodes.filter(function (n) {
        return n.domains.some(function (d) { return filters.domains.indexOf(d) !== -1; });
      });
    }
    if (filters.types && filters.types.length > 0) {
      nodes = nodes.filter(function (n) { return filters.types.indexOf(n.nodeType) !== -1; });
    }
    return nodes;
  }

  function collectUpstream(state, node, seen) {
    const out = [];
    const stack = node.inputRefs.slice();
    const guard = {};
    while (stack.length > 0) {
      const id = stack.pop();
      if (guard[id]) continue;
      guard[id] = true;
      const n = getNode(state, id);
      if (!n || isImplicitNode(n)) continue;
      out.push(n);
      stack = stack.concat(n.inputRefs);
    }
    return out;
  }

  function getNodeDetail(state, nodeId) {
    const node = getNode(state, nodeId);
    if (!node) return null;
    const edges = getEdgesOf(state, nodeId);
    const upstream = collectUpstream(state, node, {});
    const downstream = state.edges.filter(function (e) { return e.fromId === nodeId; }).map(function (e) {
      return getNode(state, e.toId);
    }).filter(Boolean);
    return {
      node: node,
      edges: edges,
      upstream: upstream,
      downstream: downstream,
      density: getDensity(state, nodeId),
      isPivot: C.isPivot(getDensity(state, nodeId), state.settings.pivotThresholds)
    };
  }

  function getReplayData(state, nodeId) {
    const node = getNode(state, nodeId);
    if (!node) return null;
    const before = state.nodes.filter(function (n) {
      return n.createdAt < node.createdAt;
    }).sort(function (a, b) { return a.createdAt - b.createdAt; });
    const afterEdges = state.edges.filter(function (e) { return e.createdAt > node.createdAt; });
    // 相关隐性点：被本节点引用 / 与相关节点有边
    const ids = {};
    node.inputRefs.forEach(function (id) { ids[id] = true; });
    state.edges.forEach(function (e) {
      if (e.fromId === nodeId || e.toId === nodeId) { ids[e.fromId] = true; ids[e.toId] = true; }
    });
    const implicitHistory = state.nodes.filter(function (n) {
      return n.nodeType === 'implicit' && (ids[n.id] || (node.inputRefs.indexOf(n.id) !== -1));
    }).sort(function (a, b) { return a.createdAt - b.createdAt; });
    return {
      node: node,
      beforeInputs: before,
      afterEdges: afterEdges,
      implicitHistory: implicitHistory
    };
  }

  function getSettingsViewValues(state) {
    return {
      pivotThresholds: {
        edgeCount: state.settings.pivotThresholds.edgeCount,
        crossDomainEdgeCount: state.settings.pivotThresholds.crossDomainEdgeCount,
        citedByCount: state.settings.pivotThresholds.citedByCount
      },
      domainWeightDefaults: state.settings.domainWeightDefaults,
      implicitWeight: state.settings.implicitWeight,
      snapshotInheritStrategy: state.settings.snapshotInheritStrategy
    };
  }

  U.Selectors = {
    getNode: getNode,
    getEdgesOf: getEdgesOf,
    getDensity: getDensity,
    getPivotNodes: getPivotNodes,
    getDomainWeights: getDomainWeights,
    getFilteredTree: getFilteredTree,
    getNodeDetail: getNodeDetail,
    getReplayData: getReplayData,
    getSettingsViewValues: getSettingsViewValues
  };
})(window);
