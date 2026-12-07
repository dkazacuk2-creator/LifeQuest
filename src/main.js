import './style.css';
import { initStore, state, onChange, onError } from './store.js';
import { view, setRenderer, actions, onChangeAction, registerActions } from './view.js';
import { applyTheme, watchSystemTheme } from './theme.js';
import { icon, toast } from './ui.js';
import { renderHome } from './screens/home.js';
import { renderFinance } from './screens/finance.js';
import { renderGoals } from './screens/goals.js';
import { renderTasks } from './screens/tasks.js';
import { renderAnalytics } from './screens/analytics.js';
import './screens/menu.js';

const TABS = [
  { id: 'home', label: 'Главная', icon: 'home', title: 'LifeQuest', render: renderHome },
  { id: 'finance', label: 'Финансы', icon: 'wallet', title: 'Финансы', render: renderFinance },
  { id: 'goals', label: 'Цели', icon: 'target', title: 'Цели', render: renderGoals },
  { id: 'tasks', label: 'Задачи', icon: 'tasks', title: 'Задачи', render: renderTasks },
  { id: 'analytics', label: 'Аналитика', icon: 'chart', title: 'Аналитика', render: renderAnalytics },
];

const app = document.getElementById('app');
let lastTab = null;

function render() {
  const tab = TABS.find((t) => t.id === view.tab) || TABS[0];
  const prevMain = app.querySelector('main');
  const scroll = prevMain && lastTab === tab.id ? prevMain.scrollTop : 0;

  let content;
  try {
    content = tab.render();
  } catch (e) {
    console.error(e);
    content = `<div class="card"><p class="expense">Не удалось отобразить экран: ${String(e.message)}</p></div>`;
  }

  app.innerHTML = `
    <header class="topbar"><h1>${tab.title}</h1>
      <button class="icon-btn" data-action="open-menu" aria-label="Меню">${icon('more')}</button></header>
    <main>${content}</main>
    <nav class="tabs" aria-label="Основная навигация">${TABS.map(
      (t) => `<button class="${t.id === tab.id ? 'active' : ''}" data-action="nav" data-tab="${t.id}" aria-label="${t.label}">${icon(t.icon)}<span>${t.label}</span></button>`,
    ).join('')}</nav>`;

  const main = app.querySelector('main');
  main.scrollTop = scroll;
  lastTab = tab.id;
}

let scheduled = false;
function scheduleRender() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    render();
  });
}

registerActions({
  nav: (el) => {
    view.tab = el.dataset.tab;
    scheduleRender();
  },
});

setRenderer(scheduleRender);

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el, e);
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-action-change]');
  if (el) onChangeAction(el);
});

// Если приложение открыто после полуночи, пересчитываем «сегодня»
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') scheduleRender();
});

onError((e) => toast(e.message || 'Ошибка сохранения', 'error'));
onChange(scheduleRender);

(async function boot() {
  await initStore();
  await applyTheme(state.meta.settings.theme);
  watchSystemTheme(() => state.meta.settings.theme);
  render();
})();
