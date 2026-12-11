/* ==========================================================================
   LTES M0 — model.test.js
   Zero-dependency tests for js/model.js (NodeModel / EdgeModel).
   Run with: node tests/model.test.js
   ========================================================================== */
'use strict';

const assert = require('assert');
const path = require('path');

global.window = global;
require(path.join(__dirname, '..', 'js', 'util.js'));
require(path.join(__dirname, '..', 'js', 'model.js'));

const M = global.LTES.model;

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; console.log('ok   - ' + name); }
  catch (error) { failures.push({ name: name, error: error }); console.log('FAIL - ' + name); console.log('       ' + error.message); }
}

test('createNode builds a standard node and uuid id', function () {
  const n = M.createNode({ nodeType: 'source', domains: ['自然科学'], statement: 's', inputRefs: [], resourceSnapshot: null });
  assert.ok(n.id);
  assert.strictEqual(n.nodeType, 'source');
  assert.strictEqual(n.isImplicit, false);
  assert.strictEqual(n.createdAt > 0, true);
});

test('createNode for implicit sets isImplicit true', function () {
  const n = M.createNode({ nodeType: 'implicit', domains: ['未定'], statement: '', inputRefs: [], resourceSnapshot: null });
  assert.strictEqual(n.isImplicit, true);
});

test('validateNode rejects bad nodeType and missing domains', function () {
  const r = M.validateNode({ nodeType: 'bogus', domains: 'x', inputRefs: [], resourceSnapshot: null, isImplicit: false, resolvedAt: null });
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.length > 0);
});

test('validateNode accepts a valid source node', function () {
  const n = M.createNode({ nodeType: 'source', domains: ['自然科学'], statement: 's', inputRefs: [], resourceSnapshot: { energy: 1, time: 2, money: 3 } });
  const r = M.validateNode(n);
  assert.strictEqual(r.ok, true);
});

test('validateNode rejects negative snapshot values', function () {
  const n = M.createNode({ nodeType: 'source', domains: ['自然科学'], statement: 's', inputRefs: [], resourceSnapshot: { energy: -1, time: 2, money: 3 } });
  const r = M.validateNode(n);
  assert.strictEqual(r.ok, false);
});

test('validateEdgePayload requires relationNote and distinct existing endpoints', function () {
  const r = M.validateEdgePayload({ fromId: 'a', toId: 'a', relationNote: '' }, [{ id: 'a' }]);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.length > 0);
  const r2 = M.validateEdgePayload({ fromId: 'a', toId: 'b', relationNote: '因为' }, [{ id: 'a' }]);
  assert.strictEqual(r2.ok, false);
  assert.ok(r2.errors.some(function (e) { return e.indexOf('toId') !== -1; }));
});

test('createEdge builds standard edge', function () {
  const e = M.createEdge({ fromId: 'a', toId: 'b', relationNote: 'r', isCrossDomain: false });
  assert.strictEqual(e.relationNote, 'r');
  assert.strictEqual(e.isCrossDomain, false);
  assert.ok(e.id && e.createdAt > 0);
});

test('autoCrossDomain compares domain membership', function () {
  const a = { id: 'a', domains: ['自然科学'] };
  const b = { id: 'b', domains: ['医学'] };
  const cross = M.autoCrossDomain({ fromId: 'a', toId: 'b' }, [a, b]);
  assert.strictEqual(cross, true);
  const c = { id: 'c', domains: ['自然科学'] };
  assert.strictEqual(M.autoCrossDomain({ fromId: 'a', toId: 'c' }, [a, c]), false);
});

test('normalizeSnapshot converts arbitrary weights to 100 percent', function () {
  const snap = M.normalizeSnapshot(2, 3, 5);
  assert.strictEqual(snap.energy, 20);
  assert.strictEqual(snap.time, 30);
  assert.strictEqual(snap.money, 50);
});

test('normalizeSnapshot returns null for zero weights', function () {
  assert.strictEqual(M.normalizeSnapshot(0, 0, 0), null);
});

test('normalizeSnapshot sums to 100 after rounding', function () {
  const snap = M.normalizeSnapshot(1, 1, 1);
  assert.ok(Math.abs(snap.energy + snap.time + snap.money - 100) < 0.01);
});

console.log('');
console.log(passed + ' passed, ' + failures.length + ' failed');
if (failures.length) process.exitCode = 1;
