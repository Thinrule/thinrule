import { openMcpAccessModal } from '../api/session.js';
import { esc } from '../core/dom.js';
import { getSkinChromeKey } from '../core/skins.js';
import { CHROME_KEY, preferences } from '../core/state.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { triggerCommentHighlight } from '../navigation/comments.js';
import { buildBoardScreenHref } from '../navigation/deep-links.js';
import { backToMap } from '../navigation/map.js';
import { switchProject } from '../navigation/projects.js';
import { getScreen, resolveScreenId } from '../navigation/screens.js';
import { openInbox } from '../stage/open.js';
import { toggleCleanViewMode, toggleFullscreenPanels } from '../stage/panels.js';
import { render } from '../stage/render.js';
import { requestScrollCommentToTop } from '../threads/order.js';
import { getCommentDisplayTitle } from '../utils/comments.js';
import { getCommentStatus, getCommentUid } from '../utils/status.js';

const IS_MAC_OS = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
const MOD_KEY_LABEL = IS_MAC_OS ? '⌘' : 'Ctrl+';

export function openCommandPalette() {
  const existing = document.getElementById('cmd-palette-modal');
  if (existing) {
    existing.remove();
    return;
  }

  let query = '';
  let activeIdx = 0;

  function buildItems(qRaw) {
    const q = String(qRaw || '').trim().toLowerCase();
    const out = [];

    // 1. Quick actions
    const actions = [
      { kind: 'action', id: 'toggle-clean-view', badge: 'Action', title: 'Clean View (hide all pins and drawer)', hint: 'H', run: () => toggleCleanViewMode() },
      { kind: 'action', id: 'toggle-panels', badge: 'Action', title: 'Toggle side panels (Fullscreen)', hint: 'F', run: () => toggleFullscreenPanels() },
      { kind: 'action', id: 'toggle-theme', badge: 'Action', title: 'Toggle board theme (Light / Dark)', hint: '', run: () => { state.chrome = state.chrome === 'light' ? 'dark' : 'light'; document.documentElement.dataset.chrome = state.chrome; try { preferences.setItem(getSkinChromeKey(state.theme), state.chrome); preferences.setItem(CHROME_KEY, state.chrome); } catch {} render(true); } },
      { kind: 'action', id: 'connect-agent', badge: 'MCP', title: 'Connect your agent (MCP setup)', hint: '', run: () => { const d = document.getElementById('connect-dialog'); if (d && !d.open) { d.showModal(); requestAnimationFrame(() => document.getElementById('mcp-copy-primary')?.focus()); } } },
      { kind: 'action', id: 'open-mcp', badge: 'MCP', title: 'Manage personal MCP tokens', hint: '', run: () => openMcpAccessModal() },
      { kind: 'action', id: 'back-map', badge: 'Navigate', title: 'Open product map', hint: 'Esc', run: () => backToMap() },
    ];
    for (const p of Array.isArray(state.projects) ? state.projects : []) {
      if (p.id !== state.projectId) {
        actions.push({
          kind: 'action',
          id: `proj:${p.id}`,
          badge: 'Workspace',
          title: `Switch to ${p.title || p.id}`,
          hint: '',
          run: () => switchProject(p.id),
        });
      }
    }
    for (const a of actions) {
      if (!q || a.title.toLowerCase().includes(q) || a.badge.toLowerCase().includes(q)) out.push(a);
    }

    // 2. Active threads
    const threads = (state.comments || [])
      .filter((c) => c && c.bucket !== 'claude-archive' && getCommentStatus(c) !== 'resolved')
      .map((c) => {
        const uid = getCommentUid(c);
        const title = getCommentDisplayTitle(c).text;
        const sc = getScreen(c.screenId);
        return {
          kind: 'thread',
          id: c.id,
          screenId: resolveScreenId(c.screenId) || c.screenId,
          uid,
          badge: uid,
          title,
          hint: sc ? sc.title.split(' · ')[0] : c.screenId,
          hay: `${uid} ${title} ${c.text || ''} ${sc?.title || ''}`.toLowerCase(),
        };
      })
      .filter((x) => !q || x.hay.includes(q))
      .slice(0, q ? 12 : 6);
    out.push(...threads);

    // 3. Screens
    const screens = (state.screens || [])
      .map((s) => ({
        kind: 'screen',
        id: s.id,
        badge: isStorybookChapterId(s.chapterId) ? 'Storybook' : 'Screen',
        title: s.title || s.id,
        hint: s.route || s.id,
        hay: `${s.id} ${s.title || ''} ${s.route || ''}`.toLowerCase(),
      }))
      .filter((x) => !q || x.hay.includes(q))
      .slice(0, q ? 18 : 10);
    out.push(...screens);

    return out.slice(0, 28);
  }

  const backdrop = document.createElement('div');
  backdrop.id = 'cmd-palette-modal';
  backdrop.className = 'mcp-modal-backdrop cmd-palette-backdrop';
  backdrop.innerHTML = `
    <div class="cmd-palette-card" role="dialog" aria-label="Quick search and commands">
      <div class="cmd-palette-head">
        <input id="cmd-palette-input" class="cmd-palette-input" type="search" placeholder="Search screens, threads (TR-1), or commands..." autocomplete="off" />
        <kbd class="hk">Esc</kbd>
      </div>
      <div id="cmd-palette-list" class="cmd-palette-list"></div>
      <div class="cmd-palette-foot">
        <span><kbd class="hk">\u2191</kbd><kbd class="hk">\u2193</kbd> navigate</span>
        <span><kbd class="hk">Enter</kbd> open</span>
        <span><kbd class="hk">${MOD_KEY_LABEL}Enter</kbd> new tab</span>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const inputEl = backdrop.querySelector('#cmd-palette-input');
  const listEl = backdrop.querySelector('#cmd-palette-list');
  let currentItems = [];

  function executeItem(item, newTab = false) {
    if (!item) return;
    backdrop.remove();
    if (item.kind === 'action') {
      item.run();
    } else if (item.kind === 'screen') {
      if (newTab) window.open(buildBoardScreenHref(item.id), '_blank', 'noopener');
      else openInbox(item.id, true);
    } else if (item.kind === 'thread') {
      if (newTab) window.open(buildBoardScreenHref(item.screenId, item.uid), '_blank', 'noopener');
      else {
        requestScrollCommentToTop(item.id, { behavior: 'instant' });
        openInbox(item.screenId, true, { activeCommentId: item.id, tab: 'threads' });
        triggerCommentHighlight(item.id);
      }
    }
  }

  function renderList() {
    currentItems = buildItems(query);
    if (activeIdx >= currentItems.length) activeIdx = Math.max(0, currentItems.length - 1);
    if (currentItems.length === 0) {
      listEl.innerHTML = '<div class="cmd-palette-empty">No results found</div>';
      return;
    }
    listEl.innerHTML = currentItems
      .map(
        (it, idx) => `
        <button type="button" class="cmd-palette-item ${idx === activeIdx ? 'active' : ''}" data-cmd-idx="${idx}">
          <span class="cmd-palette-badge">${esc(it.badge)}</span>
          <span class="cmd-palette-title">${esc(it.title)}</span>
          ${it.hint ? `<span class="cmd-palette-hint mono">${esc(it.hint)}</span>` : ''}
        </button>
      `
      )
      .join('');
    listEl.querySelector('.cmd-palette-item.active')?.scrollIntoView({ block: 'nearest' });
  }

  renderList();
  inputEl.focus();

  inputEl.addEventListener('input', () => {
    query = inputEl.value;
    activeIdx = 0;
    renderList();
  });

  inputEl.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      if (currentItems.length > 0) activeIdx = (activeIdx + 1) % currentItems.length;
      renderList();
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (currentItems.length > 0) activeIdx = (activeIdx - 1 + currentItems.length) % currentItems.length;
      renderList();
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      executeItem(currentItems[activeIdx], Boolean(ev.metaKey || ev.ctrlKey));
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      backdrop.remove();
    }
  });

  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) {
      backdrop.remove();
      return;
    }
    const btn = ev.target.closest('[data-cmd-idx]');
    if (btn) {
      const idx = Number(btn.dataset.cmdIdx);
      executeItem(currentItems[idx], Boolean(ev.metaKey || ev.ctrlKey));
    }
  });
}
