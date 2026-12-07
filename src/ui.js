// Общие элементы интерфейса: значки, уведомления, нижние листы, диалоги подтверждения и конструктор форм.

import { parseMoney } from './money.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------- Значки ---------- */

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2"/><circle cx="16.5" cy="14" r="1.2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8.5 12.3 2.4 2.4 4.6-4.9"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  more: '<circle cx="12" cy="5.5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="18.5" r="1.4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  repeat: '<path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 14v4M8 21h8M9.5 18h5"/>',
  down: '<path d="M12 3v14m0 0-5-5m5 5 5-5M5 21h14"/>',
  up: '<path d="M12 17V3m0 0L7 8m5-5 5 5M5 21h14"/>',
  left: '<path d="m14.5 5-7 7 7 7"/>',
  right: '<path d="m9.5 5 7 7-7 7"/>',
  income: '<path d="M12 19V5m0 0-6 6m6-6 6 6"/>',
  expense: '<path d="M12 5v14m0 0-6-6m6 6 6-6"/>',
  week: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 13.5h2M14 13.5h2M8 16.8h2"/>',
  tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.3"/>',
  theme: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>',
  backup: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.1"/>',
  flame: '<path d="M12 21c4 0 7-2.7 7-6.5 0-3-2-5-3.5-6.5-.3 1.5-1 2.6-2 3 .3-3-1-6-4-8 0 4-4.5 6-4.5 11C5 18.3 8 21 12 21z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
};

export function icon(name, size) {
  const s = size ? ` style="width:${size}px;height:${size}px"` : '';
  return `<svg class="ic" viewBox="0 0 24 24"${s} aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

/* ---------- Уведомления ---------- */

export function toast(msg, kind = '') {
  let root = document.querySelector('.toasts');
  if (!root) {
    root = document.createElement('div');
    root.className = 'toasts';
    document.body.appendChild(root);
  }
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), kind === 'error' ? 4500 : 2400);
}

/* ---------- Нижние листы ---------- */

const stack = [];

// В истории браузера для всех открытых листов хранится ровно одна запись.
// Так кнопка «Назад» на Android закрывает верхний лист, а не приложение,
// а программное закрытие не зависит от порядка асинхронных переходов.
let hasEntry = false;
let ignorePops = 0;
let pendingPush = false;
let cleanupTimer = null;

function pushEntry() {
  history.pushState({ lqSheet: true }, '');
  hasEntry = true;
}

function ensureEntry() {
  if (cleanupTimer) {
    clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }
  if (hasEntry) return;
  if (ignorePops > 0) pendingPush = true; // наш же history.back() ещё не завершился
  else pushEntry();
}

function releaseEntry() {
  if (stack.length || cleanupTimer) return;
  // Откладываем: следом может сразу открыться другой лист (например, второе подтверждение)
  cleanupTimer = setTimeout(() => {
    cleanupTimer = null;
    pendingPush = false;
    if (!stack.length && hasEntry) {
      hasEntry = false;
      ignorePops++;
      history.back();
    }
  }, 0);
}

window.addEventListener('popstate', () => {
  if (ignorePops > 0) {
    ignorePops--;
    if (ignorePops === 0 && pendingPush && stack.length) {
      pendingPush = false;
      pushEntry();
    }
    return;
  }
  // Пользователь нажал «Назад»: запись истории уже израсходована
  hasEntry = false;
  const top = stack[stack.length - 1];
  if (top) top.close(true);
  if (stack.length) ensureEntry();
});

/**
 * Открывает нижний лист. Возвращает { el, body, close, setBody }.
 * Кнопка «Назад» на Android закрывает верхний лист.
 */
export function openSheet({ title = '', html = '', onClose, center = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap' + (center ? ' center' : '');
  wrap.innerHTML = `<div class="backdrop"></div>
    <div class="${center ? 'dialog' : 'sheet'}" role="dialog" aria-modal="true">
      ${
        center
          ? ''
          : `<div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-sheet-close aria-label="Закрыть">${icon('close')}</button></div>`
      }
      <div class="${center ? '' : 'sheet-body'}">${html}</div>
    </div>`;
  document.body.appendChild(wrap);

  const handle = {
    el: wrap,
    body: wrap.querySelector(center ? '.dialog' : '.sheet-body'),
    closed: false,
    setBody(h) {
      handle.body.innerHTML = h;
    },
    close() {
      if (handle.closed) return;
      handle.closed = true;
      const i = stack.indexOf(handle);
      if (i >= 0) stack.splice(i, 1);
      wrap.remove();
      releaseEntry();
      if (onClose) onClose();
    },
  };
  stack.push(handle);
  ensureEntry();
  wrap.querySelector('.backdrop').addEventListener('click', () => handle.close());
  wrap.querySelectorAll('[data-sheet-close]').forEach((b) => b.addEventListener('click', () => handle.close()));
  return handle;
}

export function closeAllSheets() {
  [...stack].reverse().forEach((s) => s.close());
}

/** Окно подтверждения. Возвращает Promise<boolean>. */
export function confirmDialog({ title, text = '', confirmText = 'Удалить', danger = true }) {
  return new Promise((resolve) => {
    let result = false;
    const s = openSheet({
      center: true,
      html: `<h3>${esc(title)}</h3><p>${esc(text)}</p>
        <div class="actions">
          <button class="btn secondary" data-no>Отмена</button>
          <button class="btn ${danger ? 'danger' : ''}" data-yes>${esc(confirmText)}</button>
        </div>`,
      onClose: () => resolve(result),
    });
    s.el.querySelector('[data-no]').onclick = () => s.close();
    s.el.querySelector('[data-yes]').onclick = () => {
      result = true;
      s.close();
    };
  });
}

/* ---------- Конструктор форм ---------- */

function fieldHtml(f) {
  const id = 'f_' + f.name;
  const v = f.value ?? '';
  const hint = f.hint ? `<div class="hint">${esc(f.hint)}</div>` : '';
  const wrapStart = `<div class="field" data-field="${esc(f.name)}"${f.hidden ? ' hidden' : ''}>`;
  const label = f.label ? `<label for="${id}">${esc(f.label)}</label>` : '';
  switch (f.type) {
    case 'money':
      return `${wrapStart}${label}<div class="money-wrap"><input id="${id}" name="${f.name}" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(v)}"></div>${hint}</div>`;
    case 'textarea':
      return `${wrapStart}${label}<textarea id="${id}" name="${f.name}" rows="3" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>${hint}</div>`;
    case 'date':
      return `${wrapStart}${label}<input id="${id}" name="${f.name}" type="date" value="${esc(v)}">${hint}</div>`;
    case 'number':
      return `${wrapStart}${label}<input id="${id}" name="${f.name}" type="text" inputmode="numeric" autocomplete="off" placeholder="${esc(f.placeholder || '')}" value="${esc(v)}">${hint}</div>`;
    case 'select':
      return `${wrapStart}${label}<select id="${id}" name="${f.name}">${f.options
        .map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(v) ? ' selected' : ''}>${esc(o.label)}</option>`)
        .join('')}</select>${hint}</div>`;
    case 'chips':
      return `${wrapStart}<div class="lab">${esc(f.label || '')}</div><div class="chips">${f.options
        .map(
          (o) =>
            `<label><input type="radio" name="${f.name}" value="${esc(o.value)}"${String(o.value) === String(v) ? ' checked' : ''}><span>${esc(o.label)}</span></label>`,
        )
        .join('')}</div>${hint}</div>`;
    case 'check':
      return `${wrapStart}<label class="checkline"><input type="checkbox" name="${f.name}"${v ? ' checked' : ''}><span>${esc(f.label)}</span></label>${hint}</div>`;
    case 'html':
      return `${wrapStart}${f.html}</div>`;
    default:
      return `${wrapStart}${label}<input id="${id}" name="${f.name}" type="text" autocomplete="off" placeholder="${esc(f.placeholder || '')}" value="${esc(v)}">${hint}</div>`;
  }
}

/**
 * Открывает форму в нижнем листе.
 *  fields   — описание полей ({ name, type, label, value, options, required, ... })
 *  validate — (values) => строка с ошибкой или ''
 *  onSubmit — (values) => Promise|void; форма закрывается после успеха
 *  onDelete — если задан, показывается кнопка «Удалить»
 *  onMount  — (formEl, sheet) для специальной логики
 * Поле money возвращает копейки (null, если пусто), число — целое или null.
 */
export function openForm({ title, fields, submitText = 'Сохранить', validate, onSubmit, onDelete, deleteText = 'Удалить', onMount, footerHtml = '' }) {
  const sheet = openSheet({
    title,
    html: `<form novalidate autocomplete="off"><div class="form-error" hidden></div>${fields.map(fieldHtml).join('')}${footerHtml}
      <div class="actions">${onDelete ? `<button type="button" class="btn danger" data-delete>${esc(deleteText)}</button>` : ''}<button type="submit" class="btn">${esc(submitText)}</button></div></form>`,
  });
  const form = sheet.body.querySelector('form');
  const errBox = form.querySelector('.form-error');

  const showError = (msg, name) => {
    errBox.textContent = msg;
    errBox.hidden = !msg;
    form.querySelectorAll('.field.error').forEach((e) => e.classList.remove('error'));
    if (name) form.querySelector(`[data-field="${name}"]`)?.classList.add('error');
    if (msg) errBox.scrollIntoView({ block: 'nearest' });
  };

  const collect = () => {
    const values = {};
    for (const f of fields) {
      if (f.type === 'html') continue;
      if (f.type === 'check') {
        values[f.name] = form.elements[f.name].checked;
        continue;
      }
      if (f.type === 'chips') {
        values[f.name] = form.querySelector(`input[name="${f.name}"]:checked`)?.value ?? '';
        continue;
      }
      const raw = (form.elements[f.name]?.value ?? '').trim();
      if (f.type === 'money') {
        values[f.name] = raw === '' ? null : parseMoney(raw);
        values[f.name + 'Raw'] = raw;
      } else if (f.type === 'number') {
        values[f.name] = raw === '' ? null : /^\d+$/.test(raw) ? Number(raw) : NaN;
      } else if (f.type === 'date') {
        values[f.name] = raw || null;
      } else {
        values[f.name] = raw;
      }
    }
    return values;
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const values = collect();
    for (const f of fields) {
      if (f.type === 'html' || f.hidden) continue;
      const hiddenNow = form.querySelector(`[data-field="${f.name}"]`)?.hidden;
      if (hiddenNow) continue;
      const val = values[f.name];
      if (f.type === 'money') {
        if (values[f.name + 'Raw'] !== '' && val === null) return showError('Введите сумму, например 1500 или 1500,50', f.name);
        if (f.required && (val === null || val <= 0)) return showError('Введите сумму больше нуля', f.name);
      } else if (f.type === 'number') {
        if (Number.isNaN(val)) return showError(`«${f.label}»: введите целое число`, f.name);
        if (f.required && val === null) return showError(`Заполните поле «${f.label}»`, f.name);
      } else if (f.required && (val === '' || val === null)) {
        return showError(`Заполните поле «${f.label}»`, f.name);
      }
    }
    const err = validate ? validate(values) : '';
    if (err) return showError(typeof err === 'string' ? err : err.message, typeof err === 'object' ? err.field : null);
    showError('');
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      await onSubmit(values);
      sheet.close();
    } catch (ex) {
      btn.disabled = false;
      showError(ex.message || 'Не удалось сохранить');
    }
  });

  if (onDelete) form.querySelector('[data-delete]').onclick = () => onDelete(sheet);
  if (onMount) onMount(form, sheet);
  const first = form.querySelector('input[type=text],textarea');
  if (first && !first.value) setTimeout(() => first.focus({ preventScroll: true }), 250);
  return sheet;
}

/* ---------- Мелочи ---------- */

export function progressBar(pct, cls = '') {
  return `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;
}

export function emptyState({ iconName = 'list', text, buttonText, action, attrs = '' }) {
  return `<div class="empty">${icon(iconName)}<p>${esc(text)}</p>${
    buttonText ? `<button class="btn" data-action="${action}" ${attrs}>${esc(buttonText)}</button>` : ''
  }</div>`;
}
