/**
 * Every rule of the format of the content, field by field. npm run check:content and the tests apply them before
 * publishing, and check:build makes sure that what is published is the same: the browser trusts it (load.ts), and none of
 * this goes in the bundle.
 */
import type { ContentExample, ContentKind, CounterExample, ExampleForm, Inflection, KanjiSentencesDocument, NavigationDocument, StudyDocument } from '../content-types.ts';
import type { CollectionDocument, Difficulty } from '../types.ts';
import { sentenceAudioDirectory, wordAudioDirectory } from './audio.ts';
import { difficulties, exampleForms, politeForm } from './content.ts';
import { normalizeSearch } from './search.ts';

type RecordValue = Record<string, unknown>;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const kanaReading = /^[ぁ-ゖー\s／/]+$/u;
// Example sentences are read in kana: hiragana, katakana for loanwords, spaces and punctuation, never kanji.
// The full-width comma, question and exclamation marks are escaped: the font subset reads literal characters,
// so it only includes them once the content uses them.
const sentenceReading = /^[ぁ-ゖァ-ヶー\s\u3001。\uff1f\uff01]+$/u;
const sentenceEnd = /(?<=[。\uff1f\uff01])/u;
const inflections: readonly Inflection[] = ['i-adjective', 'na-adjective', 'verb'];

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

/** A section: every field of every entry, and that they fit each other. */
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

/**
 * The sentences of the kanji dialog: two simple ones and four with adjectives, adverbs and counters per kanji.
 * Each one writes its kanji, and writing and reading split into the same blocks. That they cover every kanji and only
 * use words of the site is checked apart (site-vocabulary.ts).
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

export function isDifficulty(value: unknown): value is Difficulty | null {
  return value === null || value === 'easy' || value === 'medium' || value === 'hard';
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function nonempty(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }
function httpsUrl(value: unknown): value is string {
  if (!nonempty(value)) return false;
  try { return new URL(value).protocol === 'https:'; }
  catch { return false; }
}
function readings(value: Record<string, unknown>): boolean {
  return Array.isArray(value.onyomi) && value.onyomi.every((reading) => nonempty(reading) && /^[ァ-ヶー]+$/u.test(reading))
    && Array.isArray(value.kunyomi) && value.kunyomi.every((reading) => nonempty(reading) && /^[ぁ-ゖー]+(?:\.[ぁ-ゖー]+)?$/u.test(reading))
    && value.onyomi.length + value.kunyomi.length > 0
    && new Set(value.onyomi).size === value.onyomi.length && new Set(value.kunyomi).size === value.kunyomi.length;
}

/** The 80 kanji and their words. */
export function parseCollection(text: string): CollectionDocument {
  if (text.length > 2_000_000) throw new Error('El archivo de la colección es demasiado grande.');
  let value: unknown;
  try { value = JSON.parse(text); }
  catch { throw new Error('El archivo no contiene JSON válido.'); }
  if (!object(value) || value.version !== 1 || !Array.isArray(value.kanji) || !Array.isArray(value.vocabulary)) {
    throw new Error('El formato o la versión de la colección no es compatible.');
  }
  if (value.kanji.length === 0 || value.vocabulary.length === 0) throw new Error('La colección está vacía.');
  const words = new Set<string>();
  for (const word of value.vocabulary) {
    if (!object(word) || !nonempty(word.written) || !nonempty(word.reading) || !nonempty(word.meaning)
      || !isDifficulty(word.difficulty)) throw new Error('Hay una palabra incompleta o con dificultad no válida.');
    // 円けい ends in い and is not an adjective, so the words that conjugate say so.
    if (word.inflection !== undefined && !(word.inflection === 'verb' ? /[うくぐすつぬぶむる]$/u : word.inflection === 'i-adjective' ? /い$/u : /^$/u)
      .test(word.written)) throw new Error(`${word.written} no se conjuga como indica.`);
    if (words.has(word.written)) throw new Error(`Palabra repetida: ${word.written}.`);
    words.add(word.written);
  }
  const characters = new Set<string>();
  for (const entry of value.kanji) {
    if (!object(entry) || !nonempty(entry.character) || [...entry.character].length !== 1
      || !Array.isArray(entry.meanings) || entry.meanings.length === 0 || !entry.meanings.every(nonempty)
      || !readings(entry) || !httpsUrl(entry.sourceUrl) || (entry.note !== undefined && !nonempty(entry.note))
      || !isDifficulty(entry.difficulty) || !Array.isArray(entry.vocabulary) || entry.vocabulary.length !== 3) {
      throw new Error('Hay un kanji incompleto o con dificultad no válida.');
    }
    if (characters.has(entry.character)) throw new Error(`Kanji repetido: ${entry.character}.`);
    characters.add(entry.character);
    if (new Set(entry.vocabulary).size !== 3) throw new Error(`Vocabulario repetido en la fila ${entry.character}.`);
    for (const written of entry.vocabulary) {
      if (!nonempty(written) || !words.has(written)) throw new Error(`Referencia de vocabulario desconocida en ${entry.character}: ${String(written)}.`);
    }
  }
  if (value.supportingKanji !== undefined) {
    if (!Array.isArray(value.supportingKanji)) throw new Error('Los kanji de apoyo deben ser una lista.');
    for (const entry of value.supportingKanji) {
      if (!object(entry) || !nonempty(entry.character) || !/^\p{Script=Han}$/u.test(entry.character)
        || !Array.isArray(entry.meanings) || entry.meanings.length === 0 || !entry.meanings.every(nonempty)
        || !readings(entry) || !nonempty(entry.note) || !httpsUrl(entry.sourceUrl)) {
        throw new Error('Hay un kanji de apoyo incompleto o con datos no válidos.');
      }
      if (characters.has(entry.character)) throw new Error(`Kanji repetido: ${entry.character}.`);
      characters.add(entry.character);
    }
    for (const word of value.vocabulary) {
      for (const character of word.written) {
        if (/\p{Script=Han}/u.test(character) && !characters.has(character)) {
          throw new Error(`Falta información para el kanji ${character} en ${word.written}.`);
        }
      }
    }
  }
  if (value.kanjiReview !== undefined) {
    const review = value.kanjiReview;
    if (!object(review) || !nonempty(review.date) || !/^\d{4}-\d{2}-\d{2}$/.test(review.date)
      || !nonempty(review.dictionary) || !nonempty(review.databaseVersion) || !httpsUrl(review.sourceUrl)
      || !httpsUrl(review.licenseUrl) || !nonempty(review.creditsFile) || !/^data\/[a-zA-Z0-9-]+\.txt$/.test(review.creditsFile)) {
      throw new Error('Los datos de revisión de los kanji no son válidos.');
    }
  }
  // Allow optional metadata alongside the study content.
  return value as unknown as CollectionDocument;
}
