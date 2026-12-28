/**
 * The drop-down of the site, made by hand: the difficulty beside the search box (difficulty-selector.ts) and the category
 * of each section (content-ui.ts). It is a select-only combobox (WAI-ARIA APG): a button shows the choice, and a list of
 * options, each with its count, opens under it. A native <select> could not keep the tints of the levels nor the counts at
 * the right, since browsers draw its list themselves. style.css has what the two share in `.drop-down-*`.
 */
const chevron = '<svg class="drop-down-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m4 6 4 4 4-4"/></svg>';
// Type-ahead matches the first letter without its accent.
const initial = (text: string) => text.normalize('NFD').charAt(0).toLowerCase();

export interface DropDownSetup<T extends string> {
  /** Its name in the ids and in the classes: `difficulty` is `.difficulty-selector`, `.difficulty-trigger`… */
  readonly name: string;
  readonly label: string;
  readonly choices: Readonly<Record<T, string>>;
  readonly value: T;
  /** What goes before the text of a choice. */
  readonly icon?: (choice: T) => string;
  /** Someone picked another choice. */
  readonly onPick: (choice: T) => void;
  /** A control of its own under the options, which the arrows and Tab also reach. */
  readonly foot?: { readonly element: HTMLElement; readonly control: HTMLElement };
}

export interface DropDown<T extends string> {
  readonly element: HTMLElement;
  readonly trigger: HTMLButtonElement;
  /** Show another choice, without calling `onPick`. */
  show(choice: T): void;
  /** What each choice would show. One without a count is hidden. */
  showCounts(counts: Partial<Record<T, number>>): void;
  close(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createDropDown<T extends string>({ name, label: title, choices, value: first, icon, onPick, foot }: DropDownSetup<T>): DropDown<T> {
  let value = first;
  let active = first;
  const host = element('div', `drop-down ${name}-selector`);
  const label = element('span', `${name}-selector-label`, title);
  label.id = `${name}-selector-label`;
  const trigger = element('button', `drop-down-trigger ${name}-trigger`);
  trigger.type = 'button';
  trigger.id = `${name}-trigger`;
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', `${name}-options`);
  trigger.setAttribute('aria-labelledby', label.id);
  const triggerIcon = element('span', `${name}-choice-icon`);
  const triggerText = element('span', `drop-down-text ${name}-trigger-text`);
  if (icon) trigger.append(triggerIcon);
  trigger.append(triggerText);
  trigger.insertAdjacentHTML('beforeend', chevron);
  const panel = element('div', `drop-down-panel ${name}-panel`);
  panel.hidden = true;
  const list = element('ul', 'drop-down-options');
  list.id = `${name}-options`;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-labelledby', label.id);
  const options = new Map<T, HTMLLIElement>();
  for (const [choice, text] of Object.entries(choices) as [T, string][]) {
    const option = element('li', `drop-down-option ${name}-option`);
    option.id = `${name}-option-${choice}`;
    option.setAttribute('role', 'option');
    option.dataset.choice = choice;
    if (icon) {
      const optionIcon = element('span', `${name}-choice-icon`);
      optionIcon.innerHTML = icon(choice);
      option.append(optionIcon);
    }
    option.append(element('span', 'drop-down-text', text), element('span', 'filter-count'));
    option.addEventListener('click', () => { pick(choice); close(); trigger.focus(); });
    list.append(option);
    options.set(choice, option);
  }
  // Clicking an option, or what is under them, keeps the focus on the button, as in a native select: it would go to the
  // page, which closes the list.
  panel.addEventListener('mousedown', (event) => event.preventDefault());
  panel.append(list);
  if (foot) panel.append(foot.element);
  host.append(label, trigger, panel);

  const visible = () => [...options].filter(([, option]) => !option.hidden).map(([choice]) => choice);
  function show(choice: T) {
    value = choice;
    trigger.dataset.choice = choice;
    if (icon) triggerIcon.innerHTML = icon(choice);
    triggerText.textContent = choices[choice];
    for (const [id, option] of options) option.setAttribute('aria-selected', String(id === choice));
  }
  function pick(choice: T) {
    if (choice === value) return;
    show(choice);
    onPick(choice);
  }
  function highlight(choice: T) {
    active = choice;
    for (const [id, option] of options) option.classList.toggle('is-active', id === choice);
    trigger.setAttribute('aria-activedescendant', options.get(choice)!.id);
    options.get(choice)!.scrollIntoView({ block: 'nearest' });
  }
  const isOpen = () => !panel.hidden;
  // A tap or click anywhere else closes the list without changing the choice.
  const outside = (event: Event) => { if (!host.contains(event.target as Node)) close(); };
  function open(choice = value) {
    panel.hidden = false;
    document.addEventListener('pointerdown', outside);
    trigger.setAttribute('aria-expanded', 'true');
    highlight(visible().includes(choice) ? choice : visible()[0]);
  }
  function rest() {
    trigger.removeAttribute('aria-activedescendant');
    for (const option of options.values()) option.classList.remove('is-active');
  }
  function close() {
    panel.hidden = true;
    document.removeEventListener('pointerdown', outside);
    trigger.setAttribute('aria-expanded', 'false');
    rest();
  }
  show(value);

  trigger.addEventListener('click', () => (isOpen() ? close() : open()));
  trigger.addEventListener('keydown', (event) => {
    const shown = visible();
    const index = shown.indexOf(active);
    const move = (to: number) => highlight(shown[Math.max(0, Math.min(shown.length - 1, to))]);
    if (!isOpen()) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) { event.preventDefault(); open(); }
      else if (event.key === 'Home') { event.preventDefault(); open(shown[0]); }
      else if (event.key === 'End') { event.preventDefault(); open(shown.at(-1)); }
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (event.altKey) return;
      if (foot && index === shown.length - 1) foot.control.focus();
      else move(index + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (event.altKey) { pick(active); close(); } else move(index - 1);
    } else if (event.key === 'Home' || event.key === 'PageUp') { event.preventDefault(); move(0); }
    else if (event.key === 'End' || event.key === 'PageDown') { event.preventDefault(); move(shown.length - 1); }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(active); close(); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'Tab') {
      pick(active);
      // The control under the options is the next stop.
      if (!foot || event.shiftKey) close();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // Type-ahead: the next option whose name starts with that letter (f: Fácil, d: Difícil).
      const after = [...shown.slice(index + 1), ...shown.slice(0, index + 1)];
      const match = after.find((choice) => initial(choices[choice]) === initial(event.key));
      if (match) { event.preventDefault(); highlight(match); }
    }
  });
  foot?.control.addEventListener('focus', rest);
  foot?.element.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'Escape') return;
    event.preventDefault();
    if (event.key === 'Escape') close();
    trigger.focus();
    if (event.key === 'ArrowUp') highlight(visible().at(-1)!);
  });
  // Focus moving to another control closes the list. A tap on an option moves it nowhere (no related target), so the
  // list stays open until its click arrives.
  host.addEventListener('focusout', (event) => {
    if (event.relatedTarget instanceof Node && !host.contains(event.relatedTarget)) close();
  });

  return {
    element: host,
    trigger,
    show,
    showCounts(counts) {
      for (const [choice, option] of options) {
        const count = counts[choice];
        option.hidden = count === undefined;
        option.querySelector('.filter-count')!.textContent = String(count ?? 0);
      }
    },
    close,
  };
}
