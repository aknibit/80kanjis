import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseStudyDocument } from './validate.ts';
import { loosely, romajiOf, spelledHere } from './romaji.ts';
import { normalizeSearch } from './search.ts';

const read = async (name: string, kind: 'kana' | 'lexicon') =>
  parseStudyDocument(await readFile(new URL(`../../public/content/${name}.json`, import.meta.url), 'utf8'), kind);

test('spells every sound of the kana section and every word as the content does', async () => {
  for (const entry of (await read('kana', 'kana')).entries) if ('hiragana' in entry) assert.equal(romajiOf(entry.hiragana), entry.romaji);
  const plain = (text: string) => normalizeSearch(text).replace(/[\s/'’-]/gu, '');
  // The content writes the particles as they sound: を is o, and は is wa in ふつうは.
  const particles = (text: string) => text.replace('wo', 'o').replace(/^futsuuha$/u, 'futsuuwa');
  const different: string[] = [];
  for (const name of ['verbs', 'modifiers', 'vocabulary']) {
    for (const entry of (await read(name, 'lexicon')).entries) {
      if ('reading' in entry && particles(romajiOf(plain(entry.reading))) !== plain(entry.romaji)) different.push(`${entry.reading} ${entry.romaji} ${romajiOf(plain(entry.reading))}`);
    }
  }
  assert.deepEqual(different, []);
});

test('reads other romanizations, and sounds without their lengths', () => {
  for (const [typed, here] of [['si', 'shi'], ['sya', 'sha'], ['tuti', 'tsuchi'], ['zyuu', 'juu'], ['huyu', 'fuyu'], ['shuchu', 'shuchu'],
    ['shimbun', 'shinbun'], ['matcha', 'maccha'], ['shi', 'shi'], ['tsuki', 'tsuki']]) assert.equal(spelledHere(typed), here);
  for (const typed of ['gakkou', 'gakko', 'gakou', 'gako']) assert.equal(loosely(typed), 'gako');
  assert.equal(loosely('koohii'), loosely('kohi'));
  assert.equal(romajiOf('かれー'), 'karee');
  assert.equal(romajiOf('ふぉーくとぱーてぃー'), 'fookutopaatii');
});
