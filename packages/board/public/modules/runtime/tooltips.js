import { esc } from '../core/dom.js';
import { state } from '../core/store.js';

let boardTooltipEl = null;
let boardTooltipTimer = null;
let tooltipSuppressedHost = null;
let tooltipSuppressedKey = '';
let tooltipSuppressedPoint = null;

function getTooltipElementKey(el) {
  if (!el) return '';
  const attrs = [
    'data-toggle-popover',
    'data-select-screen',
    'data-select-variant',
    'data-select-preset',
    'data-set-verdict',
    'data-drawer-tab',
    'data-cmt-filter',
    'data-cursor',
    'data-toggle-chrome',
    'data-toggle-left',
    'data-toggle-right',
    'data-copy-batch',
    'data-copy-link',
    'commandfor',
    'id',
  ];
  for (const attr of attrs) {
    const val = el.getAttribute?.(attr);
    if (val) return `${attr}:${val}`;
  }
  return el.getAttribute?.('aria-label') || el.getAttribute?.('data-tip') || '';
}

function isTooltipBlockedFor(target) {
  if (!target || !target.isConnected) return true;
  if (target.getAttribute('aria-expanded') === 'true') return true;
  if (state.openPopover && target.getAttribute('data-toggle-popover') === state.openPopover) return true;
  if (target === tooltipSuppressedHost) return true;
  const key = getTooltipElementKey(target);
  if (tooltipSuppressedKey && key && key === tooltipSuppressedKey) return true;
  if (tooltipSuppressedPoint) return true;
  return false;
}

function hideBoardTooltip() {
  clearTimeout(boardTooltipTimer);
  boardTooltipTimer = null;
  if (boardTooltipEl) {
    boardTooltipEl.classList.add('hidden');
  }
}

function suppressTooltipAfterClick(e) {
  hideBoardTooltip();
  const host = e.target?.closest?.('[data-tip]') || null;
  tooltipSuppressedHost = host;
  tooltipSuppressedKey = getTooltipElementKey(host);
  if (typeof e.clientX === 'number' && typeof e.clientY === 'number') {
    tooltipSuppressedPoint = { x: e.clientX, y: e.clientY };
  }
}

function showBoardTooltipFor(target) {
  if (isTooltipBlockedFor(target)) return;
  const tip = target?.getAttribute?.('data-tip');
  if (!tip) return;
  if (!boardTooltipEl) {
    boardTooltipEl = document.createElement('div');
    boardTooltipEl.id = 'board-tooltip';
    boardTooltipEl.className = 'board-tooltip hidden';
    boardTooltipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(boardTooltipEl);
  }
  const parts = String(tip).split('||').map((s) => s.trim()).filter(Boolean);
  if (parts.length <= 1) {
    boardTooltipEl.textContent = tip;
    boardTooltipEl.classList.remove('is-rich');
  } else {
    boardTooltipEl.classList.add('is-rich');
    boardTooltipEl.innerHTML = [
      `<div class="board-tip-title">${esc(parts[0])}</div>`,
      parts[1] ? `<div class="board-tip-body">${esc(parts[1])}</div>` : '',
      parts[2] ? `<div class="board-tip-effect">${esc(parts[2])}</div>` : '',
    ].join('');
  }
  boardTooltipEl.classList.remove('hidden');
  const rect = target.getBoundingClientRect();
  const tipRect = boardTooltipEl.getBoundingClientRect();
  const margin = 8;
  let left = rect.left + rect.width / 2 - tipRect.width / 2;
  left = Math.max(margin, Math.min(window.innerWidth - tipRect.width - margin, left));
  let top = rect.top - tipRect.height - 8;
  if (top < margin) {
    top = rect.bottom + 8;
  }
  boardTooltipEl.style.left = `${Math.round(left)}px`;
  boardTooltipEl.style.top = `${Math.round(top)}px`;
}

export function bindTooltips() {
  document.addEventListener('pointermove', (e) => {
    if (!tooltipSuppressedPoint) return;
    const dx = e.clientX - tooltipSuppressedPoint.x;
    const dy = e.clientY - tooltipSuppressedPoint.y;
    if (dx * dx + dy * dy >= 36) {
      tooltipSuppressedPoint = null;
      const host = e.target?.closest?.('[data-tip]') || null;
      if (host !== tooltipSuppressedHost && getTooltipElementKey(host) !== tooltipSuppressedKey) {
        tooltipSuppressedHost = null;
        tooltipSuppressedKey = '';
      }
    }
  }, { passive: true });

  document.addEventListener('mouseover', (e) => {
    const host = e.target?.closest?.('[data-tip]');
    if (!host) {
      if (!tooltipSuppressedPoint) {
        tooltipSuppressedHost = null;
        tooltipSuppressedKey = '';
      }
      hideBoardTooltip();
      return;
    }
    if (isTooltipBlockedFor(host)) {
      hideBoardTooltip();
      return;
    }
    clearTimeout(boardTooltipTimer);
    boardTooltipTimer = setTimeout(() => showBoardTooltipFor(host), 260);
  });
  document.addEventListener('mouseout', (e) => {
    const host = e.target?.closest?.('[data-tip]');
    if (host && !host.contains(e.relatedTarget)) {
      if (host === tooltipSuppressedHost || getTooltipElementKey(host) === tooltipSuppressedKey) {
        tooltipSuppressedHost = null;
        tooltipSuppressedKey = '';
      }
      hideBoardTooltip();
    }
  });
  document.addEventListener('pointerdown', suppressTooltipAfterClick, true);
  document.addEventListener(
    'mousedown',
    (e) => {
      suppressTooltipAfterClick(e);
      /* DEF-015: keep iframe focus intact when clicking Comment/Interact/Edit on dock so open Radix menus stay open */
      if (e.target && e.target.closest && e.target.closest('[data-cursor="comment"], [data-cursor="interact"], [data-cursor="edit_text"]')) {
        e.preventDefault();
      }
    },
    true
  );
  document.addEventListener('click', suppressTooltipAfterClick, true);
  document.addEventListener('keydown', hideBoardTooltip, true);
  document.addEventListener('scroll', hideBoardTooltip, true);
}
