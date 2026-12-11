/* ==========================================================================
   LTES M0 — model.js
   NodeModel / EdgeModel: 纯数据操作与校验（领域层 NodeModel / EdgeModel）。
   ========================================================================== */
(function (global) {
  'use strict';

  const U = global.LTES = global.LTES || {};
  const util = U.util;

  const NODE_TYPES = ['source', 'acquisition', 'output', 'implicit'];
  const SOURCE_TYPES = ['reading', 'film', 'systemLearning', 'workPractice', 'socialExperience', 'other'];

  const NODE_TYPE_LABELS = {
    source: '源头',
    acquisition: '获得点',
    output: '输出',
    implicit: '隐性点'
  };
  const SOURCE_TYPE_LABELS = {
    reading: '阅读',
    film: '影视',
    systemLearning: '系统学习',
    workPractice: '工作实践',
    socialExperience: '社会经历',
    other: '其他'
  };

  const DOMAINS = ['自然科学', '人文学科', '工程技术', '医学', '艺术', '体育', '军事'];

  function normalizeSnapshot(e, t, m) {
    const vals = [e, t, m].map(function (v) {
      const n = typeof v === 'number' ? v : parseFloat(v);
      return Number.isFinite(n) && n > 0 ? n : 0;
    });
    const sum = vals[0] + vals[1] + vals[2];
    if (sum === 0) return null;
    const pct = vals.map(function (v) { return Math.round(v / sum * 1000) / 10; });
    const drift = 100 - (pct[0] + pct[1] + pct[2]);
    if (Math.abs(drift) >= 0.05) {
      let maxIdx = 0;
      if (pct[1] > pct[maxIdx]) maxIdx = 1;
      if (pct[2] > pct[maxIdx]) maxIdx = 2;
      pct[maxIdx] = Math.round((pct[maxIdx] + drift) * 10) / 10;
    }
    return { energy: pct[0], time: pct[1], money: pct[2] };
  }

  function nodeTypeLabel(type) {
    return NODE_TYPE_LABELS[type] || type || '';
  }

  function sourceTypeLabel(type) {
    return SOURCE_TYPE_LABELS[type] || type || '';
  }

  function isNonEmptyString(v) {
    return typeof v === 'string' && v.trim() !== '';
  }

  function validDomains(domains) {
    if (!Array.isArray(domains)) return false;
    for (let i = 0; i < domains.length; i++) {
      if (typeof domains[i] !== 'string' || domains[i].trim() === '') return false;
    }
    return true;
  }

  function validSnapshotFields(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return false;
    return ['energy', 'time', 'money'].every(function (k) {
      const v = snapshot[k];
      return typeof v === 'number' && Number.isFinite(v) && v >= 0;
    });
  }

  function createNode(payload) {
    const node = {
      id: util.uuid(),
      nodeType: payload.nodeType,
      domains: payload.domains.slice(),
      statement: payload.statement || '',
      detail: payload.detail || '',
      inputRefs: payload.inputRefs ? payload.inputRefs.slice() : [],
      resourceSnapshot: payload.resourceSnapshot || null,
      isImplicit: payload.nodeType === 'implicit' ? true : false,
      resolvedAt: null,
      resolvedByEdgeId: null,
      sourceRef: payload.sourceRef || null,
      createdAt: Date.now()
    };
    if (node.nodeType === 'implicit') {
      node.resolvedType = null;
    }
    return node;
  }

  function validateNode(node) {
    const errors = [];
    if (!node || typeof node !== 'object') return { ok: false, errors: ['节点缺失'] };
    if (!NODE_TYPES.includes(node.nodeType)) errors.push('nodeType 非法');
    if (!isNonEmptyString(node.statement) && node.nodeType !== 'implicit') errors.push('statement 不能为空');
    if (!validDomains(node.domains)) errors.push('domains 非法');
    if (node.nodeType !== 'implicit') {
      if (!Array.isArray(node.inputRefs)) errors.push('inputRefs 非法');
      if (node.resourceSnapshot && !validSnapshotFields(node.resourceSnapshot)) errors.push('resourceSnapshot 三要素需为非负数字');
    } else {
      if (node.resourceSnapshot) errors.push('隐性点不应有 resourceSnapshot');
      if (node.isImplicit !== true) errors.push('隐性点应 isImplicit: true');
    }
    if (node.nodeType === 'implicit' && node.isImplicit === false && node.resolvedAt === null) {
      // resolved implicit must carry resolvedAt
      errors.push('isImplicit 为 false 时 resolvedAt 必须不为 null');
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function createEdge(payload) {
    const edge = {
      id: util.uuid(),
      fromId: payload.fromId,
      toId: payload.toId,
      relationNote: payload.relationNote,
      isCrossDomain: !!payload.isCrossDomain,
      createdAt: Date.now()
    };
    return edge;
  }

  function validateEdgePayload(payload, nodes) {
    const errors = [];
    if (!isNonEmptyString(payload.relationNote)) errors.push('关联理由必填');
    if (!isNonEmptyString(payload.fromId)) errors.push('fromId 必填');
    if (!isNonEmptyString(payload.toId)) errors.push('toId 必填');
    if (payload.fromId === payload.toId) errors.push('fromId 与 toId 不能相同');
    if (nodes) {
      if (!nodes.some(function (n) { return n.id === payload.fromId; })) errors.push('fromId 指向的节点不存在');
      if (!nodes.some(function (n) { return n.id === payload.toId; })) errors.push('toId 指向的节点不存在');
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function autoCrossDomain(edge, nodes) {
    const a = nodes.find(function (n) { return n.id === edge.fromId; });
    const b = nodes.find(function (n) { return n.id === edge.toId; });
    if (!a || !b) return false;
    return a.domains.some(function (d) { return b.domains.indexOf(d) === -1; }) ||
      b.domains.some(function (d) { return a.domains.indexOf(d) === -1; });
  }

  U.model = {
    NODE_TYPES: NODE_TYPES,
    SOURCE_TYPES: SOURCE_TYPES,
    NODE_TYPE_LABELS: NODE_TYPE_LABELS,
    SOURCE_TYPE_LABELS: SOURCE_TYPE_LABELS,
    nodeTypeLabel: nodeTypeLabel,
    sourceTypeLabel: sourceTypeLabel,
    normalizeSnapshot: normalizeSnapshot,
    DOMAINS: DOMAINS,
    createNode: createNode,
    createEdge: createEdge,
    validateNode: validateNode,
    validateEdgePayload: validateEdgePayload,
    autoCrossDomain: autoCrossDomain
  };
})(window);
