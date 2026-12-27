import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import type { StudyDocument } from '../content-types.ts';
import { parseCollection } from './collection.ts';
import { parseNavigation, parseStudyDocument } from './content.ts';
import { squareCharacters } from './site-vocabulary.ts';
import { parseStrokes, strokesDirectory, strokesFile, strokeTimes } from './strokes.ts';

const collection = parseCollection(await readFile('public/collection.json', 'utf8'));
const { sections } = parseNavigation(await readFile('public/content/navigation.json', 'utf8'));
const documents = await Promise.all(sections.filter(({ kind }) => kind !== 'kanji')
  .map(async ({ file, kind }) => parseStudyDocument(await readFile(`public/${file}`, 'utf8'), kind as StudyDocument['kind'])));
const characters = squareCharacters(collection, documents);
const strokesOf = async (character: string) => parseStrokes(await readFile(`public/${strokesDirectory}/${strokesFile(character)}`, 'utf8'), character);

test('every character of the squares has its strokes, and no file is left over', async () => {
  for (const character of characters) await strokesOf(character);
  assert.deepEqual((await readdir(`public/${strokesDirectory}`)).filter((file) => file.endsWith('.json')).sort(), characters.map(strokesFile).sort());
});

test('each character has the strokes that it is taught with', async () => {
  const counts = { 一: 1, 九: 2, 口: 3, 水: 4, 右: 5, 糸: 6, 花: 7, 雨: 8, 草: 9, 校: 10, 森: 12, 入: 2, 女: 3, 金: 8, 個: 10, 時: 10, 庭: 10, 色: 6, 前: 9,
    飲: 12, 話: 13, 書: 10, 心: 4, あ: 3, き: 4, さ: 3, な: 4, ふ: 4, む: 3, を: 3, ぱ: 4, シ: 3, ネ: 4, ヲ: 3, ー: 1 };
  for (const [character, count] of Object.entries(counts)) assert.equal((await strokesOf(character)).strokes.length, count, character);
});

test('the strokes of a kanji write all of its shapes', async () => {
  for (const character of characters) {
    const { shapes, strokes } = await strokesOf(character);
    assert.deepEqual([...new Set(strokes.flatMap((stroke) => stroke.shapes))].sort((a, b) => a - b), shapes.map((_, index) => index), character);
  }
});

test('the stroke order is the Japanese one where it is easy to get wrong', async () => {
  // Where each line starts, from the left and from the top.
  const starts = async (character: string) => (await strokesOf(character)).strokes.map(({ line }) => line.slice(1).split('L')[0].split(' ').map(Number));
  const wide = async (character: string, index: number) => {
    const points = (await strokesOf(character)).strokes[index].line.slice(1).split('L').map((point) => point.split(' ').map(Number));
    return Math.abs(points.at(-1)![0] - points[0][0]) > Math.abs(points.at(-1)![1] - points[0][1]);
  };
  // 右 starts with its falling stroke and 左 with its horizontal one; 上 starts with the vertical one.
  assert.equal(await wide('右', 0), false);
  assert.equal(await wide('左', 0), true);
  assert.equal(await wide('上', 0), false);
  // 王: horizontal, vertical, horizontal, horizontal.
  assert.deepEqual(await Promise.all([0, 1, 2, 3].map((index) => wide('王', index))), [true, false, true, true]);
  // In 前 the left side comes before the top, which belongs to the next stroke.
  assert.equal(await wide('前', 3), false);
  assert.ok((await starts('前'))[3][0] < 200);
  // 小 and 水 start in the middle, 火 with its left dot.
  for (const character of ['小', '水']) assert.ok(Math.abs((await starts(character))[0][0] - 500) < 100, character);
  assert.ok((await starts('火'))[0][0] < 300);
});

test('the strokes follow each other, and none takes more than about three seconds', async () => {
  for (const character of characters) {
    const times = strokeTimes((await strokesOf(character)).strokes);
    times.forEach(({ at, seconds }, index) => {
      assert.ok(seconds > .05, character);
      if (index > 0) assert.ok(at >= times[index - 1].at + times[index - 1].seconds, character);
    });
    assert.ok(times.at(-1)!.at + times.at(-1)!.seconds <= 3.3, character);
  }
});

test('pressed, the strokes go at half the speed or slower, one after another', async () => {
  for (const character of characters) {
    const { strokes } = await strokesOf(character);
    const [quick, slow] = [strokeTimes(strokes), strokeTimes(strokes, true)];
    slow.forEach(({ at, seconds }, index) => {
      assert.ok(seconds >= 2 * quick[index].seconds, character);
      if (index > 0) assert.ok(at >= slow[index - 1].at + slow[index - 1].seconds + .2, character);
    });
  }
});

test('strokes of another kanji, or that are not paths, are rejected', () => {
  const data = { kanji: '一', shapes: ['M0 0L10 0L10 10Z'], strokes: [{ line: 'M0 0L10 0', width: 20, length: 10, shapes: [0] }] };
  assert.equal(parseStrokes(JSON.stringify(data), '一').strokes.length, 1);
  assert.throws(() => parseStrokes(JSON.stringify(data), '二'));
  assert.throws(() => parseStrokes(JSON.stringify({ ...data, shapes: ['"><script>'] }), '一'));
  assert.throws(() => parseStrokes(JSON.stringify({ ...data, strokes: [{ ...data.strokes[0], shapes: [1] }] }), '一'));
});
