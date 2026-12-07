import { Capacitor } from '@capacitor/core';
import { state, save, remove, setSetting, replaceAll, wipeAll, onChange, isPersistent } from '../store.js';
import { registerActions } from '../view.js';
import { esc, icon, openSheet, openForm, confirmDialog, toast, closeAllSheets } from '../ui.js';
import { ACHIEVEMENTS, levelInfo, makeBackup, parseBackup, uid } from '../logic.js';
import { formatShort, today } from '../dates.js';
import { progressBar } from '../ui.js';
import { applyTheme } from '../theme.js';
import { goalCard, challengeCard } from './goals.js';

const VERSION = '1.0.0';

/* ------------------------------------------------------------------ */
/* Главное меню                                                         */
/* ------------------------------------------------------------------ */

export function openMenu() {
  const s = openSheet({
    title: 'Меню',
    html: `<div style="border-radius:16px;overflow:hidden;box-shadow:var(--shadow)">
      <button class="menu-item" data-m="achievements">${icon('trophy')}Достижения и уровень</button>
      <button class="menu-item" data-m="categories">${icon('tag')}Категории</button>
      <button class="menu-item" data-m="archive">${icon('archive')}Архив</button>
      <button class="menu-item" data-m="theme">${icon('theme')}Оформление</button>
      <button class="menu-item" data-m="backup">${icon('backup')}Резервная копия</button>
      <button class="menu-item" data-m="about">${icon('info')}О приложении</button>
    </div>`,
  });
  s.body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    ({ achievements: openAchievements, categories: openCategories, archive: openArchive, theme: openTheme, backup: openBackup, about: openAbout })[b.dataset.m]();
  });
}

/* ------------------------------------------------------------------ */
/* Достижения                                                           */
/* ------------------------------------------------------------------ */

export function openAchievements() {
  const unlocked = state.meta.achievements;
  const lvl = levelInfo(state, Object.keys(unlocked));
  openSheet({
    title: 'Достижения',
    html: `<div class="card" style="margin-bottom:12px"><div class="row between"><span class="bold">${icon('star', 18)} Уровень ${lvl.level}</span><span class="muted small">${lvl.xp} из ${lvl.next} XP</span></div>
      <div style="margin-top:8px">${progressBar(lvl.pct)}</div>
      <p class="tiny muted" style="margin:8px 0 0">Очки опыта: задача — 10, цель — 50, челлендж — 100, плюс награды за достижения. Это необязательная игровая часть.</p></div>
      <div class="card">${ACHIEVEMENTS.map((a) => {
        const at = unlocked[a.id];
        return `<div class="ach ${at ? '' : 'locked'}"><span class="medal">${icon(at ? 'trophy' : 'flag', 20)}</span><span class="grow"><span class="bold" style="display:block">${esc(a.title)}</span><span class="small muted">${esc(a.desc)}${at ? ' · ' + formatShort(at.slice(0, 10), true) : ''}</span></span><span class="chip ${at ? 'good' : ''}">+${a.xp}</span></div>`;
      }).join('')}</div>`,
  });
}

registerActions({ 'open-achievements': () => openAchievements(), 'open-menu': () => openMenu() });

/* ------------------------------------------------------------------ */
/* Категории                                                            */
/* ------------------------------------------------------------------ */

export function openCategories() {
  let kind = 'expense';
  const sheet = openSheet({ title: 'Категории', html: '', onClose: () => off() });
  const draw = () => {
    const list = state.categories.filter((c) => c.type === kind);
    sheet.setBody(`<div class="seg" style="margin-bottom:12px"><button class="${kind === 'expense' ? 'active' : ''}" data-k="expense">Расходы</button><button class="${kind === 'income' ? 'active' : ''}" data-k="income">Доходы</button></div>
      <div class="card list">${
        list.length
          ? list
              .map((c) => {
                const used = state.transactions.filter((t) => t.categoryId === c.id).length;
                return `<div class="item"><span class="grow"><span class="title">${esc(c.name)}</span><span class="meta">${used ? `записей: ${used}` : 'не используется'}</span></span>
                <button class="icon-btn" data-edit="${c.id}" aria-label="Переименовать">${icon('edit')}</button><button class="icon-btn" data-del="${c.id}" aria-label="Удалить">${icon('trash')}</button></div>`;
              })
              .join('')
          : '<p class="muted" style="margin:6px 0">Категорий нет</p>'
      }</div>
      <button class="btn block" data-new style="margin-top:12px">${icon('plus', 18)} Добавить категорию</button>`);
  };
  const off = onChange(draw);
  draw();

  const form = (cat) =>
    openForm({
      title: cat ? 'Переименовать категорию' : 'Новая категория',
      fields: [{ name: 'name', type: 'text', label: 'Название', required: true, value: cat?.name || '' }],
      validate: (v) => (state.categories.some((c) => c.type === (cat?.type || kind) && c.id !== cat?.id && c.name.toLowerCase() === v.name.toLowerCase()) ? 'Такая категория уже есть' : ''),
      onSubmit: async (v) => save('categories', cat ? { ...cat, name: v.name } : { id: uid(), type: kind, name: v.name }),
    });

  sheet.body.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-k]');
    if (k) {
      kind = k.dataset.k;
      return draw();
    }
    if (e.target.closest('[data-new]')) return form(null);
    const ed = e.target.closest('[data-edit]');
    if (ed) return form(state.categories.find((c) => c.id === ed.dataset.edit));
    const del = e.target.closest('[data-del]');
    if (del) {
      const cat = state.categories.find((c) => c.id === del.dataset.del);
      const used = state.transactions.filter((t) => t.categoryId === cat.id).length;
      if (used) return toast(`Категория используется в записях (${used}). Сначала измените или удалите их.`, 'error');
      const ok = await confirmDialog({ title: 'Удалить категорию?', text: `«${cat.name}» будет удалена.` });
      if (ok) await remove('categories', cat.id);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Архив                                                                */
/* ------------------------------------------------------------------ */

export function openArchive() {
  const sheet = openSheet({ title: 'Архив', html: '', onClose: () => off() });
  const draw = () => {
    const goals = state.goals.filter((g) => g.status === 'archived');
    const chals = state.challenges.filter((c) => c.status === 'archived');
    sheet.setBody(
      !goals.length && !chals.length
        ? '<div class="empty"><p>В архиве пусто. Сюда можно отправить цели и челленджи, которые больше не нужны, но которые жалко удалять.</p></div>'
        : `<div class="stack">${goals.length ? `<div class="group-title" style="margin:0 4px">Цели</div>${goals.map(goalCard).join('')}` : ''}${chals.length ? `<div class="group-title" style="margin:8px 4px 0">Челленджи</div>${chals.map(challengeCard).join('')}` : ''}</div>`,
    );
  };
  const off = onChange(draw);
  draw();
}

/* ------------------------------------------------------------------ */
/* Оформление                                                           */
/* ------------------------------------------------------------------ */

export function openTheme() {
  const cur = state.meta.settings.theme || 'auto';
  const s = openSheet({
    title: 'Оформление',
    html: `<div class="seg">${[['auto', 'Как в Android'], ['light', 'Светлая'], ['dark', 'Тёмная']].map(([v, l]) => `<button class="${cur === v ? 'active' : ''}" data-t="${v}">${l}</button>`).join('')}</div>
    <p class="small muted" style="margin:12px 2px 0">«Как в Android» переключает тему вслед за системными настройками телефона.</p>`,
  });
  s.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    s.body.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('active', x === b));
    await setSetting('theme', b.dataset.t);
    applyTheme(b.dataset.t);
  });
}

/* ------------------------------------------------------------------ */
/* Резервная копия                                                      */
/* ------------------------------------------------------------------ */

async function exportBackup() {
  const json = JSON.stringify(makeBackup(state), null, 2);
  const name = `lifequest-backup-${today()}.json`;
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const written = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: 'Резервная копия LifeQuest', dialogTitle: 'Сохранить резервную копию', url: written.uri });
  } else {
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  }
}

async function importBackupFile(file) {
  const text = await file.text();
  const data = parseBackup(text);
  const counts = `целей: ${data.goals.length}, задач: ${data.tasks.length}, записей о деньгах: ${data.transactions.length}`;
  const ok = await confirmDialog({
    title: 'Восстановить из копии?',
    text: `В копии: ${counts}. Все текущие данные на этом устройстве будут заменены. Если сомневаетесь, сначала сохраните копию текущих данных.`,
    confirmText: 'Заменить данные',
  });
  if (!ok) return false;
  await replaceAll(data);
  applyTheme(state.meta.settings.theme);
  return true;
}

export function openBackup() {
  const s = openSheet({
    title: 'Резервная копия',
    html: `<div class="stack">
      <div class="card"><h2>Сохранить копию</h2><p class="small muted" style="margin:0 0 12px">Файл со всеми целями, задачами и финансами. Сохраните его в облако или отправьте себе в мессенджер.</p>
        <button class="btn block" data-b="export">${icon('up', 18)} Сохранить копию</button></div>
      <div class="card"><h2>Восстановить из копии</h2><p class="small muted" style="margin:0 0 12px">Текущие данные будут заменены данными из файла.</p>
        <button class="btn secondary block" data-b="import">${icon('down', 18)} Выбрать файл</button>
        <input type="file" id="bkFile" accept=".json,application/json" hidden></div>
      <div class="card"><h2>Стереть все данные</h2><p class="small muted" style="margin:0 0 12px">Удалит цели, задачи, финансы и достижения на этом устройстве.</p>
        <button class="btn danger block" data-b="wipe">${icon('trash', 18)} Стереть всё</button></div>
      ${isPersistent() ? '' : '<p class="tiny muted">Совет: делайте копию перед удалением приложения. Данные хранятся только на этом телефоне.</p>'}
    </div>`,
  });
  const file = s.body.querySelector('#bkFile');
  s.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-b]');
    if (!b) return;
    try {
      if (b.dataset.b === 'export') {
        await exportBackup();
        toast('Копия подготовлена');
      } else if (b.dataset.b === 'import') file.click();
      else if (b.dataset.b === 'wipe') {
        const ok = await confirmDialog({ title: 'Стереть все данные?', text: 'Это действие нельзя отменить. Рекомендуем сначала сохранить резервную копию.', confirmText: 'Продолжить' });
        if (!ok) return;
        const ok2 = await confirmDialog({ title: 'Точно стереть?', text: 'Все цели, задачи и финансы будут удалены безвозвратно.', confirmText: 'Стереть всё' });
        if (!ok2) return;
        await wipeAll();
        closeAllSheets();
        toast('Данные удалены');
      }
    } catch (err) {
      if (err && /cancel/i.test(String(err.message))) return; // пользователь закрыл окно «Поделиться»
      toast(err.message || 'Не удалось выполнить действие', 'error');
    }
  });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try {
      if (await importBackupFile(f)) {
        closeAllSheets();
        toast('Данные восстановлены');
      }
    } catch (err) {
      toast(err.message || 'Не удалось прочитать файл', 'error');
    }
  });
}

/* ------------------------------------------------------------------ */

export function openAbout() {
  openSheet({
    title: 'О приложении',
    html: `<div class="card"><div class="bold" style="font-size:18px">LifeQuest</div><div class="muted small">Версия ${VERSION}</div>
      <p style="margin:12px 0 0">Личное приложение для целей, задач, финансов и челленджей. Работает без интернета и без регистрации. Все данные хранятся только на этом устройстве, поэтому не забывайте делать резервные копии.</p></div>`,
  });
}
