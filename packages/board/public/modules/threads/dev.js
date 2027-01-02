import { esc } from '../core/dom.js';
import { buildIssueUrl } from '../core/state.js';
import { state } from '../core/store.js';
import { getActivePreset, getStoryId } from '../navigation/screens.js';
import { renderDriftSection } from './spec.js';

export function renderIssuePill(sc) {
  const id = sc.linearIssue || sc.linearIdentifier;
  const url = buildIssueUrl(state.projectProfile, id);
  return url ? `<a class="linear-pill" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(id)} ↗</a>` : '';
}

function chips(label, ...lists) {
  const items = lists.find(list => Array.isArray(list) && list.length);
  if (!items) return '';
  const values = items.map(item => typeof item === 'string' ? item : item?.name || item?.path).filter(Boolean);
  return values.length ? `<div class="dev-block"><h4>${label}</h4>
    <div class="dev-chips">${values.map(value => `<span class="dev-code">${esc(value)}</span>`).join('')}</div>
  </div>` : '';
}

export function renderDevDrawer(sc, hasDevParityUi) {
  const slice = state.sliceDependencies?.[sc.sliceId];
  const deps = sc.dependencies || {};
  const story = getActivePreset(sc)?.storyId || getStoryId(sc);
  const commit = sc.buildCommit || sc.driftFromProd?.targetCommit || state.release?.appHeadSha || state.release?.headSha;
  const details = [
    ['App', sc.liveAppUrl], ['Story', story], ['Build', commit], ['Board', state.release?.boardHeadSha],
  ];
  return `<div class="dev-block">
    <h4>Technical overview</h4>
    <strong>${esc(sc.sliceId || sc.slice || sc.title)}${slice?.title ? ` · ${esc(slice.title)}` : ''}</strong>
    ${renderIssuePill(sc)}
    ${details.filter(([, value]) => value).map(([label, value]) =>
      `<span class="dev-code">${label}: ${esc(value)}</span>`).join('')}
    ${hasDevParityUi ? '<button type="button" class="btn" data-drawer-tab="parity">Design vs Dev · Parity</button>' : ''}
  </div>
  ${renderDriftSection(sc.driftFromProd, 'dev-block')}
  ${chips('Components', deps.uiComponents, sc.components, slice?.uiComponents, sc.componentUsage?.components)}
  ${chips('Backend DTOs', deps.backendDtos, slice?.backendDtos)}
  ${chips('Owned files', deps.filesOwned, sc.sourceFiles, slice?.filesOwned)}`;
}
