import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

/** Red, green and blue from 0 to 255, and the opacity from 0 to 1. */
type Color = readonly [number, number, number, number];
type Theme = ReadonlyMap<string, string>;

const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');

function tokens(selector: string): [string, string][] {
  const start = css.indexOf(selector);
  assert.notEqual(start, -1, `style.css has no «${selector}».`);
  return [...css.slice(start, css.indexOf('\n}', start)).matchAll(/^ {2}--([\w-]+): ([^;]+);/gm)].map((match) => [match[1]!, match[2]!]);
}

// The dark theme only redefines what changes.
const light = tokens(':root {\n  color-scheme: light;');
const themes: Record<string, Theme> = {
  claro: new Map(light),
  oscuro: new Map([...light, ...tokens(":root[data-theme='dark'] {\n  color-scheme: dark;")]),
};

function parse(hex: string): Color {
  const digits = hex.length < 6 ? [...hex.slice(1)].map((digit) => digit + digit).join('') : hex.slice(1);
  const [red, green, blue, alpha = 255] = digits.match(/../g)!.map((pair) => parseInt(pair, 16)) as [number, number, number, number?];
  return [red, green, blue, alpha / 255];
}

/** What shows of a color, translucent or not, over an opaque one. */
const over = (top: Color, below: Color, opacity = top[3]): Color =>
  [0, 1, 2].map((channel) => top[channel]! * opacity + below[channel]! * (1 - opacity)).concat(1) as unknown as Color;

function luminance(color: Color): number {
  const [red, green, blue] = color.slice(0, 3).map((value) => {
    const part = value / 255;
    return part <= .04045 ? part / 12.92 : ((part + .055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return .2126 * red + .7152 * green + .0722 * blue;
}

/** The contrast ratio of WCAG 2.2, from 1 to 21. */
function contrast(front: Color, back: Color): number {
  const [dark, bright] = [luminance(over(front, back)), luminance(back)].sort((a, b) => a - b) as [number, number];
  return (bright + .05) / (dark + .05);
}

/** The colors of a token: one, or those of its gradient. */
function colors(theme: Theme, name: string): Color[] {
  const found = theme.get(name)?.match(/#[0-9a-f]{3,8}/g);
  assert.ok(found, `--${name} has no color.`);
  return found.map(parse);
}

function atLeast(minimum: number, fronts: readonly string[], backs: readonly string[]) {
  for (const [label, theme] of Object.entries(themes)) {
    for (const front of fronts) {
      for (const back of backs) {
        for (const ground of colors(theme, back)) {
          const ratio = contrast(colors(theme, front)[0]!, ground);
          assert.ok(ratio >= minimum, `Tema ${label}: --${front} sobre --${back} da ${ratio.toFixed(2)}:1 y necesita ${minimum}:1.`);
        }
      }
    }
  }
}

const papers = ['page', 'surface', 'surface-raised'];

test('contrast: the ratios of WCAG', () => {
  assert.equal(contrast(parse('#000'), parse('#fff')), 21);
  assert.equal(contrast(parse('#777777'), parse('#ffffff')).toFixed(2), '4.48');
  assert.equal(contrast(parse('#00000080'), parse('#fff')).toFixed(2), contrast(over(parse('#000'), parse('#fff'), 128 / 255), parse('#fff')).toFixed(2));
});

test('contrast: what is studied reaches 7:1 wherever it is written', () => {
  atLeast(7, ['text', 'reading', 'meaning'], [...papers, 'list', 'list-lead', 'list-open', 'list-open-lead', 'list-open-wide', 'list-hover', 'strip-background', 'list-paper', 'list-mark', 'paper-open', 'flashcard-paper', 'flashcard-strip', 'chip-bg']);
});

test('contrast: every other text reaches 4.5:1', () => {
  atLeast(4.5, ['text-soft', 'muted'], [...papers, 'hover', 'count-bg', 'kbd-bg', 'chip-bg', 'list', 'list-lead', 'list-open', 'list-open-lead', 'list-open-wide', 'list-hover', 'search-panel']);
  atLeast(4.5, ['accent'], [...papers, 'list', 'list-lead', 'list-open', 'list-open-lead', 'list-open-wide', 'list-hover', 'accent-soft', 'accent-wash', 'action-bg', 'strip-background', 'list-paper', 'paper-open']);
  atLeast(4.5, ['kanji-collection', 'kanji-advanced'], [...papers, 'list', 'list-lead', 'list-open', 'list-open-lead', 'list-open-wide', 'list-paper', 'list-mark', 'paper-open', 'mark-background']);
  atLeast(4.5, ['info-text'], ['info-bg']);
  atLeast(4.5, ['translation-text'], [...papers, 'list', 'list-lead', 'list-open', 'list-open-lead', 'list-open-wide', 'translation-bg']);
  atLeast(4.5, ['on-accent'], ['accent-fill', 'medium-fill', 'hard-fill']);
  atLeast(4.5, ['error'], papers);
});

test('contrast: the text on the search panel reaches 4.5:1 also over its waves', () => {
  for (const [label, theme] of Object.entries(themes)) {
    for (const ground of colors(theme, 'search-panel')) {
      const wave = over(colors(theme, 'search-wave')[0]!, ground, Number(theme.get('search-wave-strength')));
      const ratio = contrast(colors(theme, 'text-soft')[0]!, wave);
      assert.ok(ratio >= 4.5, `Tema ${label}: --text-soft sobre las olas da ${ratio.toFixed(2)}:1.`);
    }
  }
});

test('contrast: the focus ring, the dots of the difficulty and the outline of the search reach 3:1', () => {
  atLeast(3, ['focus-ring'], [...papers, 'list', 'list-lead', 'list-open', 'list-open-lead', 'list-open-wide', 'list-hover', 'search-panel']);
  atLeast(3, ['easy', 'medium', 'hard', 'no-difficulty'], [...papers, 'list', 'list-lead', 'list-open', 'list-open-lead', 'list-open-wide', 'list-hover']);
  for (const level of ['easy', 'medium', 'hard']) atLeast(3, [level], [`${level}-tint`]);
  atLeast(3, ['search-line', 'easy-line', 'medium-line', 'hard-line'], ['search-panel', 'surface']);
});
