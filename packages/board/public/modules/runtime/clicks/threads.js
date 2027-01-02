import { openOptionPreviewModal } from '../modals.js';
import { apiFetch } from '../../api/client.js';
import { computeSyncSig } from '../../api/events.js';
import { toast } from '../../core/dom.js';
import { preferences } from '../../core/state.js';
import { state } from '../../core/store.js';
import { buildCommentDeepLinkUrl } from '../../navigation/comments.js';
import { syncUrl } from '../../navigation/history.js';
import { render } from '../../stage/render.js';
import { closeThreadHistoryModal, refreshThreadHistoryModalIfOpen } from '../../threads/history.js';
import { clearMessageDistilling, markMessageDistilling, markMessageShimmerReveal } from '../../threads/messages.js';
import { autoResizeTextarea } from '../../threads/voice.js';
import { getCommentUid } from '../../utils/status.js';

export async function clickThreads(e, t, next) {
  const preview = t.closest('.qd-preview-btn[data-preview-option-key]');
  if (preview) {
    e.stopPropagation();
    return openOptionPreviewModal(preview);
  }

  const setAudienceBtn = t.closest('[data-set-audience]');
  if (setAudienceBtn) {
    e.stopPropagation();
    const nextAud = setAudienceBtn.dataset.setAudience;
    if (nextAud === 'product' || nextAud === 'engineering' || nextAud === 'both') {
      state.commentAudience = nextAud;
      try {
        preferences.setItem('thinrule_board_comment_audience', nextAud);
      } catch {
        // ignore storage errors
      }
      const labels = { product: 'Product', engineering: 'Engineering', both: 'Both layers' };
      toast(`Comment style: ${labels[nextAud]}`);
      render(true);
    }
    return;
  }

  const distillBtn = t.closest('[data-distill-msg]');
  if (distillBtn) {
    e.stopPropagation();
    const cid = distillBtn.dataset.distillMsg;
    const rid = distillBtn.dataset.distillReplyId || null;
    const msgKey = `${cid}:${rid || 'root'}`;
    distillBtn.disabled = true;
    distillBtn.textContent = '...';
    markMessageDistilling(msgKey);
    document.querySelectorAll(`[data-shimmer-key="${CSS.escape(msgKey)}"]`).forEach((el) => {
      el.classList.add('is-distilling');
    });
    try {
      const res = await apiFetch(`api/comments/${encodeURIComponent(cid)}/distill`, {
        method: 'POST',
        body: JSON.stringify(rid ? { replyId: rid } : {}),
      });
      if (res?.comment) {
        const idx = state.comments.findIndex((c) => c.id === cid);
        if (idx >= 0) state.comments[idx] = res.comment;
        state.lastSyncSig = computeSyncSig(state);
      }
      if (res?.skipped) {
        clearMessageDistilling(msgKey);
      } else {
        markMessageShimmerReveal(msgKey);
      }
      toast(
        res?.skipped
          ? 'Comment is already concise'
          : res?.productText
            ? 'Translated to product summary'
            : 'Summarized (original available on toggle)'
      );
      render(true);
    } catch (err) {
      clearMessageDistilling(msgKey);
      toast(`Could not summarize: ${err.message}`);
      render(true);
    }
    refreshThreadHistoryModalIfOpen();
    return;
  }

  const editMsgBtn = t.closest('[data-edit-msg]');
  if (editMsgBtn) {
    e.stopPropagation();
    const cid = editMsgBtn.dataset.editMsg;
    const rid = editMsgBtn.dataset.editReplyId || null;
    const cObj = state.comments.find((c) => c.id === cid);
    if (!cObj) return;
    let currentText = cObj.cleanText || cObj.text || '';
    if (rid) {
      const rObj = (cObj.replies || []).find((r) => r.id === rid);
      if (!rObj) return;
      currentText = rObj.cleanText || rObj.text || '';
    }
    if (editMsgBtn.closest('#thread-history-modal')) {
      closeThreadHistoryModal();
      state.hideRightDrawer = false;
    }
    state.editingMessage = { commentId: cid, replyId: rid, draft: currentText };
    render(true);
    const ta = document.querySelector('[data-edit-msg-input]');
    if (ta) {
      autoResizeTextarea(ta);
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(ta.value.length, ta.value.length);
    }
    return;
  }

  if (t.closest('[data-cancel-edit-msg]')) {
    e.stopPropagation();
    state.editingMessage = null;
    render(true);
    return;
  }

  if (t.closest('[data-collapse-all-cmt]')) {
    e.stopPropagation();
    state.expandedAllCommentId = null;
    state.editingMessage = null;
    render(true);
    return;
  }

  const copyCmtLinkBtn = t.closest('[data-copy-comment-link]');
  if (copyCmtLinkBtn) {
    e.stopPropagation();
    const cid = copyCmtLinkBtn.dataset.copyCommentLink;
    const cObj = state.comments.find((c) => c.id === cid);
    if (!cObj) return;
    const deepUrl = buildCommentDeepLinkUrl(cObj);
    state.activeCommentId = cid;
    state.urlCommentId = cid;
    syncUrl(false);
    const uid = getCommentUid(cObj);
    try {
      await navigator.clipboard.writeText(deepUrl);
      toast(`Copied link to ${uid}`);
    } catch {
      toast(deepUrl);
    }
    return;
  }
  return next();
}
