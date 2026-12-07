import { state, save, remove, onChange, checkAchievements } from '../store.js';
import { view, registerActions, rerender, challengeById, goalById } from '../view.js';
import { esc, icon, openForm, openSheet, confirmDialog, toast, progressBar, emptyState } from '../ui.js';
import { formatMoney, toInputValue } from '../money.js';
import { formatShort, remainingText, today } from '../dates.js';
import { GOAL_TYPES, METRICS, challengeProgress, goalProgress, uid, nowTs } from '../logic.js';
import { openTaskForm, taskRow } from './tasks.js';
import { celebrate } from './celebrate.js';

const ctx = () => ({ transactions: state.transactions, tasks: state.tasks });

function progressText(g, p) {
  if (g.metric === 'money') return `${formatMoney(p.current)} из ${formatMoney(p.target)}`;
  if (g.metric === 'count') return `${p.current} из ${p.target}${g.unit ? ' ' + g.unit : ''}`;
  if (g.metric === 'tasks') return p.target ? `${p.current} из ${p.target} задач` : 'Привяжите к цели задачи';
  return p.target ? `${p.current} из ${p.target} этапов` : 'Добавьте этапы';
}

function timeText(item) {
  if (item.status === 'completed') return `Завершено ${formatShort((item.completedAt || '').slice(0, 10) || today())}`;
  return remainingText(item.end);
}

/* ------------------------------------------------------------------ */
/* Форма цели                                                           */
/* ------------------------------------------------------------------ */

export function openGoalForm(goal = null, preset = {}) {
  const g = goal || { type: 'personal', metric: 'count', start: today(), ...preset };
  const chals = state.challenges.filter((c) => c.status === 'active' || c.id === g.challengeId);
  const fields = [
    { name: 'title', type: 'text', label: 'Название', required: true, value: g.title || '', placeholder: 'Например, «Заработать 100 000 ₽»' },
    { name: 'type', type: 'select', label: 'Тип цели', value: g.type, options: Object.entries(GOAL_TYPES).map(([value, label]) => ({ value, label })) },
    { name: 'metric', type: 'select', label: 'Как измерять результат', value: g.metric, options: Object.entries(METRICS).map(([value, label]) => ({ value, label })) },
    { name: 'targetMoney', type: 'money', label: 'Желаемый результат', value: g.metric === 'money' && g.target ? toInputValue(g.target) : '', hint: 'Считается автоматически из доходов с типом «Заработок» за период цели', hidden: g.metric !== 'money' },
    { name: 'targetCount', type: 'number', label: 'Желаемый результат (число)', value: g.metric === 'count' && g.target ? String(g.target) : '', hidden: g.metric !== 'count', placeholder: 'Например, 30' },
    { name: 'unit', type: 'text', label: 'Единица (необязательно)', value: g.unit || '', placeholder: 'книг, тренировок, часов…', hidden: g.metric !== 'count' },
    { name: 'start', type: 'date', label: 'Начало', value: g.start || today(), required: true },
    { name: 'end', type: 'date', label: 'Конец (необязательно)', value: g.end || '' },
    { name: 'milestones', type: 'textarea', label: 'Промежуточные этапы (по одному в строке)', value: (g.milestones || []).map((m) => m.title).join('\n'), placeholder: 'Первый этап\nВторой этап' },
  ];
  if (chals.length) fields.push({ name: 'challengeId', type: 'select', label: 'Челлендж', value: g.challengeId || '', options: [{ value: '', label: 'Без челленджа' }, ...chals.map((c) => ({ value: c.id, label: c.title }))] });
  fields.push({ name: 'desc', type: 'textarea', label: 'Описание (необязательно)', value: g.desc || '' });

  return openForm({
    title: goal ? 'Изменить цель' : 'Новая цель',
    fields,
    onMount: (form) => {
      const sync = () => {
        const m = form.elements.metric.value;
        form.querySelector('[data-field="targetMoney"]').hidden = m !== 'money';
        form.querySelector('[data-field="targetCount"]').hidden = m !== 'count';
        form.querySelector('[data-field="unit"]').hidden = m !== 'count';
      };
      form.elements.metric.addEventListener('change', sync);
      form.elements.type.addEventListener('change', () => {
        if (!goal && form.elements.type.value === 'finance' && form.elements.metric.value === 'count') {
          form.elements.metric.value = 'money';
          sync();
        }
      });
    },
    validate: (v) => {
      if (v.end && v.end < v.start) return { message: 'Конец не может быть раньше начала', field: 'end' };
      if (v.metric === 'money' && !(v.targetMoney > 0)) return { message: 'Укажите желаемую сумму', field: 'targetMoney' };
      if (v.metric === 'count' && !(v.targetCount > 0)) return { message: 'Укажите желаемое число больше нуля', field: 'targetCount' };
      if (v.metric === 'milestones' && !v.milestones.split('\n').some((l) => l.trim())) return { message: 'Добавьте хотя бы один этап', field: 'milestones' };
      return '';
    },
    onDelete: goal ? (sheet) => deleteGoal(goal, sheet) : null,
    onSubmit: async (v) => {
      const old = goal?.milestones || [];
      const milestones = v.milestones
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((title) => ({ id: old.find((m) => m.title === title)?.id || uid(), title, done: !!old.find((m) => m.title === title)?.done }));
      const target = v.metric === 'money' ? v.targetMoney : v.metric === 'count' ? v.targetCount : 0;
      const history = goal ? [...goal.history, { at: nowTs(), text: 'Цель изменена' }] : [{ at: nowTs(), text: 'Цель создана' }];
      const rec = {
        ...(goal || { id: uid(), status: 'active', createdAt: nowTs() }),
        title: v.title,
        desc: v.desc,
        type: v.type,
        metric: v.metric,
        target,
        unit: v.metric === 'count' ? v.unit : '',
        start: v.start,
        end: v.end,
        milestones,
        challengeId: v.challengeId || null,
        history,
      };
      await save('goals', rec);
      toast(goal ? 'Цель обновлена' : 'Цель создана');
    },
  });
}

async function deleteGoal(goal, sheet) {
  const ok = await confirmDialog({ title: 'Удалить цель?', text: `«${goal.title}» и вся история прогресса будут удалены. Привязанные задачи останутся.` });
  if (!ok) return;
  await remove('goals', goal.id);
  for (const t of state.tasks.filter((x) => x.goalId === goal.id)) await save('tasks', { ...t, goalId: null });
  sheet.close();
  toast('Цель удалена');
}

/* ------------------------------------------------------------------ */
/* Карточки                                                             */
/* ------------------------------------------------------------------ */

export function goalCard(g) {
  const p = goalProgress(g, ctx());
  const reached = g.status === 'active' && p.reached;
  const chal = g.challengeId && challengeById(g.challengeId);
  return `<button class="card" data-action="goal-open" data-id="${g.id}" style="display:block;width:100%;text-align:left;border:0">
    <div class="row between"><span class="bold ellipsis">${esc(g.title)}</span><span class="bold ${reached || g.status === 'completed' ? 'income' : ''}">${g.status === 'completed' ? '100' : p.pct}%</span></div>
    <div style="margin:8px 0">${progressBar(g.status === 'completed' ? 100 : p.pct, reached || g.status === 'completed' ? 'income' : '')}</div>
    <div class="row between small muted"><span class="ellipsis">${progressText(g, p)}</span><span>${timeText(g)}</span></div>
    <div class="row small" style="margin-top:8px;gap:6px;flex-wrap:wrap"><span class="chip">${GOAL_TYPES[g.type]}</span>${chal ? `<span class="chip acc">${esc(chal.title)}</span>` : ''}${reached ? '<span class="chip good">Цель достигнута</span>' : ''}</div>
  </button>`;
}

export function challengeCard(c) {
  const p = challengeProgress(c, { goals: state.goals, tasks: state.tasks, transactions: state.transactions });
  return `<button class="card" data-action="chal-open" data-id="${c.id}" style="display:block;width:100%;text-align:left;border:0">
    <div class="row between"><span class="bold ellipsis">${icon('flag', 16)} ${esc(c.title)}</span><span class="bold">${c.status === 'completed' ? 100 : p.pct}%</span></div>
    <div style="margin:8px 0">${progressBar(c.status === 'completed' ? 100 : p.pct)}</div>
    <div class="row between small muted"><span>Целей: ${p.goals} · задач: ${p.tasksDone}/${p.tasks}</span><span>${timeText(c)}</span></div>
  </button>`;
}

/* ------------------------------------------------------------------ */
/* Детали цели                                                          */
/* ------------------------------------------------------------------ */

function goalDetailHtml(g) {
  const p = goalProgress(g, ctx());
  const done = g.status === 'completed';
  const linked = state.tasks.filter((t) => t.goalId === g.id);
  const ms = g.milestones || [];
  const chal = g.challengeId && challengeById(g.challengeId);
  const hist = [...g.history].reverse();
  return `<div class="stack">
    <div class="card">
      <div class="row between"><span class="chip">${GOAL_TYPES[g.type]}</span><span class="small muted">${timeText(g)}</span></div>
      <div style="font-size:30px;font-weight:750;margin:10px 0 2px">${done ? 100 : p.pct}%</div>
      ${progressBar(done ? 100 : p.pct, done || p.reached ? 'income' : '')}
      <div class="small muted" style="margin-top:6px">${progressText(g, p)}</div>
      <div class="small muted" style="margin-top:2px">${formatShort(g.start, true)}${g.end ? ' – ' + formatShort(g.end, true) : ''}${chal ? ' · ' + esc(chal.title) : ''}</div>
      ${g.desc ? `<p style="margin:10px 0 0">${esc(g.desc)}</p>` : ''}
      ${p.reached && !done ? '<div class="chip good" style="margin-top:10px">Цель достигнута, можно завершить</div>' : ''}
    </div>
    ${
      g.metric === 'count' && !done
        ? `<div class="card"><h2>Отметить прогресс</h2>
            <div class="stepper"><button class="btn secondary" data-g="add" data-v="-1" aria-label="Минус">${icon('minus')}</button>
            <input class="input" id="gDelta" type="text" inputmode="numeric" value="1" aria-label="Сколько добавить">
            <button class="btn" data-g="add" data-v="1">${icon('plus')} Добавить</button></div>
            <div class="row" style="gap:8px;margin-top:10px">${[1, 5, 10].map((n) => `<button class="btn secondary small" data-g="quick" data-v="${n}">+${n}</button>`).join('')}</div></div>`
        : ''
    }
    ${
      ms.length
        ? `<div class="card"><h2>Этапы<span class="right">${ms.filter((m) => m.done).length} из ${ms.length}</span></h2><div class="list">${ms
            .map(
              (m, i) => `<div class="item" style="padding:8px 0"><button class="check ${m.done ? 'done' : ''}" data-g="ms" data-i="${i}" ${done ? 'disabled' : ''}>${icon('check')}</button><span class="grow ${m.done ? 'done-text' : ''}">${esc(m.title)}</span></div>`,
            )
            .join('')}</div></div>`
        : ''
    }
    <div class="card"><h2>Задачи цели<span class="right"><button class="btn ghost small" data-g="task" style="min-height:0;padding:0">+ Задача</button></span></h2>
      ${linked.length ? `<div class="list">${linked.map((t) => taskRow(t, { withLinks: false })).join('')}</div>` : '<p class="muted small" style="margin:0">Задач пока нет</p>'}</div>
    <div class="card"><h2>История</h2>${
      hist.length
        ? `<div class="list">${hist
            .slice(0, 30)
            .map((h) => `<div class="item small" style="padding:7px 0"><span class="muted" style="width:62px;flex:none">${formatShort(h.at.slice(0, 10))}</span><span class="grow">${esc(h.text)}</span></div>`)
            .join('')}</div>`
        : '<p class="muted small" style="margin:0">Пусто</p>'
    }</div>
    <div class="actions"><button class="btn secondary" data-g="edit">${icon('edit', 18)} Изменить</button>
      ${done ? '<button class="btn" data-g="reopen">Вернуть в работу</button>' : '<button class="btn" data-g="complete">Завершить</button>'}</div>
    <div class="actions"><button class="btn secondary" data-g="archive">${g.status === 'archived' ? 'Вернуть из архива' : 'В архив'}</button><button class="btn danger" data-g="delete">Удалить</button></div>
  </div>`;
}

export function openGoalDetail(id) {
  const first = goalById(id);
  if (!first) return;
  const sheet = openSheet({ title: first.title, html: '', onClose: () => off() });
  const draw = () => {
    const g = goalById(id);
    if (!g) return sheet.close();
    sheet.el.querySelector('.sheet-head h2').textContent = g.title;
    const top = sheet.body.scrollTop;
    sheet.setBody(goalDetailHtml(g));
    sheet.body.scrollTop = top;
  };
  const off = onChange(draw);
  draw();

  sheet.body.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-g]');
    if (btn) {
      const g = goalById(id);
      if (!g) return;
      const act = btn.dataset.g;
      if (act === 'add' || act === 'quick') {
        const input = sheet.body.querySelector('#gDelta');
        let delta = act === 'quick' ? Number(btn.dataset.v) : Number(btn.dataset.v) * Number((input.value || '1').replace(/\D/g, '') || 1);
        if (!Number.isFinite(delta) || delta === 0) return toast('Введите число', 'error');
        const cur = goalProgress(g, ctx()).current;
        if (cur + delta < 0) return toast('Прогресс не может быть меньше нуля', 'error');
        await save('goals', { ...g, history: [...g.history, { at: nowTs(), text: delta > 0 ? `+${delta}${g.unit ? ' ' + g.unit : ''}` : `${delta}${g.unit ? ' ' + g.unit : ''} (исправление)`, delta }] });
        if (goalProgress(goalById(id), ctx()).reached) toast('Цель достигнута! Можно завершить');
        celebrate(checkAchievements());
      } else if (act === 'ms') {
        const i = Number(btn.dataset.i);
        const milestones = g.milestones.map((m, j) => (j === i ? { ...m, done: !m.done } : m));
        const text = `${milestones[i].done ? 'Этап выполнен' : 'Этап возвращён'}: ${milestones[i].title}`;
        await save('goals', { ...g, milestones, history: [...g.history, { at: nowTs(), text }] });
      } else if (act === 'task') openTaskForm(null, { goalId: g.id });
      else if (act === 'edit') openGoalForm(g);
      else if (act === 'complete') {
        const p = goalProgress(g, ctx());
        if (!p.reached) {
          const ok = await confirmDialog({ title: 'Завершить цель?', text: `Прогресс сейчас ${p.pct}%. Цель будет отмечена выполненной.`, confirmText: 'Завершить', danger: false });
          if (!ok) return;
        }
        await save('goals', { ...g, status: 'completed', completedAt: nowTs(), history: [...g.history, { at: nowTs(), text: 'Цель завершена' }] });
        toast('Цель завершена');
        celebrate(checkAchievements());
      } else if (act === 'reopen') await save('goals', { ...g, status: 'active', completedAt: null, history: [...g.history, { at: nowTs(), text: 'Возвращена в работу' }] });
      else if (act === 'archive') {
        const toArchive = g.status !== 'archived';
        await save('goals', { ...g, status: toArchive ? 'archived' : 'active', history: [...g.history, { at: nowTs(), text: toArchive ? 'Отправлена в архив' : 'Возвращена из архива' }] });
        toast(toArchive ? 'Цель в архиве' : 'Цель возвращена');
        if (toArchive) sheet.close();
      } else if (act === 'delete') deleteGoal(g, sheet);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Челленджи                                                            */
/* ------------------------------------------------------------------ */

export function openChallengeForm(c = null) {
  return openForm({
    title: c ? 'Изменить челлендж' : 'Новый челлендж',
    fields: [
      { name: 'title', type: 'text', label: 'Название', required: true, value: c?.title || '', placeholder: 'Например, «30 дней продуктивности»' },
      { name: 'desc', type: 'textarea', label: 'Описание (необязательно)', value: c?.desc || '' },
      { name: 'start', type: 'date', label: 'Начало', value: c?.start || today(), required: true },
      { name: 'end', type: 'date', label: 'Конец (необязательно)', value: c?.end || '' },
    ],
    validate: (v) => (v.end && v.end < v.start ? { message: 'Конец не может быть раньше начала', field: 'end' } : ''),
    onDelete: c ? (sheet) => deleteChallenge(c, sheet) : null,
    onSubmit: async (v) => {
      const rec = { ...(c || { id: uid(), status: 'active', createdAt: nowTs(), history: [{ at: nowTs(), text: 'Челлендж создан' }] }), title: v.title, desc: v.desc, start: v.start, end: v.end };
      await save('challenges', rec);
      toast(c ? 'Челлендж обновлён' : 'Челлендж создан');
    },
  });
}

async function deleteChallenge(c, sheet) {
  const ok = await confirmDialog({ title: 'Удалить челлендж?', text: `«${c.title}» будет удалён. Цели и задачи останутся, но потеряют привязку.` });
  if (!ok) return;
  await remove('challenges', c.id);
  for (const g of state.goals.filter((x) => x.challengeId === c.id)) await save('goals', { ...g, challengeId: null });
  for (const t of state.tasks.filter((x) => x.challengeId === c.id)) await save('tasks', { ...t, challengeId: null });
  sheet.close();
  toast('Челлендж удалён');
}

function challengeDetailHtml(c) {
  const p = challengeProgress(c, { goals: state.goals, tasks: state.tasks, transactions: state.transactions });
  const goals = state.goals.filter((g) => g.challengeId === c.id && g.status !== 'archived');
  const tasks = state.tasks.filter((t) => t.challengeId === c.id);
  const done = c.status === 'completed';
  return `<div class="stack">
    <div class="card"><div class="row between"><span class="small muted">${formatShort(c.start, true)}${c.end ? ' – ' + formatShort(c.end, true) : ''}</span><span class="small muted">${timeText(c)}</span></div>
      <div style="font-size:30px;font-weight:750;margin:10px 0 2px">${done ? 100 : p.pct}%</div>${progressBar(done ? 100 : p.pct, done ? 'income' : '')}
      ${c.desc ? `<p style="margin:10px 0 0">${esc(c.desc)}</p>` : ''}</div>
    <div class="card"><h2>Цели<span class="right"><button class="btn ghost small" data-c="goal" style="min-height:0;padding:0">+ Цель</button></span></h2>
      ${goals.length ? goals.map((g) => `<div style="margin-bottom:10px">${goalCard(g)}</div>`).join('') : '<p class="muted small" style="margin:0">Целей пока нет</p>'}</div>
    <div class="card"><h2>Задачи<span class="right"><button class="btn ghost small" data-c="task" style="min-height:0;padding:0">+ Задача</button></span></h2>
      ${tasks.length ? `<div class="list">${tasks.map((t) => taskRow(t, { withLinks: false })).join('')}</div>` : '<p class="muted small" style="margin:0">Задач пока нет</p>'}</div>
    <div class="actions"><button class="btn secondary" data-c="edit">${icon('edit', 18)} Изменить</button>${done ? '<button class="btn" data-c="reopen">Вернуть в работу</button>' : '<button class="btn" data-c="complete">Завершить</button>'}</div>
    <div class="actions"><button class="btn secondary" data-c="archive">${c.status === 'archived' ? 'Вернуть из архива' : 'В архив'}</button><button class="btn danger" data-c="delete">Удалить</button></div>
  </div>`;
}

export function openChallengeDetail(id) {
  const first = challengeById(id);
  if (!first) return;
  const sheet = openSheet({ title: first.title, html: '', onClose: () => off() });
  const draw = () => {
    const c = challengeById(id);
    if (!c) return sheet.close();
    sheet.el.querySelector('.sheet-head h2').textContent = c.title;
    const top = sheet.body.scrollTop;
    sheet.setBody(challengeDetailHtml(c));
    sheet.body.scrollTop = top;
  };
  const off = onChange(draw);
  draw();
  sheet.body.addEventListener('click', async (e) => {
    const goalBtn = e.target.closest('[data-action="goal-open"]');
    if (goalBtn) {
      e.stopPropagation();
      return openGoalDetail(goalBtn.dataset.id);
    }
    const btn = e.target.closest('[data-c]');
    if (!btn) return;
    const c = challengeById(id);
    if (!c) return;
    const act = btn.dataset.c;
    if (act === 'goal') openGoalForm(null, { challengeId: c.id });
    else if (act === 'task') openTaskForm(null, { challengeId: c.id });
    else if (act === 'edit') openChallengeForm(c);
    else if (act === 'complete') {
      const p = challengeProgress(c, { goals: state.goals, tasks: state.tasks, transactions: state.transactions });
      if (p.pct < 100) {
        const ok = await confirmDialog({ title: 'Завершить челлендж?', text: `Выполнено ${p.pct}%. Челлендж будет отмечен закрытым.`, confirmText: 'Завершить', danger: false });
        if (!ok) return;
      }
      await save('challenges', { ...c, status: 'completed', completedAt: nowTs() });
      toast('Челлендж завершён');
      celebrate(checkAchievements());
    } else if (act === 'reopen') await save('challenges', { ...c, status: 'active', completedAt: null });
    else if (act === 'archive') {
      const toArchive = c.status !== 'archived';
      await save('challenges', { ...c, status: toArchive ? 'archived' : 'active' });
      toast(toArchive ? 'Челлендж в архиве' : 'Челлендж возвращён');
      if (toArchive) sheet.close();
    } else if (act === 'delete') deleteChallenge(c, sheet);
  });
}

/* ------------------------------------------------------------------ */
/* Экран «Цели»                                                         */
/* ------------------------------------------------------------------ */

export function renderGoals() {
  const { section, filter } = view.goals;
  const isGoals = section === 'goals';
  const items = (isGoals ? state.goals : state.challenges).filter((x) => (filter === 'active' ? x.status === 'active' : x.status === 'completed'));
  items.sort((a, b) => (a.end || '9999').localeCompare(b.end || '9999'));
  const seg1 = `<div class="seg"><button class="${isGoals ? 'active' : ''}" data-action="goals-section" data-s="goals">Цели</button><button class="${!isGoals ? 'active' : ''}" data-action="goals-section" data-s="challenges">Челленджи</button></div>`;
  const seg2 = `<div class="seg"><button class="${filter === 'active' ? 'active' : ''}" data-action="goals-filter" data-f="active">Активные</button><button class="${filter === 'completed' ? 'active' : ''}" data-action="goals-filter" data-f="completed">Завершённые</button></div>`;
  let body;
  if (!items.length) {
    body =
      filter === 'active'
        ? `<div class="card">${emptyState({ iconName: 'target', text: isGoals ? 'Пока нет активных целей. Поставьте первую, например «Заработать 100 000 ₽ до конца месяца».' : 'Пока нет активных челленджей. Объедините несколько целей и задач в один челлендж.', buttonText: isGoals ? 'Создать цель' : 'Создать челлендж', action: isGoals ? 'add-goal' : 'add-challenge' })}</div>`
        : `<div class="card">${emptyState({ iconName: 'trophy', text: 'Завершённых пока нет.' })}</div>`;
  } else body = items.map((x) => (isGoals ? goalCard(x) : challengeCard(x))).join('');
  return `<div class="stack"><button class="btn block" data-action="${isGoals ? 'add-goal' : 'add-challenge'}">${icon('plus', 18)} ${isGoals ? 'Новая цель' : 'Новый челлендж'}</button>${seg1}${seg2}${body}</div>`;
}

registerActions({
  'add-goal': () => openGoalForm(),
  'add-challenge': () => openChallengeForm(),
  'goal-open': (el) => openGoalDetail(el.dataset.id),
  'chal-open': (el) => openChallengeDetail(el.dataset.id),
  'goals-section': (el) => {
    view.goals.section = el.dataset.s;
    rerender();
  },
  'goals-filter': (el) => {
    view.goals.filter = el.dataset.f;
    rerender();
  },
});
