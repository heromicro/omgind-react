import { createMemoryHistory } from 'history';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createPagination, pageSearch } from '../src/utils/urlPagination.ts';

const options = { current: 1, pageSize: 10, pageSizeOptions: [10, 20, 50, 100] };
const { readPagination } = createPagination(createMemoryHistory, options);

test('clean menu URL uses internal defaults without a correction', () => {
  assert.deepEqual(readPagination(''), { current: 1, pageSize: 10, needsCorrection: false });
  assert.deepEqual(readPagination('?page=3&pageSize=20'), {
    current: 3,
    pageSize: 20,
    needsCorrection: false,
  });
  assert.equal(readPagination('?pageSize=50').current, 1);
  assert.equal(readPagination('?page=5').pageSize, 10);
});

test('pagination and full reset preserve repeated unrelated query values', () => {
  const original = '?tag=a%20b&tag=c';
  const page = pageSearch(original, { current: 3, pageSize: 10 });
  assert.equal(page, original + '&page=3&pageSize=10');
  assert.equal(pageSearch(page, { current: 1, pageSize: 50 }), original + '&page=1&pageSize=50');
  assert.equal(pageSearch(page), original);
  assert.equal(pageSearch('?page=1&pageSize=10'), '');
});

test('malformed, duplicate and out-of-policy parameters converge in one correction', () => {
  for (const value of ['', '0', '-1', '1.2', '1e3', 'abc', '9007199254740992', '2&page=3']) {
    const result = readPagination('?page=' + value + '&pageSize=30');
    assert.deepEqual(result, { current: 1, pageSize: 10, needsCorrection: true });
    assert.equal(readPagination(pageSearch('', result)).needsCorrection, false);
  }
});

test('custom defaults and explicit pagination preserve hash, state and history', () => {
  const hash = '#detail=0007&detail=foo:bar';
  const router = createMemoryHistory({
    initialEntries: [
      { pathname: '/projects', search: '?tag=a&tag=b', hash, state: { from: 'menu' } },
    ],
  });
  const pages = createPagination(() => router, { ...options, pageSize: 20 });
  assert.equal(pages.readPagination().pageSize, 20);
  pages.setPagination({ current: 5, pageSize: 20 });
  assert.equal(router.location.search, '?tag=a&tag=b&page=5&pageSize=20');
  assert.equal(pages.readPagination().current, 5);
  pages.setPagination({ current: 5, pageSize: 20 });
  assert.equal(router.index, 1);
  pages.setPagination({ current: 5, pageSize: 50 });
  assert.equal(router.location.search, '?tag=a&tag=b&page=1&pageSize=50');
  pages.resetPagination();
  assert.equal(router.location.search, '?tag=a&tag=b');
  assert.equal(router.location.hash, hash);
  assert.deepEqual(router.location.state, { from: 'menu' });
  router.back();
  assert.equal(pages.readPagination().pageSize, 50);
  router.forward();
  assert.equal(pages.readPagination().pageSize, 20);
});

test('corrections replace invalid and out-of-range pages without pushing', () => {
  const router = createMemoryHistory({ initialEntries: ['/jobs?page=90&pageSize=no#detail=x'] });
  const pages = createPagination(() => router, { ...options, pageSize: 50 });
  pages.correctPagination();
  assert.equal(router.location.search, '?page=90&pageSize=50');
  pages.correctPagination(101);
  assert.equal(router.location.search, '?page=3&pageSize=50');
  const key = router.location.key;
  pages.correctPagination(101);
  assert.equal(router.location.key, key);
  assert.equal(router.index, 0);
  assert.equal(router.location.hash, '#detail=x');
});
