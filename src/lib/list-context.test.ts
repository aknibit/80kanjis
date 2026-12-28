import test from 'node:test';
import assert from 'node:assert/strict';
import { contextText, isNarrowed } from '../list-context.ts';

test('says what the arrows go through: all, a level, a search or both', () => {
  for (const [context, expected] of [
    [{ what: 'Los 80 kanji', level: 'all', query: '' }, 'Los 80 kanji'],
    [{ what: 'Kanjis', level: 'easy' }, 'Kanjis de dificultad Fácil'],
    [{ what: 'Kanjis', level: 'unrated' }, 'Kanjis de dificultad Sin completar'],
    [{ what: 'Kanjis', query: 'agua' }, 'Kanjis con «agua»'],
    [{ what: 'Kanjis', level: 'medium', query: 'agua' }, 'Kanjis de dificultad Medio con «agua»'],
    [{ what: 'Resultados de', query: 'fu' }, 'Resultados de «fu»'],
    [{ what: 'Resultados', level: 'easy', query: 'fu' }, 'Resultados de dificultad Fácil con «fu»'],
  ] as const) assert.equal(contextText(context), expected);
  assert.equal(isNarrowed({ what: 'Los 80 kanji', level: 'all', query: '' }), false);
  assert.equal(isNarrowed({ what: 'Kanjis', level: 'hard' }), true);
  assert.equal(isNarrowed({ what: 'Kanjis', query: 'agua' }), true);
});
