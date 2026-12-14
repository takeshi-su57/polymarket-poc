import assert from 'node:assert/strict';
import { test } from 'node:test';
import { median, ranks, spearman } from '../lib/stats.mjs';

test('ranks average ties', () => {
  assert.deepEqual(ranks([10, 20, 20, 5]), [2, 3.5, 3.5, 1]);
});

test('spearman: monotone = 1, reversed = -1, too few pairs = null', () => {
  assert.equal(spearman([1, 2, 3, 4, 5], [10, 20, 30, 40, 1000]), 1);
  assert.equal(spearman([1, 2, 3, 4, 5], [5, 4, 3, 2, 1]), -1);
  assert.equal(spearman([1, 2, 3], [1, 2, 3]), null);
  assert.equal(spearman([1, 2, 3, 4, 5, NaN], [1, 2, 3, 4, 5, 9]), 1);
});

test('median ignores non-finite values', () => {
  assert.equal(median([3, NaN, 1, 2]), 2);
  assert.equal(median([]), null);
});
