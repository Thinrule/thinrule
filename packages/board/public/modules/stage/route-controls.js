import { esc } from '../core/dom.js';
import { state, isStorybookChapterId } from '../core/store.js';
import { getProjectViewRoles } from '../navigation/deep-links.js';
import { getScreenStatusSummary } from '../utils/screen-status.js';
import { icon } from '../utils/icons.js';

export function availableRoles() {
  const roles = getProjectViewRoles();
  if (!roles.length || roles.some(r => r.id === 'all')) return roles;
  return [{ id: 'all', label: 'All' }, ...roles];
}

export const themes = ['sync', 'light', 'dark'];

function menu(key, cls, label, value, glyph, hk, body) {
  const open = state.openPopover === key;
  return `<div class="popover-anchor vm-popover-anchor">
    <button type="button" class="seg-btn route-ctrl-btn vm-state-btn vm-${cls}-btn ${open ? 'active' : ''}"
      data-toggle-popover="${key}" aria-expanded="${open}" aria-haspopup="menu" data-tip="${label}${state.compareMode && hk === 'R' ? '' : ` (${hk})`}">
      ${icon(glyph, 'ic-xs')}<span class="route-ctrl-kicker">${label}</span>
      <span class="route-ctrl-val">${esc(value)}</span><kbd class="tr-route-hk" aria-hidden="true">${hk}</kbd>
      ${icon('chevronDown', 'ic-xs')}
    </button>
    <div class="board-popover route-ctrl-popover vm-${cls}-popover" role="menu" aria-label="${label}" ${open ? '' : 'hidden'}>${body}</div>
  </div>`;
}

export function renderRoles(sc) {
  const roles = availableRoles();
  if (!roles.length || isStorybookChapterId(sc.chapterId)) return '';
  const selected = roles.find(r => r.id === state.viewRole) || roles[0];
  return menu('view-role', 'role', 'Role', selected.label, 'user', 'R', roles.map(role =>
    `<button type="button" class="popover-item vm-role-item ${role === selected ? 'active' : ''}"
      role="menuitemradio" aria-checked="${role === selected}" data-select-view-role="${esc(role.id)}">
      <span class="vm-role-item-main"><span class="vm-role-item-title">${esc(role.label)}</span>
      ${role.desc ? `<span class="vm-role-item-desc">${esc(role.desc)}</span>` : ''}</span>
      ${role === selected ? icon('check', 'ic-xs') : ''}
    </button>`).join(''));
}

export function renderThemes() {
  const current = state.previewTheme || 'sync';
  const label = id => id[0].toUpperCase() + id.slice(1);
  return menu('screen-theme', 'theme', 'Theme', label(current), current === 'dark' ? 'moon' : 'sun', 'T',
    themes.map(id => `<button type="button" class="popover-item vm-state-item ${id === current ? 'active' : ''}"
      role="menuitemradio" aria-checked="${id === current}" data-set-preview-theme="${id}">
      <span>${label(id)}</span>${id === current ? icon('check', 'ic-xs') : ''}
    </button>`).join(''));
}

export function renderComponents(sc) {
  const usage = sc.componentUsage;
  if (!usage) return '';
  const story = usage.isStorybook;
  const items = (story ? usage.usedByScreens : usage.components) || [];
  if (!story && !items.length) return '';
  const open = state.openPopover === 'ds-links';
  const count = story ? usage.screenCount ?? items.length : items.length;
  const label = story ? usage.componentName || 'Screens' : 'Components';
  return `<div class="popover-anchor ds-links-anchor">
    <button type="button" class="ds-usage-pill ${count ? 'has-usage' : ''} ${open ? 'active' : ''}"
      data-toggle-popover="ds-links" aria-expanded="${open}" data-ds-usage-pill="${story ? 'storybook' : 'screen'}">
      <span class="ds-usage-pill-dot" aria-hidden="true"></span>
      <span><span class="comp-word-label">${esc(label)} · </span>${esc(String(count))}</span>${icon('chevronDown', 'ic-xs')}
    </button>
    ${open ? `<div class="board-popover ds-links-popover" role="menu" aria-label="${esc(label)}">
      <div class="ds-links-popover-list">${items.map(item => {
        const id = story ? item.screenId : item.storybookScreenIds?.[0];
        const title = esc(item.title || item.name || id || '');
        return id ? `<button type="button" class="popover-item ds-links-item" data-jump-ds-screen="${esc(id)}">
          <span class="ds-links-item-name">${title}</span>↗</button>`
          : `<div class="popover-item ds-links-item is-static">${title}</div>`;
      }).join('') || '<div class="ds-links-empty">No linked screens yet.</div>'}</div>
    </div>` : ''}
  </div>`;
}

export function renderApproval(sc) {
  const { accepted, activeCount } = getScreenStatusSummary(sc);
  return `<button type="button" class="btn btn-accept-screen route-approve-btn ${accepted ? 'is-accepted' : activeCount ? 'is-secondary' : ''}"
    data-set-verdict="${accepted ? 'clear' : 'ok'}" data-tip="${accepted ? 'Clear approval' : 'Approve screen (A)'}">
    ${icon('check', 'ic-sm')}<span>${accepted ? 'Approved' : 'Approve'}</span>
  </button>`;
}
