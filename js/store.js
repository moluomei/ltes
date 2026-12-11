/* ==========================================================================
   LTES M0 — store.js
   Defaults, StateStore (极简发布订阅), localStorage 持久化
   （键前缀 ltes_），以及 export / deserialize。
   ========================================================================== */
(function (global) {
  'use strict';

  const U = global.LTES = global.LTES || {};
  const util = U.util;
  const M = U.model;

  const STORAGE_KEY = 'ltes_data';
  let changeHook = null;

  function setChangeHook(fn) {
    changeHook = typeof fn === 'function' ? fn : null;
  }
  function notifyChange() {
    if (typeof changeHook === 'function') {
      try { changeHook(); } catch (e) { /* ignore */ }
    }
  }

  const DEFAULT_SETTINGS = {
    pivotThresholds: { edgeCount: 2, crossDomainEdgeCount: 1, citedByCount: 1 },
    domainWeightDefaults: { source: 1, acquisition: 3, output: 2 },
    domainWeightsByUser: {},
    implicitWeight: 0.1,
    snapshotInheritStrategy: 'average',
    layoutSpread: 'balanced'
  };

  function cloneSettings(settings) {
    return {
      pivotThresholds: {
        edgeCount: settings.pivotThresholds.edgeCount,
        crossDomainEdgeCount: settings.pivotThresholds.crossDomainEdgeCount,
        citedByCount: settings.pivotThresholds.citedByCount
      },
      domainWeightDefaults: {
        source: settings.domainWeightDefaults.source,
        acquisition: settings.domainWeightDefaults.acquisition,
        output: settings.domainWeightDefaults.output
      },
      domainWeightsByUser: settings.domainWeightsByUser ? JSON.parse(JSON.stringify(settings.domainWeightsByUser)) : {},
      implicitWeight: settings.implicitWeight,
      snapshotInheritStrategy: settings.snapshotInheritStrategy,
      layoutSpread: settings.layoutSpread || 'balanced'
    };
  }

  function defaultState() {
    return {
      nodes: [],
      edges: [],
      settings: cloneSettings(DEFAULT_SETTINGS),
      ui: {
        selectedNodeId: null,
        filters: { domains: [], types: [], timeRange: null },
        view: 'main',
        replayNodeId: null,
        lastWeightChange: null
      }
    };
  }

  class StateStore {
    constructor(initialState) {
      this.state = initialState;
      this.listeners = new Set();
    }
    getState() { return this.state; }
    setState(updater) {
      const next = typeof updater === 'function' ? updater(this.state) : updater;
      if (next === this.state) return;
      this.state = next;
      const store = this;
      this.listeners.forEach(function (fn) { fn(store.state); });
    }
    subscribe(fn) {
      this.listeners.add(fn);
      return function () { this.listeners.delete(fn); }.bind(this);
    }
  }

  function isValidNodeShape(n) {
    if (!n || typeof n !== 'object') return false;
    if (!M.NODE_TYPES.includes(n.nodeType)) return false;
    if (!Array.isArray(n.domains) || !isNonEmptyArray(n.domains)) return false;
    if (!Array.isArray(n.inputRefs)) return false;
    return true;
  }

  function isNonEmptyArray(a) {
    for (let i = 0; i < a.length; i++) if (a[i] === undefined || a[i] === null) return false;
    return true;
  }

  function deserialize(json) {
    if (!json || typeof json !== 'object') throw new Error('JSON 无效');
    const data = json.data ? json.data : json;
    if (!Array.isArray(data.nodes)) throw new Error('nodes 必须为数组');
    if (!Array.isArray(data.edges)) throw new Error('edges 必须为数组');
    if (!data.settings || typeof data.settings !== 'object') throw new Error('settings 缺失');
    // 校验节点
    for (let i = 0; i < data.nodes.length; i++) {
      if (!isValidNodeShape(data.nodes[i])) throw new Error('节点 ' + i + ' 结构无效');
    }
    // 校验边：relationNote（关联理由）必填、端点存在
    const ids = {};
    data.nodes.forEach(function (n) { ids[n.id] = true; });
    for (let i = 0; i < data.edges.length; i++) {
      const e = data.edges[i];
      if (!isNonEmptyString(e.relationNote)) throw new Error('边关联理由必填');
      if (!ids[e.fromId]) throw new Error('边 fromId 不存在');
      if (!ids[e.toId]) throw new Error('边 toId 不存在');
      if (e.fromId === e.toId) throw new Error('边 fromId 与 toId 相同');
    }
    // 隐性点一致性：被边引用的未接通隐性点 → 已接通（与 createEdge 行为一致）
    const byId = {};
    data.nodes.forEach(function (n) { byId[n.id] = n; });
    data.edges.forEach(function (e) {
      [e.fromId, e.toId].forEach(function (id) {
        const n = byId[id];
        if (n && n.isImplicit === true) {
          const otherId = e.fromId === id ? e.toId : e.fromId;
          const other = byId[otherId];
          n.resolvedType = other && other.nodeType !== 'implicit' ? other.nodeType : null;
          if (other && Array.isArray(other.domains) && other.domains.length > 0) {
            n.domains = other.domains.slice();
          }
          n.isImplicit = false;
          n.resolvedAt = e.createdAt || n.createdAt || Date.now();
          n.resolvedByEdgeId = e.id;
        }
      });
    });
    return { nodes: data.nodes, edges: data.edges, settings: data.settings };
  }

  function isNonEmptyString(s) {
    return typeof s === 'string' && s.trim() !== '';
  }

  function exportState(state) {
    return {
      _schema: 'ltes-m0',
      _version: '1.0.0',
      exportedAt: Date.now(),
      data: { nodes: state.nodes, edges: state.edges, settings: state.settings }
    };
  }

  function persistLoad() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.data || !Array.isArray(parsed.data.nodes) || !Array.isArray(parsed.data.edges)) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function persistSave(payload) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      // 配额不足等情况忽略（v1.0 仅 localStorage）
    }
  }

  function loadPersistedState() {
    const payload = persistLoad();
    if (!payload) return null;
    return {
      nodes: payload.data.nodes.slice(),
      edges: payload.data.edges.slice(),
      settings: cloneSettings(payload.data.settings),
      ui: payload.data.ui || null
    };
  }

  function savePersistedState(state) {
    persistSave({ data: { nodes: state.nodes, edges: state.edges, settings: state.settings, ui: state.ui } });
    notifyChange();
  }

  function clearPersisted() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* noop */ }
  }

  function createStore() {
    let state = defaultState();
    const loaded = loadPersistedState();
    if (loaded) {
      const baseUi = defaultState().ui;
      const loadedUi = loaded.ui || {};
      state = {
        nodes: loaded.nodes.slice(),
        edges: loaded.edges.slice(),
        settings: cloneSettings(loaded.settings),
        ui: {
          selectedNodeId: loadedUi.selectedNodeId || null,
          filters: loadedUi.filters
            ? {
                domains: Array.isArray(loadedUi.filters.domains) ? loadedUi.filters.domains.slice() : [],
                types: Array.isArray(loadedUi.filters.types) ? loadedUi.filters.types.slice() : [],
                timeRange: loadedUi.filters.timeRange || null
              }
            : baseUi.filters,
          view: typeof loadedUi.view === 'string' ? loadedUi.view : baseUi.view,
          replayNodeId: loadedUi.replayNodeId || null,
          lastWeightChange: loadedUi.lastWeightChange || null
        }
      };
    }
    const store = new StateStore(state);
    store.subscribe(function () {
      savePersistedState(store.getState());
    });
    return store;
  }

  U.Store = {
    STORAGE_KEY: STORAGE_KEY,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    defaultState: defaultState,
    cloneSettings: cloneSettings,
    StateStore: StateStore,
    createStore: createStore,
    setChangeHook: setChangeHook,
    deserialize: deserialize,
    exportState: exportState,
    loadPersistedState: loadPersistedState,
    savePersistedState: savePersistedState,
    clearPersisted: clearPersisted
  };
})(window);
