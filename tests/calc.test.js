/* ==========================================================================
   LTES M0 — calc.test.js
   Zero-dependency tests for the pure domain functions in js/calc.js.
   Run with: node tests/calc.test.js
   ========================================================================== */
'use strict';

const assert = require('assert');
const path = require('path');

global.window = global;
require(path.join(__dirname, '..', 'js', 'util.js'));
require(path.join(__dirname, '..', 'js', 'calc.js'));

const C = global.LTES.Calc;

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; console.log('ok   - ' + name); }
  catch (error) { failures.push({ name: name, error: error }); console.log('FAIL - ' + name); console.log('       ' + error.message); }
}

function node(id, type, domains, inputRefs, snap) {
  return { id: id, nodeType: type, domains: domains, inputRefs: inputRefs || [], resourceSnapshot: snap || null, isImplicit: type === 'implicit', createdAt: id.length };
}

test('resolveSnapshot copies a single parent snapshot', function () {
  const parent = { id: 'p', resourceSnapshot: { energy: 1, time: 2, money: 3 } };
  const snap = C.resolveSnapshot(['p'], [parent]);
  assert.deepStrictEqual(snap, { energy: 1, time: 2, money: 3 });
});

test('resolveSnapshot averages multiple parents', function () {
  const a = { id: 'a', resourceSnapshot: { energy: 0, time: 0, money: 0 } };
  const b = { id: 'b', resourceSnapshot: { energy: 2, time: 4, money: 6 } };
  const snap = C.resolveSnapshot(['a', 'b'], [a, b]);
  assert.strictEqual(snap.energy, 1);
  assert.strictEqual(snap.time, 2);
  assert.strictEqual(snap.money, 3);
});

test('resolveSnapshot returns null for empty refs or implicit-only parents', function () {
  assert.strictEqual(C.resolveSnapshot([], []), null);
  const imp = { id: 'i', resourceSnapshot: null };
  assert.strictEqual(C.resolveSnapshot(['i'], [imp]), null);
});

test('computeDensity counts edges, cross-domain edges and citations', function () {
  const edges = [
    { fromId: 'a', toId: 'b', isCrossDomain: false },
    { fromId: 'b', toId: 'a', isCrossDomain: true },
    { fromId: 'c', toId: 'a', isCrossDomain: false }
  ];
  const nodes = [node('a', 'source', []), node('b', 'acquisition', []), node('c', 'acquisition', [])];
  const d = C.computeDensity('a', edges, nodes);
  assert.strictEqual(d.edgeCount, 3);
  assert.strictEqual(d.crossDomainEdgeCount, 1);
  // citedByCount: 到 a 的边中 from 为 acquisition 的（b 与 c 均为获得点）
  assert.strictEqual(d.citedByCount, 2);
});

test('computeDensity ignores implicit nodes', function () {
  const edges = [{ fromId: 'a', toId: 'i', isCrossDomain: false }];
  const nodes = [node('a', 'source', []), node('i', 'implicit', ['未定'])];
  const d = C.computeDensity('i', edges, nodes);
  assert.strictEqual(d.edgeCount, 0);
});

test('isPivot requires all three thresholds', function () {
  const d = { edgeCount: 3, crossDomainEdgeCount: 1, citedByCount: 1 };
  assert.strictEqual(C.isPivot(d, { edgeCount: 2, crossDomainEdgeCount: 1, citedByCount: 1 }), true);
  assert.strictEqual(C.isPivot({ edgeCount: 5, crossDomainEdgeCount: 0, citedByCount: 5 }, { edgeCount: 2, crossDomainEdgeCount: 1, citedByCount: 1 }), false);
});

test('computeDomainWeights counts undetermined only in denominator', function () {
  const settings = {
    pivotThresholds: { edgeCount: 1, crossDomainEdgeCount: 1, citedByCount: 1 },
    domainWeightDefaults: { source: 1, acquisition: 3, output: 2 },
    domainWeightsByUser: {},
    implicitWeight: 0.1,
    snapshotInheritStrategy: 'average'
  };
  const nodes = [
    node('s1', 'source', ['自然科学']),
    node('i1', 'implicit', ['未定'])
  ];
  const out = C.computeDomainWeights(nodes, settings);
  // 分母 = 1 + 0.1
  assert.ok(Math.abs(out.weights['自然科学'] - 1 / 1.1) < 1e-9);
  assert.ok(Math.abs(out.undetermined - 0.1 / 1.1) < 1e-9);
  assert.strictEqual(Object.keys(out.weights).length, 1);
});

test('createImplicitPlaceholder follows the SDD shape', function () {
  const imp = C.createImplicitPlaceholder();
  assert.strictEqual(imp.nodeType, 'implicit');
  assert.strictEqual(imp.isImplicit, true);
  assert.strictEqual(imp.resolvedAt, null);
  assert.deepStrictEqual(imp.domains, ['未定']);
  assert.strictEqual(imp.resourceSnapshot, null);
});

test('resolveImplicit flips state and takes resolvedType domains', function () {
  const src = { id: 's', nodeType: 'source', domains: ['自然科学'], inputRefs: [], resourceSnapshot: null, isImplicit: false };
  const imp = C.createImplicitPlaceholder();
  const nodes = [src, imp];
  const edge = { id: 'e1', fromId: imp.id, toId: 's', relationNote: 'r', isCrossDomain: false, createdAt: 123 };
  C.resolveImplicit(imp.id, edge, nodes);
  assert.strictEqual(imp.isImplicit, false);
  assert.strictEqual(imp.resolvedAt, 123);
  assert.strictEqual(imp.resolvedByEdgeId, 'e1');
  assert.strictEqual(imp.resolvedType, 'source');
  assert.deepStrictEqual(imp.domains, ['自然科学']);
  // 再次 resolve 应为幂等（不改变）
  C.resolveImplicit(imp.id, edge, nodes);
  assert.strictEqual(imp.resolvedAt, 123);
});

console.log('');
console.log(passed + ' passed, ' + failures.length + ' failed');
if (failures.length) process.exitCode = 1;
