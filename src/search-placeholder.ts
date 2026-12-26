/**
 * Shows the longest search hint that fits the input; the last one, the shortest, when none does.
 * Measured with the input's own font, so it adapts to any width without fixed breakpoints.
 */
export function fitPlaceholder(input: HTMLInputElement, hints: readonly [string, ...string[]]) {
  const context = document.createElement('canvas').getContext('2d');
  const update = () => {
    if (!context || input.clientWidth === 0) return;
    const style = getComputedStyle(input);
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    input.placeholder = hints.find((hint) => context.measureText(hint).width <= input.clientWidth) ?? hints.at(-1)!;
  };
  input.placeholder = hints[0];
  new ResizeObserver(update).observe(input);
  // DM Sans may load after the first measurement and change the text width.
  void document.fonts.ready.then(update);
}
