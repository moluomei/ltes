/* ==========================================================================
   LTES M0 — store.test.js
   Zero-dependency tests for js/store.js (defaults, deserialize, export).
   Run with: node tests/store.test.js
   ========================================================================== */
'use strict';

const assert = require('assert');
const path = require('path');

global.window = global;
require(path.join(__dirname, '..', 'js', 'util.js'));
require(path.join(__dirname, '..', 'js', 'model.js'));
require(path.join(__dirname, '..', 'js', 'store.js'));

const S = global.LTES.Store;

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; console.log('ok   - ' + name); }
  catch (error) { failures.push({ name: name, error: error }); console.log('FAIL - ' + name); console.log('       ' + error.message); }
}

test('defaultState has the locked defaults', function () {
  const st = S.defaultState();
  assert.strictEqual(st.settings.domainWeightDefaults.source, 1);
  assert.strictEqual(st.settings.domainWeightDefaults.acquisition, 3);
  assert.strictEqual(st.settings.domainWeightDefaults.output, 2);
  assert.strictEqual(st.settings.implicitWeight, 0.1);
  assert.deepStrictEqual(st.settings.pivotThresholds, { edgeCount: 2, crossDomainEdgeCount: 1, citedByCount: 1 });
  assert.strictEqual(st.settings.layoutSpread, 'balanced');
  assert.strictEqual(st.ui.view, 'main');
});

test('deserialize rejects edge without relationNote', function () {
  const json = { data: { nodes: [], edges: [{ id: 'e', fromId: 'a', toId: 'b', relationNote: '' }], settings: {} } };
  assert.throws(function () { S.deserialize(json); });
});

test('deserialize rejects edge referencing missing node', function () {
  const json = { data: { nodes: [], edges: [{ id: 'e', fromId: 'a', toId: 'b', relationNote: 'r' }], settings: {} } };
  assert.throws(function () { S.deserialize(json); });
});

test('deserialize accepts valid node and edge', function () {
  const json = {
    data: {
      nodes: [
        { id: 'a', nodeType: 'source', domains: ['自然科学'], inputRefs: [], isImplicit: false, resolvedAt: null },
        { id: 'b', nodeType: 'acquisition', domains: ['自然科学'], inputRefs: ['a'], isImplicit: false, resolvedAt: null }
      ],
      edges: [{ id: 'e', fromId: 'a', toId: 'b', relationNote: 'r' }],
      settings: {}
    }
  };
  const parsed = S.deserialize(json);
  assert.strictEqual(parsed.edges.length, 1);
  assert.strictEqual(parsed.edges[0].relationNote, 'r');
});

test('exportState wraps nodes/edges/settings with schema marker', function () {
  const st = S.defaultState();
  const json = S.exportState(st);
  assert.strictEqual(json._schema, 'ltes-m0');
  assert.strictEqual(json.data.nodes.length, 0);
  assert.strictEqual(json.data.edges.length, 0);
});

test('cloneSettings copies nested objects', function () {
  const s = S.defaultState();
  s.settings.domainWeightsByUser = { source: 5 };
  const c = S.cloneSettings(s.settings);
  assert.strictEqual(c.domainWeightsByUser.source, 5);
  c.domainWeightsByUser.source = 9;
  assert.strictEqual(s.settings.domainWeightsByUser.source, 5);
});

console.log('');
console.log(passed + ' passed, ' + failures.length + ' failed');
if (failures.length) process.exitCode = 1;
