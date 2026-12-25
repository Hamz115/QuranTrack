import assert from 'node:assert/strict';
import { sameMistakePosition, showWholeWordHighlight } from './mistake-selection.ts';

const word = { surah_number: 1, ayah_number: 1, word_index: 0 };
const whole = { ...word, char_index: null };
const first = { ...word, char_index: 0 };
const second = { ...word, char_index: 2 };
const haraka = { ...word, char_index: 1 };
const rows = [];
function mark(position) {
  const existing = rows.find(row => sameMistakePosition(row, position));
  if (existing) existing.count++;
  else rows.push({ ...position, count: 1 });
}
// Whole word → letter: two distinct records and only the precise part highlighted.
mark(whole);
mark(first);
assert.equal(rows.length, 2);
assert.equal(rows[0].count, 1);
assert.equal(rows[1].count, 1);
assert.equal(showWholeWordHighlight(true, 1), false);
// Same letter again: increment only that letter; don't increment the whole word.
mark(first);
assert.equal(rows.length, 2);
assert.equal(rows[0].count, 1);
assert.equal(rows[1].count, 2);
// Another letter, haraka, then whole word again stay independent.
mark(second);
mark(haraka);
mark(whole);
assert.deepEqual(rows.map(row => row.count), [2, 2, 1, 1]);
assert.equal(showWholeWordHighlight(false, 2), true);
assert.equal(sameMistakePosition(first, { ...word, char_index: null }), false);
assert.equal(sameMistakePosition(first, { ...word, char_index: undefined }), false);
console.log('Mistake selection sequence tests passed');
