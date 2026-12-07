import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseMoney, formatMoney, formatAmount, distributeEvenly, sum, toInputValue } from '../src/money.js';
import { addDays, addMonths, startOfWeek, endOfWeek, eachDay, daysBetween, plural, remainingText, endOfMonth } from '../src/dates.js';
import {
  buildWeeklyExpenses, financeSummary, dailyTotals, topDay, avgDailyExpense, byCategory, series,
  bucketTasks, completeTask, goalProgress, overallGoalsProgress, challengeProgress,
  dayStats, mostProductiveDays, leastProductiveDays, taskCompletion, taskStreak, bestStreak,
  activityByDay, earnedAchievementIds, levelInfo, makeBackup, parseBackup,
} from '../src/logic.js';

const NB = ' ';

/* ---------- деньги ---------- */

test('parseMoney: разные форматы ввода', () => {
  assert.equal(parseMoney('7000'), 700000);
  assert.equal(parseMoney('7 000'), 700000);
  assert.equal(parseMoney('7 000,5'), 700050);
  assert.equal(parseMoney('7000.50'), 700050);
  assert.equal(parseMoney('1 234,05 ₽'), 123405);
  assert.equal(parseMoney('0,01'), 1);
  assert.equal(parseMoney('100 руб'), 10000);
});

test('parseMoney: некорректный ввод даёт null', () => {
  for (const bad of ['', '   ', 'abc', '-5', '1,234', '1.2.3', '12,', null, undefined]) {
    assert.equal(parseMoney(bad), null, `должно быть null для ${JSON.stringify(bad)}`);
  }
});

test('parseMoney: нет ошибок float (19,99 и 0,1+0,2)', () => {
  assert.equal(parseMoney('19,99'), 1999);
  assert.equal(parseMoney('0,1') + parseMoney('0,2'), 30);
  assert.equal(parseMoney('1.15'), 115);
});

test('formatMoney', () => {
  assert.equal(formatMoney(700000), `7${NB}000${NB}₽`);
  assert.equal(formatMoney(700050), `7${NB}000,50${NB}₽`);
  assert.equal(formatMoney(5), `0,05${NB}₽`);
  assert.equal(formatMoney(0), `0${NB}₽`);
  assert.equal(formatMoney(-30000), `−300${NB}₽`);
  assert.equal(formatAmount(123456789), `1${NB}234${NB}567,89`);
  assert.equal(toInputValue(700050), '7000,50');
  assert.equal(toInputValue(700000), '7000');
});

test('distributeEvenly: сумма всегда сохраняется', () => {
  assert.deepEqual(distributeEvenly(700000, 7), [100000, 100000, 100000, 100000, 100000, 100000, 100000]);
  assert.deepEqual(distributeEvenly(1000, 3), [334, 333, 333]);
  assert.deepEqual(distributeEvenly(1, 7), [1, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(distributeEvenly(0, 3), [0, 0, 0]);
  for (const total of [1, 99, 100, 12345, 700001, 999999]) {
    for (const n of [1, 2, 3, 5, 7, 14, 31]) {
      const parts = distributeEvenly(total, n);
      assert.equal(parts.length, n);
      assert.equal(sum(parts), total, `${total} на ${n}`);
      assert.ok(Math.max(...parts) - Math.min(...parts) <= 1, 'части различаются не более чем на копейку');
    }
  }
  assert.throws(() => distributeEvenly(100, 0));
  assert.throws(() => distributeEvenly(-1, 3));
  assert.throws(() => distributeEvenly(1.5, 3));
});

/* ---------- даты ---------- */

test('даты: недели, месяцы, склонения', () => {
  assert.equal(startOfWeek('2026-12-07'), '2026-12-07'); // понедельник
  assert.equal(startOfWeek('2026-12-13'), '2026-12-07'); // воскресенье
  assert.equal(endOfWeek('2026-12-09'), '2026-12-13');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-11-30', 3), '2027-02-28');
  assert.equal(endOfMonth('2028-02-10'), '2028-02-29');
  assert.equal(daysBetween('2026-12-07', '2026-12-13'), 6);
  assert.equal(eachDay('2026-12-07', '2026-12-13').length, 7);
  assert.deepEqual(eachDay('2026-12-10', '2026-12-09'), []);
  assert.equal(plural(1, 'день', 'дня', 'дней'), 'день');
  assert.equal(plural(3, 'день', 'дня', 'дней'), 'дня');
  assert.equal(plural(11, 'день', 'дня', 'дней'), 'дней');
  assert.equal(plural(21, 'день', 'дня', 'дней'), 'день');
  assert.equal(remainingText('2026-12-10', '2026-12-07'), 'осталось 3 дня');
  assert.equal(remainingText('2026-12-05', '2026-12-07'), 'просрочено на 2 дня');
});

test('даты: переход на летнее время не ломает перебор дней', () => {
  const days = eachDay('2026-03-20', '2026-04-05');
  assert.equal(days.length, 17);
  assert.equal(new Set(days).size, 17);
});

/* ---------- недельные расходы ---------- */

test('недельные расходы: 7 000 ₽ на 7 дней поровну, записи расчётные', () => {
  const txs = buildWeeklyExpenses({
    lines: [{ categoryId: 'c1', amount: 700000 }],
    from: '2026-12-07',
    to: '2026-12-13',
  });
  assert.equal(txs.length, 7);
  assert.ok(txs.every((t) => t.estimated === true && t.type === 'expense' && t.amount === 100000));
  assert.deepEqual(txs.map((t) => t.date), eachDay('2026-12-07', '2026-12-13'));
  assert.equal(new Set(txs.map((t) => t.groupId)).size, 1);
});

test('недельные расходы: копейки не теряются', () => {
  const txs = buildWeeklyExpenses({ lines: [{ categoryId: 'c1', amount: 700001 }], from: '2026-12-07', to: '2026-12-13' });
  assert.equal(sum(txs.map((t) => t.amount)), 700001);
  assert.equal(txs[0].amount, 100001);
});

test('недельные расходы: несколько категорий за неделю', () => {
  const txs = buildWeeklyExpenses({
    lines: [
      { categoryId: 'food', amount: 500000 },
      { categoryId: 'bus', amount: 140000 },
    ],
    from: '2026-12-07',
    to: '2026-12-13',
  });
  assert.equal(txs.length, 14);
  assert.equal(sum(txs.filter((t) => t.categoryId === 'food').map((t) => t.amount)), 500000);
  assert.equal(sum(txs.filter((t) => t.categoryId === 'bus').map((t) => t.amount)), 140000);
  assert.equal(new Set(txs.map((t) => t.groupId)).size, 1);
});

test('недельные расходы: ручное распределение по дням', () => {
  const perDay = [0, 0, 300000, 0, 0, 400000, 0];
  const txs = buildWeeklyExpenses({ lines: [{ categoryId: 'c', amount: 700000, perDay }], from: '2026-12-07', to: '2026-12-13' });
  assert.equal(txs.length, 2, 'нулевые дни не создают записей');
  assert.deepEqual(txs.map((t) => [t.date, t.amount]), [['2026-12-09', 300000], ['2026-12-12', 400000]]);
});

test('недельные расходы: ошибки', () => {
  const base = { from: '2026-12-07', to: '2026-12-13' };
  assert.throws(() => buildWeeklyExpenses({ ...base, lines: [{ categoryId: 'c', amount: 700000, perDay: [1, 2, 3, 4, 5, 6, 7] }] }), /не равна/);
  assert.throws(() => buildWeeklyExpenses({ ...base, lines: [{ categoryId: 'c', amount: 700000, perDay: [1, 2] }] }), /не совпадает/);
  assert.throws(() => buildWeeklyExpenses({ ...base, lines: [{ categoryId: 'c', amount: 0 }] }), /больше нуля/);
  assert.throws(() => buildWeeklyExpenses({ ...base, lines: [{ amount: 100 }] }), /категорию/);
  assert.throws(() => buildWeeklyExpenses({ ...base, lines: [] }), /хотя бы одну/);
  assert.throws(() => buildWeeklyExpenses({ from: '2026-12-13', to: '2026-12-07', lines: [{ categoryId: 'c', amount: 1 }] }), /не позже/);
  assert.throws(() => buildWeeklyExpenses({ from: '2026-01-01', to: '2026-12-31', lines: [{ categoryId: 'c', amount: 1 }] }), /длиннее/);
});

/* ---------- финансовая статистика ---------- */

const T = (type, amount, date, extra = {}) => ({ id: Math.random().toString(), type, amount, date, categoryId: 'c', ...extra });

const sample = [
  T('income', 1000000, '2026-12-01', { kind: 'earned', categoryId: 'web' }),
  T('income', 500000, '2026-12-03', { kind: 'gift' }),
  T('income', 200000, '2026-12-03', { kind: 'earned', categoryId: 'bot' }),
  T('income', 300000, '2026-12-05', { kind: 'refund' }),
  T('expense', 150000, '2026-12-02', { categoryId: 'food' }),
  T('expense', 450000, '2026-12-04', { categoryId: 'shop' }),
  T('expense', 50000, '2026-12-04', { categoryId: 'food' }),
  T('expense', 100000, '2026-11-30', { categoryId: 'food' }),
];

test('финсводка: в «заработано» входят только пометки «Заработок»', () => {
  const s = financeSummary(sample, '2026-12-01', '2026-12-31');
  assert.equal(s.earned, 1200000);
  assert.equal(s.income, 2000000);
  assert.equal(s.expense, 650000);
  assert.equal(s.net, 1350000);
  assert.equal(s.netEarned, 550000);
});

test('финсводка: старые записи без поля kind считаются заработком', () => {
  const s = financeSummary([T('income', 100, '2026-12-01')], '2026-12-01', '2026-12-31');
  assert.equal(s.earned, 100);
});

test('самый доходный и самый затратный день', () => {
  const earned = topDay(dailyTotals(sample, '2026-12-01', '2026-12-31', 'earned'));
  assert.deepEqual(earned, { date: '2026-12-01', amount: 1000000 });
  const spent = topDay(dailyTotals(sample, '2026-12-01', '2026-12-31', 'expense'));
  assert.deepEqual(spent, { date: '2026-12-04', amount: 500000 });
  assert.equal(topDay(new Map()), null);
});

test('средний дневной расход считается по наступившим дням', () => {
  // 1–7 декабря, сегодня 7-е: 650 000 коп / 7 дней
  assert.equal(avgDailyExpense(sample, '2026-12-01', '2026-12-31', '2026-12-07'), Math.round(650000 / 7));
  assert.equal(avgDailyExpense(sample, '2026-12-10', '2026-12-31', '2026-12-07'), 0);
});

test('по категориям: сортировка и фильтр заработка', () => {
  const exp = byCategory(sample, 'expense', '2026-12-01', '2026-12-31');
  assert.deepEqual(exp, [{ categoryId: 'shop', amount: 450000 }, { categoryId: 'food', amount: 200000 }]);
  const earned = byCategory(sample, 'earned', '2026-12-01', '2026-12-31');
  assert.deepEqual(earned.map((e) => e.categoryId), ['web', 'bot']);
});

test('динамика: по дням, неделям и месяцам', () => {
  const days = series(sample, '2026-12-01', '2026-12-07', 'day');
  assert.equal(days.length, 7);
  assert.equal(days[3].expense, 500000);
  const weeks = series(sample, '2026-12-01', '2026-12-14', 'week');
  assert.equal(weeks[0].key, '2026-11-30');
  // 30 ноября входит в календарную неделю, но не в период (он начинается 1 декабря), поэтому его расход не учитывается
  assert.equal(weeks[0].expense, 650000);
  const months = series(sample, '2026-11-01', '2026-12-31', 'month');
  assert.equal(months.length, 2);
  assert.equal(months[0].expense, 100000);
  assert.equal(months[1].expense, 650000);
});

/* ---------- задачи ---------- */

const task = (o) => ({ id: o.id || Math.random().toString(), title: 't', priority: 2, done: false, repeat: 'none', createdAt: '2026-12-01T00:00:00Z', ...o });

test('задачи раскладываются по вкладкам', () => {
  const now = '2026-12-07';
  const b = bucketTasks(
    [
      task({ id: 'a', date: '2026-12-07' }),
      task({ id: 'b', date: '2026-12-09' }),
      task({ id: 'c', date: '2026-12-01' }),
      task({ id: 'd', date: '2026-12-01', deadline: '2026-12-10' }),
      task({ id: 'e', done: true, doneDate: now, doneAt: '2026-12-07T10:00:00Z' }),
      task({ id: 'f' }),
      task({ id: 'g', deadline: '2026-12-07' }),
    ],
    now,
  );
  assert.deepEqual(b.today.map((t) => t.id).sort(), ['a', 'd', 'g']);
  assert.deepEqual(b.upcoming.map((t) => t.id).sort(), ['b', 'f']);
  assert.deepEqual(b.overdue.map((t) => t.id), ['c']);
  assert.deepEqual(b.done.map((t) => t.id), ['e']);
});

test('повторяющаяся задача создаёт следующую строго после сегодняшнего дня', () => {
  const now = '2026-12-07';
  const daily = completeTask(task({ date: '2026-12-04', repeat: 'daily' }), now);
  assert.equal(daily.done.done, true);
  assert.equal(daily.next.date, '2026-12-08');
  assert.equal(daily.next.done, false);
  assert.notEqual(daily.next.id, daily.done.id);

  const weekly = completeTask(task({ date: '2026-12-07', repeat: 'weekly' }), now);
  assert.equal(weekly.next.date, '2026-12-14');

  const monthly = completeTask(task({ date: '2026-01-31', repeat: 'monthly' }), now);
  assert.ok(monthly.next.date > now);

  const once = completeTask(task({ date: '2026-12-07' }), now);
  assert.equal(once.next, null);
});

test('повторяющаяся задача сохраняет смещение дедлайна', () => {
  const { next } = completeTask(task({ date: '2026-12-07', deadline: '2026-12-09', repeat: 'weekly' }), '2026-12-07');
  assert.equal(next.date, '2026-12-14');
  assert.equal(next.deadline, '2026-12-16');
});

/* ---------- цели ---------- */

test('цель «заработать»: считаются только поступления «Заработок» в периоде цели', () => {
  const goal = { id: 'g', metric: 'money', target: 10000000, start: '2026-12-01', end: '2026-12-31' };
  const p = goalProgress(goal, { transactions: sample });
  assert.equal(p.current, 1200000);
  assert.equal(p.pct, 12);
  assert.equal(p.reached, false);
});

test('цель-количество: сумма отметок, в том числе исправления', () => {
  const goal = { id: 'g', metric: 'count', target: 30, history: [{ delta: 5 }, { text: 'создана' }, { delta: 2 }, { delta: -1 }] };
  const p = goalProgress(goal, {});
  assert.equal(p.current, 6);
  assert.equal(p.pct, 20);
});

test('цель по задачам и по этапам', () => {
  const tasks = [task({ goalId: 'g', done: true }), task({ goalId: 'g' }), task({ goalId: 'other', done: true })];
  assert.deepEqual(goalProgress({ id: 'g', metric: 'tasks' }, { tasks }), { current: 1, target: 2, pct: 50, reached: false });
  const g = { id: 'm', metric: 'milestones', milestones: [{ done: true }, { done: true }, { done: false }] };
  assert.equal(goalProgress(g, {}).pct, 66);
  assert.equal(goalProgress({ id: 'z', metric: 'tasks' }, { tasks: [] }).pct, 0);
});

test('процент не превышает 100 и не округляется вверх до 100 раньше времени', () => {
  assert.equal(goalProgress({ metric: 'count', target: 3, history: [{ delta: 10 }] }, {}).pct, 100);
  assert.equal(goalProgress({ metric: 'count', target: 1000, history: [{ delta: 999 }] }, {}).pct, 99);
});

test('общий прогресс: среднее по активным целям, null без целей', () => {
  const goals = [
    { id: '1', status: 'active', metric: 'count', target: 10, history: [{ delta: 5 }] },
    { id: '2', status: 'active', metric: 'count', target: 10, history: [{ delta: 10 }] },
    { id: '3', status: 'completed', metric: 'count', target: 10, history: [] },
  ];
  assert.equal(overallGoalsProgress(goals, {}), 75);
  assert.equal(overallGoalsProgress([], {}), null);
});

test('челлендж объединяет цели и задачи', () => {
  const goals = [{ id: 'g1', challengeId: 'ch', status: 'active', metric: 'count', target: 10, history: [{ delta: 10 }] }];
  const tasks = [task({ challengeId: 'ch', done: true }), task({ challengeId: 'ch' }), task({ challengeId: 'x' })];
  const p = challengeProgress({ id: 'ch' }, { goals, tasks, transactions: [] });
  assert.equal(p.pct, 75); // (100 + 50) / 2
  assert.equal(p.goals, 1);
  assert.equal(p.tasks, 2);
});

/* ---------- продуктивность ---------- */

test('день без записей не считается непродуктивным', () => {
  const tasks = [
    task({ date: '2026-12-02', done: true, doneDate: '2026-12-02' }),
    task({ date: '2026-12-02', done: true, doneDate: '2026-12-02' }),
    task({ date: '2026-12-04' }),
    task({ date: '2026-12-04', done: true, doneDate: '2026-12-04' }),
    task({ date: '2026-12-05' }),
  ];
  const rows = dayStats(tasks, '2026-12-01', '2026-12-07');
  const byDate = Object.fromEntries(rows.map((r) => [r.date, r]));
  assert.equal(byDate['2026-12-01'].hasData, false, '1 декабря: нет записей');
  assert.equal(byDate['2026-12-03'].hasData, false);
  assert.equal(byDate['2026-12-02'].ratio, 1);
  assert.equal(byDate['2026-12-04'].ratio, 0.5);
  const worst = leastProductiveDays(rows, '2026-12-07');
  assert.deepEqual(worst.map((r) => r.date), ['2026-12-05', '2026-12-04']);
  assert.ok(!worst.some((r) => !r.hasData), 'дни без данных не попадают в «непродуктивные»');
  const best = mostProductiveDays(rows);
  assert.equal(best[0].date, '2026-12-02');
});

test('сегодняшний день не считается непродуктивным', () => {
  const rows = dayStats([task({ date: '2026-12-07' })], '2026-12-01', '2026-12-07');
  assert.deepEqual(leastProductiveDays(rows, '2026-12-07'), []);
});

test('процент выполнения учитывает только наступившие сроки', () => {
  const tasks = [
    task({ date: '2026-12-03', done: true, doneDate: '2026-12-03' }),
    task({ date: '2026-12-04' }),
    task({ date: '2026-12-20' }),
  ];
  const c = taskCompletion(tasks, '2026-12-01', '2026-12-31', '2026-12-07');
  assert.deepEqual(c, { total: 2, done: 1, pct: 50 });
  assert.equal(taskCompletion([], '2026-12-01', '2026-12-31', '2026-12-07').pct, null);
});

test('серии дней подряд', () => {
  const d = (x) => task({ done: true, doneDate: x });
  const tasks = [d('2026-12-04'), d('2026-12-05'), d('2026-12-06'), d('2026-12-07'), d('2026-12-07'), d('2026-11-01'), d('2026-11-02')];
  assert.equal(taskStreak(tasks, '2026-12-07'), 4);
  assert.equal(taskStreak(tasks, '2026-12-08'), 4, 'серия не обрывается, пока сегодняшний день не закончился');
  assert.equal(taskStreak(tasks, '2026-12-10'), 0);
  assert.equal(bestStreak(tasks), 4);
  assert.equal(bestStreak([]), 0);
});

test('календарь активности: уровни', () => {
  const state = {
    tasks: [task({ done: true, doneDate: '2026-12-01' }), task({ done: true, doneDate: '2026-12-02' }), task({ done: true, doneDate: '2026-12-02' })],
    transactions: [T('expense', 1, '2026-12-02'), T('expense', 1, '2026-12-03', { estimated: true })],
    goals: [{ history: [{ at: '2026-12-02T10:00:00Z', delta: 1 }] }],
  };
  const a = activityByDay(state, '2026-12-01', '2026-12-07');
  assert.equal(a.get('2026-12-01').level, 1);
  assert.equal(a.get('2026-12-02').count, 4);
  assert.equal(a.get('2026-12-02').level, 3);
  assert.equal(a.has('2026-12-03'), false, 'расчётные записи недельных расходов не считаются активностью');
});

/* ---------- достижения ---------- */

test('достижения и уровни', () => {
  const state = {
    tasks: Array.from({ length: 10 }, (_, i) => task({ done: true, doneDate: addDays('2026-12-01', i) })),
    goals: [{ status: 'completed' }],
    challenges: [],
    transactions: [T('income', 1_000_000, '2026-12-01', { kind: 'earned' }), T('income', 9_000_000, '2026-12-02', { kind: 'gift' })],
  };
  const ids = earnedAchievementIds(state);
  for (const need of ['task1', 'task10', 'streak3', 'streak7', 'goal1', 'earn1', 'earn10k']) assert.ok(ids.includes(need), need);
  assert.ok(!ids.includes('task50'));
  assert.ok(!ids.includes('earn100k'), 'подарки не считаются заработком');
  const lvl = levelInfo(state, ids);
  assert.ok(lvl.xp > 0 && lvl.level >= 1 && lvl.pct >= 0 && lvl.pct < 100);
  assert.equal(levelInfo({ tasks: [], goals: [], challenges: [], transactions: [] }, []).level, 1);
});

/* ---------- резервная копия ---------- */

test('резервная копия: экспорт и восстановление без потерь', () => {
  const state = {
    categories: [{ id: 'c', type: 'expense', name: 'Еда' }],
    transactions: sample,
    goals: [{ id: 'g', title: 'Цель', history: [{ delta: 3 }] }],
    challenges: [{ id: 'ch', title: 'Челлендж' }],
    tasks: [task({ id: 't1', title: 'Задача «ё»' })],
    meta: { settings: { theme: 'dark' }, achievements: { task1: '2026-12-01T00:00:00Z' } },
  };
  const json = JSON.stringify(makeBackup(state));
  const back = parseBackup(json);
  assert.deepEqual(back.categories, state.categories);
  assert.deepEqual(back.transactions, state.transactions);
  assert.deepEqual(back.goals, state.goals);
  assert.deepEqual(back.tasks, state.tasks);
  assert.deepEqual(back.meta, state.meta);
});

test('резервная копия: некорректные файлы отклоняются с понятным текстом', () => {
  assert.throws(() => parseBackup('не json'), /не JSON/);
  assert.throws(() => parseBackup('{"app":"Other"}'), /не резервная копия/);
  assert.throws(() => parseBackup('{"app":"LifeQuest","schema":99,"data":{}}'), /новой версией/);
  assert.throws(() => parseBackup('{"app":"LifeQuest","schema":1}'), /нет данных/);
  assert.throws(() => parseBackup('{"app":"LifeQuest","schema":1,"data":{"categories":[]}}'), /нет раздела/);
});
