import test from 'node:test';
import assert from 'node:assert/strict';
import { fit } from './fuzzy.ts';

/** The word with the typed letters in capitals. */
const marked = (typed: string, word: string) => {
  const found = fit(typed, word);
  return found && `${found.kind} ${[...word].map((letter, index) => (found.at.includes(index) ? letter.toUpperCase() : letter)).join('')}`;
};

test('says how a word fits and which of its letters were typed', () => {
  for (const [typed, word, expected] of [['fuego', 'fuego', 'same FUEGO'], ['fu', 'fuego', 'start FUego'], ['fu', 'saifu', 'inside saiFU'],
    ['fu', 'flauta', 'skipped FlaUta'], ['fu', 'fruta', 'skipped FrUta'], ['mdre', 'madre', 'skipped MaDRE'], ['cmr', 'comer', 'skipped CoMeR'],
    ['escula', 'escuela', 'skipped ESCUeLA'], ['f', 'fuego', 'start Fuego']]) assert.equal(marked(typed, word), expected);
});

test('skips few letters, never the first, and one letter only counts at the start', () => {
  for (const [typed, word] of [['agua', 'antigua'], ['cmr', 'caminar'], ['dre', 'madera'], ['uf', 'fuego'], ['u', 'fuego'], ['fuegos', 'fuego'], ['', 'fuego'], ['fu', '']]) {
    assert.equal(fit(typed, word), null, `${typed}, ${word}`);
  }
});

test('keeps together as many letters as it can, and orders the closest first', () => {
  assert.deepEqual(fit('mara', 'mamara')!.kind, 'inside');
  assert.equal(marked('mra', 'maramra'), 'inside maraMRA');
  assert.equal(marked('coa', 'cocoa'), 'inside coCOA');
  assert.ok(fit('fu', 'fue')!.closeness > fit('fu', 'fuerza')!.closeness);
  assert.ok(fit('fu', 'fruta')!.closeness > fit('fu', 'flauta')!.closeness);
});
