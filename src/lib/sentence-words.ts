/**
 * Which words of the site a sentence uses. It reads the sentence word by word, with its reading, so that 今日は is the
 * word 今日 and not 今. The search shows the sentences of a word with it (related.ts), and npm run check:content makes
 * sure that every sentence can be read this way (site-vocabulary.ts): both have to see the same words.
 */
import type { ContentExample, CounterDocument, LexiconDocument } from '../content-types.ts';
import type { CollectionDocument, Difficulty } from '../types.ts';

/** What a word contributes to a sentence; the kanji sentences check that the advanced ones use all three. */
export type WordUse = 'adjective' | 'adverb' | 'counter';

/** An entry that a spelling can come from: its id, as in its file, or word:written for the collection. */
interface Owner {
  readonly id: string;
  readonly difficulty?: Difficulty;
  /** Of the verb of an expression on its own: what has to come before it. 撮りました is 写真を撮ります after 写真. */
  readonly object?: string;
}

interface SiteWord {
  readonly written: string;
  readonly reading: string;
  readonly use?: WordUse;
  /** How it conjugates: verbs in 〜ます or, in the collection, in dictionary form (見る), and adjectives. */
  readonly inflection?: 'verb' | 'i' | 'na';
  readonly owner: Owner;
}

/** A way to write a word, or the beginning of it that stays when it conjugates. */
interface SiteSpelling {
  readonly written: string;
  /** Its reading, in hiragana. */
  readonly sound: string;
  readonly use?: WordUse;
  readonly owners: readonly Owner[];
  /** The whole word: 会います rather than its stem 会. */
  readonly name: string;
  readonly reading: string;
  readonly inflection?: SiteWord['inflection'];
  /** The ids of the entries inside it: 写真 in 写真を撮ります, 白い and 犬 in 白い犬. */
  readonly parts: readonly string[];
}

/** A word written in kana, as it can start a block: えき, あります, おいしい, きれい. */
interface KanaWord {
  readonly form: string;
  readonly kind: 'verb' | 'i' | 'na' | 'word';
  readonly use?: WordUse;
  readonly owners: readonly Owner[];
  readonly name: string;
  readonly reading: string;
}

export interface SiteVocabulary {
  /** Spellings with kanji that start with each character, longest first, so 一日中 is read before 一日. */
  readonly byFirst: ReadonlyMap<string, readonly SiteSpelling[]>;
  /** The same with the words in kana, which a block can start with. */
  readonly kanaByFirst: ReadonlyMap<string, readonly KanaWord[]>;
}

/** A word that a sentence uses. */
export interface UsedWord {
  /** As the site teaches it, 会います for 会いました, and how that reads. */
  readonly written: string;
  readonly reading: string;
  readonly inflection?: 'verb' | 'i' | 'na';
  /** The easiest level among the entries written this way: 早い is easy in the collection, 早い／速い medium. */
  readonly difficulty?: Difficulty;
  /** The ids of those entries. None if it is the verb of an expression without its object. */
  readonly owners: readonly string[];
  /** The ids of the entries that it is made of, which the sentence also uses: 写真, 撮りました being 写真を撮ります. */
  readonly parts: readonly string[];
  /** The blocks that say it, between spaces, by their place in the sentence. */
  readonly blocks: readonly number[];
  /** Its characters in the sentence without spaces, from `start` to before `end`: those of its stem, if it conjugates. */
  readonly start: number;
  readonly end: number;
}

const rank: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };
function easiest(owners: readonly Owner[]): Difficulty | undefined {
  const levels = owners.map(({ difficulty }) => difficulty);
  return levels.includes(undefined) ? undefined : (levels as Difficulty[]).sort((a, b) => rank[a] - rank[b])[0];
}

const han = /\p{Script=Han}/u;
const numeral = /^[一二三四五六七八九十]/u;

/** Each way to write an entry with how it reads: 早い／速い is 早い and 速い, both はやい. */
export function pairs(written: string, reading: string): [string, string][] {
  const spellings = written.replace(/\s/gu, '').split('／');
  const readings = reading.replace(/\s/gu, '').split('／');
  if (spellings.length === readings.length) return spellings.map((spelling, index) => [spelling, readings[index]]);
  return spellings.flatMap((spelling) => readings.map((value): [string, string] => [spelling, value]));
}

/** Katakana read as hiragana, so a loanword may keep its katakana in the reading. */
export function hiragana(text: string): string {
  return text.replace(/[ァ-ヶ]/gu, (character) => String.fromCharCode(character.charCodeAt(0) - 0x60));
}

/** Forms of an adjective in kana: おいしい, おいしく, おいしかった; いい as よく and よかった, also in かっこいい; きれい as is. */
function adjectiveForms(word: string, inflection: 'i' | 'na'): string[] {
  if (inflection === 'na') return [word];
  const stem = word.endsWith('いい') ? `${word.slice(0, -2)}よ` : word.slice(0, -1);
  return [word, `${stem}く`, `${stem}かった`];
}

/**
 * The spellings with kanji of a word: itself and, if it conjugates, what every form starts with. The polite forms of a
 * verb are whole, so that 休みました is read as 休みます and not as the noun 休み.
 */
function spellingsOf({ written, reading, inflection }: SiteWord): [string, string][] {
  const cut = (count: number, ending = ''): [string, string] => [written.slice(0, -count) + ending, reading.slice(0, -count) + ending];
  if (inflection === 'i') return [[written, reading], cut(1)];
  if (inflection !== 'verb') return [[written, reading]];
  // The collection keeps verbs in dictionary form: 見る is 見, 上げる is 上げ and 休む is 休.
  if (!written.endsWith('ます')) return [[written, reading], cut(1)];
  // 休みます is also 休んで and 飲みます, 飲んで, without み; 食べて and 準備して keep the kana before ます. 覚えています is
  // also 覚えました.
  const drops = /[いきぎちにびみり]ます$/u.test(written);
  return [...['ます', 'ました', 'ません', 'ましょう'].map((ending) => cut(2, ending)), cut(written.endsWith('ています') ? 4 : drops ? 3 : 2)];
}

function groupByFirst<T>(items: Iterable<T>, firstOf: (item: T) => Iterable<string>, compare: (a: T, b: T) => number): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    for (const first of new Set(firstOf(item))) {
      const group = groups.get(first);
      if (group) group.push(item);
      else groups.set(first, [item]);
    }
  }
  for (const group of groups.values()) group.sort(compare);
  return groups;
}

/**
 * Every word the site teaches: the collection, the lexicon sections and the counter forms. A sentence may only
 * write a kanji as part of one of them, with the same reading; 川 or 水 on their own are not words of the site.
 */
export function createSiteVocabulary(collection: CollectionDocument | undefined, lexicons: readonly LexiconDocument[],
  counters: CounterDocument | undefined): SiteVocabulary {
  const words: SiteWord[] = [];
  const counterReadings = new Set<string>();
  for (const { id, difficulty, forms, question } of counters?.entries ?? []) {
    for (const item of [...forms, question]) {
      for (const reading of item.readings) {
        words.push({ written: item.written, reading, use: 'counter', owner: { id, difficulty } });
        counterReadings.add(reading);
      }
    }
  }
  for (const { written, reading, difficulty, inflection } of collection?.vocabulary ?? []) {
    // 一ぴき and 五わ are counter forms written with kana: 一匹, 五羽.
    const counter = numeral.test(written) && counterReadings.has(reading);
    words.push({ written, reading, use: inflection === 'i-adjective' ? 'adjective' : counter ? 'counter' : undefined,
      inflection: inflection === 'i-adjective' ? 'i' : inflection, owner: { id: `word:${written}`, difficulty: difficulty ?? undefined } });
  }
  for (const { groups, entries } of lexicons) {
    const kinds = new Map(groups.map((group) => [group.id, group]));
    for (const entry of entries) {
      const { inflection: declared, use: declaredUse } = kinds.get(entry.group) ?? {};
      const inflection = declared === 'i-adjective' ? 'i' : declared === 'na-adjective' ? 'na' : declared;
      const use: WordUse | undefined = inflection === 'i' || inflection === 'na' ? 'adjective' : declaredUse;
      const owner: Owner = { id: entry.id, difficulty: entry.difficulty };
      // が marks an expression only when the reading spaces it off (こころが おれます), not in 召し上がります.
      const particles = /が\s/u.test(entry.reading) ? ['を', 'が'] : ['を'];
      for (const [written, reading] of pairs(entry.written, entry.reading)) {
        words.push({ written, reading, use, inflection, owner });
        // An expression keeps its verb when something comes between: 写真を 三枚 撮りました.
        const object = Math.max(...particles.map((particle) => written.lastIndexOf(particle)));
        const objectReading = Math.max(...particles.map((particle) => reading.lastIndexOf(particle)));
        if (inflection === 'verb' && object > 0 && objectReading > 0) {
          words.push({ written: written.slice(object + 1), reading: reading.slice(objectReading + 1), inflection,
            owner: { ...owner, object: written.slice(0, object) } });
        }
      }
    }
  }

  // The words that an expression or a phrase is made of, which are apart from each other: before の or を, after an
  // adjective and in a price. 日本ご is another word than 日本, and 青空 than 空.
  const whole = new Map<string, SiteWord[]>();
  for (const word of words) if (!word.owner.object) whole.set(word.written, [...whole.get(word.written) ?? [], word]);
  const partsOf = ({ written, reading }: SiteWord): string[] => {
    const pieces = written.split(/[のを]|(?<=い)|(?=円$)/u);
    if (pieces.length !== 2) return [];
    const found = (piece: string, fits: (part: string) => boolean) => (whole.get(piece) ?? []).filter((word) => fits(word.reading)).map(({ owner }) => owner.id);
    return [...found(pieces[0], (part) => reading.startsWith(part)), ...found(pieces[1], (part) => reading.endsWith(part))];
  };

  const spellings = new Map<string, SiteSpelling>();
  const kanaWords = new Map<string, KanaWord>();
  for (const word of words) {
    if (!han.test(word.written)) {
      const kind = word.inflection ?? 'word';
      const form = kind === 'verb' ? word.written.replace(/ます$/u, '') : word.written;
      const key = `${kind}:${form}`;
      const known = kanaWords.get(key);
      kanaWords.set(key, { form, kind, use: known?.use ?? word.use, owners: [...known?.owners ?? [], word.owner], name: known?.name ?? word.written, reading: known?.reading ?? word.reading });
      continue;
    }
    const parts = partsOf(word);
    for (const [written, reading] of spellingsOf(word)) {
      const key = `${written}:${reading}`;
      const known = spellings.get(key);
      spellings.set(key, { written, sound: hiragana(reading), use: known?.use ?? word.use, owners: [...known?.owners ?? [], word.owner], name: known?.name ?? word.written,
        reading: known?.reading ?? word.reading, inflection: known ? known.inflection : word.inflection, parts: [...known?.parts ?? [], ...parts] });
    }
  }
  // A noun with kanji that a sentence writes in kana, unless it is also the kana of another entry: うち is 家／内.
  const taken = new Set([...kanaWords.values()].map(({ form }) => form));
  for (const { written, reading, use, inflection, owner } of words) {
    if (!han.test(written) || inflection || use || reading.length < 2 || taken.has(reading)) continue;
    const known = kanaWords.get(`word:${reading}`);
    if (!known?.owners.includes(owner)) kanaWords.set(`word:${reading}`, { form: reading, kind: 'word', owners: [...known?.owners ?? [], owner], name: known?.name ?? written, reading });
  }
  // 勉強 on its own is 勉強します, unless the noun is another entry, as 準備 is.
  for (const { written, reading, inflection, owner } of words) {
    const noun = inflection === 'verb' && !owner.object ? /^(\p{Script=Han}{2,})します$/u.exec(written)?.[1] : undefined;
    if (!noun || whole.has(noun)) continue;
    const sound = reading.slice(0, -3);
    spellings.set(`${noun}:${sound}`, { written: noun, sound: hiragana(sound), owners: [owner], name: written, reading, parts: [] });
  }
  return {
    byFirst: groupByFirst(spellings.values(), ({ written }) => [written[0]], (a, b) => b.written.length - a.written.length),
    // An adjective also starts as its other forms do: いい, よく. As long as a word, it goes after it: よく is the adverb.
    kanaByFirst: groupByFirst(kanaWords.values(), ({ form, kind }) => (kind === 'i' ? adjectiveForms(form, 'i') : [form]).map((text) => text[0]),
      (a, b) => b.form.length - a.form.length || Number(b.kind === 'word') - Number(a.kind === 'word')),
  };
}

// Escaped like in content.ts: the font subset reads literal characters from the source.
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}ー\u3001。\uff1f\uff01]/u;

interface Step { readonly word: SiteSpelling; readonly start: number; readonly end: number }

/** The words with kanji of a text without spaces, or how far it could be read. */
function readText(written: string, sound: string, vocabulary: SiteVocabulary): { readonly path: readonly Step[] } | { readonly furthest: number } {
  const reading = hiragana(sound);
  const plain = hiragana(written);
  const failed = new Set<number>();
  const path: Step[] = [];
  let furthest = 0;
  const read = (i: number, j: number): boolean => {
    if (i === written.length) return j === reading.length;
    const key = i * (reading.length + 1) + j;
    if (failed.has(key)) return false;
    furthest = Math.max(furthest, i);
    // Words first, so that かん字, お花見 and ひる休み are read as words and not as kana followed by 字 or 花見.
    for (const word of vocabulary.byFirst.get(written[i]) ?? []) {
      const end = i + word.written.length;
      if (written.startsWith(word.written, i) && reading.startsWith(word.sound, j) && read(end, j + word.sound.length)) {
        path.unshift({ word, start: i, end });
        return true;
      }
    }
    if (kana.test(written[i]) && plain[i] === reading[j] && read(i + 1, j + 1)) return true;
    failed.add(key);
    return false;
  };
  return read(0, 0) ? { path } : { furthest };
}

/**
 * Reads a sentence with the words of the site: every kanji belongs to one of them and the reading follows that word's
 * reading. Kana are read as written, and katakana may stay in katakana in the reading (コーヒーを のみます). Also says
 * which adjectives, adverbs and counters it uses, from the words it was read with (一日中 is not the counter 一日).
 */
export function readSentence(sentence: Pick<ContentExample, 'written' | 'reading'>, vocabulary: SiteVocabulary) {
  const problems: string[] = [];
  const blocks = sentence.written.trim().split(/\s+/u);
  const sounds = sentence.reading.trim().split(/\s+/u);
  if (blocks.length !== sounds.length) {
    problems.push('La escritura y la lectura deben tener los mismos bloques, separados por espacios.');
  }
  const starts: number[] = [];
  let length = 0;
  for (const block of blocks) { starts.push(length); length += block.length; }
  const text = blocks.join('');
  const whole = readText(text, sounds.join(''), vocabulary);
  let path: readonly Step[];
  if ('path' in whole) path = whole.path;
  else {
    problems.push(`No se puede leer «${text.slice(whole.furthest, whole.furthest + 6)}» con las palabras de la web y sus lecturas.`);
    // The page can lack a section that did not load: the rest of the blocks still say their words.
    path = blocks.flatMap((block, index) => {
      const part = readText(block, sounds[index] ?? '', vocabulary);
      return 'path' in part ? part.path.map((step) => ({ ...step, start: step.start + starts[index], end: step.end + starts[index] })) : [];
    });
  }
  const uses = new Set<WordUse>();
  const used: UsedWord[] = [];
  const blocksIn = (from: number, to: number) => blocks.flatMap((block, index) => (starts[index] < to && starts[index] + block.length > from ? [index] : []));
  const use = (word: SiteSpelling | KanaWord, start: number, end: number) => {
    const before = text.slice(0, start);
    const owners = word.owners.filter(({ object }) => object === undefined || before.includes(object));
    const objects = owners.flatMap(({ object }) => (object === undefined ? [] : blocksIn(before.lastIndexOf(object), start).slice(0, 1)));
    if (word.use) uses.add(word.use);
    used.push({ written: word.name, reading: word.reading, inflection: 'kind' in word ? word.kind === 'word' ? undefined : word.kind : word.inflection, start, end, difficulty: easiest(owners.length > 0 ? owners : word.owners), owners: [...new Set(owners.map(({ id }) => id))],
      parts: 'parts' in word ? word.parts : [], blocks: [...new Set([...objects, ...blocksIn(start, end)])] });
  };
  for (const { word, start, end } of path) use(word, start, end);
  // The words in kana that start a block: えきで, とても, ありませんでした. A block that starts with neither is grammar or a
  // word outside the site (この, ねこ).
  let apart = -1;
  blocks.forEach((block, index) => {
    if (index === apart || !kana.test(block[0]) || path.some((step) => step.start === starts[index])) return;
    // In 静かでは ありません, ありません is the negative of です, and in 覚えて います, います is part of the form.
    const previous = blocks[index - 1] ?? '';
    if ((previous.endsWith('では') && block.startsWith('ありません')) || (previous.endsWith('て') && /^いま[すしせ]/u.test(block))) return;
    // A verb with します in two blocks, so that it fits: れんしゅう しませんでした.
    const next = blocks[index + 1] ?? '';
    const whole = next.startsWith('し') && !block.endsWith('を') ? kanaWordAt(block + next, vocabulary) : undefined;
    const split = whole?.kind === 'verb' && whole.form === `${block}し`;
    if (split) apart = index + 1;
    const word = split ? whole : kanaWordAt(block, vocabulary);
    if (word) use(word, starts[index], starts[index] + (split || block.startsWith(word.form) ? word.form.length : 1));
  });
  return { problems, uses: uses as ReadonlySet<WordUse>, words: used as readonly UsedWord[] };
}

// What may follow a word in kana inside its block: particles, the copula or the end of the sentence. な is not the one of
// よくない, which is いい and not the adverb よく.
const afterWord = /^(?:$|[のはがをにでとへもやかねよ\u3001。\uff1f\uff01]|な(?![いか])|から|まで|です|でした|では|じゃ|さん|たち)/u;
const verbEndings = /^(?:ませんでした|ませんか|ません|ました|ましょう|ます|て|た|ない)/u;
// て forms of a ます stem, for 〜て ください: かして, おしえて, きって, もらって.
const teForms = (stem: string) => {
  const last = stem.at(-1) ?? '';
  const base = stem.slice(0, -1);
  const godan: Record<string, string> = { い: 'って', ち: 'って', り: 'って', き: 'いて', ぎ: 'いで', み: 'んで', び: 'んで', に: 'んで', し: 'して' };
  return [`${stem}て`, ...(godan[last] ? [`${base}${godan[last]}`] : [])];
};

/** The longest word in kana that starts a block, with an ending that fits it: えきで, おいしかった, かして. */
function kanaWordAt(block: string, { kanaByFirst }: SiteVocabulary): KanaWord | undefined {
  return kanaByFirst.get(block[0])?.find(({ form, kind }) => {
    if (kind === 'verb') {
      // A て form fills its block, before ください or います: かして ください, not きってを (a stamp).
      return (block.startsWith(form) && verbEndings.test(block.slice(form.length))) || teForms(form).includes(block);
    }
    if (kind === 'i') {
      return adjectiveForms(form, 'i').some((own) => block.startsWith(own) && (own !== form || afterWord.test(block.slice(own.length))));
    }
    return block.startsWith(form) && afterWord.test(block.slice(form.length));
  });
}
