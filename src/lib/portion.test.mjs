import test from 'node:test';
import assert from 'node:assert/strict';
import { containsAyah } from './portion.ts';

test('2:6–55 includes endpoints but excludes old mistakes even on shared pages', () => {
  const range = { start_surah: 2, start_ayah: 6, end_surah: 2, end_ayah: 55 };
  assert.deepEqual([5, 6, 30, 55, 56, 75].filter(a => containsAyah(range, 2, a)), [6, 30, 55]);
  assert.equal(containsAyah(undefined, 2, 75), false);
});
test('cross-surah portions compare ayah numbers only at the corresponding end', () => {
  const range = { start_surah: 2, start_ayah: 285, end_surah: 4, end_ayah: 3 };
  assert.deepEqual([[1,7],[2,284],[2,286],[3,50],[4,3],[4,4],[5,1]].filter(([s,a]) => containsAyah(range,s,a)), [[2,286],[3,50],[4,3]]);
});

test('last page of Al-Baqara through fifth page of Aal-i-Imraan is one six-page portion', async () => {
  const {getPageRange, getPageNumber} = await import('../data/quranPages.ts');
  const range = {start_surah: 2, start_ayah: 283, end_surah: 3, end_ayah: 37};
  assert.equal(getPageRange(49).startAyah, range.start_ayah);
  assert.equal(getPageRange(54).endAyah, range.end_ayah);
  assert.equal(getPageNumber(3,37) - getPageNumber(2,283) + 1, 6);
  assert.deepEqual([[2,282],[2,283],[2,286],[3,1],[3,37],[3,38]].map(([s,a]) => containsAyah(range,s,a)),
    [false,true,true,true,true,false]);
});
