// Локальное хранилище на IndexedDB. Все данные лежат на устройстве, интернет не нужен.
// Состояние держится в памяти (state) для мгновенного отображения, а каждое изменение
// сразу записывается в базу. Если запись не удалась, пользователь увидит сообщение об ошибке.

import { COLLECTIONS, defaultCategories, earnedAchievementIds, nowTs } from './logic.js';

const DB_NAME = 'lifequest';
const DB_VERSION = 1;

export const state = {
  categories: [],
  transactions: [],
  goals: [],
  challenges: [],
  tasks: [],
  meta: { settings: { theme: 'auto' }, achievements: {}, seeded: false },
};

let db = null;
let persistent = false;
const listeners = new Set();
let errorHandler = () => {};

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function onError(fn) {
  errorHandler = fn;
}
function notify() {
  listeners.forEach((fn) => fn());
}

export const isPersistent = () => persistent;

/* ---------- IndexedDB ---------- */

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB недоступна'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      // Миграции только добавляют. Существующие данные никогда не удаляются.
      for (const c of COLLECTIONS) if (!d.objectStoreNames.contains(c)) d.createObjectStore(c, { keyPath: 'id' });
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('База данных занята другой вкладкой'));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Транзакция отменена'));
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(fn) {
  if (!db) return; // режим без сохранения (только в памяти)
  try {
    await fn(db);
  } catch (e) {
    console.error(e);
    errorHandler(e);
  }
}

/* ---------- загрузка ---------- */

export async function initStore() {
  try {
    db = await openDb();
    for (const c of COLLECTIONS) {
      const tx = db.transaction(c, 'readonly');
      state[c] = await reqPromise(tx.objectStore(c).getAll());
    }
    const metaRec = await reqPromise(db.transaction('meta', 'readonly').objectStore('meta').get('meta'));
    if (metaRec) state.meta = normalizeMeta(metaRec.value);
  } catch (e) {
    console.error(e);
    db = null;
    errorHandler(new Error('Не удалось открыть хранилище. Данные не будут сохраняться.'));
  }

  if (!state.meta.seeded && state.categories.length === 0) {
    state.categories = defaultCategories();
    state.meta.seeded = true;
    await run(async (d) => {
      const tx = d.transaction(['categories', 'meta'], 'readwrite');
      state.categories.forEach((c) => tx.objectStore('categories').put(c));
      tx.objectStore('meta').put({ key: 'meta', value: state.meta });
      await txDone(tx);
    });
  }

  try {
    if (navigator.storage && navigator.storage.persist) persistent = await navigator.storage.persist();
  } catch {
    /* не критично */
  }
  checkAchievements(false);
}

function normalizeMeta(m) {
  const meta = m && typeof m === 'object' ? m : {};
  return {
    seeded: !!meta.seeded,
    settings: { theme: 'auto', ...(meta.settings || {}) },
    achievements: meta.achievements || {},
  };
}

/* ---------- изменения ---------- */

function upsertLocal(coll, obj) {
  const i = state[coll].findIndex((x) => x.id === obj.id);
  if (i >= 0) state[coll][i] = obj;
  else state[coll].push(obj);
}

export async function save(coll, obj) {
  upsertLocal(coll, obj);
  notify();
  await run(async (d) => {
    const tx = d.transaction(coll, 'readwrite');
    tx.objectStore(coll).put(obj);
    await txDone(tx);
  });
}

export async function saveMany(coll, objs) {
  objs.forEach((o) => upsertLocal(coll, o));
  notify();
  await run(async (d) => {
    const tx = d.transaction(coll, 'readwrite');
    objs.forEach((o) => tx.objectStore(coll).put(o));
    await txDone(tx);
  });
}

export async function remove(coll, id) {
  state[coll] = state[coll].filter((x) => x.id !== id);
  notify();
  await run(async (d) => {
    const tx = d.transaction(coll, 'readwrite');
    tx.objectStore(coll).delete(id);
    await txDone(tx);
  });
}

export async function removeMany(coll, ids) {
  const set = new Set(ids);
  state[coll] = state[coll].filter((x) => !set.has(x.id));
  notify();
  await run(async (d) => {
    const tx = d.transaction(coll, 'readwrite');
    ids.forEach((id) => tx.objectStore(coll).delete(id));
    await txDone(tx);
  });
}

async function writeMeta() {
  await run(async (d) => {
    const tx = d.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ key: 'meta', value: state.meta });
    await txDone(tx);
  });
}

export async function setSetting(key, value) {
  state.meta.settings[key] = value;
  notify();
  await writeMeta();
}

/** Открывает новые достижения. Возвращает список только что полученных id. */
export function checkAchievements(announce = true) {
  const ids = earnedAchievementIds(state);
  const fresh = ids.filter((id) => !state.meta.achievements[id]);
  if (fresh.length) {
    fresh.forEach((id) => (state.meta.achievements[id] = nowTs()));
    writeMeta();
  }
  return announce ? fresh : [];
}

/** Полная замена данных (восстановление из резервной копии) одной транзакцией. */
export async function replaceAll(data) {
  const snapshot = JSON.stringify(state);
  try {
    for (const c of COLLECTIONS) state[c] = data[c];
    state.meta = normalizeMeta({ ...data.meta, seeded: true });
    if (db) {
      const tx = db.transaction([...COLLECTIONS, 'meta'], 'readwrite');
      for (const c of COLLECTIONS) {
        tx.objectStore(c).clear();
        data[c].forEach((o) => tx.objectStore(c).put(o));
      }
      tx.objectStore('meta').put({ key: 'meta', value: state.meta });
      await txDone(tx);
    }
    notify();
  } catch (e) {
    Object.assign(state, JSON.parse(snapshot)); // откат в памяти; транзакция в базе уже отменена
    notify();
    throw e;
  }
}

/** Удаляет все данные (для кнопки «Стереть всё»). Категории по умолчанию создаются заново. */
export async function wipeAll() {
  await replaceAll({
    categories: defaultCategories(),
    transactions: [],
    goals: [],
    challenges: [],
    tasks: [],
    meta: { settings: state.meta.settings, achievements: {}, seeded: true },
  });
}
