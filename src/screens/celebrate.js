import { ACHIEVEMENTS } from '../logic.js';
import { toast } from '../ui.js';

/** Короткое ненавязчивое уведомление о новых достижениях. */
export function celebrate(ids) {
  if (!ids || !ids.length) return;
  ids.forEach((id, i) => {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (a) setTimeout(() => toast(`Достижение: ${a.title}`), 600 + i * 900);
  });
}
