// Чистая бизнес-логика: никакого DOM и хранилища. Всё это покрыто тестами (tests/logic.test.mjs).

import { addDays, addMonths, daysBetween, eachDay, endOfMonth, startOfMonth, startOfWeek, today, weekdayIndex } from './dates.js';
import { distributeEvenly, sum } from './money.js';

/* ------------------------------------------------------------------ */
/* Идентификаторы                                                       */
/* ------------------------------------------------------------------ */

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function nowTs() {
  return new Date().toISOString();
}

/* ------------------------------------------------------------------ */
/* Справочники                                                          */
/* ------------------------------------------------------------------ */

export const INCOME_KINDS = {
  earned: 'Заработок',
  gift: 'Подарок',
  refund: 'Возврат',
  other: 'Прочее',
};

export const GOAL_TYPES = {
  finance: 'Финансовая',
  count: 'Количественная',
  study: 'Учебная',
  sport: 'Спортивная',
  personal: 'Личная',
  custom: 'Произвольная',
};

export const METRICS = {
  money: 'Заработок в рублях (считается сам)',
  count: 'Количество (отмечаю вручную)',
  tasks: 'По выполненным задачам цели',
  milestones: 'По этапам',
};

export const PRIORITIES = { 1: 'Высокий', 2: 'Обычный', 3: 'Низкий' };

export const REPEATS = { none: 'Не повторять', daily: 'Каждый день', weekly: 'Каждую неделю', monthly: 'Каждый месяц' };

export const DEFAULT_INCOME_CATEGORIES = ['Создание сайтов', 'Фриланс', 'Разработка ботов', 'Подработка', 'Продажа товаров', 'Прочее'];

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Продукты и супермаркеты',
  'Транспорт и автобус',
  'Кафе и еда',
  'Развлечения',
  'Покупки',
  'Подписки',
  'Жильё и коммунальные услуги',
  'Повседневные расходы',
  'Прочее',
];

export function defaultCategories() {
  return [
    ...DEFAULT_INCOME_CATEGORIES.map((name) => ({ id: uid(), type: 'income', name })),
    ...DEFAULT_EXPENSE_CATEGORIES.map((name) => ({ id: uid(), type: 'expense', name })),
  ];
}

/* ------------------------------------------------------------------ */
/* Недельные расходы                                                    */
/* ------------------------------------------------------------------ */

export const MAX_WEEKLY_DAYS = 62;

/**
 * Строит записи расходов по дням выбранного периода.
 * lines: [{ categoryId, amount (копейки), perDay?: number[] }]
 * perDay — ручное распределение; если не задано, делим поровну (без потери копеек).
 * Все созданные записи помечаются estimated = true (расчётные) и получают общий groupId.
 */
export function buildWeeklyExpenses({ lines, from, to, note = '' }) {
  if (!from || !to || from > to) throw new Error('Дата начала должна быть не позже даты конца');
  const days = eachDay(from, to);
  if (days.length > MAX_WEEKLY_DAYS) throw new Error(`Период не должен быть длиннее ${MAX_WEEKLY_DAYS} дней`);
  if (!lines || !lines.length) throw new Error('Добавьте хотя бы одну сумму');

  const groupId = uid();
  const out = [];
  for (const line of lines) {
    if (!line.categoryId) throw new Error('Выберите категорию');
    if (!Number.isInteger(line.amount) || line.amount <= 0) throw new Error('Сумма должна быть больше нуля');
    let parts;
    if (line.perDay) {
      if (line.perDay.length !== days.length) throw new Error('Распределение не совпадает с количеством дней');
      if (line.perDay.some((v) => !Number.isInteger(v) || v < 0)) throw new Error('Суммы по дням должны быть неотрицательными');
      if (sum(line.perDay) !== line.amount) throw new Error('Сумма по дням не равна общей сумме');
      parts = line.perDay;
    } else {
      parts = distributeEvenly(line.amount, days.length);
    }
    parts.forEach((amount, i) => {
      if (amount <= 0) return;
      out.push({
        id: uid(),
        type: 'expense',
        amount,
        categoryId: line.categoryId,
        date: days[i],
        note,
        estimated: true,
        groupId,
        groupFrom: from,
        groupTo: to,
        createdAt: nowTs(),
      });
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Финансы                                                              */
/* ------------------------------------------------------------------ */

export function inRange(date, from, to) {
  return date >= from && date <= to;
}

export function txInRange(txs, from, to) {
  return txs.filter((t) => inRange(t.date, from, to));
}

export const isEarned = (t) => t.type === 'income' && (t.kind || 'earned') === 'earned';

/**
 * Сводка за период.
 *  earned   — только поступления, помеченные как «Заработок»
 *  income   — все поступления (включая подарки и возвраты)
 *  expense  — все расходы
 *  net      — income − expense (реальный баланс денег)
 *  netEarned— earned − expense
 */
export function financeSummary(txs, from, to) {
  let earned = 0;
  let income = 0;
  let expense = 0;
  for (const t of txInRange(txs, from, to)) {
    if (t.type === 'income') {
      income += t.amount;
      if (isEarned(t)) earned += t.amount;
    } else {
      expense += t.amount;
    }
  }
  return { earned, income, expense, net: income - expense, netEarned: earned - expense };
}

/** Map дата → сумма (в копейках) по выбранному типу записей. */
export function dailyTotals(txs, from, to, kind) {
  const map = new Map();
  for (const t of txInRange(txs, from, to)) {
    const match = kind === 'expense' ? t.type === 'expense' : kind === 'earned' ? isEarned(t) : t.type === 'income';
    if (!match) continue;
    map.set(t.date, (map.get(t.date) || 0) + t.amount);
  }
  return map;
}

/** Самый большой день: { date, amount } или null, если записей нет. */
export function topDay(map) {
  let best = null;
  for (const [date, amount] of map) {
    if (!best || amount > best.amount || (amount === best.amount && date < best.date)) best = { date, amount };
  }
  return best;
}

/** Средний дневной расход за период (по дням, которые уже наступили). */
export function avgDailyExpense(txs, from, to, now = today()) {
  const end = to < now ? to : now;
  if (end < from) return 0;
  const days = daysBetween(from, end) + 1;
  const total = txInRange(txs, from, end).filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  return Math.round(total / days);
}

/** Суммы по категориям, от большей к меньшей. kind: 'income' | 'earned' | 'expense' */
export function byCategory(txs, kind, from, to) {
  const map = new Map();
  for (const t of txInRange(txs, from, to)) {
    const match = kind === 'expense' ? t.type === 'expense' : kind === 'earned' ? isEarned(t) : t.type === 'income';
    if (!match) continue;
    map.set(t.categoryId, (map.get(t.categoryId) || 0) + t.amount);
  }
  return [...map.entries()].map(([categoryId, amount]) => ({ categoryId, amount })).sort((a, b) => b.amount - a.amount);
}

/**
 * Динамика для графика.
 * bucket: 'day' | 'week' | 'month'. Возвращает [{ key, from, to, income, expense }].
 * В income входят только доходы-заработок (как требует ТЗ для статистики заработка).
 */
export function series(txs, from, to, bucket = 'day') {
  const buckets = [];
  if (bucket === 'day') {
    for (const d of eachDay(from, to)) buckets.push({ key: d, from: d, to: d });
  } else if (bucket === 'week') {
    for (let s = startOfWeek(from); s <= to; s = addDays(s, 7)) buckets.push({ key: s, from: s, to: addDays(s, 6) });
  } else {
    for (let s = startOfMonth(from); s <= to; s = addMonths(s, 1)) buckets.push({ key: s, from: s, to: endOfMonth(s) });
  }
  return buckets.map((b) => {
    const f = b.from < from ? from : b.from;
    const t = b.to > to ? to : b.to;
    const s = financeSummary(txs, f, t);
    return { ...b, income: s.earned, expense: s.expense };
  });
}

/* ------------------------------------------------------------------ */
/* Задачи                                                               */
/* ------------------------------------------------------------------ */

export const taskDue = (t) => t.deadline || t.date || null;

/** Раскладывает задачи по вкладкам: today / upcoming / overdue / done. */
export function bucketTasks(tasks, now = today()) {
  const out = { today: [], upcoming: [], overdue: [], done: [] };
  for (const t of tasks) {
    if (t.done) {
      out.done.push(t);
      continue;
    }
    const due = taskDue(t);
    if (due && due < now) out.overdue.push(t);
    else if ((t.date && t.date <= now) || t.deadline === now) out.today.push(t);
    else out.upcoming.push(t);
  }
  const byDue = (a, b) => (taskDue(a) || '9999') .localeCompare(taskDue(b) || '9999') || a.priority - b.priority || (a.createdAt || '').localeCompare(b.createdAt || '');
  out.today.sort((a, b) => a.priority - b.priority || byDue(a, b));
  out.upcoming.sort(byDue);
  out.overdue.sort(byDue);
  out.done.sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
  return out;
}

function advance(iso, repeat) {
  if (repeat === 'daily') return addDays(iso, 1);
  if (repeat === 'weekly') return addDays(iso, 7);
  if (repeat === 'monthly') return addMonths(iso, 1);
  return iso;
}

/**
 * Отмечает задачу выполненной. Для повторяющейся задачи создаёт следующий экземпляр
 * со сдвинутыми датой и дедлайном (всегда строго после сегодняшнего дня).
 * Возвращает { done, next }.
 */
export function completeTask(task, now = today()) {
  const done = { ...task, done: true, doneAt: nowTs(), doneDate: now };
  let next = null;
  if (task.repeat && task.repeat !== 'none') {
    const base = task.date || task.deadline || now;
    let nextDate = advance(base, task.repeat);
    let guard = 0;
    while (nextDate <= now && guard++ < 1000) nextDate = advance(nextDate, task.repeat);
    let nextDeadline = null;
    if (task.deadline) {
      const delta = task.date ? daysBetween(task.date, task.deadline) : 0;
      nextDeadline = task.date ? addDays(nextDate, delta) : nextDate;
    }
    next = {
      ...task,
      id: uid(),
      date: task.date ? nextDate : task.deadline ? null : nextDate,
      deadline: nextDeadline,
      done: false,
      doneAt: null,
      doneDate: null,
      createdAt: nowTs(),
    };
  }
  return { done, next };
}

export function reopenTask(task) {
  return { ...task, done: false, doneAt: null, doneDate: null };
}

/* ------------------------------------------------------------------ */
/* Цели и челленджи                                                     */
/* ------------------------------------------------------------------ */

function pct(current, target) {
  if (!target || target <= 0) return 0;
  return Math.max(0, Math.min(100, Math.floor((current / target) * 100)));
}

/**
 * Прогресс цели. Возвращает { current, target, pct, reached }.
 * money      — сумма поступлений «Заработок» в периоде цели
 * count      — сумма отметок прогресса (history[].delta)
 * tasks      — выполненные задачи, привязанные к цели
 * milestones — выполненные этапы
 */
export function goalProgress(goal, { transactions = [], tasks = [] } = {}) {
  let current = 0;
  let target = goal.target || 0;
  if (goal.metric === 'money') {
    const from = goal.start || '0000-01-01';
    const to = goal.end || '9999-12-31';
    current = txInRange(transactions.filter(isEarned), from, to).reduce((a, t) => a + t.amount, 0);
  } else if (goal.metric === 'count') {
    current = (goal.history || []).reduce((a, h) => a + (typeof h.delta === 'number' ? h.delta : 0), 0);
  } else if (goal.metric === 'tasks') {
    const linked = tasks.filter((t) => t.goalId === goal.id);
    target = linked.length;
    current = linked.filter((t) => t.done).length;
  } else if (goal.metric === 'milestones') {
    const ms = goal.milestones || [];
    target = ms.length;
    current = ms.filter((m) => m.done).length;
  }
  const p = pct(current, target);
  return { current, target, pct: p, reached: target > 0 && current >= target };
}

/** Средний процент по активным целям или null, если активных целей нет. */
export function overallGoalsProgress(goals, ctx) {
  const active = goals.filter((g) => g.status === 'active');
  if (!active.length) return null;
  return Math.round(active.reduce((a, g) => a + goalProgress(g, ctx).pct, 0) / active.length);
}

/** Прогресс челленджа: среднее по целям и доле выполненных задач. */
export function challengeProgress(challenge, { goals = [], tasks = [], transactions = [] }) {
  const gs = goals.filter((g) => g.challengeId === challenge.id && g.status !== 'archived');
  const ts = tasks.filter((t) => t.challengeId === challenge.id);
  const parts = gs.map((g) => (g.status === 'completed' ? 100 : goalProgress(g, { transactions, tasks }).pct));
  if (ts.length) parts.push(pct(ts.filter((t) => t.done).length, ts.length));
  const value = parts.length ? Math.round(sum(parts) / parts.length) : 0;
  return { pct: value, goals: gs.length, tasks: ts.length, tasksDone: ts.filter((t) => t.done).length };
}

/* ------------------------------------------------------------------ */
/* Продуктивность                                                       */
/* ------------------------------------------------------------------ */

/**
 * Статистика по дням. Для каждого дня:
 *  planned     — сколько задач было запланировано на этот день (по дате, иначе по дедлайну)
 *  plannedDone — из них выполнено
 *  completed   — сколько задач отмечено выполненными в этот день (любых)
 *  hasData     — были ли в этот день плановые или выполненные задачи
 * День без записей НЕ считается непродуктивным: у него hasData = false.
 */
export function dayStats(tasks, from, to) {
  const map = new Map(eachDay(from, to).map((d) => [d, { date: d, planned: 0, plannedDone: 0, completed: 0 }]));
  for (const t of tasks) {
    const plan = t.date || t.deadline;
    if (plan && map.has(plan)) {
      const r = map.get(plan);
      r.planned++;
      if (t.done) r.plannedDone++;
    }
    if (t.done && t.doneDate && map.has(t.doneDate)) map.get(t.doneDate).completed++;
  }
  return [...map.values()].map((r) => ({
    ...r,
    hasData: r.planned > 0 || r.completed > 0,
    ratio: r.planned > 0 ? r.plannedDone / r.planned : null,
  }));
}

/** Самые продуктивные дни: по числу выполненных задач. Только дни с данными. */
export function mostProductiveDays(rows, limit = 3) {
  return rows
    .filter((r) => r.completed > 0)
    .sort((a, b) => b.completed - a.completed || (b.ratio ?? 0) - (a.ratio ?? 0) || b.date.localeCompare(a.date))
    .slice(0, limit);
}

/**
 * Самые непродуктивные дни: прошедшие дни, где было запланировано хотя бы одно дело,
 * и выполнено меньше всего. Дни без записей и сегодняшний день не учитываются.
 */
export function leastProductiveDays(rows, now = today(), limit = 3) {
  return rows
    .filter((r) => r.date < now && r.planned > 0 && r.ratio < 1)
    .sort((a, b) => a.ratio - b.ratio || b.planned - a.planned || b.date.localeCompare(a.date))
    .slice(0, limit);
}

/** Процент выполнения задач, сроки которых уже наступили (или которые выполнены). */
export function taskCompletion(tasks, from, to, now = today()) {
  const relevant = tasks.filter((t) => {
    const due = taskDue(t);
    const d = t.done ? t.doneDate || due : due;
    if (!d || !inRange(d, from, to)) return false;
    return t.done || (due && due <= now);
  });
  const done = relevant.filter((t) => t.done).length;
  return { total: relevant.length, done, pct: relevant.length ? Math.round((done / relevant.length) * 100) : null };
}

/** Уровень активности дня 0..4 для календаря. Считает выполненные задачи и записи пользователя. */
export function activityByDay(state, from, to) {
  const counts = new Map();
  const bump = (d) => {
    if (d && inRange(d, from, to)) counts.set(d, (counts.get(d) || 0) + 1);
  };
  state.tasks.forEach((t) => t.done && bump(t.doneDate));
  state.transactions.forEach((t) => !t.estimated && bump(t.date));
  state.goals.forEach((g) => (g.history || []).forEach((h) => typeof h.delta === 'number' && bump(h.at.slice(0, 10))));
  const level = (n) => (n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4);
  return new Map([...counts].map(([d, n]) => [d, { count: n, level: level(n) }]));
}

/** Сколько дней подряд (заканчивая сегодня или вчера) выполнялась хотя бы одна задача. */
export function taskStreak(tasks, now = today()) {
  const days = new Set(tasks.filter((t) => t.done && t.doneDate).map((t) => t.doneDate));
  let cursor = days.has(now) ? now : addDays(now, -1);
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

/** Среднее число выполненных задач по дням недели (только по дням с данными). */
export function weekdayAverages(rows) {
  const acc = Array.from({ length: 7 }, () => ({ days: 0, completed: 0 }));
  for (const r of rows) {
    if (!r.hasData) continue;
    const w = weekdayIndex(r.date);
    acc[w].days++;
    acc[w].completed += r.completed;
  }
  return acc.map((a) => (a.days ? a.completed / a.days : null));
}

/* ------------------------------------------------------------------ */
/* Достижения и уровни                                                  */
/* ------------------------------------------------------------------ */

export const ACHIEVEMENTS = [
  { id: 'task1', title: 'Первый шаг', desc: 'Выполнить первую задачу', xp: 20, check: (c) => c.tasksDone >= 1 },
  { id: 'task10', title: 'Разгон', desc: 'Выполнить 10 задач', xp: 40, check: (c) => c.tasksDone >= 10 },
  { id: 'task50', title: 'В ритме', desc: 'Выполнить 50 задач', xp: 80, check: (c) => c.tasksDone >= 50 },
  { id: 'task100', title: 'Сотня', desc: 'Выполнить 100 задач', xp: 150, check: (c) => c.tasksDone >= 100 },
  { id: 'streak3', title: 'Три дня подряд', desc: 'Выполнять задачи 3 дня подряд', xp: 40, check: (c) => c.streakBest >= 3 },
  { id: 'streak7', title: 'Неделя без пропусков', desc: 'Выполнять задачи 7 дней подряд', xp: 100, check: (c) => c.streakBest >= 7 },
  { id: 'streak30', title: 'Месяц дисциплины', desc: 'Выполнять задачи 30 дней подряд', xp: 300, check: (c) => c.streakBest >= 30 },
  { id: 'goal1', title: 'Цель достигнута', desc: 'Завершить первую цель', xp: 60, check: (c) => c.goalsCompleted >= 1 },
  { id: 'goal5', title: 'Целеустремлённый', desc: 'Завершить 5 целей', xp: 200, check: (c) => c.goalsCompleted >= 5 },
  { id: 'chal1', title: 'Челлендж пройден', desc: 'Закрыть первый челлендж', xp: 100, check: (c) => c.challengesCompleted >= 1 },
  { id: 'earn1', title: 'Первый заработок', desc: 'Записать первый заработок', xp: 30, check: (c) => c.earnedCount >= 1 },
  { id: 'earn10k', title: '10 000 ₽ заработано', desc: 'Заработать 10 000 ₽ за всё время', xp: 80, check: (c) => c.earnedTotal >= 1_000_000 },
  { id: 'earn100k', title: '100 000 ₽ заработано', desc: 'Заработать 100 000 ₽ за всё время', xp: 250, check: (c) => c.earnedTotal >= 10_000_000 },
];

/** Лучшая серия дней подряд за всю историю. */
export function bestStreak(tasks) {
  const days = [...new Set(tasks.filter((t) => t.done && t.doneDate).map((t) => t.doneDate))].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of days) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function achievementContext(state) {
  const earned = state.transactions.filter(isEarned);
  return {
    tasksDone: state.tasks.filter((t) => t.done).length,
    streakBest: bestStreak(state.tasks),
    goalsCompleted: state.goals.filter((g) => g.status === 'completed').length,
    challengesCompleted: state.challenges.filter((c) => c.status === 'completed').length,
    earnedCount: earned.length,
    earnedTotal: earned.reduce((a, t) => a + t.amount, 0),
  };
}

/** Какие достижения выполнены сейчас (id[]). */
export function earnedAchievementIds(state) {
  const ctx = achievementContext(state);
  return ACHIEVEMENTS.filter((a) => a.check(ctx)).map((a) => a.id);
}

/** Очки опыта и уровень. XP: задача = 10, цель = 50, челлендж = 100 + награды достижений. */
export function levelInfo(state, unlockedIds) {
  const ctx = achievementContext(state);
  const bonus = ACHIEVEMENTS.filter((a) => unlockedIds.includes(a.id)).reduce((s, a) => s + a.xp, 0);
  const xp = ctx.tasksDone * 10 + ctx.goalsCompleted * 50 + ctx.challengesCompleted * 100 + bonus;
  const level = Math.floor(Math.sqrt(xp / 50)) + 1;
  const base = 50 * (level - 1) ** 2;
  const next = 50 * level ** 2;
  return { xp, level, base, next, pct: Math.floor(((xp - base) / (next - base)) * 100) };
}

/* ------------------------------------------------------------------ */
/* Резервная копия                                                      */
/* ------------------------------------------------------------------ */

export const BACKUP_APP = 'LifeQuest';
export const BACKUP_SCHEMA = 1;
export const COLLECTIONS = ['categories', 'transactions', 'goals', 'challenges', 'tasks'];

export function makeBackup(state) {
  const data = {};
  for (const c of COLLECTIONS) data[c] = state[c];
  data.meta = state.meta;
  return { app: BACKUP_APP, schema: BACKUP_SCHEMA, exportedAt: nowTs(), data };
}

/** Проверяет файл резервной копии и возвращает данные. Бросает Error с понятным текстом. */
export function parseBackup(text) {
  let obj;
  try {
    obj = typeof text === 'string' ? JSON.parse(text) : text;
  } catch {
    throw new Error('Файл повреждён: это не JSON');
  }
  if (!obj || obj.app !== BACKUP_APP) throw new Error('Это не резервная копия LifeQuest');
  if (typeof obj.schema !== 'number' || obj.schema > BACKUP_SCHEMA) throw new Error('Копия создана более новой версией приложения');
  const d = obj.data;
  if (!d || typeof d !== 'object') throw new Error('В файле нет данных');
  const out = {};
  for (const c of COLLECTIONS) {
    if (!Array.isArray(d[c])) throw new Error(`В копии нет раздела «${c}»`);
    out[c] = d[c];
  }
  out.meta = d.meta && typeof d.meta === 'object' ? d.meta : {};
  return out;
}
