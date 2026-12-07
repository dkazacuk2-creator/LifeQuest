// Деньги хранятся целым числом копеек. Дробные числа (float) не используются.

const NBSP = ' ';

/**
 * Разбирает ввод пользователя в копейки.
 * Понимает "7000", "7 000", "7000,5", "7000.50", "1 234,05 ₽".
 * Возвращает null, если строка не является корректной суммой.
 */
export function parseMoney(input) {
  if (input == null) return null;
  const s = String(input)
    .toLowerCase()
    .replace(/₽|руб\.?|р\.?/g, '')
    .replace(/[\s  ]/g, '')
    .replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [rub, kop = ''] = s.split('.');
  const value = Number(rub) * 100 + Number(kop.padEnd(2, '0'));
  if (!Number.isSafeInteger(value)) return null;
  return value;
}

function groupThousands(intStr) {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** 700000 → "7 000", 700050 → "7 000,50" (без значка валюты) */
export function formatAmount(kop) {
  const neg = kop < 0;
  const abs = Math.abs(kop);
  const rub = Math.floor(abs / 100);
  const k = abs % 100;
  let out = groupThousands(String(rub));
  if (k) out += ',' + String(k).padStart(2, '0');
  return (neg ? '−' : '') + out;
}

/** 700000 → "7 000 ₽" */
export function formatMoney(kop) {
  return `${formatAmount(kop)}${NBSP}₽`;
}

/** Со знаком: "+7 000 ₽" / "−300 ₽" */
export function formatSigned(kop) {
  if (kop > 0) return '+' + formatMoney(kop);
  return formatMoney(kop);
}

/** Копейки → строка для поля ввода: 700050 → "7000,50" */
export function toInputValue(kop) {
  const rub = Math.floor(kop / 100);
  const k = kop % 100;
  return k ? `${rub},${String(k).padStart(2, '0')}` : String(rub);
}

/**
 * Равномерно делит сумму на n частей без потери копеек:
 * сумма частей всегда равна total. Остаток раздаётся по одной копейке
 * первым частям: 1000 коп. на 3 дня → [334, 333, 333].
 */
export function distributeEvenly(totalKop, n) {
  if (!Number.isInteger(totalKop) || totalKop < 0) throw new Error('Сумма должна быть неотрицательным целым числом копеек');
  if (!Number.isInteger(n) || n < 1) throw new Error('Количество частей должно быть не меньше 1');
  const base = Math.floor(totalKop / n);
  const rest = totalKop - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0));
}

/** Сумма массива копеек */
export function sum(arr) {
  return arr.reduce((a, b) => a + b, 0);
}
