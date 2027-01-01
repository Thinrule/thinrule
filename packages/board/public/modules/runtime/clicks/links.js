import { activateVariantSplitCompare } from '../../compare/variants.js';
import { state } from '../../core/store.js';
import { openSnapshotLink, openCommentDeepLink, openVariantGroupDeepLink } from '../../navigation/comments.js';
import { getScreenVariants } from '../../navigation/entries.js';
import { resolveScreenId } from '../../navigation/screens.js';
import { openInbox } from '../../stage/open.js';

export function clickLinks(e, t, next) {
  const openCompareLinkBtn = t.closest('[data-open-compare-link]');
  if (openCompareLinkBtn) {
    e.preventDefault();
    e.stopPropagation();
    const rawHref = openCompareLinkBtn.dataset.openCompareLink || '';
    try {
      const parsed = new URL(rawHref, window.location.origin);
      const sp = parsed.searchParams;
      if (openSnapshotLink(sp, true)) { e.preventDefault(); return; }
      const linkGroup = sp.get('group');
      const linkComment = sp.get('comment');
      const linkScreen = sp.get('screen');
      if (linkGroup && openVariantGroupDeepLink(linkGroup, sp, true)) return;
      if (linkComment && openCommentDeepLink(linkComment, sp, true)) return;
      if (linkScreen) {
        const resolvedId = resolveScreenId(linkScreen);
        const target = state.screens.find((s) => s.id === resolvedId);
        if (target) {
          const wantsCompare = String(sp.get('mode') || '').toLowerCase() === 'compare';
          const compareViewParam = String(sp.get('compareView') || '').toLowerCase() === 'swipe' ? 'swipe' : '2up';
          if (wantsCompare && getScreenVariants(target).length >= 2) {
            activateVariantSplitCompare(target, null, null, { layout: compareViewParam });
          } else {
            openInbox(target.id, true, {
              mode: sp.get('mode') || 'live',
              preset: sp.get('preset'),
              demo: sp.get('demo'),
              tab: sp.get('tab'),
            });
          }
          return;
        }
      }
    } catch {
      // ignore malformed relative link
    }
    return;
  }

  const mdLink = t.closest('a.md-link');
  if (mdLink && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
    const rawHref = mdLink.getAttribute('href') || '';
    try {
      const parsed = new URL(rawHref, window.location.origin);
      const isSameBoard = parsed.origin === window.location.origin;
      if (isSameBoard) {
        const sp = parsed.searchParams;
        const linkProj = sp.get('project') || state.defaultProject || 'demo';
        if (linkProj === state.projectId) {
          if (openSnapshotLink(sp, true)) { e.preventDefault(); return; }
          const linkGroup = sp.get('group');
          const linkComment = sp.get('comment');
          const linkScreen = sp.get('screen');
          const wantsCompareLink = String(sp.get('mode') || '').toLowerCase() === 'compare';
          if (linkGroup && openVariantGroupDeepLink(linkGroup, sp, true)) {
            e.preventDefault();
            return;
          }
          if (linkComment && !wantsCompareLink && openCommentDeepLink(linkComment, sp, true)) {
            e.preventDefault();
            return;
          }
          if (linkScreen) {
            const resolvedId = resolveScreenId(linkScreen);
            const target = state.screens.find((s) => s.id === resolvedId);
            if (target) {
              e.preventDefault();
              const wantsCompare = String(sp.get('mode') || '').toLowerCase() === 'compare';
              const compareViewParam = String(sp.get('compareView') || '').toLowerCase() === 'swipe' ? 'swipe' : '2up';
              openInbox(target.id, true, {
                mode: wantsCompare ? 'live' : sp.get('mode'),
                source: sp.get('source'),
                preset: sp.get('preset'),
                demo: sp.get('demo'),
                tab: sp.get('tab'),
              });
              if (wantsCompare && getScreenVariants(target).length >= 2) {
                activateVariantSplitCompare(target, null, null, { layout: compareViewParam });
              }
              return;
            }
          }
        }
      }
    } catch {
      // let browser handle external/malformed URLs
    }
  }
  return next();
}
