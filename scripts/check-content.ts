import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { kanjiSentencesFile, parseKanjiSentences, parseNavigation, parseStudyDocument } from '../src/lib/content.ts';
import { parseCollection } from '../src/lib/collection.ts';
import { audioProblems, sectionAudio, sentenceAudio, sentenceAudioDirectory, wordAudio, wordAudioDirectory, type AudioEntry, type SpokenText } from '../src/lib/audio.ts';
import { parseStrokes, strokesDirectory, strokesFile } from '../src/lib/strokes.ts';
import { createSiteVocabulary } from '../src/lib/sentence-words.ts';
import { exampleProblems, kanjiSentenceProblems, levelProblems, sentenceLevels, squareCharacters, wordLinks } from '../src/lib/site-vocabulary.ts';
import type { CounterDocument, LexiconDocument, StudyDocument } from '../src/content-types.ts';
import type { CollectionDocument } from '../src/types.ts';

const root = new URL('../public/', import.meta.url);
const navigation = parseNavigation(await readFile(new URL('content/navigation.json', root), 'utf8'));
const referenced = new Set(['navigation.json', 'study.schema.json']);
let collection: CollectionDocument | undefined;
const documents: StudyDocument[] = [];
const entryIds = new Set<string>();
/** How many of a list are of each level; none of the kana has one. */
function levels(items: readonly object[]): string {
  const count = (level: string) => items.filter((item) => 'difficulty' in item && item.difficulty === level).length;
  const [easy, medium, hard] = ['easy', 'medium', 'hard'].map(count);
  return easy + medium + hard === 0 ? '' : ` (${easy} fáciles, ${medium} medias y ${hard} difíciles)`;
}
for (const section of navigation.sections) {
  const input = await readFile(new URL(section.file, root), 'utf8');
  if (section.kind === 'kanji') {
    const data = parseCollection(input);
    collection = data;
    console.log(`${section.label}: ${data.kanji.length} kanji${levels(data.kanji).replace('medias', 'medios')}, ${data.vocabulary.length} palabras${levels(data.vocabulary)}.`);
  } else {
    const data = parseStudyDocument(input, section.kind);
    documents.push(data);
    // The search and the addresses (?word=) find an entry by its id, without its section.
    for (const { id } of data.entries) {
      if (entryIds.has(id)) throw new Error(`Dos secciones tienen una entrada con el id ${id}.`);
      entryIds.add(id);
    }
    referenced.add(section.file.slice('content/'.length));
    console.log(`${section.label}: ${data.entries.length} entradas${levels(data.entries)}, ${data.sources.length} fuentes.`);
  }
}

// Every context of the site, the kanji sentences and the examples of the sections, only uses words of the site,
// with their readings.
if (!collection) throw new Error('Falta la colección de kanji.');
const counters = documents.find((data): data is CounterDocument => data.kind === 'counters');
if (!counters) throw new Error('Faltan los contadores, que también cuentan como vocabulario de las frases.');
const lexicons = documents.filter((data): data is LexiconDocument => data.kind === 'lexicon');
const { problems: linkIssues, apart } = wordLinks(collection, lexicons);
if (linkIssues.length > 0) throw new Error(`Palabras en dos sitios (${linkIssues.length}):\n${linkIssues.join('\n')}`);
if (apart.length > 0) console.log(`La misma palabra con dos dificultades (${apart.length}):\n${apart.map((line) => `  ${line}`).join('\n')}`);
const vocabulary = createSiteVocabulary(collection, lexicons, counters);
const sentences = parseKanjiSentences(await readFile(new URL(kanjiSentencesFile, root), 'utf8'), collection.kanji.map((entry) => entry.character));
referenced.add(kanjiSentencesFile.slice('content/'.length));
const problems = kanjiSentenceProblems(sentences, collection, vocabulary);
if (problems.length > 0) throw new Error(`Frases de los kanji:\n${problems.join('\n')}`);
console.log(`Frases de los kanji: ${sentences.entries.length} kanji, ${sentences.entries.length * 6} frases.`);
// What the squares show, the kanji that open and the words of the search, is written stroke by stroke.
const writable = squareCharacters(collection, documents);
for (const character of writable) {
  const input = await readFile(new URL(`${strokesDirectory}/${strokesFile(character)}`, root), 'utf8')
    .catch(() => { throw new Error(`Faltan los trazos de ${character}. Ejecuta npm run strokes.`); });
  parseStrokes(input, character);
}
console.log(`Trazos: ${writable.length} caracteres.`);
// Each word, each kanji sentence and each sentence of the counters, the verbs, the adjectives and the adverbs has an
// audio generated from its current text and reading: the page shows the button without asking first.
async function checkAudio(label: string, directory: string, expected: readonly SpokenText[]) {
  const audioRoot = new URL(`audio/${directory}/`, root);
  const generation = JSON.parse(await readFile(new URL('generation.json', audioRoot), 'utf8')
    .catch(() => { throw new Error(`Falta el audio de ${label} (public/audio/${directory}/). Ejecuta npm run audio.`); })) as { entries: AudioEntry[] };
  const hashes = new Map(await Promise.all((await readdir(audioRoot)).filter((file) => file !== 'generation.json')
    .map(async (file) => [file, createHash('sha256').update(await readFile(new URL(file, audioRoot))).digest('hex')] as const)));
  const issues = audioProblems(expected, generation.entries, hashes);
  if (issues.length > 0) throw new Error(`Audio de ${label} (${issues.length}). Ejecuta npm run audio:\n${issues.join('\n')}`);
  console.log(`Audio de ${label}: ${hashes.size} archivos, uno por cada una.`);
}
await checkAudio('las palabras de los kanji', wordAudioDirectory, wordAudio(collection.vocabulary));
await checkAudio('las frases de los kanji', sentenceAudioDirectory, sentenceAudio(sentences));
const audioDirectories = new Set([wordAudioDirectory, sentenceAudioDirectory]);
for (const [index, section] of navigation.sections.filter((item) => item.kind !== 'kanji').entries()) {
  const spoken = sectionAudio(documents[index]);
  if (section.audio) {
    audioDirectories.add(section.audio);
    await checkAudio(section.label, section.audio, spoken);
  } else if (spoken.length > 0) throw new Error(`${section.label} tiene frases: declara su carpeta de audio en navigation.json.`);
}
for (const item of await readdir(new URL('audio/', root), { withFileTypes: true })) {
  if (item.isDirectory() && !audioDirectories.has(item.name)) throw new Error(`Ninguna sección usa la carpeta de audio ${item.name}.`);
}
const exampleIssues = exampleProblems(lexicons, counters, vocabulary);
if (exampleIssues.length > 0) throw new Error(`Ejemplos de las secciones (${exampleIssues.length}):\n${exampleIssues.join('\n')}`);
console.log('Ejemplos de las secciones: solo usan palabras de la web.');
// Each context only uses words as easy as what it illustrates, or easier.
const levelIssues = levelProblems(collection, lexicons, counters, sentences, vocabulary);
if (levelIssues.length > 0) throw new Error(`Frases con palabras más difíciles que lo que muestran (${levelIssues.length}):\n${levelIssues.join('\n')}`);
console.log('Niveles: cada frase usa palabras de la dificultad de lo que muestra o más fáciles.');
// And it says how hard it is: at least as its hardest word.
const { counts, problems: tooEasy, adjusted } = sentenceLevels(lexicons, counters, sentences, vocabulary);
if (tooEasy.length > 0) throw new Error(`Frases con una dificultad menor que la de sus palabras (${tooEasy.length}):\n${tooEasy.join('\n')}`);
console.log(`Dificultad de las frases: ${counts.easy} fáciles, ${counts.medium} medias y ${counts.hard} difíciles.`);
if (adjusted.length > 0) console.log(`Ajustadas a mano (${adjusted.length}):\n${adjusted.map((line) => `  ${line}`).join('\n')}`);

const contentFiles = (await readdir(new URL('content/', root))).filter((file) => file.endsWith('.json'));
for (const file of contentFiles) {
  if (!referenced.has(file)) throw new Error(`Archivo de contenido sin sección: ${file}.`);
}

// The self-hosted fonts only carry these characters. Reads the same files as scripts/subset-fonts.py.
const subset = new Set(await readFile(new URL('../src/fonts/characters.txt', import.meta.url), 'utf8'));
const missing = new Set<string>();
const cover = (text: string) => { for (const char of text) if (!/\p{C}/u.test(char) && !subset.has(char)) missing.add(char); };
const strings = (value: unknown): string[] => typeof value === 'string' ? [value]
  : Array.isArray(value) ? value.flatMap(strings)
  : value !== null && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
for (const file of ['collection.json', ...contentFiles.filter((file) => file !== 'study.schema.json').map((file) => `content/${file}`)]) {
  strings(JSON.parse(await readFile(new URL(file, root), 'utf8'))).forEach(cover);
}
const sourceFiles = (await readdir(new URL('../src/', import.meta.url), { recursive: true }))
  .filter((file) => file === 'style.css' || (file.endsWith('.ts') && !file.endsWith('.test.ts')));
for (const file of ['../index.html', ...sourceFiles]) cover(await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8'));
if (missing.size > 0) throw new Error(`Las fuentes no incluyen: ${[...missing].join(' ')}. Ejecuta npm run fonts.`);
console.log('Contenido válido: versiones, campos, IDs, fuentes, grupos, lecturas, referencias, frases de los kanji, su audio y cobertura tipográfica.');
