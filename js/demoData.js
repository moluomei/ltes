/* ==========================================================================
   LTES M0 — demoData.js
   Example dataset (mirrors data/demo-data.json). Loaded by the
   「载入示例数据」 button; works even when opening index.html via file://.
   ========================================================================== */
(function (global) {
  'use strict';

  // 场景：两条输入线索（系统论/设计心理学）汇合为一个跨学科输出；
  // 同时保留一个"没有来源的灵感"（未接通隐性点）以展示未定占比。
  const Demo = {
    nodes: [
      {
        id: 'demo-s1', nodeType: 'source', domains: ['自然科学'],
        statement: '《系统论》', detail: '钱学森等；系统、反馈、边界的通用语言。',
        inputRefs: [], resourceSnapshot: { energy: 8.7, time: 26.1, money: 65.2 },
        isImplicit: false, resolvedAt: null, resolvedByEdgeId: null,
        sourceRef: { title: '系统论', author: '钱学森' }, createdAt: 1760000000000
      },
      {
        id: 'demo-s2', nodeType: 'source', domains: ['人文学科'],
        statement: '《设计心理学》', detail: '诺曼；可供性、反馈、心智模型。',
        inputRefs: [], resourceSnapshot: { energy: 9.7, time: 25.8, money: 64.5 },
        isImplicit: false, resolvedAt: null, resolvedByEdgeId: null,
        sourceRef: { title: '设计心理学', author: 'Donald Norman' }, createdAt: 1760086400000
      },
      {
        id: 'demo-a1', nodeType: 'acquisition', domains: ['自然科学'],
        statement: '反馈与边界', detail: '系统通过反馈维持边界；边界决定观察者能看见什么。',
        inputRefs: ['demo-s1'], resourceSnapshot: { energy: 8.7, time: 26.1, money: 65.2 },
        isImplicit: false, resolvedAt: null, resolvedByEdgeId: null,
        sourceRef: null, createdAt: 1760172800000
      },
      {
        id: 'demo-a2', nodeType: 'acquisition', domains: ['人文学科'],
        statement: '可供性与反馈', detail: '物品“邀请”行动；反馈让行动可被感知。',
        inputRefs: ['demo-s2'], resourceSnapshot: { energy: 9.7, time: 25.8, money: 64.5 },
        isImplicit: false, resolvedAt: null, resolvedByEdgeId: null,
        sourceRef: null, createdAt: 1760259200000
      },
      {
        id: 'demo-a3', nodeType: 'acquisition', domains: ['自然科学', '人文学科'],
        statement: '“反馈”是跨界桥梁', detail: '两本书都在谈反馈，但尺度不同：系统层 / 交互层。',
        inputRefs: ['demo-a1', 'demo-a2'], resourceSnapshot: { energy: 9.2, time: 26, money: 64.8 },
        isImplicit: false, resolvedAt: null, resolvedByEdgeId: null,
        sourceRef: null, createdAt: 1760345600000
      },
      {
        id: 'demo-o1', nodeType: 'output', domains: ['人文学科'],
        statement: '一页笔记：反馈的两种尺度', detail: '把系统反馈与交互反馈并置，作为自己的解释框架。',
        inputRefs: ['demo-a3'], resourceSnapshot: { energy: 9.2, time: 26, money: 64.8 },
        isImplicit: false, resolvedAt: null, resolvedByEdgeId: null,
        sourceRef: null, createdAt: 1760432000000
      },
      {
        id: 'demo-i1', nodeType: 'implicit', domains: ['未定'],
        statement: '', detail: '',
        inputRefs: [], resourceSnapshot: null,
        isImplicit: true, resolvedAt: null, resolvedByEdgeId: null,
        sourceRef: null, createdAt: 1760518400000
      },
      {
        id: 'demo-a4', nodeType: 'acquisition', domains: ['生活观察'],
        statement: '没有来源的灵感', detail: '散步时冒出的想法，暂时说不清来自哪里。',
        inputRefs: ['demo-i1'], resourceSnapshot: null,
        isImplicit: false, resolvedAt: null, resolvedByEdgeId: null,
        sourceRef: null, createdAt: 1760518401000
      },
      {
        id: 'demo-i2', nodeType: 'implicit', domains: ['自然科学'],
        statement: '', detail: '',
        inputRefs: [], resourceSnapshot: null,
        isImplicit: false, resolvedAt: 1760604800000, resolvedByEdgeId: 'demo-e7',
        sourceRef: null, createdAt: 1760520000000, resolvedType: 'acquisition'
      },
      {
        id: 'demo-a5', nodeType: 'acquisition', domains: ['自然科学'],
        statement: '后来补上的来源', detail: '回头发现这条灵感其实来自一次讲座。',
        inputRefs: ['demo-i2'], resourceSnapshot: null,
        isImplicit: false, resolvedAt: null, resolvedByEdgeId: null,
        sourceRef: null, createdAt: 1760604800000
      }
    ],
    edges: [
      { id: 'demo-e1', fromId: 'demo-s1', toId: 'demo-a1', relationNote: '《系统论》提供了“反馈/边界”的概念', isCrossDomain: false, createdAt: 1760172800000 },
      { id: 'demo-e2', fromId: 'demo-s2', toId: 'demo-a2', relationNote: '《设计心理学》提供了“可供性/反馈”的概念', isCrossDomain: false, createdAt: 1760259200000 },
      { id: 'demo-e3', fromId: 'demo-a1', toId: 'demo-a2', relationNote: '两处“反馈”概念尺度不同但可对照', isCrossDomain: true, createdAt: 1760300000000 },
      { id: 'demo-e4', fromId: 'demo-a1', toId: 'demo-a3', relationNote: '系统层反馈作为桥梁的一端', isCrossDomain: false, createdAt: 1760345600000 },
      { id: 'demo-e5', fromId: 'demo-a2', toId: 'demo-a3', relationNote: '交互层反馈作为桥梁的另一端', isCrossDomain: false, createdAt: 1760345601000 },
      { id: 'demo-e6', fromId: 'demo-a3', toId: 'demo-o1', relationNote: '桥梁概念沉淀为一页笔记', isCrossDomain: true, createdAt: 1760432000000 },
      { id: 'demo-e7', fromId: 'demo-i2', toId: 'demo-a5', relationNote: '回头补上来源后，这条线被接通', isCrossDomain: false, createdAt: 1760604800000 }
    ],
    settings: {
      pivotThresholds: { edgeCount: 2, crossDomainEdgeCount: 1, citedByCount: 1 },
      domainWeightDefaults: { source: 1, acquisition: 3, output: 2 },
      domainWeightsByUser: {},
      implicitWeight: 0.1,
      snapshotInheritStrategy: 'average'
    }
  };

  (global.LTES = global.LTES || {}).Demo = Demo;
})(window);
