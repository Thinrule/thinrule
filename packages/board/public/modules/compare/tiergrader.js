import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { getActiveVariantComparePair, getScreenVariants } from '../navigation/entries.js';
import { syncUrl } from '../navigation/history.js';
import { getReviewQueueComments, openReviewQueueComment } from '../navigation/map.js';
import { getScreen, resolveScreenId } from '../navigation/screens.js';
import { getCompareActiveReviewThread, getCompareScreenIds } from '../stage/compare-sources.js';
import { apply2UpLeftRailAutoCollapse, isTwoUpVariantCompareActive, restoreLeftRailAfter2Up } from '../stage/panels.js';
import { render } from '../stage/render.js';
import { saveVerdict } from '../stage/verdict.js';
import { requestScrollCommentToTop } from '../threads/order.js';
import { approveAndAdvance, toggleResolve } from '../threads/resolve.js';
import { getLiveCommentsFor } from '../utils/screen-status.js';
import { getCommentStatus, getCommentUid } from '../utils/status.js';
import { exitVariantCompareMode, pickCompareVariant } from './variants.js';

function jumpCompareReviewQueue(dir) {
  const sc = getScreen(state.activeScreenId);
  const pair = getActiveVariantComparePair(sc);
  let queue = getReviewQueueComments();
  if (queue.length === 0) {
    const local = pair
      ? getCompareScreenIds(sc, pair)
          .flatMap((sid) => getLiveCommentsFor(sid))
          .filter((c, idx, arr) => arr.findIndex((x) => x.id === c.id) === idx && getCommentStatus(c) !== 'resolved')
      : getLiveCommentsFor(sc?.id).filter((c) => getCommentStatus(c) !== 'resolved');
    queue = local;
  }
  if (queue.length === 0) {
    toast('No threads in review queue');
    return;
  }
  const curIdx = queue.findIndex((c) => c.id === state.activeCommentId);
  const nextIdx =
    curIdx < 0
      ? dir > 0
        ? 0
        : queue.length - 1
      : (curIdx + dir + queue.length) % queue.length;
  const target = queue[nextIdx];
  if (!target) return;
  const targetSid = resolveScreenId(target.screenId);
  const compareIds = pair ? getCompareScreenIds(sc, pair) : [];
  const onSameStage =
    targetSid === state.activeScreenId ||
    compareIds.includes(targetSid);
  if (onSameStage) {
    state.drawerTab = 'threads';
    state.hideRightDrawer = false;
    state.activeCommentId = target.id;
    state.highlightedCommentId = target.id;
    requestScrollCommentToTop(target.id, { behavior: 'smooth' });
    render(true);
    toast(`${getCommentUid(target)} (${nextIdx + 1}/${queue.length})`);
    return;
  }
  openReviewQueueComment(target);
}

export async function handleCompareTiergraderKeydown(ev) {
  if (state.level !== 'inbox' || !state.compareMode) return false;
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return false;
  if (document.querySelector('dialog[open]') || document.getElementById('cmd-palette-modal') || document.getElementById('shot-lightbox')) {
    return false;
  }
  const sc = getScreen(state.activeScreenId);
  const pair = getActiveVariantComparePair(sc);
  const variants = getScreenVariants(sc);
  const code = ev.code || '';
  const k = (ev.key || '').toLowerCase();

  if (ev.key === 'Escape') {
    ev.preventDefault();
    const wasTwoUp = isTwoUpVariantCompareActive();
    exitVariantCompareMode();
    syncUrl();
    render(!wasTwoUp);
    return true;
  }

  if (ev.shiftKey && ev.key === 'Enter') {
    ev.preventDefault();
    const target = getCompareActiveReviewThread(sc);
    if (target) {
      await toggleResolve(target.id, 'resolved');
    } else {
      toast('No active thread to accept');
    }
    return true;
  }
  if (ev.shiftKey) return false;

  if (code === 'KeyA' || k === 'a') {
    ev.preventDefault();
    if (pair) {
      const varA = variants.find((v) => String(v.key || '').toUpperCase() === 'A');
      await pickCompareVariant(varA?.refId || pair.leftId);
    } else {
      await approveAndAdvance();
    }
    return true;
  }

  if (code === 'KeyB' || k === 'b') {
    ev.preventDefault();
    if (pair) {
      const varB = variants.find((v) => String(v.key || '').toUpperCase() === 'B');
      await pickCompareVariant(varB?.refId || pair.rightId);
    } else {
      toast('Variant B is only available in A/B compare');
    }
    return true;
  }

  if (code === 'KeyD' || k === 'd') {
    ev.preventDefault();
    if (pair) {
      const nextLayout = state.compareLayout === 'swipe' ? '2up' : 'swipe';
      state.compareLayout = nextLayout;
      if (nextLayout === '2up') apply2UpLeftRailAutoCollapse();
      else restoreLeftRailAfter2Up();
      syncUrl();
      render(false);
      toast(nextLayout === 'swipe' ? 'Compare: Swipe overlay' : 'Compare: Side-by-side');
    } else {
      state.compareDiffMode = !state.compareDiffMode;
      state.comparePickerOpen = false;
      render(true);
      toast(state.compareDiffMode ? 'Pixel diff overlay on' : 'Pixel diff overlay off');
    }
    return true;
  }

  if (code === 'KeyY' || k === 'y') {
    ev.preventDefault();
    const target = getCompareActiveReviewThread(sc);
    if (target) {
      await toggleResolve(target.id, 'resolved');
    } else {
      toast('No active thread to accept');
    }
    return true;
  }

  if (code === 'KeyR' || k === 'r') {
    ev.preventDefault();
    const target = getCompareActiveReviewThread(sc);
    if (target) {
      state.activeCommentId = target.id;
      state.drawerTab = 'threads';
      state.hideRightDrawer = false;
      await toggleResolve(target.id, 'in_progress');
      toast(`${getCommentUid(target)} marked Needs rework`);
      requestAnimationFrame(() => {
        const ta = document.querySelector(`.inbox-drawer form[data-reply-form="${CSS.escape(target.id)}"] textarea`);
        ta?.focus();
      });
    } else if (sc) {
      await saveVerdict(sc.id, 'changes', undefined, undefined, null);
      toast('Marked Needs rework');
    }
    return true;
  }

  if (code === 'KeyJ' || k === 'j') {
    ev.preventDefault();
    jumpCompareReviewQueue(1);
    return true;
  }

  if (code === 'KeyK' || k === 'k') {
    ev.preventDefault();
    jumpCompareReviewQueue(-1);
    return true;
  }

  return false;
}
