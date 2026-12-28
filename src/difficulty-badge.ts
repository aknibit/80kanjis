import { difficultyIcon, difficultyLabels } from './lib/difficulty.ts';
import type { Difficulty } from './types.ts';

/** The dots of the kanji cards, named for screen readers and in a tooltip. */
export function difficultyBadge(difficulty: Difficulty, className: string): HTMLElement {
  const badge = document.createElement('span');
  badge.className = `difficulty-badge ${className}`;
  badge.innerHTML = difficultyIcon(difficulty);
  badge.dataset.difficulty = difficulty;
  badge.title = `Dificultad: ${difficultyLabels[difficulty]}`;
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', badge.title);
  return badge;
}
