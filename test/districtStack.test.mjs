import { createMemoryHistory } from 'history';
import assert from 'node:assert/strict';
import test from 'node:test';
import { finish, reconcile } from '../src/utils/drawerStack.ts';
import { createDrawerNavigation } from '../src/utils/urlDrawer.ts';

const options = { keys: ['detail', 'edit'], aliases: { 'district.detail': 'detail' }, maxDepth: 3 };
const { getDrawerStack, stackHash } = createDrawerNavigation(createMemoryHistory, options);
const detail = (id) => ({ key: 'detail', id });

test('opaque ordered values round trip without losing repeats or unrelated anchors', () => {
  const ids = ['0001', 'a+b/&=# 空', '0001'];
  const hash = stackHash('#tab&district.detail=old&x=%20', ids.map(detail));
  assert.deepEqual(getDrawerStack(hash), ids.map(detail));
  assert.equal(stackHash(hash, []), '#tab&x=%20');
  assert.deepEqual(getDrawerStack('#other=1&district.detail=&district.detail=0'), [detail('0')]);
  assert.deepEqual(getDrawerStack('#district.detail=%ZZ'), [detail('%ZZ')]);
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

test('old and new links read once and serialize literal colons and escaped delimiters', () => {
  for (const key of ['district.detail', 'detail']) {
    for (const value of ['gn%3A1149361', 'gn:1149361']) {
      const hash = '#' + key + '=' + value;
      assert.deepEqual(getDrawerStack(hash), [detail('gn:1149361')]);
      assert.equal(stackHash(hash, getDrawerStack(hash)), '#detail=gn:1149361');
    }
  }
  const stack = [detail('a:b&=#%+ %3A'), { key: 'edit', id: '0001' }, detail('a:b&=#%+ %3A')];
  const hash = stackHash('', stack);
  assert.equal(hash, '#detail=a:b%26%3D%23%25%2B+%253A&edit=0001&detail=a:b%26%3D%23%25%2B+%253A');
  assert.deepEqual(getDrawerStack(hash), stack);
});

test('seed only supported levels once, cap depth, retain state and unwind in order', () => {
  const router = createMemoryHistory({
    initialEntries: [
      {
        pathname: '/jobs',
        search: '?p=1',
        hash: '#other&detail=&detail=a&edit=b&detail=c&detail=d',
        state: { from: 'menu' },
      },
    ],
  });
  const nav = createDrawerNavigation(() => router, options);
  nav.seedDrawerHistory();
  createDrawerNavigation(() => router, options).seedDrawerHistory();
  nav.openDrawer('detail', 'overflow');
  assert.equal(router.index, 3);
  assert.equal(router.location.hash, '#other&detail=a&edit=b&detail=c');
  router.back();
  nav.seedDrawerHistory();
  assert.equal(router.index, 2);
  router.forward();
  nav.closeDrawer();
  assert.equal(router.location.hash, '#other&detail=a&edit=b');
  nav.closeDrawer();
  nav.openDrawer('detail', 'a');
  nav.openDrawer('unknown', 'x');
  assert.equal(router.index, 1);
  nav.closeDrawer();
  assert.equal(router.location.hash, '#other');
  assert.equal(router.location.search, '?p=1');
  assert.deepEqual(router.location.state, { from: 'menu' });
});

test('unmarked close replaces in place and an unconfigured alias stays unrelated', () => {
  const router = createMemoryHistory({
    initialEntries: ['/else', '/jobs#district.detail=x&detail=007'],
  });
  const nav = createDrawerNavigation(() => router, { keys: ['detail'], maxDepth: 2 });
  assert.deepEqual(nav.getDrawerStack(), [detail('007')]);
  nav.closeDrawer();
  nav.seedDrawerHistory();
  assert.equal(router.index, 1);
  assert.equal(router.location.hash, '#district.detail=x');
  nav.openDrawer('detail', 'job:1');
  nav.openDrawer('detail', 'job:1');
  assert.equal(router.index, 2);
  assert.equal(router.location.hash, '#district.detail=x&detail=job:1');
});
