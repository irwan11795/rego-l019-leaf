// L019-virtual-docs: Virtual documents: a ref that stops above rules (a package as an object), variables in refs over
// the rule tree, dynamic dispatch. Its row is in DESIGN.md "Leaves".
//
// The extent of a rule-tree node is the object of its children's documents: a child holding rules contributes its
// rule set's value (a function contributes nothing, an undefined rule is left out), a child holding no rules
// contributes its own extent, so an empty package is {}. A ref whose next segment is an unbound variable ranges
// over that extent merged over the base document at the same path: every key of either document binds the
// variable, the virtual document's value standing where both hold the key, and the rest of the ref walks on
// from the child node and the base child together. A bound segment is dynamic dispatch: it names the child
// node by its value, exactly as a written segment does.

import { writtenKey } from '../compiler/modules.js';
import { evaluate, intercept } from '../core/eval.js';
import { num } from '../core/number.js';
import { defineHook } from '../core/registry.js';
import { isArray, isObject, keyOf, objectOf } from '../core/value.js';
import { baseStep, walkData, walkWithStep } from './eval/lookup.js';
import { mergeDocs, nodeDocument } from './eval/rules.js';

/** The extent of `node`: an object of every child's document, undefined children left out. */
function extent(node, ctx) {
  const pairs = [];
  for (const child of node.children.values()) {
    const value = nodeDocument(child, ctx);
    if (value !== undefined) pairs.push([child.key, value]);
  }
  return objectOf(pairs);
}

defineHook('extent', extent);

// The [key, value] pairs of the base document `base` a variable ranges over, as the store reads it.
function baseEntries(base) {
  if (isArray(base)) return base.map((value, i) => [num(i), value]);
  return isObject(base) ? base.entries() : [];
}

// The keys an unbound segment at `node` ranges over: the extent's keys, then the base document's keys the
// extent does not hold.
function rangeKeys(node, base, ctx) {
  const keys = [];
  const seen = new Set();
  for (const [key] of extent(node, ctx).entries()) {
    seen.add(keyOf(key));
    keys.push(key);
  }
  for (const [key] of baseEntries(base)) {
    if (!seen.has(keyOf(key))) keys.push(key);
  }
  return keys;
}

// The ground `data` paths a `with` mock currently replaces, innermost literal last. A mock replaces its
// whole subtree: at the mock point the walk follows the mock document alone, so no key of the real extent
// below it leaks (L029-with-docs.ex45); above the point, extent and base still merge as usual.
const mockPaths = [];

function* walkVirtual(path, idx, node, base, env, here = []) {
  if (base !== undefined && mockPaths.some((m) => m.length === here.length
    && m.every((key, i) => keyOf(key) === keyOf(here[i])))) {
    yield* walkWithStep(base, path, idx, env, baseStep);
    return;
  }
  if (idx === path.length && node !== undefined) {
    const doc = base !== undefined && node.rules === null
      ? mergeDocs(base, node, env.ctx) : nodeDocument(node, env.ctx);
    if (doc !== undefined) yield [doc, env];
    return;
  }
  const virtual = node !== undefined && (node.rules !== null || node.children.size > 0);
  if (!virtual) {
    yield* walkWithStep(base, path, idx, env, baseStep);
    return;
  }
  if (node.rules !== null) {
    yield* walkData(path, idx, node, base, env);
    return;
  }
  const seg = path[idx];
  if (seg.kind === 'Var' && !env.isBound(seg.name)) {
    for (const key of rangeKeys(node, base, env.ctx)) {
      const child = node.children.get(writtenKey(key));
      const baseChild = base !== undefined ? baseStep(base, key) : undefined;
      yield* walkVirtual(path, idx + 1, child, baseChild, env.bind(seg.name, key), [...here, key]);
    }
    return;
  }
  for (const [key, e] of evaluate(seg, env)) {
    const child = node.children.get(writtenKey(key));
    const baseChild = base !== undefined ? baseStep(base, key) : undefined;
    yield* walkVirtual(path, idx + 1, child, baseChild, e, [...here, key]);
  }
}

// A data ref with an unbound variable segment walks the rule tree here, so the variable ranges over packages
// as well as rules; every other ref is the evaluation core's, unchanged.
intercept('node', 'Ref', (ref, env, next) => {
  const open = ref.head.kind === 'Var' && ref.head.name === 'data' && !env.isBound('data')
    && ref.path.some((seg) => seg.kind === 'Var' && !env.isBound(seg.name));
  return open ? walkVirtual(ref.path, 0, env.ctx.program.tree, env.ctx.data, env) : next();
});

intercept('literal', 'With', (literal, env, next) => {
  const paths = literal.with
    .filter((mod) => mod.target.head.name === 'data'
      && mod.target.path.every((seg) => seg.kind === 'Scalar'))
    .map((mod) => mod.target.path.map((seg) => seg.value));
  if (paths.length === 0) return next();
  return (function* mocked() {
    mockPaths.push(...paths);
    try {
      yield* next();
    } finally {
      mockPaths.length -= paths.length;
    }
  }());
});
