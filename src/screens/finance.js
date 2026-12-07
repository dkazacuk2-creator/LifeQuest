import { state, save, saveMany, remove, removeMany, checkAchievements } from '../store.js';
import { view, registerActions, rerender, resolvePeriod, periodControl, categoryName, categoriesOf, lastCategory, rememberCategory } from '../view.js';
import { esc, icon, openForm, openSheet, confirmDialog, toast, emptyState } from '../ui.js';
import { formatMoney, formatAmount, toInputValue, parseMoney, distributeEvenly, sum } from '../money.js';
import { addDays, eachDay, endOfWeek, formatDay, formatLong, formatShort, startOfWeek, today, WEEKDAYS_SHORT, weekdayIndex, parseISO } from '../dates.js';
import {
  INCOME_KINDS, avgDailyExpense, buildWeeklyExpenses, byCategory, dailyTotals, financeSummary, series, topDay, txInRange, uid, nowTs, MAX_WEEKLY_DAYS,
} from '../logic.js';
import { barChart, categoryBars, legend } from '../charts.js';
import { celebrate } from './celebrate.js';

/* ------------------------------------------------------------------ */
/* Категории в формах                                                   */
/* ------------------------------------------------------------------ */

function categoryFields(type, value) {
  const options = [...categoriesOf(type).map((c) => ({ value: c.id, label: c.name })), { value: '__new__', label: '+ Новая категория…' }];
  return [
    { name: 'categoryId', type: 'select', label: 'Категория', value: value || lastCategory(type), options },
    { name: 'newCategory', type: 'text', label: 'Название новой категории', placeholder: 'Например, «Заказы из Telegram»', hidden: true },
  ];
}

function mountCategoryToggle(form) {
  const sel = form.elements.categoryId;
  const box = form.querySelector('[data-field="newCategory"]');
  const sync = () => {
    box.hidden = sel.value !== '__new__';
    if (!box.hidden) form.elements.newCategory.focus();
  };
  sel.addEventListener('change', sync);
  // Если категорий нет вовсе, сразу предлагаем создать новую
  if (sel.options.length === 1) {
    sel.value = '__new__';
    sync();
  }
}

async function resolveCategory(type, values) {
  if (values.categoryId !== '__new__') {
    rememberCategory(type, values.categoryId);
    return values.categoryId;
  }
  const name = values.newCategory.trim();
  if (!name) throw new Error('Введите название новой категории');
  const dup = state.categories.find((c) => c.type === type && c.name.toLowerCase() === name.toLowerCase());
  if (dup) {
    rememberCategory(type, dup.id);
    return dup.id;
  }
  const cat = { id: uid(), type, name };
  await save('categories', cat);
  rememberCategory(type, cat.id);
  return cat.id;
}

const todayOrFuture = (date) => (date > today() ? 'Дата в будущем' : '');

/* ------------------------------------------------------------------ */
/* Доход и расход                                                       */
/* ------------------------------------------------------------------ */

export function openIncomeForm(tx = null) {
  const fields = [
    { name: 'amount', type: 'money', label: 'Сумма', required: true, value: tx ? toInputValue(tx.amount) : '' },
    {
      name: 'kind',
      type: 'chips',
      label: 'Тип поступления',
      value: tx?.kind || 'earned',
      options: Object.entries(INCOME_KINDS).map(([value, label]) => ({ value, label })),
      hint: 'В статистику заработка попадают только поступления с типом «Заработок».',
    },
    ...categoryFields('income', tx?.categoryId),
    { name: 'source', type: 'text', label: 'Источник (необязательно)', placeholder: 'Заказчик, проект, площадка', value: tx?.source || '' },
    { name: 'date', type: 'date', label: 'Дата', value: tx?.date || today(), required: true },
    { name: 'note', type: 'text', label: 'Описание (необязательно)', value: tx?.note || '' },
  ];
  return openForm({
    title: tx ? 'Изменить доход' : 'Новый доход',
    fields,
    onMount: mountCategoryToggle,
    onDelete: tx ? (sheet) => deleteTx(tx, sheet) : null,
    onSubmit: async (v) => {
      const categoryId = await resolveCategory('income', v);
      const rec = { ...(tx || { id: uid(), createdAt: nowTs() }), type: 'income', amount: v.amount, kind: v.kind || 'earned', categoryId, source: v.source, date: v.date, note: v.note, estimated: false };
      await save('transactions', rec);
      toast(tx ? 'Доход обновлён' : 'Доход добавлен');
      celebrate(checkAchievements());
    },
  });
}

export function openExpenseForm(tx = null) {
  const fields = [
    { name: 'amount', type: 'money', label: 'Сумма', required: true, value: tx ? toInputValue(tx.amount) : '' },
    ...categoryFields('expense', tx?.categoryId),
    { name: 'date', type: 'date', label: 'Дата', value: tx?.date || today(), required: true },
    { name: 'note', type: 'text', label: 'Описание (необязательно)', value: tx?.note || '' },
  ];
  const estimatedInfo = tx?.estimated
    ? `<div class="card small" style="margin-bottom:14px;background:var(--warn-soft);color:var(--warn);box-shadow:none">
         Расчётная запись: сумма недельных расходов за ${formatShort(tx.groupFrom)} – ${formatShort(tx.groupTo)}, распределённая по дням.
         Если изменить сумму, запись станет обычной.
         <div style="margin-top:8px"><button type="button" class="btn danger small" data-del-group>Удалить всю неделю</button></div>
       </div>`
    : '';
  return openForm({
    title: tx ? 'Изменить расход' : 'Новый расход',
    fields,
    footerHtml: '',
    onMount: (form, sheet) => {
      mountCategoryToggle(form);
      if (estimatedInfo) {
        form.insertAdjacentHTML('afterbegin', estimatedInfo);
        form.querySelector('[data-del-group]').onclick = () => deleteGroup(tx, sheet);
      }
    },
    onDelete: tx ? (sheet) => deleteTx(tx, sheet) : null,
    onSubmit: async (v) => {
      const categoryId = await resolveCategory('expense', v);
      const changedAmount = tx && v.amount !== tx.amount;
      const rec = { ...(tx || { id: uid(), createdAt: nowTs() }), type: 'expense', amount: v.amount, categoryId, date: v.date, note: v.note };
      if (tx?.estimated && changedAmount) {
        rec.estimated = false;
        delete rec.groupId;
        delete rec.groupFrom;
        delete rec.groupTo;
      } else rec.estimated = !!tx?.estimated;
      await save('transactions', rec);
      toast(tx ? 'Расход обновлён' : 'Расход добавлен');
    },
  });
}

async function deleteTx(tx, sheet) {
  const ok = await confirmDialog({ title: 'Удалить запись?', text: `${tx.type === 'income' ? 'Доход' : 'Расход'} ${formatMoney(tx.amount)} от ${formatShort(tx.date, true)} будет удалён без возможности восстановления.` });
  if (!ok) return;
  await remove('transactions', tx.id);
  sheet.close();
  toast('Запись удалена');
}

async function deleteGroup(tx, sheet) {
  const ids = state.transactions.filter((t) => t.groupId && t.groupId === tx.groupId).map((t) => t.id);
  const ok = await confirmDialog({ title: 'Удалить все дни недели?', text: `Будет удалено записей: ${ids.length} (расходы за ${formatShort(tx.groupFrom)} – ${formatShort(tx.groupTo)}).` });
  if (!ok) return;
  await removeMany('transactions', ids);
  sheet.close();
  toast('Недельные расходы удалены');
}

/* ------------------------------------------------------------------ */
/* Недельные расходы                                                    */
/* ------------------------------------------------------------------ */

export function openWeeklyForm() {
  const sheet = openSheet({ title: 'Недельные расходы', html: '' });
  const start = startOfWeek(today());
  const model = {
    from: start,
    to: endOfWeek(start),
    note: '',
    lines: [{ amount: '', categoryId: categoriesOf('expense').find((c) => c.name === 'Повседневные расходы')?.id || lastCategory('expense') }],
  };

  const catOptions = (sel) =>
    categoriesOf('expense')
      .map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`)
      .join('');

  function readStep1() {
    const root = sheet.body;
    model.from = root.querySelector('[name=from]').value || model.from;
    model.to = root.querySelector('[name=to]').value || model.to;
    model.note = root.querySelector('[name=note]').value.trim();
    model.lines = [...root.querySelectorAll('[data-line]')].map((row) => ({
      amount: row.querySelector('[name=amount]').value.trim(),
      categoryId: row.querySelector('[name=categoryId]').value,
    }));
  }

  function parsedLines() {
    const err = (m) => {
      throw new Error(m);
    };
    if (!model.from || !model.to) err('Укажите начало и конец периода');
    if (model.from > model.to) err('Начало периода должно быть не позже конца');
    if (eachDay(model.from, model.to).length > MAX_WEEKLY_DAYS) err(`Период не должен быть длиннее ${MAX_WEEKLY_DAYS} дней`);
    return model.lines.map((l, i) => {
      const amount = parseMoney(l.amount);
      if (amount === null || amount <= 0) err(`Строка ${i + 1}: введите сумму больше нуля, например 7000`);
      if (!l.categoryId) err(`Строка ${i + 1}: выберите категорию`);
      return { categoryId: l.categoryId, amount };
    });
  }

  function showError(msg) {
    const box = sheet.body.querySelector('.form-error');
    box.textContent = msg;
    box.hidden = !msg;
  }

  function renderStep1() {
    const days = eachDay(model.from, model.to).length;
    sheet.body.innerHTML = `
      <div class="form-error" hidden></div>
      <div class="grid2">
        <div class="field"><label>С</label><input type="date" name="from" value="${model.from}"></div>
        <div class="field"><label>По</label><input type="date" name="to" value="${model.to}"></div>
      </div>
      <div class="lab small muted" style="margin:-4px 2px 12px">Дней в периоде: <b data-days>${days}</b></div>
      ${model.lines
        .map(
          (l, i) => `<div data-line class="field" style="padding:12px;border-radius:14px;background:var(--card)">
            <div class="row" style="margin-bottom:8px">
              <div class="grow money-wrap"><input type="text" name="amount" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(l.amount)}"></div>
              ${model.lines.length > 1 ? `<button type="button" class="icon-btn" data-rm="${i}" aria-label="Убрать">${icon('trash')}</button>` : ''}
            </div>
            <select name="categoryId">${catOptions(l.categoryId)}</select>
            <div class="hint" data-perday></div>
          </div>`,
        )
        .join('')}
      <button type="button" class="btn secondary small" data-add style="margin-bottom:14px">${icon('plus', 16)} Ещё категория</button>
      <div class="field"><label>Описание (необязательно)</label><input type="text" name="note" value="${esc(model.note)}" placeholder="Например, «неделя до зарплаты»"></div>
      <p class="small muted" style="margin:0 2px 14px">Сумма будет распределена по дням периода. Такие записи помечаются как <b>расчётные</b>, чтобы их не путали с фактическими ежедневными тратами.</p>
      <div class="actions">
        <button type="button" class="btn secondary" data-manual>По дням вручную</button>
        <button type="button" class="btn" data-even>Поровну</button>
      </div>`;
    const root = sheet.body;
    const refreshHints = () => {
      const n = eachDay(root.querySelector('[name=from]').value || model.from, root.querySelector('[name=to]').value || model.to).length;
      root.querySelector('[data-days]').textContent = Math.max(n, 0);
      root.querySelectorAll('[data-line]').forEach((row) => {
        const kop = parseMoney(row.querySelector('[name=amount]').value);
        row.querySelector('[data-perday]').textContent = kop && n > 0 ? `≈ ${formatMoney(Math.round(kop / n))} в день` : '';
      });
    };
    root.oninput = refreshHints; // присваивание заменяет слушатели прошлого шага
    root.onchange = refreshHints;
    refreshHints();
    root.querySelector('[data-add]').onclick = () => {
      readStep1();
      model.lines.push({ amount: '', categoryId: lastCategory('expense') });
      renderStep1();
    };
    root.querySelectorAll('[data-rm]').forEach((b) => {
      b.onclick = () => {
        readStep1();
        model.lines.splice(Number(b.dataset.rm), 1);
        renderStep1();
      };
    });
    root.querySelector('[data-even]').onclick = async () => {
      try {
        readStep1();
        const lines = parsedLines();
        const txs = buildWeeklyExpenses({ lines, from: model.from, to: model.to, note: model.note });
        await saveMany('transactions', txs);
        toast(`Добавлено записей: ${txs.length}`);
        sheet.close();
      } catch (e) {
        showError(e.message);
      }
    };
    root.querySelector('[data-manual]').onclick = () => {
      try {
        readStep1();
        const lines = parsedLines();
        renderStep2(lines);
      } catch (e) {
        showError(e.message);
      }
    };
  }

  function renderStep2(lines) {
    const days = eachDay(model.from, model.to);
    const dist = lines.map((l) => distributeEvenly(l.amount, days.length));
    sheet.body.innerHTML = `
      <div class="form-error" hidden></div>
      <p class="small muted" style="margin:0 2px 12px">Измените суммы по дням. Сумма за период должна остаться прежней. Если в какой-то день трат не было, оставьте 0.</p>
      ${lines
        .map(
          (l, li) => `<div class="card" data-block="${li}" style="margin-bottom:12px">
            <h2>${esc(categoryName(l.categoryId))}<span class="right">${formatMoney(l.amount)}</span></h2>
            ${days
              .map(
                (d, di) => `<div class="daybox"><span class="small muted">${WEEKDAYS_SHORT[weekdayIndex(d)]}, ${formatDay(d).replace(/ .*/, '')} ${formatShort(d).split(' ')[1]}</span>
                <div class="field" style="margin:0"><input type="text" inputmode="decimal" autocomplete="off" data-day="${di}" value="${toInputValue(dist[li][di])}"></div></div>`,
              )
              .join('')}
            <div class="row between small" style="margin-top:6px"><span data-status></span><button type="button" class="btn ghost small" data-reset>Поровну</button></div>
          </div>`,
        )
        .join('')}
      <div class="actions">
        <button type="button" class="btn secondary" data-back>Назад</button>
        <button type="button" class="btn" data-save>Сохранить</button>
      </div>`;
    const root = sheet.body;

    const readBlock = (li) => {
      const block = root.querySelector(`[data-block="${li}"]`);
      const vals = [...block.querySelectorAll('[data-day]')].map((i) => (i.value.trim() === '' ? 0 : parseMoney(i.value)));
      return { block, vals };
    };
    const refresh = () => {
      let allOk = true;
      lines.forEach((l, li) => {
        const { block, vals } = readBlock(li);
        const status = block.querySelector('[data-status]');
        if (vals.some((v) => v === null)) {
          status.innerHTML = '<span class="expense">Есть неверные суммы</span>';
          allOk = false;
          return;
        }
        const diff = l.amount - sum(vals);
        if (diff === 0) status.innerHTML = '<span class="income">Сумма сходится</span>';
        else {
          allOk = false;
          status.innerHTML = diff > 0 ? `<span class="expense">Не хватает ${formatMoney(diff)}</span>` : `<span class="expense">Лишние ${formatMoney(-diff)}</span>`;
        }
      });
      root.querySelector('[data-save]').disabled = !allOk;
      return allOk;
    };
    root.oninput = refresh;
    root.onchange = null;
    root.querySelectorAll('[data-reset]').forEach((b) => {
      b.onclick = () => {
        const block = b.closest('[data-block]');
        const li = Number(block.dataset.block);
        const even = distributeEvenly(lines[li].amount, days.length);
        block.querySelectorAll('[data-day]').forEach((inp, i) => (inp.value = toInputValue(even[i])));
        refresh();
      };
    });
    refresh();
    root.querySelector('[data-back]').onclick = renderStep1;
    root.querySelector('[data-save]').onclick = async () => {
      try {
        const withDist = lines.map((l, li) => ({ ...l, perDay: readBlock(li).vals }));
        const txs = buildWeeklyExpenses({ lines: withDist, from: model.from, to: model.to, note: model.note });
        await saveMany('transactions', txs);
        toast(`Добавлено записей: ${txs.length}`);
        sheet.close();
      } catch (e) {
        showError(e.message);
      }
    };
  }

  renderStep1();
  return sheet;
}

/* ------------------------------------------------------------------ */
/* Экран «Финансы»                                                      */
/* ------------------------------------------------------------------ */

export function txRow(t, showDate = false) {
  const inc = t.type === 'income';
  const title = categoryName(t.categoryId);
  const chips = [
    t.estimated ? '<span class="chip est">расчётный</span>' : '',
    inc && (t.kind || 'earned') !== 'earned' ? `<span class="chip">${INCOME_KINDS[t.kind]}</span>` : '',
  ].join('');
  const sub = [t.source, t.note].filter(Boolean).map(esc).join(' · ');
  return `<button class="item" data-action="tx-open" data-id="${t.id}">
    <span class="chip ${inc ? 'good' : 'bad'}" style="width:36px;height:36px;justify-content:center;border-radius:12px;padding:0">${icon(inc ? 'income' : 'expense', 18)}</span>
    <span class="grow"><span class="title ellipsis" style="display:block">${esc(title)}</span>
      <span class="meta">${showDate ? `<span>${formatShort(t.date)}</span>` : ''}${chips}${sub ? `<span class="ellipsis">${sub}</span>` : ''}</span></span>
    <span class="amount ${inc ? 'income' : 'expense'}">${inc ? '+' : '−'}${formatAmount(t.amount)}&nbsp;₽</span>
  </button>`;
}

export function renderFinance() {
  const p = view.finance;
  const per = resolvePeriod(p);
  const txs = state.transactions;
  const inPeriod = txInRange(txs, per.from, per.to);
  const sum_ = financeSummary(txs, per.from, per.to);
  const earnedDay = topDay(dailyTotals(txs, per.from, per.to, 'earned'));
  const spentDay = topDay(dailyTotals(txs, per.from, per.to, 'expense'));
  const avg = avgDailyExpense(txs, per.from, per.to);

  const top = `<div class="stack">
    ${periodControl('finance', p)}
    <div class="grid2">
      <div class="card stat"><div class="label">Доходы</div><div class="value income">${formatMoney(sum_.income)}</div><div class="hint">из них заработок ${formatMoney(sum_.earned)}</div></div>
      <div class="card stat"><div class="label">Расходы</div><div class="value expense">${formatMoney(sum_.expense)}</div><div class="hint">в среднем ${formatMoney(avg)} в день</div></div>
    </div>
    <div class="card stat"><div class="label">Чистый результат (доходы − расходы)</div><div class="value ${sum_.net >= 0 ? 'income' : 'expense'}">${sum_.net > 0 ? '+' : ''}${formatMoney(sum_.net)}</div></div>
    <div class="quick" style="grid-template-columns:repeat(3,1fr)">
      <button class="inc" data-action="add-income"><span class="badge">${icon('income')}</span>Доход</button>
      <button class="exp" data-action="add-expense"><span class="badge">${icon('expense')}</span>Расход</button>
      <button data-action="add-weekly"><span class="badge">${icon('week')}</span>Недельные</button>
    </div>`;

  if (!inPeriod.length) {
    const none = txs.length
      ? emptyState({ iconName: 'wallet', text: 'За этот период записей нет. Выберите другой период или добавьте запись.' })
      : emptyState({ iconName: 'wallet', text: 'Пока нет ни доходов, ни расходов. Добавьте первую запись.' });
    return top + `<div class="card">${none}</div></div>`;
  }

  const data = series(txs, per.from, per.to, per.bucket);
  const labelFor = (b) => (per.bucket === 'day' ? String(Number(b.key.slice(8))) : per.bucket === 'week' ? formatShort(b.key).replace(' ', ' ') : b.key.slice(5, 7) + '.' + b.key.slice(2, 4));
  const every = Math.max(1, Math.ceil(data.length / 10));
  const chart = `<div class="card"><h2>Динамика<span class="right">${per.bucket === 'day' ? 'по дням' : per.bucket === 'week' ? 'по неделям' : 'по месяцам'}</span></h2>
    ${legend([{ color: 'var(--income)', label: 'Заработок' }, { color: 'var(--expense)', label: 'Расходы' }])}
    ${barChart({ data: data.map((b) => ({ label: labelFor(b), values: [b.income, b.expense] })), colors: ['var(--income)', 'var(--expense)'], labelEvery: every, ariaLabel: 'Заработок и расходы за период' })}</div>`;

  const hl = `<div class="card"><h2>Главное за период</h2><div class="list">
    <div class="item"><span class="grow">Самый доходный день</span><span class="bold">${earnedDay ? `${formatShort(earnedDay.date)} · <span class="income">${formatMoney(earnedDay.amount)}</span>` : '<span class="muted">нет данных</span>'}</span></div>
    <div class="item"><span class="grow">Самый затратный день</span><span class="bold">${spentDay ? `${formatShort(spentDay.date)} · <span class="expense">${formatMoney(spentDay.amount)}</span>` : '<span class="muted">нет данных</span>'}</span></div>
    <div class="item"><span class="grow">Средний расход в день</span><span class="bold">${formatMoney(avg)}</span></div>
  </div></div>`;

  const kind = p.catKind;
  const cats = byCategory(txs, kind === 'income' ? 'income' : 'expense', per.from, per.to);
  const catTotal = sum(cats.map((c) => c.amount));
  const catCard = `<div class="card"><h2>По категориям</h2>
    <div class="seg" style="margin-bottom:12px"><button class="${kind === 'expense' ? 'active' : ''}" data-action="cat-kind" data-kind="expense">Расходы</button><button class="${kind === 'income' ? 'active' : ''}" data-action="cat-kind" data-kind="income">Доходы</button></div>
    ${cats.length ? categoryBars(cats.map((c) => ({ name: categoryName(c.categoryId), amount: c.amount })), catTotal, kind === 'income' ? 'var(--income)' : 'var(--expense)') : '<p class="muted small" style="margin:0">Нет записей этого типа</p>'}</div>`;

  const filtered = inPeriod.filter((t) => (p.filter === 'all' ? true : t.type === p.filter)).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  const shown = filtered.slice(0, p.limit);
  const groups = [];
  for (const t of shown) {
    const last = groups[groups.length - 1];
    if (last && last.date === t.date) last.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }
  const ops = `<div class="seg"><button class="${p.filter === 'all' ? 'active' : ''}" data-action="fin-filter" data-f="all">Все</button><button class="${p.filter === 'income' ? 'active' : ''}" data-action="fin-filter" data-f="income">Доходы</button><button class="${p.filter === 'expense' ? 'active' : ''}" data-action="fin-filter" data-f="expense">Расходы</button></div>
    ${groups
      .map((g) => {
        const dayExp = sum(g.items.filter((t) => t.type === 'expense').map((t) => t.amount));
        return `<div class="group-title row between"><span>${formatLong(g.date)}</span><span>${dayExp ? '−' + formatAmount(dayExp) + ' ₽' : ''}</span></div><div class="card list" style="padding-top:4px;padding-bottom:4px">${g.items.map((t) => txRow(t)).join('')}</div>`;
      })
      .join('')}
    ${filtered.length > shown.length ? `<button class="btn secondary block" data-action="fin-more">Показать ещё (${filtered.length - shown.length})</button>` : ''}
    ${!filtered.length ? '<div class="card"><p class="muted" style="margin:0;text-align:center">Нет записей этого типа</p></div>' : ''}`;

  return top + chart + hl + catCard + `<div>${ops}</div></div>`;
}

registerActions({
  'add-income': () => openIncomeForm(),
  'add-expense': () => openExpenseForm(),
  'add-weekly': () => openWeeklyForm(),
  'tx-open': (el) => {
    const tx = state.transactions.find((t) => t.id === el.dataset.id);
    if (!tx) return;
    if (tx.type === 'income') openIncomeForm(tx);
    else openExpenseForm(tx);
  },
  'cat-kind': (el) => {
    view.finance.catKind = el.dataset.kind;
    rerender();
  },
  'fin-filter': (el) => {
    view.finance.filter = el.dataset.f;
    view.finance.limit = 40;
    rerender();
  },
  'fin-more': () => {
    view.finance.limit += 40;
    rerender();
  },
});
