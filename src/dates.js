// Даты хранятся как строки ISO "YYYY-MM-DD" в локальной временной зоне.
// Это исключает сдвиги из-за UTC и переходов на летнее время.

const pad = (n) => String(n).padStart(2, '0');

export function toISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0); // полдень — защита от DST
}

export function today() {
  return toISO(new Date());
}

export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function addMonths(iso, n) {
  const d = parseISO(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
}

export function daysBetween(a, b) {
  return Math.round((parseISO(b) - parseISO(a)) / 86400000);
}

/** Все даты от from до to включительно. */
export function eachDay(from, to) {
  const out = [];
  if (from > to) return out;
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Понедельник недели, в которую попадает дата. */
export function startOfWeek(iso) {
  const d = parseISO(iso);
  const wd = (d.getDay() + 6) % 7; // 0 = понедельник
  return addDays(iso, -wd);
}

export function endOfWeek(iso) {
  return addDays(startOfWeek(iso), 6);
}

export function startOfMonth(iso) {
  return iso.slice(0, 8) + '01';
}

export function endOfMonth(iso) {
  const d = parseISO(iso);
  return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
}

/** 0 = понедельник … 6 = воскресенье */
export function weekdayIndex(iso) {
  return (parseISO(iso).getDay() + 6) % 7;
}

const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const WEEKDAYS_FULL = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

/** «7 декабря» */
export function formatDay(iso) {
  const d = parseISO(iso);
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
}

/** «7 дек 2026», год показывается, если он не текущий */
export function formatShort(iso, withYear = false) {
  const d = parseISO(iso);
  const base = `${d.getDate()} ${MONTHS_GEN[d.getMonth()].slice(0, 3)}`;
  return withYear || d.getFullYear() !== new Date().getFullYear() ? `${base} ${d.getFullYear()}` : base;
}

/** «понедельник, 7 декабря» */
export function formatLong(iso) {
  return `${WEEKDAYS_FULL[weekdayIndex(iso)]}, ${formatDay(iso)}`;
}

export function monthTitle(iso) {
  const d = parseISO(iso);
  return `${MONTHS_NOM[d.getMonth()]} ${d.getFullYear()}`;
}

/** Склонение: plural(5, 'день', 'дня', 'дней') */
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

/** «осталось 5 дней» / «просрочено на 2 дня» / «сегодня» */
export function remainingText(endISO, now = today()) {
  if (!endISO) return 'без срока';
  const n = daysBetween(now, endISO);
  if (n === 0) return 'заканчивается сегодня';
  if (n > 0) return `осталось ${n} ${plural(n, 'день', 'дня', 'дней')}`;
  const k = -n;
  return `просрочено на ${k} ${plural(k, 'день', 'дня', 'дней')}`;
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 5) return 'Доброй ночи';
  if (h < 12) return 'Доброе утро';
  if (h < 18) return 'Добрый день';
  return 'Добрый вечер';
}
