/** How the page makes its elements. */

export function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string) {
  const result = document.createElement(tag);
  result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}

export function japanese<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string) {
  const result = node(tag, className, text);
  result.lang = 'ja';
  return result;
}

/** Opens over the whole window. */
export const expandIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"/></svg>';

/** Text that may wrap after each slash, so that 高校／高等学校 or contemplación/festival never splits inside a word. */
export function slashed<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string) {
  const result = node(tag, className);
  for (const part of text.split(/(?<=[/／])/)) {
    if (result.firstChild) result.append(document.createElement('wbr'));
    result.append(part);
  }
  return result;
}
