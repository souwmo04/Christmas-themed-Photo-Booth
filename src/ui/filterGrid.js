// Filters shown as a grid of small preview cards (5 per row), used on setup and result screens.
import { FILTERS, drawFiltered } from '../render/filters.js';
import { escapeHtml } from '../utils/dom.js';

const TW = 120; // thumbnail size (4:3)
const TH = 90;

export function filterGridHtml(selected) {
  return `
    <div class="filter-grid" id="filters" role="group" aria-label="Filter">
      ${FILTERS.map(
        (f) => `
        <button class="fcard" data-filter="${f.id}" aria-pressed="${f.id === selected}">
          <canvas class="fcard__thumb" width="${TW}" height="${TH}" aria-hidden="true"></canvas>
          <span class="fcard__name">${escapeHtml(f.name)}</span>
        </button>`,
      ).join('')}
    </div>`;
}

/** Draws `source` (a 4:3 canvas, video frame or photo) through every filter into its card. */
export function paintFilterThumbs(root, source) {
  if (!source?.width) return;
  const src = { x: 0, y: 0, w: source.width, h: source.height };
  const dst = { x: 0, y: 0, w: TW, h: TH };
  root.querySelectorAll('.fcard').forEach((card) => {
    const ctx = card.querySelector('canvas').getContext('2d');
    ctx.clearRect(0, 0, TW, TH);
    drawFiltered(ctx, source, src, dst, card.dataset.filter);
  });
}

export function markFilter(root, id) {
  root.querySelectorAll('.fcard').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.filter === id)));
}
