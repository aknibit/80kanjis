import type { CollectionDocument, Kanji, Vocabulary } from '../types.ts';

/** Runtime projection; repeated words share the same object from the source. */
export function collectionRows(source: CollectionDocument): readonly Kanji[] {
  const words = new Map(source.vocabulary.map((word) => [word.written, word]));
  return source.kanji.map((entry) => ({
    id: `kanji-${entry.character.codePointAt(0)!.toString(16)}`,
    character: entry.character,
    meanings: entry.meanings,
    onyomi: entry.onyomi,
    kunyomi: entry.kunyomi,
    difficulty: entry.difficulty,
    vocabulary: entry.vocabulary.map((written) => words.get(written)!) as unknown as readonly [Vocabulary, Vocabulary, Vocabulary],
  }));
}
