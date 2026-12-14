// L019-virtual-docs: virtual documents (DESIGN.md "Rules and documents"). Expected outcomes are OPA v1.23.0's.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const bindings = (query, modules, data) => JSON.parse(rego({ query, modules, data }))
  .map((row) => JSON.stringify(row.bindings ?? {})).sort();

test('a package as an object', () => {
  assert.deepEqual(bindings('x = data.a', ['package a.b\np := 1\n', 'package a.c\nq := 2\n']),
    ['{"x":{"b":{"p":1},"c":{"q":2}}}']);
  assert.deepEqual(bindings('x = data.a', ['package a.b\n']), ['{"x":{"b":{}}}']);
  assert.deepEqual(bindings('x = data.a', ['package a\np := 1 if false\nq := 2\n']), ['{"x":{"q":2}}']);
  assert.deepEqual(bindings('x = data.a', ['package a\nf(x) := x\np := 1\n']), ['{"x":{"p":1}}']);
});

test('variables in refs over the rule tree', () => {
  const modules = ['package a.b\np := 1\n', 'package a.c\nq := 2\n'];
  assert.deepEqual(bindings('data.a[k] = v', modules), ['{"k":"b","v":{"p":1}}', '{"k":"c","v":{"q":2}}']);
  assert.deepEqual(bindings('data[k] = v', modules), ['{"k":"a","v":{"b":{"p":1},"c":{"q":2}}}']);
  assert.deepEqual(bindings('data.a[k][j] = v', modules),
    ['{"j":"p","k":"b","v":1}', '{"j":"q","k":"c","v":2}']);
  assert.deepEqual(bindings('data.a[k] = v', ['package a.b\n']), ['{"k":"b","v":{}}']);
  assert.deepEqual(bindings('data.a[k] = v', ['package a\np := 1 if false\nq := 2\n']), ['{"k":"q","v":2}']);
});

test('dynamic dispatch and the base document beside the rules', () => {
  const modules = ['package a.b\np := 1\n', 'package a.c\nq := 2\n'];
  assert.deepEqual(bindings('k := "b"; x = data.a[k]', modules), ['{"k":"b","x":{"p":1}}']);
  assert.deepEqual(bindings('data.a[k] = v', ['package a\np := 1\n'], '{"a":{"z":9}}'),
    ['{"k":"p","v":1}', '{"k":"z","v":9}']);
  assert.deepEqual(bindings('data.a[k][j] = v', ['package a.b\np := 1\n'], '{"a":{"z":{"y":9}}}'),
    ['{"j":"p","k":"b","v":1}', '{"j":"y","k":"z","v":9}']);
});

test('a with mock at a rule replaces it, no real key leaks (L029-with-docs.ex45)', () => {
  const modules = ['package generated\nq["a"] := 1\nq["b"] := 2\n'
    + 'p[x] := y if { data.generated.q[x] = y with data.generated.q as {"a": 3, "c": 4} }\n'];
  assert.deepEqual(bindings('data.generated.p = x', modules, '{}'), ['{"x":{"a":3,"c":4}}']);
});
