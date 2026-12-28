/**
 * A sentence, the same in every place: on its sheet of squared paper (paper.ts) and, under it, how it reads and what it
 * means, with the button that shows the meaning and its Audio at the right.
 */
import type { ContentExample } from './content-types.ts';
import { meaningButton } from './meaning-ui.ts';
import { squaredSentence, type SquaredSentence } from './paper.ts';

function line(className: string, text = ''): HTMLElement {
  const result = document.createElement('p');
  result.className = className;
  result.textContent = text;
  return result;
}

/** What goes at the right of a word or a sentence: the button that shows its meaning, which it hides, and its Audio. */
export function itemControls(meaning: HTMLElement, audio?: HTMLElement): HTMLElement {
  const controls = document.createElement('div');
  controls.className = 'item-controls';
  controls.append(meaningButton(meaning));
  if (audio) controls.append(audio);
  return controls;
}

export interface SentenceOptions extends SquaredSentence {
  readonly audio?: HTMLElement;
  /** The meaning is in clear, without a button. */
  readonly clear?: boolean;
}

export function renderSentence({ written, reading, meaning }: Pick<ContentExample, 'written' | 'reading' | 'meaning'>,
  { audio, clear = false, ...squares }: SentenceOptions = {}): HTMLElement {
  // The place, which style.css measures, and in it the sentence, as wide as the squares that fit.
  const place = document.createElement('div');
  place.className = 'sentence';
  const sentence = document.createElement('div');
  sentence.className = 'sentence-body';
  // The squares of its longest block, and those that it takes in one line.
  const blocks = written.split(' ').map((block) => [...block].length);
  sentence.style.setProperty('--letters', String(Math.max(...blocks)));
  sentence.style.setProperty('--line', String(blocks.reduce((sum, count) => sum + count)));
  const sheet = line('sentence-written');
  sheet.append(squaredSentence(written, squares));
  sentence.append(sheet);
  // Its spaces tell the blocks apart, which the squares do not, so it is there even when there is no kanji to read
  // (テニスが できます。). A screen reader has already said that one.
  const read = line('sentence-reading', reading);
  read.lang = 'ja';
  if (reading === written) read.setAttribute('aria-hidden', 'true');
  sentence.append(read);
  const means = line('sentence-meaning', meaning);
  sentence.append(means);
  if (!clear) sentence.append(itemControls(means, audio));
  place.append(sentence);
  return place;
}
