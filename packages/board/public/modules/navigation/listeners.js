import { ALL_PRODUCT_VIEW, ALL_STORYBOOK_VIEW } from '../core/state.js';
import { state } from '../core/store.js';
import { resolveScreenId } from './screens.js';
import { $ } from '../core/dom.js';
import { selectViewRole, findScreenForAppRoute, parseScreenFromUrl, parseCommentIdFromUrl } from './deep-links.js';
import { backToMap } from './map.js';
import { openSnapshotLink, openVariantGroupDeepLink, openCommentDeepLink } from './comments.js';
import { switchProject } from './projects.js';
import { beginPopstate, endPopstate } from './history.js';
import { actions } from '../core/actions.js';

export function bindNavigation() {
  window.addEventListener('popstate', async (ev) => {
    if ($('workspace-shell').classList.contains('hidden')) return;
    beginPopstate(ev.state);
    try {
      const st = ev.state && typeof ev.state === 'object' ? ev.state : null;
      const params = new URLSearchParams(window.location.search);
      const urlProj = params.get('project') || state.defaultProject || 'demo';
      if (urlProj !== state.projectId) {
        await switchProject(urlProj, false);
      }
      selectViewRole(params.get('role'));
      if (openSnapshotLink(params)) return;
      const qComment = parseCommentIdFromUrl();
      if (qComment && openCommentDeepLink(qComment, params, false)) {
        return;
      }
      const qGroup = params.get('group');
      if (qGroup && openVariantGroupDeepLink(qGroup, params, false)) {
        return;
      }
      const qScreen = params.get('screen');
      const qRoute = params.get('route');
      if (qScreen) {
        const resolvedId = resolveScreenId(qScreen);
        const target = state.screens.find((s) => s.id === resolvedId);
        if (target) {
          actions.openInbox(
            target.id,
            false,
            {
              mode: params.get('mode'),
              source: params.get('source'),
              preset: params.get('preset'),
              demo: params.get('demo'),
              appRoute: qRoute,
              tab: params.get('tab'),
            },
            false
          );
          return;
        }
      } else if (qRoute) {
        const matched = findScreenForAppRoute(qRoute) || state.screens[0];
        if (matched) {
          actions.openInbox(
            matched.id,
            false,
            {
              mode: params.get('mode') || 'live',
              source: params.get('source') || 'app',
              preset: params.get('preset'),
              demo: params.get('demo'),
              appRoute: qRoute,
              tab: params.get('tab'),
            },
            false
          );
          return;
        }
      }
      const qWorld = params.get('world') || st?.sidebarWorld || '';
      const qSub = params.get('sub') || st?.subchapterId || '';
      let targetSub = null;
      if (qSub && (qSub === ALL_PRODUCT_VIEW || qSub === ALL_STORYBOOK_VIEW || state.subchapters.some((s) => s.id === qSub))) {
        targetSub = qSub;
      } else if (qWorld === 'storybook' || qWorld === 'design_system') {
        targetSub = ALL_STORYBOOK_VIEW;
      } else {
        targetSub = ALL_PRODUCT_VIEW;
      }
      backToMap(targetSub, false);
    } finally {
      endPopstate();
    }
  });

  window.addEventListener('hashchange', () => {
    if ($('workspace-shell').classList.contains('hidden')) return;
    const qComment = parseCommentIdFromUrl();
    if (qComment && openCommentDeepLink(qComment, new URLSearchParams(window.location.search), false)) {
      return;
    }
    const deepScreen = parseScreenFromUrl();
    if (deepScreen && (state.level !== 'inbox' || state.activeScreenId !== deepScreen.id)) {
      actions.openInbox(deepScreen.id, false, null, false);
    } else if (!deepScreen && state.level === 'inbox') {
      backToMap(null, false);
    }
  });
}
