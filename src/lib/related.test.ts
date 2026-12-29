import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { collectionDocument, kanji } from '../../tests/collection-fixture.ts';
import { counterAudioDirectory, modifierAudioDirectory, verbAudioDirectory } from './audio.ts';
import { kanjiSentencesFile, parseKanjiSentences, parseNavigation, parseStudyDocument, searchContent } from './content.ts';
import { createRelatedIndex, resultLimit, slips, type RelatedEntry, type RelatedResult } from './related.ts';
import { rowDifficultyFilters, type RowDifficultyFilter } from './row-difficulty.ts';
import { createKanjiSearch, normalizeSearch } from './search.ts';

const root = new URL('../../public/', import.meta.url);
const read = (file: string) => readFile(new URL(file, root), 'utf8');
const navigation = parseNavigation(await read('content/navigation.json'));
const audio = new Map([['counters', counterAudioDirectory], ['verbs', verbAudioDirectory], ['modifiers', modifierAudioDirectory]]);
const sections = await Promise.all(navigation.sections.filter((section) => section.kind !== 'kanji')
  .map(async (section) => ({ section, data: parseStudyDocument(await read(section.file), section.kind), audio: audio.get(section.id) })));
const sentences = parseKanjiSentences(await read(kanjiSentencesFile), collectionDocument.kanji.map((entry) => entry.character));
const index = createRelatedIndex({ collection: collectionDocument, sentences, sections });

const written = (query: string) => (index.find(query)?.results ?? []).map(({ entry }) => entry.written);
const first = (query: string) => written(query)[0];
const detail = (query: string, place = 0) => {
  const related = index.find(query)!;
  return related.detail(related.results[place]);
};
const around = (query: string) => detail(query).words.map((entry) => entry.written);
const sentencesFor = (query: string) => detail(query).sentences;
/** The letters of a result that were typed, joined. */
const typedIn = ({ text, marks }: RelatedResult) => normalizeSearch(marks.map((at) => text[at]).join(''));
/** What fits in the first page of the list (search-related.ts). */
const page = 8;
const queries = ['agua', 'comer', 'ver', 'sol', 'casa', 'mizu', '水', 'みず', 'libros', 'roja', 'lunes', 'escuela', 'gato', 'tres', 'papel',
  'pan', 'día', 'grande', 'ir', 'rápido', '本', 'ほん', '食べました', 'beber agua', '学校', 'a', 'か', 'fu', 'cmr', 'hoja'];

test('the first result is the closest of the whole site', () => {
  for (const [query, expected] of [['agua', '水'], ['水', '水'], ['みず', '水'], ['ミズ', '水'], ['comer', '食べます'], ['escuela', '学校'],
    ['libros', '本'], ['roja', '赤い'], ['padres', 'りょうしん'], ['lápices', '鉛筆'], ['lunes', '月よう日'], ['casa', 'いえ'], ['ver', '見ます'],
    ['tren bala', 'しんかんせん'], ['hoja', '〜枚'], ['5', '五'], ['el perro', '犬'], ['grande', '大きい']] as const) assert.equal(first(query), expected, query);
});

test('«fu» is fuego, fuerza and flauta, all in the first page, after its kana', () => {
  const top = written('fu').slice(0, page);
  assert.equal(top[0], 'ふ');
  for (const expected of ['火', '力', '笛', 'サッカー', 'ふね', 'ふゆ']) assert.ok(top.includes(expected), `${expected} in ${top.join(' ')}`);
  // Skipping letters: fruta. Last, but there.
  assert.ok(written('fu').includes('くだもの') && written('fu').indexOf('くだもの') > page);
  assert.equal(new Set(written('fu').slice(0, page)).size, page);
});

test('forgives letters that are missing, and shows the ones that are there', () => {
  assert.deepEqual(written('cmr').slice(0, 3), ['食べます', 'カメラ', '買います']);
  assert.deepEqual(written('mdre'), ['はは', 'おかあさん']);
  const [comer] = index.find('cmr')!.results;
  assert.deepEqual([comer.on, comer.text, [...comer.marks]], ['meaning', 'comer', [0, 2, 4]]);
  const camera = index.find('cmr')!.results[1];
  assert.equal(camera.text, 'cámara');
});

test('the marked letters are always what was typed, with or without accents', () => {
  for (const query of ['fu', 'cmr', 'ver', 'agua', 'arbol', 'sh', 'mizu', 'esc', 'no', 'día', 'かみ', '水', 'ma']) {
    for (const result of index.find(query)!.results) {
      assert.equal(typedIn(result), normalizeSearch(query), `${query}: ${result.entry.written}, ${result.text}`);
      if (result.on === 'written') assert.equal(result.text, result.entry.written);
      if (result.on === 'meaning' && result.entry.kind !== 'counter') assert.ok(result.entry.meaning.endsWith(result.text));
    }
  }
  // Another form of the word: what they share.
  assert.equal(typedIn(index.find('roja')!.results[0]), 'roj');
  assert.equal(typedIn(index.find('libros')!.results[0]), 'libro');
});

test('what was asked for goes before what only has its letters, and there is a limit', () => {
  for (const query of ['ver', 'agua', 'esc', 'ma', 'fu', 'sol', 'mr']) {
    // The last results skip letters: nothing whole comes after them.
    const steps = index.find(query)!.results.map(({ marks }) => Number(marks.some((at, place) => place > 0 && at !== marks[place - 1] + 1)));
    assert.deepEqual(steps, [...steps].sort(), query);
  }
  assert.deepEqual(written('ver').slice(0, 3), ['見ます', '見る', '見']);
  assert.ok(written('ver').includes('みどり') && written('ver').indexOf('みどり') > 2);
  for (const query of ['a', 'c', 's', 'ma', 'sh', 'la']) assert.ok(written(query).length <= resultLimit && written(query).length > 30, query);
  assert.ok(!written('l').slice(0, page).includes('先しゅう'), 'an article is not a beginning');
});

test('goes through the Japanese: the sentences of a verb do not say its infinitive', () => {
  const eating = sentencesFor('comer');
  assert.ok(eating.length > 20);
  assert.ok(eating.every((sentence) => sentence.written.includes('食べ') && !/\bcomer\b/u.test(sentence.meaning)));
  assert.ok(around('comer').includes('食堂'));
  // Both words, though none of the sentences says «beber agua».
  assert.ok(sentencesFor('beber agua')[0].written.includes('水') && sentencesFor('beber agua')[0].written.includes('飲み'));
  assert.deepEqual(written('beber agua').slice(0, 2), ['水', '飲みます']);
  assert.ok(!sentencesFor('ver').some((sentence) => sentence.written.includes('見学') && !/見[まてた]/u.test(sentence.written)));
});

test('romaji, dictionary forms and the usual spelling find the words of the site', () => {
  for (const [query, expected] of [['mizu', '水'], ['gakkou', '学校'], ['taberu', '食べます'], ['食べる', '食べます'], ['のむ', '飲みます'],
    ['kuru', '来ます'], ['食べました', '食べます'], ['水曜日', '水よう日'], ['日本語', '日本ご'], ['ka', 'か'], ['a', 'あ'], ['gakko', '学校'],
    ['gako', '学校'], ['がこう', '学校'], ['kohi', 'コーヒー'], ['shok', '食堂']]) assert.equal(first(query), expected, query);
  assert.deepEqual(written('sh').slice(0, 4), ['し', 'しゃ', 'しゅ', 'しょ']);
  // Five sounds at most before the words: «s» can be eight.
  assert.ok(index.find('s')!.results.slice(0, page).some(({ entry }) => entry.kind !== 'kana'));
  assert.deepEqual([index.find('fune')!.results[0].on, index.find('fune')!.results[0].text], ['sound', 'fune']);
});

test('a slip is corrected, and says so; what the site does not have is not', () => {
  for (const [typed, meant, expected] of [['escula', 'escuela', '学校'], ['agau', 'agua', '水'], ['estudar', 'estudiar', '勉強します'], ['árvol', 'árbol', '木'],
    ['gakkuo', 'gakkou', '学校'], ['mdre', 'madre', 'はは'], ['beber agau', 'beber agua', '水']]) {
    const related = index.find(typed)!;
    assert.deepEqual([related.query, related.corrected, related.results[0].entry.written], [meant, true, expected]);
  }
  for (const query of ['agua', 'agu', 'sh', 'fu', 'cmr', '水曜日', 'beber agua', 'hoja', 'gakko']) assert.deepEqual([index.find(query)!.query, index.find(query)!.corrected], [query, false]);
  for (const query of ['xyzxyz', 'bcdf', 'qqq']) assert.equal(index.find(query), null, query);
  assert.deepEqual(slips('agau', 'agua'), { whole: 1, start: 1 });
  assert.deepEqual(slips('escul', 'escuela'), { whole: 2, start: 1 });
  assert.equal(slips('sol', 'sol').whole, 0);
});

test('every entry that is what was asked for is there, with what tells them apart', () => {
  assert.deepEqual(written('padre').slice(0, 3), ['ちち', 'おとうさん', 'りょうしん']);
  const [chichi, otousan] = index.find('padre')!.results;
  assert.ok(chichi.entry.note && otousan.entry.note && chichi.entry.note !== otousan.entry.note, 'they mean the same: the note tells them apart');
  // Each with its own sentences, and the other one around it.
  assert.ok(detail('padre', 1).sentences.every((sentence) => sentence.written.includes('おとうさん')));
  assert.ok(detail('padre', 0).words.some((entry) => entry.written === 'おとうさん'));
  assert.deepEqual(written('かみ').slice(0, 2), ['かみ', '上']);
});

test('results, words and sentences come once, and the chosen level goes first among equals', () => {
  const once = (entries: readonly RelatedEntry[]) => entries.map((entry) => `${entry.kind}:${entry.written}:${entry.reading}`);
  for (const query of queries) {
    const { results } = index.find(query)!;
    const list = once(results.map(({ entry }) => entry));
    assert.equal(new Set(list).size, list.length, query);
    const words = once(detail(query).words);
    assert.equal(new Set(words).size, words.length, query);
    const said = sentencesFor(query).map((sentence) => sentence.written);
    assert.equal(new Set(said).size, said.length, query);
  }
  assert.ok(around('lunes').slice(0, 6).every((word) => word.endsWith('よう日')));
  const medium = index.find('fu', 'medium')!.results.map(({ entry }) => entry);
  assert.equal(medium[0].written, 'ふ', 'the level does not go before the closest');
  assert.equal(medium[1].difficulty, 'medium');
});

test('each result has its own sentences, which use it, and the blocks that do are marked', () => {
  const related = index.find('fu')!;
  for (const result of related.results.slice(0, page).filter(({ entry }) => entry.kind === 'word')) {
    const { sentences: said, marks } = related.detail(result);
    assert.ok(said.slice(0, 5).every((sentence) => sentence.written.split(' ').some(marks)), result.entry.written);
  }
  assert.ok(related.detail(related.results[0]).sentences.length > 5, 'a kana has the ones of the words that start with it');
  assert.deepEqual('家族と 晩ご飯を 食べます。'.split(' ').map((block) => detail('comer').marks(block)), [false, false, true]);
  assert.deepEqual('この 本は 面白いです。'.split(' ').map((block) => detail('libro').marks(block)), [false, true, false]);
});

test('all there is about a word: its kanji, its words and every sentence that uses it', () => {
  const hard = detail('muzukashi');
  assert.equal(index.find('muzukashi')!.results[0].entry.written, '難しい');
  assert.equal(hard.sentences.length, 17);
  assert.ok(hard.sentences.every((sentence) => sentence.written.includes('難し')));
  assert.deepEqual(detail('escuela').kanji.map((entry) => entry.written), ['学', '校']);
  assert.deepEqual(detail('agua').kanji, [], 'it is the kanji');
  // The same without a search, from its id: an address can ask for it.
  const { entry, detail: alone } = index.about(index.find('muzukashi')!.results[0].entry.id)!;
  assert.equal(entry.written, '難しい');
  assert.deepEqual(alone.sentences.map((sentence) => sentence.file).sort(), hard.sentences.map((sentence) => sentence.file).sort());
  assert.equal(index.about('nothing'), null);
});

test('an entry of a section with two names knows which one is its own', () => {
  assert.equal(index.find('muzukashi')!.results[0].entry.shelf, 'Adjetivos');
  assert.equal(index.find('totemo')!.results[0].entry.shelf, 'Adverbios');
  assert.equal(index.find('comer')!.results[0].entry.shelf, undefined);
});

test('each section counts what it shows for the same search', () => {
  const search = createKanjiSearch(kanji);
  for (const query of queries.filter((item) => item !== 'a')) {
    const counts = index.find(query)!.sections;
    assert.equal(counts.get('kanji'), search(query).length, query);
    for (const { section, data } of sections) assert.equal(counts.get(section.id), searchContent([...data.entries], query).length, `${query}, ${section.id}`);
  }
  // One Latin letter is everywhere.
  assert.deepEqual([...index.find('a')!.sections.keys()], ['kana']);
});

test('a link to a result shows it in its section, at the chosen level or at all of them', () => {
  const search = createKanjiSearch(kanji);
  const shows = (entry: RelatedEntry, query: string) => (entry.section === 'kanji'
    ? search(query).some((row) => row.vocabulary.some((word) => word.written === entry.written))
    : searchContent([...sections.find(({ section }) => section.id === entry.section)!.data.entries], query).some((item) => item.id === entry.id));
  for (const query of queries) {
    const entries = [...index.find(query)!.results.map(({ entry }) => entry), ...detail(query).words];
    for (const entry of entries.filter((item) => item.kind !== 'kanji')) {
      for (const level of Object.keys(rowDifficultyFilters) as RowDifficultyFilter[]) {
        const address = index.addressOf(entry, query, level);
        assert.equal(address.section, entry.section);
        assert.ok(shows(entry, address.query), `${query}: ${entry.written} in ${address.section} with ${address.query}`);
        if (level === 'all') assert.equal(address.everyLevel, false);
        else if (entry.section !== 'kanji' && level !== 'unrated' && entry.kind !== 'kana') assert.equal(address.everyLevel, entry.difficulty !== level);
      }
    }
  }
  const wednesday = detail('agua').words.find((entry) => entry.written === '水よう日')!;
  assert.equal(index.addressOf(wednesday, 'agua', 'all').query, '水よう日');
  assert.equal(index.addressOf(index.find('comer')!.results[0].entry, 'comer', 'hard').query, 'comer');
});

test('a word that only the sentences say leads to whoever says it, and tells so', () => {
  for (const query of ['hoja', 'ropa']) {
    const [result] = index.find(query)!.results;
    assert.equal(result.on, 'sentence', query);
    assert.ok(new RegExp(`\\b${query}`, 'iu').test(detail(query).sentences[0].meaning), query);
  }
});

test('every sentence points to a recording that exists', () => {
  const recordings = new Set(queries.flatMap((query) => sentencesFor(query)).map(({ directory, file }) => `${directory}/${file}`));
  assert.ok(recordings.size > 300);
  for (const file of recordings) assert.ok(existsSync(new URL(`audio/${file}`, root)), file);
});

test('nothing related, and whatever did not load, are not errors', () => {
  for (const query of ['', '  ', 'zzzz', '<b>', '???', '(', '[', '\\']) assert.equal(index.find(query), null, query);
  assert.equal(createRelatedIndex({ sections: [] }).find('agua'), null);
  const alone = createRelatedIndex({ collection: collectionDocument, sections: [] }).find('agua')!;
  assert.equal(alone.results[0].entry.written, '水');
  assert.deepEqual(alone.detail(alone.results[0]).sentences, []);
  assert.deepEqual([...alone.sections.keys()], ['kanji']);
});
