import { state, save, remove, checkAchievements } from '../store.js';
import { view, registerActions, rerender, goalById, challengeById } from '../view.js';
import { esc, icon, openForm, confirmDialog, toast, emptyState } from '../ui.js';
import { formatShort, today, addDays } from '../dates.js';
import { PRIORITIES, REPEATS, bucketTasks, completeTask, reopenTask, uid, nowTs } from '../logic.js';
import { celebrate } from './celebrate.js';

function relDate(iso) {
  const t = today();
  if (iso === t) return 'сегодня';
  if (iso === addDays(t, 1)) return 'завтра';
  if (iso === addDays(t, -1)) return 'вчера';
  return formatShort(iso);
}

export function taskRow(t, { withLinks = true } = {}) {
  const now = today();
  const overdue = !t.done && (t.deadline || t.date) && (t.deadline || t.date) < now;
  const goal = t.goalId && goalById(t.goalId);
  const chal = t.challengeId && challengeById(t.challengeId);
  const meta = [
    t.date ? `<span>${icon('calendar', 13)} ${relDate(t.date)}</span>` : '',
    t.deadline ? `<span class="chip ${overdue ? 'bad' : ''}">${icon('flag', 12)} до ${relDate(t.deadline)}</span>` : '',
    t.repeat && t.repeat !== 'none' ? `<span>${icon('repeat', 13)}</span>` : '',
    withLinks && goal ? `<span class="chip acc">${esc(goal.title)}</span>` : '',
    withLinks && chal ? `<span class="chip acc">${esc(chal.title)}</span>` : '',
  ].join('');
  return `<div class="item" style="padding:9px 0">
    <button class="check p${t.priority} ${t.done ? 'done' : ''}" data-action="task-toggle" data-id="${t.id}" aria-label="${t.done ? 'Вернуть в работу' : 'Выполнено'}">${icon('check')}</button>
    <button class="grow" data-action="task-open" data-id="${t.id}" style="border:0;background:none;text-align:left;padding:0">
      <span class="title ${t.done ? 'done-text' : ''}" style="display:block">${esc(t.title)}</span>
      ${meta ? `<span class="meta">${meta}</span>` : ''}
    </button>
    <span class="prio-dot p${t.priority}d" title="${PRIORITIES[t.priority]}"></span>
  </div>`;
}

export function openTaskForm(task = null, preset = {}) {
  const goals = state.goals.filter((g) => g.status === 'active' || g.id === task?.goalId);
  const chals = state.challenges.filter((c) => c.status === 'active' || c.id === task?.challengeId);
  const t = task || { date: today(), priority: 2, repeat: 'none', ...preset };
  const fields = [
    { name: 'title', type: 'text', label: 'Что нужно сделать', required: true, value: t.title || '' },
    { name: 'date', type: 'date', label: 'Когда', value: t.date || '' },
    { name: 'deadline', type: 'date', label: 'Дедлайн (необязательно)', value: t.deadline || '' },
    { name: 'priority', type: 'chips', label: 'Приоритет', value: t.priority, options: Object.entries(PRIORITIES).map(([value, label]) => ({ value, label })) },
    { name: 'repeat', type: 'select', label: 'Повторение', value: t.repeat || 'none', options: Object.entries(REPEATS).map(([value, label]) => ({ value, label })) },
  ];
  if (goals.length) fields.push({ name: 'goalId', type: 'select', label: 'Цель', value: t.goalId || '', options: [{ value: '', label: 'Без цели' }, ...goals.map((g) => ({ value: g.id, label: g.title }))] });
  if (chals.length) fields.push({ name: 'challengeId', type: 'select', label: 'Челлендж', value: t.challengeId || '', options: [{ value: '', label: 'Без челленджа' }, ...chals.map((c) => ({ value: c.id, label: c.title }))] });
  fields.push({ name: 'desc', type: 'textarea', label: 'Описание (необязательно)', value: t.desc || '' });

  return openForm({
    title: task ? 'Изменить задачу' : 'Новая задача',
    fields,
    validate: (v) => {
      if (v.date && v.deadline && v.deadline < v.date) return { message: 'Дедлайн не может быть раньше даты выполнения', field: 'deadline' };
      if (v.repeat !== 'none' && !v.date && !v.deadline) return { message: 'Для повторяющейся задачи укажите дату или дедлайн', field: 'date' };
      return '';
    },
    onDelete: task
      ? async (sheet) => {
          const ok = await confirmDialog({ title: 'Удалить задачу?', text: `«${task.title}» будет удалена.` });
          if (!ok) return;
          await remove('tasks', task.id);
          sheet.close();
          toast('Задача удалена');
        }
      : null,
    onSubmit: async (v) => {
      const rec = {
        ...(task || { id: uid(), createdAt: nowTs(), done: false, doneAt: null, doneDate: null }),
        title: v.title,
        desc: v.desc,
        date: v.date,
        deadline: v.deadline,
        priority: Number(v.priority) || 2,
        repeat: v.repeat || 'none',
        goalId: v.goalId || null,
        challengeId: v.challengeId || null,
      };
      await save('tasks', rec);
      toast(task ? 'Задача обновлена' : 'Задача добавлена');
    },
  });
}

export async function toggleTask(id) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  if (t.done) {
    await save('tasks', reopenTask(t));
    return;
  }
  const { done, next } = completeTask(t);
  await save('tasks', done);
  if (next) {
    await save('tasks', next);
    toast('Выполнено. Следующая задача создана');
  } else toast('Выполнено');
  celebrate(checkAchievements());
}

const TABS = [
  ['today', 'Сегодня'],
  ['upcoming', 'Предстоящие'],
  ['overdue', 'Просроченные'],
  ['done', 'Выполненные'],
];

const EMPTY = {
  today: 'На сегодня задач нет. Можно отдохнуть или добавить новую.',
  upcoming: 'Предстоящих задач нет.',
  overdue: 'Просроченных задач нет. Отлично!',
  done: 'Выполненных задач пока нет.',
};

export function renderTasks() {
  const b = bucketTasks(state.tasks);
  const tab = view.tasks.tab;
  const list = b[tab];
  const seg = TABS.map(([k, label]) => `<button class="${tab === k ? 'active' : ''}" data-action="tasks-tab" data-tab="${k}">${label}<span class="count">${b[k].length || ''}</span></button>`).join('');
  let body;
  if (!list.length) body = `<div class="card">${emptyState({ iconName: 'tasks', text: EMPTY[tab], buttonText: tab === 'today' || tab === 'upcoming' ? 'Добавить задачу' : '', action: 'add-task' })}</div>`;
  else if (tab === 'done') body = `<div class="card list">${list.slice(0, 100).map((t) => taskRow(t)).join('')}</div>${list.length > 100 ? '<p class="muted small" style="text-align:center">Показаны последние 100</p>' : ''}`;
  else body = `<div class="card list">${list.map((t) => taskRow(t)).join('')}</div>`;
  return `<div class="stack"><button class="btn block" data-action="add-task">${icon('plus', 18)} Новая задача</button><div class="seg">${seg}</div>${body}</div>`;
}

registerActions({
  'add-task': () => openTaskForm(),
  'task-toggle': (el) => toggleTask(el.dataset.id),
  'task-open': (el) => {
    const t = state.tasks.find((x) => x.id === el.dataset.id);
    if (t) openTaskForm(t);
  },
  'tasks-tab': (el) => {
    view.tasks.tab = el.dataset.tab;
    rerender();
  },
});
