/**
 * Kana in Latin letters, spelled as the site does (がっこう, gakkou; コーヒー, koohii), so that a search can match from its
 * first letters: «sh» already finds しょくどう, which it could not while it had to be a whole syllable.
 */
const vowels = 'aiueo';
const sounds = new Map<string, string>([...'あいうえお'].map((kana, index) => [kana, vowels[index]]));
for (const [consonant, row] of Object.entries({ k: 'かきくけこ', g: 'がぎぐげご', s: 'さしすせそ', z: 'ざじずぜぞ', t: 'たちつてと', d: 'だぢづでど',
  n: 'なにぬねの', h: 'はひふへほ', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ', m: 'まみむめも', r: 'らりるれろ' })) {
  [...row].forEach((kana, index) => sounds.set(kana, consonant + vowels[index]));
}
for (const [kana, romaji] of Object.entries({ し: 'shi', じ: 'ji', ち: 'chi', つ: 'tsu', ぢ: 'ji', づ: 'zu', ふ: 'fu', や: 'ya', ゆ: 'yu', よ: 'yo', わ: 'wa',
  を: 'wo', ん: 'n' })) sounds.set(kana, romaji);
const small: Readonly<Record<string, string>> = { ゃ: 'ya', ゅ: 'yu', ょ: 'yo' };
/** The small vowels of loanwords come right before the large ones in Unicode. */
const smallVowel = (kana: string) => (kana >= 'ぁ' && kana <= 'お' && !sounds.has(kana) ? sounds.get(String.fromCharCode(kana.charCodeAt(0) + 1)) : undefined);

/** Kana, already in hiragana (normalizeSearch), in romaji. What is not kana stays as it is. */
export function romajiOf(kana: string): string {
  let result = '';
  let double = false;
  for (const character of kana) {
    if (character === 'っ') { double = true; continue; }
    const glide = small[character] ?? smallVowel(character);
    if (glide !== undefined) {
      // しゃ is sha and きゃ is kya; a small vowel, in loanwords, only changes the one before.
      const before = result.slice(0, -1);
      result = glide.length === 1 ? before + glide : before + (/(?:sh|ch|j)$/u.test(before) ? glide.slice(1) : glide);
      continue;
    }
    const sound = character === 'ー' ? result.at(-1) ?? '' : sounds.get(character) ?? character;
    if (double && /^[a-z]/u.test(sound)) result += sound[0];
    result += sound;
    double = false;
  }
  return result;
}

/** What someone types in another romanization, spelled as here: si, shi; tya, cha; hu, fu; shimbun, shinbun. */
export function spelledHere(romaji: string): string {
  return romaji.replace(/sy(?=[auo])/gu, 'sh').replace(/ty(?=[auo])/gu, 'ch').replace(/[zj]y(?=[auo])/gu, 'j')
    .replace(/si/gu, 'shi').replace(/ti/gu, 'chi').replace(/zi/gu, 'ji').replace(/tu/gu, 'tsu').replace(/(?<![sc])hu/gu, 'fu')
    .replace(/tch/gu, 'cch').replace(/m(?=[bp])/gu, 'n');
}

/** The same sound without its lengths, which are easy to miss: gakkou and gako; koohii and kohi. */
export function loosely(romaji: string): string {
  return spelledHere(romaji).replace(/ou/gu, 'o').replace(/([a-z])\1/gu, '$1');
}
