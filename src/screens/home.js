import { state } from '../store.js';
import { registerActions, goTab } from '../view.js';
import { esc, icon, progressBar } from '../ui.js';
import { formatMoney } from '../money.js';
import { endOfMonth, endOfWeek, formatLong, greeting, startOfMonth, startOfWeek, today, plural, remainingText } from '../dates.js';
import { bucketTasks, challengeProgress, financeSummary, levelInfo, overallGoalsProgress, taskStreak } from '../logic.js';
import { taskRow } from './tasks.js';

export function renderHome() {
  const now = today();
  const month = financeSummary(state.transactions, startOfMonth(now), endOfMonth(now));
  const overall = overallGoalsProgress(state.goals, { transactions: state.transactions, tasks: state.tasks });
  const activeGoals = state.goals.filter((g) => g.status === 'active').length;
  const b = bucketTasks(state.tasks, now);
  const nearest = [...b.overdue, ...b.today, ...b.upcoming.filter((t) => t.date || t.deadline)].slice(0, 5);
  const chals = state.challenges.filter((c) => c.status === 'active').slice(0, 3);
  const weekDone = state.tasks.filter((t) => t.done && t.doneDate && t.doneDate >= startOfWeek(now) && t.doneDate <= endOfWeek(now)).length;
  const streak = taskStreak(state.tasks, now);
  const unlocked = Object.keys(state.meta.achievements);
  const lvl = levelInfo(state, unlocked);

  return `<div class="stack">
    <div style="padding:0 2px">
      <div style="font-size:24px;font-weight:700;letter-spacing:-.02em">${greeting()}!</div>
      <div class="muted">${formatLong(now)}</div>
    </div>

    <div class="quick">
      <button class="inc" data-action="add-income"><span class="badge">${icon('income')}</span>Доход</button>
      <button class="exp" data-action="add-expense"><span class="badge">${icon('expense')}</span>Расход</button>
      <button data-action="add-task"><span class="badge">${icon('tasks')}</span>Задача</button>
      <button data-action="add-goal"><span class="badge">${icon('target')}</span>Цель</button>
      <button data-action="add-challenge"><span class="badge">${icon('flag')}</span>Челлендж</button>
    </div>

    <div class="grid2">
      <button class="card stat" data-action="go-finance" style="border:0;text-align:left"><div class="label">Заработано в этом месяце</div><div class="value income">${formatMoney(month.earned)}</div></button>
      <button class="card stat" data-action="go-finance" style="border:0;text-align:left"><div class="label">Потрачено в этом месяце</div><div class="value expense">${formatMoney(month.expense)}</div></button>
    </div>

    <button class="card row" data-action="go-goals" style="width:100%;border:0;text-align:left">
      ${
        overall === null
          ? `<span class="ring" style="--p:0"><span>—</span></span><span class="grow"><span class="bold" style="display:block">Цели</span><span class="muted small">Пока нет активных целей. Нажмите «Цель», чтобы поставить первую.</span></span>`
          : `<span class="ring" style="--p:${overall}"><span>${overall}%</span></span><span class="grow"><span class="bold" style="display:block">Общий прогресс целей</span><span class="muted small">Активных целей: ${activeGoals}</span></span>`
      }
    </button>

    <div class="card">
      <h2>Ближайшие задачи<span class="right"><button class="btn ghost small" data-action="go-tasks" style="min-height:0;padding:0">Все</button></span></h2>
      ${
        nearest.length
          ? `<div class="list">${nearest.map((t) => taskRow(t)).join('')}</div>`
          : `<p class="muted" style="margin:0">${state.tasks.some((t) => !t.done) ? 'Ближайших задач со сроками нет.' : 'Задач пока нет. Нажмите «Задача», чтобы добавить первую.'}</p>`
      }
    </div>

    ${
      chals.length
        ? `<div class="card"><h2>Активные челленджи</h2>${chals
            .map((c) => {
              const p = challengeProgress(c, { goals: state.goals, tasks: state.tasks, transactions: state.transactions });
              return `<button data-action="chal-open" data-id="${c.id}" style="display:block;width:100%;border:0;background:none;text-align:left;padding:6px 0">
                <div class="row between"><span class="bold ellipsis">${esc(c.title)}</span><span class="bold">${p.pct}%</span></div>
                <div style="margin:6px 0 2px">${progressBar(p.pct)}</div><div class="tiny muted">${remainingText(c.end)}</div></button>`;
            })
            .join('')}</div>`
        : ''
    }

    <div class="card">
      <h2>Продуктивность</h2>
      <div class="grid2" style="margin-bottom:12px">
        <div class="stat"><div class="label">Задач за неделю</div><div class="value">${weekDone}</div></div>
        <div class="stat"><div class="label">Дней подряд</div><div class="value">${streak}</div><div class="hint">${plural(streak, 'день', 'дня', 'дней')} с выполненными задачами</div></div>
      </div>
      <button data-action="open-achievements" style="display:block;width:100%;border:0;background:none;padding:0;text-align:left">
        <div class="row between small"><span class="bold">${icon('star', 15)} Уровень ${lvl.level}</span><span class="muted">${lvl.xp} из ${lvl.next} XP</span></div>
        <div style="margin-top:6px">${progressBar(lvl.pct)}</div>
      </button>
    </div>
  </div>`;
}

registerActions({
  'go-finance': () => goTab('finance'),
  'go-goals': () => goTab('goals'),
  'go-tasks': () => goTab('tasks'),
});
