import { state } from '../store.js';
import { view, registerActions, resolvePeriod, periodControl, categoryName } from '../view.js';
import { esc, icon, progressBar, toast, emptyState } from '../ui.js';
import { formatMoney } from '../money.js';
import { addDays, addMonths, endOfMonth, endOfWeek, formatShort, startOfMonth, startOfWeek, today, WEEKDAYS_SHORT, WEEKDAYS_FULL, plural, formatLong } from '../dates.js';
import {
  activityByDay, bestStreak, dailyTotals, dayStats, financeSummary, goalProgress, leastProductiveDays, mostProductiveDays, taskCompletion, taskStreak, weekdayAverages,
} from '../logic.js';
import { barChart, legend } from '../charts.js';

function topDays(map, n = 3) {
  return [...map.entries()]
    .map(([date, amount]) => ({ date, amount }))
    .sort((a, b) => b.amount - a.amount || a.date.localeCompare(b.date))
    .slice(0, n);
}

function periodsTable(now) {
  const rows = [
    ['Эта неделя', startOfWeek(now), endOfWeek(now)],
    ['Этот месяц', startOfMonth(now), endOfMonth(now)],
    ['Прошлый месяц', startOfMonth(addMonths(now, -1)), endOfMonth(addMonths(now, -1))],
    ['Последние 30 дней', addDays(now, -29), now],
    ['Этот год', now.slice(0, 4) + '-01-01', now.slice(0, 4) + '-12-31'],
  ];
  return rows
    .map(([label, from, to]) => {
      const s = financeSummary(state.transactions, from, to);
      return `<div class="item small" style="padding:9px 0"><span class="grow bold">${label}</span>
        <span class="income" style="min-width:76px;text-align:right">${formatMoney(s.income)}</span>
        <span class="expense" style="min-width:76px;text-align:right">${formatMoney(s.expense)}</span>
        <span class="bold" style="min-width:84px;text-align:right;color:var(${s.net >= 0 ? '--income' : '--expense'})">${s.net > 0 ? '+' : ''}${formatMoney(s.net)}</span></div>`;
    })
    .join('');
}

function dayLine(date, extra) {
  return `<div class="item small" style="padding:7px 0"><span class="grow">${formatLong(date)}</span><span class="bold">${extra}</span></div>`;
}

function heatmap(now) {
  const weeks = 17;
  const from = startOfWeek(addDays(now, -(weeks - 1) * 7));
  const to = endOfWeek(now);
  const act = activityByDay(state, from, to);
  let cells = '';
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const a = act.get(d);
    const lvl = a ? a.level : 0;
    const text = a ? `${formatShort(d, true)}: ${a.count} ${plural(a.count, 'действие', 'действия', 'действий')}` : `${formatShort(d, true)}: записей нет`;
    cells += `<button class="l${lvl} ${d > now ? 'future' : ''} ${d === now ? 'today' : ''}" data-action="heat-cell" data-text="${esc(text)}" aria-label="${esc(text)}"></button>`;
  }
  return `<div class="heat" style="grid-template-columns:repeat(${weeks},1fr)">${cells}</div>`;
}

export function renderAnalytics() {
  const now = today();
  const p = view.analytics;
  const per = resolvePeriod(p, now);
  const hasAny = state.transactions.length || state.tasks.length || state.goals.length;
  if (!hasAny) {
    return `<div class="stack">${`<div class="card">${emptyState({ iconName: 'chart', text: 'Здесь появится статистика, как только вы добавите доходы, расходы, задачи или цели.' })}</div>`}</div>`;
  }

  const fin = financeSummary(state.transactions, per.from, per.to);
  const earnedTop = topDays(dailyTotals(state.transactions, per.from, per.to, 'earned'));
  const spentTop = topDays(dailyTotals(state.transactions, per.from, per.to, 'expense'));

  const rows = dayStats(state.tasks, per.from, per.to);
  const dataDays = rows.filter((r) => r.hasData).length;
  const comp = taskCompletion(state.tasks, per.from, per.to, now);
  const doneInPeriod = state.tasks.filter((t) => t.done && t.doneDate && t.doneDate >= per.from && t.doneDate <= per.to).length;
  const best = mostProductiveDays(rows);
  const worst = leastProductiveDays(rows, now);
  const enough = dataDays >= 3;

  // Активность по неделям (последние 8) и по месяцам (последние 6)
  const wk = [];
  for (let i = 7; i >= 0; i--) {
    const s = startOfWeek(addDays(now, -i * 7));
    const e = endOfWeek(s);
    wk.push({ label: formatShort(s).replace(/ \d{4}$/, '').replace(' ', ' '), values: [state.tasks.filter((t) => t.done && t.doneDate >= s && t.doneDate <= e).length] });
  }
  const mo = [];
  for (let i = 5; i >= 0; i--) {
    const s = startOfMonth(addMonths(now, -i));
    const e = endOfMonth(s);
    mo.push({
      label: ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'][Number(s.slice(5, 7)) - 1],
      values: [
        state.tasks.filter((t) => t.done && t.doneDate >= s && t.doneDate <= e).length,
        state.goals.filter((g) => g.status === 'completed' && g.completedAt && g.completedAt.slice(0, 10) >= s && g.completedAt.slice(0, 10) <= e).length,
      ],
    });
  }

  const wdAvg = weekdayAverages(rows);
  const showWeekdays = dataDays >= 7;

  const activeGoals = state.goals.filter((g) => g.status === 'active');

  return `<div class="stack">
    ${periodControl('analytics', p)}

    <div class="card"><h2>Финансовый результат<span class="right">${per.label}</span></h2>
      <div class="grid2"><div class="stat"><div class="label">Заработок</div><div class="value income">${formatMoney(fin.earned)}</div></div>
      <div class="stat"><div class="label">Расходы</div><div class="value expense">${formatMoney(fin.expense)}</div></div></div>
      <div class="stat" style="margin-top:10px"><div class="label">Результат (доходы − расходы)</div><div class="value ${fin.net >= 0 ? 'income' : 'expense'}">${fin.net > 0 ? '+' : ''}${formatMoney(fin.net)}</div></div>
    </div>

    <div class="card"><h2>Дни по деньгам</h2>
      <div class="lab small bold" style="margin-bottom:2px">Самые доходные</div>
      ${earnedTop.length ? `<div class="list">${earnedTop.map((d) => dayLine(d.date, `<span class="income">${formatMoney(d.amount)}</span>`)).join('')}</div>` : '<p class="muted small" style="margin:2px 0 8px">Нет данных за период</p>'}
      <div class="lab small bold" style="margin:12px 0 2px">Самые затратные</div>
      ${spentTop.length ? `<div class="list">${spentTop.map((d) => dayLine(d.date, `<span class="expense">${formatMoney(d.amount)}</span>`)).join('')}</div>` : '<p class="muted small" style="margin:2px 0 0">Нет данных за период</p>'}
    </div>

    <div class="card"><h2>Результат по периодам</h2>
      <div class="row tiny muted" style="gap:0"><span class="grow"></span><span style="min-width:76px;text-align:right">Доходы</span><span style="min-width:76px;text-align:right">Расходы</span><span style="min-width:84px;text-align:right">Итог</span></div>
      <div class="list">${periodsTable(now)}</div></div>

    <div class="card"><h2>Задачи<span class="right">${per.label}</span></h2>
      <div class="grid2">
        <div class="stat"><div class="label">Выполнено</div><div class="value">${doneInPeriod}</div></div>
        <div class="stat"><div class="label">Процент выполнения</div><div class="value">${comp.pct === null ? '—' : comp.pct + '%'}</div><div class="hint">${comp.total ? `${comp.done} из ${comp.total} с наступившим сроком` : 'нет задач со сроками'}</div></div>
        <div class="stat"><div class="label">Дней подряд</div><div class="value">${taskStreak(state.tasks, now)}</div></div>
        <div class="stat"><div class="label">Лучшая серия</div><div class="value">${bestStreak(state.tasks)}</div></div>
      </div>
      ${
        enough
          ? `<div class="lab small bold" style="margin:14px 0 2px">Самые продуктивные дни</div>
             ${best.length ? `<div class="list">${best.map((r) => dayLine(r.date, `${r.completed} ${plural(r.completed, 'задача', 'задачи', 'задач')}`)).join('')}</div>` : '<p class="muted small" style="margin:2px 0 0">Пока нет выполненных задач</p>'}
             <div class="lab small bold" style="margin:12px 0 2px">Самые непродуктивные дни</div>
             ${worst.length ? `<div class="list">${worst.map((r) => dayLine(r.date, `${r.plannedDone} из ${r.planned}`)).join('')}</div>` : '<p class="muted small" style="margin:2px 0 0">Невыполненных запланированных задач в прошлых днях нет</p>'}
             <p class="tiny muted" style="margin:10px 0 0">Дни без задач и записей в расчёт не входят: отсутствие данных не считается плохим днём.</p>`
          : `<p class="muted small" style="margin:14px 0 0">Недостаточно данных для оценки дней: нужно хотя бы 3 дня с задачами в выбранном периоде (сейчас ${dataDays}).</p>`
      }
    </div>

    ${
      showWeekdays
        ? `<div class="card"><h2>Выполнено задач по дням недели</h2><div class="muted tiny" style="margin:-4px 0 6px">В среднем за день, только дни с данными</div>
           ${barChart({ data: wdAvg.map((v, i) => ({ label: WEEKDAYS_SHORT[i], values: [v === null ? 0 : Math.round(v * 10) / 10] })), colors: ['var(--accent)'], money: false, ariaLabel: 'Среднее число выполненных задач по дням недели' })}</div>`
        : ''
    }

    <div class="card"><h2>Активность по неделям</h2><div class="muted tiny" style="margin:-4px 0 6px">Выполненные задачи, последние 8 недель</div>
      ${barChart({ data: wk, colors: ['var(--accent)'], money: false, labelEvery: 2, ariaLabel: 'Выполненные задачи по неделям' })}</div>

    <div class="card"><h2>Активность по месяцам</h2>
      ${legend([{ color: 'var(--accent)', label: 'Задачи' }, { color: 'var(--income)', label: 'Завершённые цели' }])}
      ${barChart({ data: mo, colors: ['var(--accent)', 'var(--income)'], money: false, ariaLabel: 'Задачи и цели по месяцам' })}</div>

    <div class="card"><h2>Динамика целей</h2>
      ${
        activeGoals.length
          ? activeGoals
              .map((g) => {
                const pr = goalProgress(g, { transactions: state.transactions, tasks: state.tasks });
                return `<button data-action="goal-open" data-id="${g.id}" style="display:block;width:100%;border:0;background:none;text-align:left;padding:6px 0"><div class="row between small"><span class="ellipsis">${esc(g.title)}</span><span class="bold">${pr.pct}%</span></div><div style="margin-top:4px">${progressBar(pr.pct, pr.reached ? 'income' : '')}</div></button>`;
              })
              .join('')
          : '<p class="muted small" style="margin:0">Активных целей нет</p>'
      }
      <p class="small muted" style="margin:10px 0 0">Завершено целей: ${state.goals.filter((g) => g.status === 'completed').length} · челленджей: ${state.challenges.filter((c) => c.status === 'completed').length}</p>
    </div>

    <div class="card"><h2>Календарь активности<span class="right">17 недель</span></h2>
      ${heatmap(now)}
      <div class="row between tiny muted" style="margin-top:10px"><span>Серые клетки — записей нет</span><span>Чем темнее, тем активнее</span></div>
    </div>
  </div>`;
}

registerActions({
  'heat-cell': (el) => toast(el.dataset.text),
});
