import { state } from '../core/store.js';
import { getActiveVariantComparePair } from '../navigation/entries.js';
import { getCompareScreenIds } from '../stage/compare-sources.js';
import { getArchiveCommentsFor, getLiveCommentsFor } from '../utils/screen-status.js';
import { getCommentStatus } from '../utils/status.js';

export function getScreenThreadScope(sc) {
  const activeComparePairForDrawer = getActiveVariantComparePair(sc);
  const liveComments = activeComparePairForDrawer
    ? getCompareScreenIds(sc, activeComparePairForDrawer)
        .flatMap((sid) => getLiveCommentsFor(sid))
        .filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i)
    : getLiveCommentsFor(sc.id);
  const filterByCmtStatus = (list) => {
    if (state.commentStatusFilter === 'resolved') {
      return list.filter((c) => getCommentStatus(c) === 'resolved');
    }
    if (state.commentStatusFilter === 'all') {
      return state.showResolvedComments
        ? list
        : list.filter((c) => getCommentStatus(c) !== 'resolved' || c.id === state.deepLinkedResolvedId);
    }
    return list.filter(
      (c) =>
        getCommentStatus(c) !== 'resolved' &&
        (getCommentStatus(c) === state.commentStatusFilter || state.pinnedVisibleCommentIds.has(c.id))
    );
  };
  const visibleLiveComments = filterByCmtStatus(liveComments);
  const activeHereCount = liveComments.filter((c) => state.showResolvedComments || getCommentStatus(c) !== 'resolved').length;
  const resolvedHereCount = liveComments.filter((c) => getCommentStatus(c) === 'resolved').length;
  const archiveComments = getArchiveCommentsFor(sc.id);
  const liveVisibleCount = activeHereCount;
  return { archiveComments, liveComments, filterByCmtStatus, visibleLiveComments, resolvedHereCount, liveVisibleCount };
}
