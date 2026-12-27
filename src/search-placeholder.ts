/** The hints of a search box, from the longest text to the shortest. */
export type SearchHints = readonly [string, ...string[]];

/**
 * Shows the longest search hint that fits the input; the last one, the shortest, when none does.
 * Measured with the input's own font, so it adapts to any width without fixed breakpoints.
 * Returns what changes the hints, when the section does.
 */
export function fitPlaceholder(input: HTMLInputElement): (hints: SearchHints) => void {
  const context = document.createElement('canvas').getContext('2d');
  let hints: SearchHints = ['Busca…'];
  const update = () => {
    if (!context || input.clientWidth === 0) return;
    const style = getComputedStyle(input);
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    input.placeholder = hints.find((hint) => context.measureText(hint).width <= input.clientWidth) ?? hints.at(-1)!;
  };
  new ResizeObserver(update).observe(input);
  // DM Sans may load after the first measurement and change the text width.
  void document.fonts.ready.then(update);
  return (next) => {
    hints = next;
    input.placeholder = hints[0];
    update();
  };
}
