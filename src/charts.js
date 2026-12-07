// Лёгкие SVG-графики без внешних библиотек (работают без интернета).

import { esc } from './ui.js';
import { formatAmount } from './money.js';

const W = 320;

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * p;
}

function shortAmount(kop) {
  const r = kop / 100;
  if (r >= 1_000_000) return (r / 1_000_000).toFixed(1).replace('.0', '') + ' млн';
  if (r >= 1000) return (r / 1000).toFixed(r >= 10000 ? 0 : 1).replace('.0', '') + ' т.';
  return String(Math.round(r));
}

/**
 * Столбчатая диаграмма.
 * data: [{ label, values: number[] }]; colors: CSS-цвета для каждой серии.
 * money: подписи оси в рублях (значения в копейках).
 */
export function barChart({ data, colors, height = 150, money = true, labelEvery = 1, ariaLabel = 'График' }) {
  if (!data.length) return '';
  const padL = 34;
  const padB = 20;
  const padT = 8;
  const innerW = W - padL - 4;
  const innerH = height - padB - padT;
  const rawMax = Math.max(...data.flatMap((d) => d.values), 0);
  // Для счётчиков (не деньги) шкала целая и чётная, чтобы подписи 0 / середина / максимум не повторялись
  const max = money ? niceMax(rawMax) : Math.max(2, 2 * Math.ceil(rawMax / 2));
  const series = colors.length;
  const slot = innerW / data.length;
  const barW = Math.max(2, Math.min(18, (slot * 0.74) / series));
  const fmt = (v) => (money ? shortAmount(v) : String(Math.round(v)));

  let svg = `<svg class="chart" viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(ariaLabel)}">`;
  for (let i = 0; i <= 2; i++) {
    const y = padT + innerH - (innerH * i) / 2;
    svg += `<line x1="${padL}" x2="${W - 4}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="1"/>`;
    svg += `<text x="${padL - 5}" y="${y + 3}" text-anchor="end">${fmt((max * i) / 2)}</text>`;
  }
  data.forEach((d, i) => {
    const cx = padL + slot * i + slot / 2;
    d.values.forEach((v, s) => {
      const h = max ? (innerH * v) / max : 0;
      const x = cx - (barW * series) / 2 + barW * s;
      if (v > 0) svg += `<rect x="${x.toFixed(1)}" y="${(padT + innerH - Math.max(h, 1.5)).toFixed(1)}" width="${(barW - 1).toFixed(1)}" height="${Math.max(h, 1.5).toFixed(1)}" rx="2.5" fill="${colors[s]}"/>`;
    });
    if (i % labelEvery === 0) svg += `<text x="${cx.toFixed(1)}" y="${height - 5}" text-anchor="middle">${esc(d.label)}</text>`;
  });
  return svg + '</svg>';
}

/** Горизонтальные полосы по категориям. rows: [{ name, amount }] */
export function categoryBars(rows, total, colorVar = 'var(--accent)') {
  return rows
    .map((r) => {
      const share = total ? Math.round((r.amount / total) * 100) : 0;
      const w = total ? Math.max(2, (r.amount / total) * 100) : 0;
      return `<div class="catrow"><div class="row between small"><span class="ellipsis">${esc(r.name)}</span><span class="bold">${formatAmount(r.amount)} ₽ <span class="muted">· ${share}%</span></span></div>
        <div class="bar" style="margin-top:4px"><i style="width:${w}%;background:${colorVar}"></i></div></div>`;
    })
    .join('');
}

export function legend(items) {
  return `<div class="legend">${items.map((i) => `<span><i style="background:${i.color}"></i>${esc(i.label)}</span>`).join('')}</div>`;
}
