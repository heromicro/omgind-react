import assert from 'node:assert/strict';
import test from 'node:test';
import { pageSearch, readPagination } from '../src/pages/system/District/districtPagination.ts';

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
