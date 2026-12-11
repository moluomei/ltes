/* ==========================================================================
   LTES M0 — commands.js
   Write commands: createSource / createAcquisition / createOutput /
   createEdge / updateSettings / importState.
   Each command is a pure function: state + payload → new state.
   ========================================================================== */
(function (global) {
  'use strict';

  const U = global.LTES = global.LTES || {};
  const util = U.util;
  const M = U.model;
  const C = U.Calc;
  const S = U.Store;

  function cloneNode(n) {
    return {
      id: n.id,
      nodeType: n.nodeType,
      domains: n.domains.slice(),
      statement: n.statement,
      detail: n.detail,
      inputRefs: n.inputRefs.slice(),
      resourceSnapshot: n.resourceSnapshot ? { energy: n.resourceSnapshot.energy, time: n.resourceSnapshot.time, money: n.resourceSnapshot.money } : null,
      isImplicit: n.isImplicit,
      resolvedAt: n.resolvedAt,
      resolvedByEdgeId: n.resolvedByEdgeId,
      sourceRef: n.sourceRef,
      createdAt: n.createdAt,
      resolvedType: n.resolvedType !== undefined ? n.resolvedType : null
    };
  }

  function requireRootSnapshot(payload) {
    if (!payload || !payload.resourceSnapshot ||
      !['energy', 'time', 'money'].every(function (k) {
        const v = payload.resourceSnapshot[k];
        return typeof v === 'number' && Number.isFinite(v) && v >= 0;
      })) {
      return { ok: false, error: '根节点：三要素快照必填且非负' };
    }
    return { ok: true };
  }

  function createSource(state, payload) {
    const v = requireRootSnapshot(payload);
    if (!v.ok) return { ok: false, error: v.error };
    const node = M.createNode({
      nodeType: 'source',
      domains: payload.domains,
      statement: payload.statement,
      detail: payload.detail,
      inputRefs: [],
      resourceSnapshot: payload.resourceSnapshot
    });
    return { ok: true, state: Object.assign({}, state, { nodes: state.nodes.concat([node]) }) };
  }

  function createAcquisition(state, payload) {
    let inputRefs = Array.isArray(payload.inputRefs) ? payload.inputRefs.slice() : [];
    let snapshot = payload.resourceSnapshot || null;
    if (inputRefs.length > 0) {
      const inherited = C.defaultSnapshot(inputRefs, state.nodes);
      if (snapshot === null && inherited !== null) snapshot = inherited;
    }
    // 无上级可继承（resolveSnapshot 返回 null）→ 自动生成隐性点占位
    if (snapshot === null) {
      const implicit = C.createImplicitPlaceholder();
      inputRefs = [implicit.id];
      state = Object.assign({}, state, { nodes: state.nodes.concat([implicit]) });
    }
    const node = M.createNode({
      nodeType: payload.nodeType,
      domains: payload.domains,
      statement: payload.statement,
      detail: payload.detail,
      inputRefs: inputRefs,
      resourceSnapshot: snapshot
    });
    return { ok: true, state: Object.assign({}, state, { nodes: state.nodes.concat([node]) }) };
  }

  function createOutput(state, payload) {
    return createAcquisition(state, Object.assign({}, payload, { nodeType: 'output' }));
  }

  function createEdge(state, payload) {
    const v = M.validateEdgePayload(payload, state.nodes);
    if (!v.ok) return { ok: false, error: v.errors.join('；') };
    const edge = M.createEdge({
      fromId: payload.fromId,
      toId: payload.toId,
      relationNote: payload.relationNote,
      isCrossDomain: payload.isCrossDomain === undefined
        ? M.autoCrossDomain({ fromId: payload.fromId, toId: payload.toId }, state.nodes)
        : !!payload.isCrossDomain
    });
    let nodes = state.nodes.map(cloneNode);
    const byId = {};
    nodes.forEach(function (n) { byId[n.id] = n; });
    // 若端点为未接通隐性点 → ImplicitResolver.resolveImplicit（由边触发）
    [edge.fromId, edge.toId].forEach(function (endpointId) {
      const n = byId[endpointId];
      if (n && n.isImplicit === true) {
        C.resolveImplicit(endpointId, edge, nodes);
      }
    });
    const edges = state.edges.concat([edge]);
    return { ok: true, state: Object.assign({}, state, { nodes: nodes, edges: edges }) };
  }

  function updateEdge(state, edgeId, patch) {
    const idx = state.edges.findIndex(function (e) { return e.id === edgeId; });
    if (idx === -1) return { ok: false, error: '未找到该关联边' };
    const old = state.edges[idx];
    const fromId = patch.fromId !== undefined ? patch.fromId : old.fromId;
    const toId = patch.toId !== undefined ? patch.toId : old.toId;
    const relationNote = patch.relationNote !== undefined ? patch.relationNote : old.relationNote;
    const v = M.validateEdgePayload({ fromId: fromId, toId: toId, relationNote: relationNote }, state.nodes);
    if (!v.ok) return { ok: false, error: v.errors.join('；') };
    const updated = Object.assign({}, old, {
      fromId: fromId,
      toId: toId,
      relationNote: relationNote,
      isCrossDomain: patch.isCrossDomain === undefined
        ? M.autoCrossDomain({ fromId: fromId, toId: toId }, state.nodes)
        : !!patch.isCrossDomain
    });
    const edges = state.edges.slice();
    edges[idx] = updated;
    let nodes = state.nodes.map(cloneNode);
    const byId = {};
    nodes.forEach(function (n) { byId[n.id] = n; });
    [fromId, toId].forEach(function (endpointId) {
      const n = byId[endpointId];
      if (n && n.isImplicit === true) C.resolveImplicit(endpointId, updated, nodes);
    });
    return { ok: true, state: Object.assign({}, state, { nodes: nodes, edges: edges }) };
  }

  function deleteEdge(state, edgeId) {
    const exists = state.edges.some(function (e) { return e.id === edgeId; });
    if (!exists) return { ok: false, error: '未找到该关联边' };
    return {
      ok: true,
      state: Object.assign({}, state, { edges: state.edges.filter(function (e) { return e.id !== edgeId; }) })
    };
  }

  function updateSettings(state, patch) {
    const settings = Object.assign({}, state.settings);
    if (patch) {
      for (const key in patch) {
        if (key === 'pivotThresholds') {
          settings.pivotThresholds = Object.assign({}, settings.pivotThresholds, patch[key]);
        } else if (key === 'domainWeightDefaults') {
          settings.domainWeightDefaults = Object.assign({}, settings.domainWeightDefaults, patch[key]);
        } else if (key === 'domainWeightsByUser') {
          settings.domainWeightsByUser = Object.assign({}, settings.domainWeightsByUser, patch[key]);
        } else {
          settings[key] = patch[key];
        }
      }
    }
    return Object.assign({}, state, { settings: settings });
  }

  function importState(state, json) {
    const parsed = S.deserialize(json);
    return Object.assign({}, state, {
      nodes: parsed.nodes,
      edges: parsed.edges,
      settings: S.cloneSettings(parsed.settings)
    });
  }

  function clearAll(state) {
    return Object.assign({}, state, {
      nodes: [],
      edges: [],
      settings: S.cloneSettings(S.DEFAULT_SETTINGS),
      ui: Object.assign({}, state.ui, { selectedNodeId: null, replayNodeId: null })
    });
  }

  function updateNode(state, nodeId, patch) {
    const nodes = state.nodes.map(function (n) {
      if (n.id !== nodeId) return n;
      const next = cloneNode(n);
      if (patch.statement !== undefined) next.statement = patch.statement;
      if (patch.detail !== undefined) next.detail = patch.detail;
      if (patch.domains !== undefined) next.domains = patch.domains.slice();
      if (patch.resourceSnapshot !== undefined) {
        next.resourceSnapshot = patch.resourceSnapshot
          ? { energy: patch.resourceSnapshot.energy, time: patch.resourceSnapshot.time, money: patch.resourceSnapshot.money }
          : null;
      }
      return next;
    });
    const changed = nodes.some(function (n, i) { return n !== state.nodes[i]; });
    if (!changed) return { ok: false, error: '未找到该记录' };
    return { ok: true, state: Object.assign({}, state, { nodes: nodes }) };
  }

  function deleteNode(state, nodeId) {
    const exists = state.nodes.some(function (n) { return n.id === nodeId; });
    if (!exists) return { ok: false, error: '未找到该记录' };
    const nodes = state.nodes.filter(function (n) { return n.id !== nodeId; });
    const edges = state.edges.filter(function (e) { return e.fromId !== nodeId && e.toId !== nodeId; });
    return {
      ok: true,
      state: Object.assign({}, state, {
        nodes: nodes,
        edges: edges,
        ui: Object.assign({}, state.ui, {
          selectedNodeId: state.ui.selectedNodeId === nodeId ? null : state.ui.selectedNodeId,
          replayNodeId: state.ui.replayNodeId === nodeId ? null : state.ui.replayNodeId
        })
      })
    };
  }

  function makeCommands() {
    return {
      createSource: createSource,
      createAcquisition: createAcquisition,
      createOutput: createOutput,
      createEdge: createEdge,
      updateSettings: updateSettings,
      importState: importState,
      clearAll: clearAll,
      updateNode: updateNode,
      deleteNode: deleteNode,
      updateEdge: updateEdge,
      deleteEdge: deleteEdge
    };
  }

  U.Commands = { makeCommands: makeCommands };
})(window);
