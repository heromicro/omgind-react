import assert from 'node:assert/strict';
import test from 'node:test';
import {
  finish,
  parseStack,
  reconcile,
  stackHash,
} from '../src/pages/system/District/districtStack.ts';

test('opaque ordered values round trip without losing repeats or unrelated anchors', () => {
  const ids = ['0001', 'a+b/&=# 空', '0001'];
  const hash = stackHash('#tab&district.detail=old&x=%20', ids);
  assert.deepEqual(parseStack(hash), ids);
  assert.equal(stackHash(hash, []), '#tab&x=%20');
  assert.deepEqual(parseStack('#other=1&district.detail=&district.detail=0'), ['0']);
  assert.deepEqual(parseStack('#district.detail=%ZZ'), ['%ZZ']);
});

test('deep link advances exactly one level per completed opening', () => {
  const target = ['a', 'b', 'c'];
  let state = { ids: [], phase: 'idle' };
  for (let depth = 1; depth <= target.length; depth += 1) {
    state = reconcile(state, target);
    assert.deepEqual(state, { ids: target.slice(0, depth), phase: 'opening' });
    assert.equal(reconcile(state, target), state);
    state = finish(state, true);
  }
  assert.equal(reconcile(state, target), state);
});

test('interrupted restoration closes only the divergent suffix, then follows latest target', () => {
  const opening = reconcile({ ids: ['a'], phase: 'idle' }, ['a', 'b', 'c']);
  assert.equal(reconcile(opening, []), opening);
  const closing = reconcile(finish(opening, true), ['a', 'd']);
  assert.deepEqual(closing, { ids: ['a', 'b'], phase: 'closing' });
  assert.equal(finish(closing, true), closing);
  assert.equal(reconcile(closing, ['a', 'b']), closing);
  assert.deepEqual(reconcile(finish(closing, false), ['a', 'b']), opening);
});
