/**
 * Masonry for lexicon cards: each card goes to the shortest column, so it keeps its own height and the order
 * still reads from left to right. Native CSS masonry (grid-lanes) is not in every browser yet, and CSS columns
 * would order the cards from top to bottom.
 *
 * CSS sets the minimum card width (--card-min) and the gap (--card-gap); this says how wide the cards are
 * (--card-width), places them and gives the list its height. With hundreds of cards, laying them out is what takes time:
 * they are told their width before they are on the page, and measured only when it or one of them changes.
 */
export function setupMasonry(list: HTMLElement): { replace(cards: DocumentFragment): void; update(): void } {
  let frame = 0;
  let columns = 1;
  let cardWidth = 0;
  let gap = 0;
  let laidWidth = 0;
  let heights = new Map<Element, number>();

  /** How wide the cards are, from the room there is. Without any (the page is away), as they were. */
  function size(): boolean {
    const width = list.clientWidth;
    if (width === 0 || width === laidWidth) return false;
    laidWidth = width;
    const style = getComputedStyle(list);
    gap = parseFloat(style.getPropertyValue('--card-gap')) || 0;
    const minimum = parseFloat(style.getPropertyValue('--card-min')) || width;
    columns = Math.max(1, Math.floor((width + gap) / (minimum + gap)));
    cardWidth = (width - gap * (columns - 1)) / columns;
    list.style.setProperty('--card-width', `${cardWidth}px`);
    return true;
  }

  function place() {
    cancelAnimationFrame(frame);
    frame = 0;
    const cards = [...list.children] as HTMLElement[];
    if (cards.length === 0 || laidWidth === 0) return;
    // Read every height before the first write, so the browser lays the cards out once.
    heights = new Map(cards.map((card) => [card, card.getBoundingClientRect().height]));
    const bottoms = Array<number>(columns).fill(0);
    for (const card of cards) {
      const column = bottoms.indexOf(Math.min(...bottoms));
      // Whole pixels keep the text sharp; the next card starts from where this one really ends.
      const top = Math.round(bottoms[column]);
      card.style.transform = `translate(${Math.round(column * (cardWidth + gap))}px, ${top}px)`;
      bottoms[column] = top + heights.get(card)! + gap;
    }
    list.style.height = `${Math.ceil(Math.max(...bottoms) - gap)}px`;
  }

  // A new width (window, zoom) or a new card height (web fonts arriving) lays the cards out again on the next
  // frame. Transforms do not resize anything, so a layout never triggers itself. It also reports what it starts to
  // watch, which is as it was just measured.
  const observer = new ResizeObserver((entries) => {
    const changed = entries.some(({ target, borderBoxSize: [box] }) => (target === list ? list.clientWidth !== laidWidth
      : Math.abs(box.blockSize - (heights.get(target) ?? 0)) > .5));
    if (changed && !frame) frame = requestAnimationFrame(() => { size(); place(); });
  });
  return {
    replace(cards) {
      observer.disconnect();
      // The gap is another one for the flashcards.
      laidWidth = 0;
      list.replaceChildren();
      size();
      list.append(cards);
      place();
      observer.observe(list);
      for (const card of list.children) observer.observe(card);
    },
    update() { if (size()) place(); },
  };
}
