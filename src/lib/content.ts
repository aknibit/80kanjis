import type { ContentEntry, ContentExample, ContentKind, CounterExample, ExampleForm, Inflection, KanjiSentencesDocument, NavigationDocument, NavigationSection, StudyDocument } from '../content-types.ts';
import type { Difficulty } from '../types.ts';
import { sentenceAudioDirectory, wordAudioDirectory } from './audio.ts';
import { romajiOf } from './romaji.ts';
import { normalizeSearch } from './search.ts';

type RecordValue = Record<string, unknown>;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const kanaReading = /^[ぁ-ゖー\s／/]+$/u;
// Example sentences are read in kana: hiragana, katakana for loanwords, spaces and punctuation, never kanji.
// The full-width comma, question and exclamation marks are escaped: the font subset reads literal characters,
// so it only includes them once the content uses them.
const sentenceReading = /^[ぁ-ゖァ-ヶー\s\u3001。\uff1f\uff01]+$/u;
const sentenceEnd = /(?<=[。\uff1f\uff01])/u;

/** The order in which a conjugating entry shows its examples: present above past, affirmative before negative. */
/** The order of the course, which the examples follow: affirmative present and past, then negative present and past. */
export const exampleForms: readonly ExampleForm[] = ['present-affirmative', 'past-affirmative', 'present-negative', 'past-negative'];
const inflections: readonly Inflection[] = ['i-adjective', 'na-adjective', 'verb'];
export const difficulties: readonly Difficulty[] = ['easy', 'medium', 'hard'];

/**
 * The polite form as the course teaches it: たのしいです, たのしくないです, たのしかったです, たのしくなかったです,
 * べんりです, べんりではありません, べんりでした, べんりではありませんでした, and 起きます, 起きました, 起きません,
 * 起きませんでした. いい conjugates from よい: よくないです.
 */
export function politeForm(word: string, inflection: Inflection, form: ExampleForm): string {
  if (inflection === 'verb') {
    return word.replace(/ます$/u, '') + { 'present-affirmative': 'ます', 'past-affirmative': 'ました', 'present-negative': 'ません',
      'past-negative': 'ませんでした' }[form];
  }
  if (inflection === 'na-adjective') {
    return word + { 'present-affirmative': 'です', 'present-negative': 'ではありません', 'past-affirmative': 'でした',
      'past-negative': 'ではありませんでした' }[form];
  }
  if (form === 'present-affirmative') return `${word}です`;
  const stem = word.replace(/いい$/u, 'よい').slice(0, -1);
  return stem + { 'present-negative': 'くないです', 'past-affirmative': 'かったです', 'past-negative': 'くなかったです' }[form];
}

/**
 * The blocks of an example that say its entry, to make them stand out: the form that closes it (静かでは ありません,
 * 写真を 撮りました) or, for an entry that does not conjugate, the word itself (とても).
 */
export function entryBlocks(written: string, { written: sentence, form }: Pick<ContentExample, 'written' | 'form'>, inflection?: Inflection): ReadonlySet<string> {
  const words = written.replace(/\s/gu, '').split('／');
  const blocks = sentence.split(/\s+/u);
  if (!inflection || !form) return new Set(blocks.filter((block) => words.some((word) => block.startsWith(word))));
  const solid = blocks.join('').replace(/\p{P}+$/u, '');
  let left = Math.max(0, ...words.map((word) => politeForm(word, inflection, form)).filter((ending) => solid.endsWith(ending)).map((ending) => ending.length));
  const found = new Set<string>();
  for (const block of blocks.reverse()) {
    if (left <= 0) break;
    found.add(block);
    left -= block.replace(/\p{P}+$/u, '').length;
  }
  return found;
}

/** The form closes one of the sentences, so べんりではありません does not match べんりではありませんでした. */
function endsWithForm(sentence: string, words: string, inflection: Inflection, form: ExampleForm): boolean {
  // Katakana may stay in a reading (テニスを しました), so both sides compare in hiragana.
  const kana = (text: string) => text.replace(/\s/gu, '').replace(/[ァ-ヶ]/gu, (character) => String.fromCharCode(character.charCodeAt(0) - 0x60));
  const clauses = kana(sentence).split(sentenceEnd).map((clause) => clause.replace(/[。\uff1f\uff01]$/u, ''));
  return kana(words).split('／').some((word) => clauses.some((clause) => clause.endsWith(kana(politeForm(word, inflection, form)))));
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function record(value: unknown, required: readonly string[], optional: readonly string[] = []): RecordValue {
  check(typeof value === 'object' && value !== null && !Array.isArray(value), 'Se esperaba un objeto de contenido.');
  const item = value as RecordValue;
  check(required.every((key) => Object.hasOwn(item, key)), `Faltan campos obligatorios: ${required.join(', ')}.`);
  check(Object.keys(item).every((key) => required.includes(key) || optional.includes(key)), 'Hay campos de contenido desconocidos.');
  return item;
}

function text(value: unknown): asserts value is string {
  check(typeof value === 'string' && value.trim().length > 0, 'Hay un texto vacío o no válido.');
}

function id(value: unknown): asserts value is string {
  text(value);
  check(slug.test(value), `Identificador no válido: ${value}.`);
}

function array(value: unknown, min = 0): asserts value is unknown[] {
  check(Array.isArray(value) && value.length >= min && value.length <= 5000, 'Lista de contenido vacía o no válida.');
}

/** The level of a sentence. That it is not easier than its words is checked before publishing (site-vocabulary.ts). */
function sentenceLevel(example: RecordValue): void {
  check(difficulties.includes(example.difficulty as Difficulty), `Dificultad desconocida en la frase «${example.written}».`);
}

/** The samples of a guide or, with `leveled`, the sentences of an entry or a kanji, which also say how hard they are. */
function examples(value: unknown, { withForms = false, leveled = false } = {}): ContentExample[] {
  array(value, 1);
  return value.map((item) => {
    const example = record(item, ['written', 'reading', 'meaning', ...(leveled ? ['difficulty'] : [])], withForms ? ['form'] : []);
    if (leveled) sentenceLevel(example);
    text(example.written); text(example.reading); text(example.meaning);
    check(sentenceReading.test(example.reading), 'La lectura de un ejemplo debe estar en kana.');
    check(example.form === undefined || exampleForms.includes(example.form as ExampleForm), 'Forma de ejemplo desconocida.');
    return { written: example.written, reading: example.reading, meaning: example.meaning, form: example.form as ExampleForm | undefined };
  });
}

/**
 * The example or sentence of a counter form or question writes that form and reads it with one of its readings, in
 * the same blocks: 一本の 鉛筆 / いっぽんの えんぴつ for 一本, 鉛筆は 何本 ありますか。 for 何本. A sentence is complete:
 * it ends with 。, ？ or ！, and says how hard it is.
 */
function counterExample(value: unknown, written: string, readings: readonly string[], complete = false): CounterExample {
  const example = record(value, ['written', 'reading', 'meaning', ...(complete ? ['difficulty'] : [])]);
  if (complete) sentenceLevel(example);
  text(example.written); text(example.reading); text(example.meaning);
  check(sentenceReading.test(example.reading), 'La lectura de un ejemplo debe estar en kana.');
  check(!complete || (/[。\uff1f\uff01]$/u.test(example.written) && /[。\uff1f\uff01]$/u.test(example.reading)),
    `La frase «${example.written}» debe estar completa y terminar en punto.`);
  const blocks = (sentence: string) => sentence.trim().split(/\s+/u).length;
  check(blocks(example.written) === blocks(example.reading), `La lectura de «${example.written}» no tiene los mismos bloques.`);
  const solidReading = example.reading.replace(/\s/gu, '');
  check(example.written.replace(/\s/gu, '').includes(written) && readings.some((reading) => solidReading.includes(reading)),
    `El ejemplo «${example.written}» no usa ${written} con su lectura.`);
  return { written: example.written, reading: example.reading, meaning: example.meaning };
}

function texts(value: unknown, min = 0): asserts value is string[] {
  array(value, min);
  value.forEach(text);
}

function unique(value: unknown[], field = 'id'): void {
  const values = value.map((item) => (item as RecordValue)[field]);
  check(new Set(values).size === values.length, `Hay valores repetidos de ${field}.`);
}

function parse(text: string): unknown {
  check(text.length <= 2_000_000, 'El archivo de contenido es demasiado grande.');
  try { return JSON.parse(text) as unknown; }
  catch { throw new Error('El archivo no contiene JSON válido.'); }
}

function isKind(value: unknown): value is ContentKind {
  return value === 'counters' || value === 'kana' || value === 'lexicon';
}

function https(value: unknown): void {
  text(value);
  check(new URL(value).protocol === 'https:', 'La referencia debe usar HTTPS.');
}

export function parseNavigation(input: string): NavigationDocument {
  const data = record(parse(input), ['version', 'sections'], ['$schema']);
  if (data.$schema !== undefined) text(data.$schema);
  check(data.version === 1, 'Versión de navegación no compatible.');
  array(data.sections, 1);
  for (const value of data.sections) {
    const section = record(value, ['id', 'label', 'kind', 'file'], ['placement', 'layout', 'audio']);
    id(section.id); text(section.label); text(section.file);
    check(section.placement === undefined || section.placement === 'primary' || section.placement === 'support', 'Ubicación de menú no válida.');
    check(section.layout === undefined || (section.layout === 'cards' && section.kind === 'lexicon'), 'Solo las secciones léxicas admiten la presentación en fichas.');
    if (section.audio !== undefined) {
      id(section.audio);
      // Those two are the words and the sentences of the kanji.
      check((section.kind === 'counters' || section.kind === 'lexicon') && section.audio !== wordAudioDirectory && section.audio !== sentenceAudioDirectory,
        'Carpeta de audio no válida.');
    }
    if (section.kind === 'kanji') {
      check(section.id === 'kanji' && section.file === 'collection.json', 'La colección de kanji debe conservar su fuente.');
      check(section.placement !== 'support', 'La página de entrada debe estar en el menú principal.');
    } else {
      check(isKind(section.kind) && section.id !== 'kanji', 'Tipo de sección desconocido.');
      check(/^content\/[a-z0-9-]+\.json$/.test(section.file), 'Ruta de contenido no válida.');
    }
  }
  unique(data.sections);
  unique(data.sections.filter((section) => (section as RecordValue).audio !== undefined), 'audio');
  check((data.sections[0] as RecordValue).id === 'kanji', 'Kanjis debe ser la primera sección.');
  return data as unknown as NavigationDocument;
}

/** Shared with PR checks: reject malformed content before it reaches the UI. */
export function parseStudyDocument(input: string, expectedKind?: ContentKind): StudyDocument {
  const data = record(parse(input), ['version', 'kind', 'title', 'description', 'sources', 'groups', 'guides', 'entries'], ['$schema', 'editorialNotes']);
  if (data.$schema !== undefined) text(data.$schema);
  check(data.version === 1 && isKind(data.kind), 'Versión o tipo de contenido no compatible.');
  check(!expectedKind || data.kind === expectedKind, 'El archivo no corresponde al tipo de sección.');
  text(data.title); text(data.description);
  array(data.sources, 1); array(data.groups, 1); array(data.guides); array(data.entries, 1);
  for (const value of data.sources) {
    const source = record(value, ['id', 'label', 'type'], ['path', 'sha256', 'url']);
    id(source.id); text(source.label);
    check(['vault', 'attachment', 'reference'].includes(String(source.type)), 'Tipo de fuente desconocido.');
    if (source.type === 'vault' || source.path !== undefined) {
      text(source.path);
      check(!source.path.startsWith('/') && !source.path.split('/').includes('..') && source.path.endsWith('.md'), 'La nota de origen debe tener una ruta relativa.');
    }
    if (source.type === 'vault' || source.sha256 !== undefined) {
      text(source.sha256);
      check(/^[a-f0-9]{64}$/.test(source.sha256), 'Huella de la nota de origen no válida.');
    }
    if (source.type === 'reference' || source.url !== undefined) https(source.url);
  }
  for (const value of data.groups) {
    const group = record(value, ['id', 'label'], ['inflection', 'use']);
    id(group.id); text(group.label);
    check(group.inflection === undefined || (data.kind === 'lexicon' && inflections.includes(group.inflection as Inflection)),
      'Solo un grupo léxico puede declarar cómo se conjuga, y debe ser como adjetivos い o な.');
    check(group.use === undefined || (data.kind === 'lexicon' && group.use === 'adverb' && group.inflection === undefined),
      'Solo un grupo léxico que no se conjuga puede ser de adverbios.');
  }
  unique(data.sources); unique(data.groups); unique(data.guides); unique(data.entries);
  const sources = new Set(data.sources.map((source) => (source as RecordValue).id));
  const groups = new Set(data.groups.map((group) => (group as RecordValue).id));
  const groupInflections = new Map(data.groups.map((group) => [(group as RecordValue).id, (group as RecordValue).inflection as Inflection | undefined]));
  for (const value of data.guides) {
    const guide = record(value, ['id', 'title', 'sourceId', 'paragraphs'], ['examples']);
    id(guide.id); text(guide.title); texts(guide.paragraphs, 1);
    check(sources.has(guide.sourceId), 'La guía referencia una fuente desconocida.');
    if (guide.examples !== undefined) examples(guide.examples);
  }
  const kanaPositions = new Set<string>();
  for (const value of data.entries) {
    const common = ['id', 'group', 'sourceId'];
    const entry = data.kind === 'counters'
      ? record(value, [...common, 'written', 'difficulty', 'endings', 'title', 'description', 'type', 'forms', 'question', 'notes'])
      : data.kind === 'kana'
        ? record(value, [...common, 'hiragana', 'katakana', 'romaji', 'position'])
        : record(value, [...common, 'written', 'reading', 'romaji', 'meaning', 'difficulty'], ['note', 'sameAs', 'examples']);
    id(entry.id);
    check(groups.has(entry.group), `Grupo desconocido en ${entry.id}.`);
    check(sources.has(entry.sourceId), `Fuente desconocida en ${entry.id}.`);
    if (data.kind === 'counters') {
      text(entry.written); text(entry.title); text(entry.description); texts(entry.notes);
      check(entry.type === 'counter' || entry.type === 'number', 'Tipo de contador desconocido.');
      check(difficulties.includes(entry.difficulty as Difficulty), `Dificultad desconocida en ${entry.id}.`);
      array(entry.forms, 1);
      let previous = 0;
      const readingGroups: string[][] = [];
      for (const value of entry.forms) {
        const form = record(value, ['value', 'written', 'readings', 'special', 'example', 'sentence']);
        check(typeof form.value === 'number' && Number.isSafeInteger(form.value) && form.value > previous, 'Las cantidades deben ser positivas, únicas y estar ordenadas.');
        previous = form.value;
        text(form.written); texts(form.readings, 1);
        check(form.readings.every((reading) => kanaReading.test(reading)), 'Lectura de contador no válida.');
        check(new Set(form.readings).size === form.readings.length, 'Lectura de contador repetida.');
        check(typeof form.special === 'boolean', 'Falta la marca de lectura especial.');
        counterExample(form.example, form.written, form.readings);
        counterExample(form.sentence, form.written, form.readings, true);
        readingGroups.push(form.readings);
      }
      const question = record(entry.question, ['written', 'readings', 'example', 'sentence']);
      text(question.written); texts(question.readings, 1);
      check(question.readings.every((reading) => kanaReading.test(reading)), 'Lectura de pregunta no válida.');
      counterExample(question.example, question.written, question.readings);
      counterExample(question.sentence, question.written, question.readings, true);
      // Endings go from most to least common; a form or the question counts once if any reading ends with it.
      texts(entry.endings, 1);
      check(entry.endings.every((ending) => kanaReading.test(ending)), 'Terminación de contador no válida.');
      check(new Set(entry.endings).size === entry.endings.length, 'Terminación de contador repetida.');
      readingGroups.push(question.readings);
      const uses = entry.endings.map((ending) => readingGroups.filter((group) => group.some((reading) => reading.endsWith(ending))).length);
      check(uses.every((count) => count > 0), `Ninguna lectura de ${entry.id} usa una de sus terminaciones.`);
      check(uses.every((count, index) => index === 0 || count <= uses[index - 1]), `Las terminaciones de ${entry.id} deben ir de más a menos frecuentes.`);
    } else if (data.kind === 'kana') {
      text(entry.hiragana); text(entry.katakana); text(entry.romaji);
      check(/^[ぁ-ゖ]+$/u.test(entry.hiragana) && /^[ァ-ヶ]+$/u.test(entry.katakana), 'Los kana deben usar su escritura correspondiente.');
      check(normalizeSearch(entry.katakana) === entry.hiragana, 'Hiragana y katakana no representan el mismo sonido.');
      const position = record(entry.position, ['column', 'row']);
      check(typeof position.column === 'number' && Number.isInteger(position.column) && position.column >= 1 && position.column <= 32,
        'Columna de kana no válida.');
      check(typeof position.row === 'number' && Number.isInteger(position.row) && position.row >= 1 && position.row <= 15,
        'Fila de kana no válida.');
      const cell = `${entry.group}:${position.column}:${position.row}`;
      check(!kanaPositions.has(cell), 'Dos kana ocupan la misma posición de la tabla.');
      kanaPositions.add(cell);
    } else {
      text(entry.written); text(entry.reading); text(entry.romaji); text(entry.meaning);
      check(kanaReading.test(entry.reading), 'La lectura debe estar en hiragana.');
      check(difficulties.includes(entry.difficulty as Difficulty), `Dificultad desconocida en ${entry.id}.`);
      if (entry.note !== undefined) text(entry.note);
      // That the word exists and is the same one is checked before publishing (site-vocabulary.ts).
      check(entry.sameAs === undefined || /^word:\S+$/u.test(String(entry.sameAs)), `Palabra enlazada no válida en ${entry.id}.`);
      const inflection = groupInflections.get(entry.group);
      if (entry.examples !== undefined && inflection) {
        // An adjective or a verb shows its four polite forms, in order, each closing its sentence in writing and in the
        // reading: 起きます, 起きました, 起きません, 起きませんでした.
        const list = examples(entry.examples, { withForms: true, leveled: true });
        check(list.map((example) => example.form).join() === exampleForms.join(),
          `Los ejemplos de ${entry.id} deben mostrar, en orden, presente y pasado afirmativos, y presente y pasado negativos.`);
        for (const example of list) {
          check(endsWithForm(example.written, entry.written, inflection, example.form!)
            && endsWithForm(example.reading, entry.reading, inflection, example.form!), `Un ejemplo de ${entry.id} no termina con su forma.`);
        }
      }
      if (entry.examples !== undefined && (!inflection || inflection === 'verb')) {
        // Each example shows the entry itself, conjugated or not: 起きます → 起きました, 写真を撮ります → 写真を 撮りました.
        const stems = entry.written.split('／').map((form) => form.replace(/\s/gu, '').replace(/ます$/u, ''));
        for (const example of examples(entry.examples, { withForms: inflection === 'verb', leveled: true })) {
          check(stems.some((stem) => example.written.replace(/\s/gu, '').includes(stem)), `Un ejemplo de ${entry.id} no usa la entrada.`);
        }
      }
    }
  }
  if (data.editorialNotes !== undefined) {
    check(data.kind === 'counters', 'Las notas de transcripción corresponden a contadores.');
    texts(data.editorialNotes);
  }
  return data as unknown as StudyDocument;
}

export async function fetchFile(file: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(new URL(file, document.baseURI), { signal: controller.signal });
    if (!response.ok) throw new Error('No se pudo cargar el contenido.');
    return await response.text();
  } finally { clearTimeout(timeout); }
}

export async function loadNavigation(): Promise<NavigationDocument> {
  return parseNavigation(await fetchFile('content/navigation.json'));
}

export async function loadStudyDocument(section: NavigationSection): Promise<StudyDocument> {
  check(isKind(section.kind) && /^content\/[a-z0-9-]+\.json$/.test(section.file), 'Sección de contenido no válida.');
  return parseStudyDocument(await fetchFile(section.file), section.kind);
}

export const kanjiSentencesFile = 'content/kanji-sentences.json';

/**
 * The sentences of the kanji dialog: two simple ones and four with adjectives, adverbs and counters per kanji.
 * Each one writes its kanji, and writing and reading split into the same blocks. That they cover every kanji and only
 * use words of the site is checked before publishing (scripts/check-content.ts), not in the browser.
 */
export function parseKanjiSentences(input: string, characters: readonly string[]): KanjiSentencesDocument {
  const data = record(parse(input), ['version', 'kind', 'description', 'entries'], ['$schema']);
  if (data.$schema !== undefined) text(data.$schema);
  check(data.version === 1 && data.kind === 'kanji-sentences', 'Versión o tipo de las frases no compatible.');
  text(data.description);
  array(data.entries, 1);
  const known = new Set(characters);
  const seen = new Set<string>();
  const blocks = (sentence: string) => sentence.trim().split(/\s+/u).length;
  for (const value of data.entries) {
    const entry = record(value, ['kanji', 'simple', 'advanced']);
    text(entry.kanji);
    check(known.has(entry.kanji), `Hay frases de un kanji que no está en la colección: ${entry.kanji}.`);
    check(!seen.has(entry.kanji), `Frases repetidas para ${entry.kanji}.`);
    seen.add(entry.kanji);
    const simple = examples(entry.simple, { leveled: true });
    const advanced = examples(entry.advanced, { leveled: true });
    check(simple.length === 2 && advanced.length === 4,
      `${entry.kanji} debe tener dos frases básicas y cuatro con adjetivos, adverbios y contadores.`);
    for (const sentence of [...simple, ...advanced]) {
      check(sentence.written.includes(entry.kanji), `Una frase de ${entry.kanji} no lo escribe: ${sentence.written}`);
      check(blocks(sentence.written) === blocks(sentence.reading), `La lectura de «${sentence.written}» no tiene los mismos bloques.`);
    }
  }
  return data as unknown as KanjiSentencesDocument;
}

export async function loadKanjiSentences(characters: readonly string[]): Promise<KanjiSentencesDocument> {
  return parseKanjiSentences(await fetchFile(kanjiSentencesFile), characters);
}

export function resolveSection(navigation: NavigationDocument, url: string): NavigationSection {
  const id = new URL(url).searchParams.get('section') || 'kanji';
  const section = navigation.sections.find((item) => item.id === id);
  check(section, 'Esta sección no existe.');
  return section;
}

/** Query-based pages work on a CDN subdirectory without server rewrite rules. */
export function sectionHref(section: NavigationSection, base: string): string {
  const url = new URL(base);
  url.search = ''; url.hash = '';
  if (section.id !== 'kanji') url.searchParams.set('section', section.id);
  return url.href;
}

// Normalizing takes most of a search, and the search bar looks in every section on each key: each entry does it once.
const searchable = new WeakMap<ContentEntry, string>();
function searchableText(entry: ContentEntry): string {
  const known = searchable.get(entry);
  if (known !== undefined) return known;
  const example = (item: CounterExample) => [item.written, item.reading, item.meaning];
  const parts = 'forms' in entry
    ? [entry.written, entry.title, entry.description, ...entry.notes, entry.question.written, ...entry.question.readings,
      ...example(entry.question.example), ...example(entry.question.sentence),
      // The other sections say how each word is read in Latin letters; here it comes from the readings: ippon, sanbon.
      ...[...entry.endings, ...entry.question.readings, ...entry.forms.flatMap((form) => form.readings)].map((reading) => romajiOf(normalizeSearch(reading))),
      ...entry.forms.flatMap((form) => [String(form.value), form.written, ...form.readings, ...example(form.example), ...example(form.sentence)])]
    : 'hiragana' in entry ? [entry.hiragana, entry.katakana, entry.romaji]
      : [entry.written, entry.reading, entry.romaji, entry.meaning, entry.note ?? ''];
  const text = normalizeSearch(parts.join(' '));
  searchable.set(entry, text);
  return text;
}

export function searchContent<T extends ContentEntry>(entries: readonly T[], query: string, group = 'all'): readonly T[] {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    if (group !== 'all' && entry.group !== group) return false;
    const text = searchableText(entry);
    return terms.every((term) => text.includes(term));
  });
}

export type DifficultyFilter = Difficulty | 'all';

/**
 * Group and difficulty filter together (easy objects). Each filter counts what the other one lets through, so its
 * numbers say how many entries a click would show; `entries` are the ones that pass both.
 */
export function filterByGroupAndDifficulty<T extends ContentEntry>(entries: readonly T[], group: string, difficulty: DifficultyFilter) {
  const level = (entry: T) => ('difficulty' in entry ? entry.difficulty : undefined);
  const inGroup = entries.filter((entry) => group === 'all' || entry.group === group);
  const atLevel = entries.filter((entry) => difficulty === 'all' || level(entry) === difficulty);
  const groupCounts = new Map<string, number>([['all', atLevel.length]]);
  for (const entry of atLevel) groupCounts.set(entry.group, (groupCounts.get(entry.group) ?? 0) + 1);
  const difficultyCounts = new Map<DifficultyFilter, number>([['all', inGroup.length], ...difficulties.map((item): [Difficulty, number] => [item, 0])]);
  for (const entry of inGroup) {
    const value = level(entry);
    if (value) difficultyCounts.set(value, difficultyCounts.get(value)! + 1);
  }
  return {
    entries: inGroup.filter((entry) => difficulty === 'all' || level(entry) === difficulty),
    groupCounts: (id: string) => groupCounts.get(id) ?? 0,
    difficultyCounts: (id: DifficultyFilter) => difficultyCounts.get(id) ?? 0,
  };
}

/** A shuffled copy (Fisher-Yates); the original order stays untouched. */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
