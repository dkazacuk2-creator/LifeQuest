// Состояние интерфейса (вкладки, выбранные периоды), реестр действий и общие помощники.

import { addDays, addMonths, endOfMonth, formatShort, monthTitle, plural, startOfMonth, startOfWeek, today, daysBetween, parseISO } from './dates.js';
import { state } from './store.js';

export const view = {
  tab: 'home',
  finance: { mode: 'month', offset: 0, from: null, to: null, filter: 'all', catKind: 'expense', limit: 40 },
  goals: { section: 'goals', filter: 'active' },
  tasks: { tab: 'today' },
  analytics: { mode: 'month', offset: 0, from: null, to: null },
};

let renderer = () => {};
export function setRenderer(fn) {
  renderer = fn;
}
export function rerender() {
  renderer();
}

/* ---------- Реестр действий (data-action="...") ---------- */

export const actions = {};
export function registerActions(obj) {
  Object.assign(actions, obj);
}

/* ---------- Периоды ---------- */

export function resolvePeriod(p, now = today()) {
  if (p.mode === 'week') {
    const from = startOfWeek(addDays(now, p.offset * 7));
    const to = addDays(from, 6);
    return { from, to, label: `${formatShort(from)} – ${formatShort(to)}`, bucket: 'day', navigable: true };
  }
  if (p.mode === 'month') {
    const from = startOfMonth(addMonths(now, p.offset));
    const to = endOfMonth(from);
    return { from, to, label: monthTitle(from), bucket: 'day', navigable: true };
  }
  const from = p.from || addDays(now, -29);
  const to = p.to || now;
  const days = daysBetween(from, to) + 1;
  return {
    from,
    to,
    label: `${formatShort(from, true)} – ${formatShort(to, true)}`,
    bucket: days <= 35 ? 'day' : days <= 150 ? 'week' : 'month',
    navigable: false,
  };
}

export function periodControl(key, p) {
  const r = resolvePeriod(p);
  const seg = (mode, label) => `<button class="${p.mode === mode ? 'active' : ''}" data-action="period-mode" data-key="${key}" data-mode="${mode}">${label}</button>`;
  const custom =
    p.mode === 'custom'
      ? `<div class="grid2" style="margin-top:10px">
          <div class="field" style="margin:0"><label>С</label><input type="date" value="${r.from}" data-action-change="period-from" data-key="${key}"></div>
          <div class="field" style="margin:0"><label>По</label><input type="date" value="${r.to}" data-action-change="period-to" data-key="${key}"></div>
        </div>`
      : `<div class="row between" style="margin-top:8px">
          <button class="icon-btn" data-action="period-nav" data-key="${key}" data-dir="-1" aria-label="Назад">${'‹'}</button>
          <span class="bold">${r.label}</span>
          <button class="icon-btn" data-action="period-nav" data-key="${key}" data-dir="1" aria-label="Вперёд" ${p.offset >= 0 ? 'disabled style="opacity:.3"' : ''}>${'›'}</button>
        </div>`;
  return `<div class="seg">${seg('week', 'Неделя')}${seg('month', 'Месяц')}${seg('custom', 'Период')}</div>${custom}`;
}

registerActions({
  'period-mode': (el) => {
    const p = view[el.dataset.key];
    p.mode = el.dataset.mode;
    p.offset = 0;
    rerender();
  },
  'period-nav': (el) => {
    const p = view[el.dataset.key];
    const next = p.offset + Number(el.dataset.dir);
    if (next > 0) return;
    p.offset = next;
    rerender();
  },
});

export function onChangeAction(el) {
  const p = view[el.dataset.key];
  if (!p || !el.value) return;
  if (el.dataset.actionChange === 'period-from') p.from = el.value;
  if (el.dataset.actionChange === 'period-to') p.to = el.value;
  if (p.from && p.to && p.from > p.to) {
    if (el.dataset.actionChange === 'period-from') p.to = p.from;
    else p.from = p.to;
  }
  rerender();
}

/* ---------- Поиск сущностей ---------- */

export const categoryName = (id) => state.categories.find((c) => c.id === id)?.name || 'Без категории';
export const goalById = (id) => state.goals.find((g) => g.id === id);
export const challengeById = (id) => state.challenges.find((c) => c.id === id);

export function categoriesOf(type) {
  return state.categories.filter((c) => c.type === type);
}

export function lastCategory(type) {
  try {
    const id = localStorage.getItem('lq_last_cat_' + type);
    if (id && state.categories.some((c) => c.id === id)) return id;
  } catch {
    /* ignore */
  }
  return categoriesOf(type)[0]?.id || '';
}

export function rememberCategory(type, id) {
  try {
    localStorage.setItem('lq_last_cat_' + type, id);
  } catch {
    /* ignore */
  }
}

export { plural, parseISO };

export function goTab(tab) {
  view.tab = tab;
  rerender();
}
