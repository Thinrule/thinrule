import { apiFetch, projectQueryString } from '../api/client.js';
import { computeSyncSig } from '../api/events.js';
import { actions } from '../core/actions.js';
import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { syncVariantGroupsFromResponse } from '../stage/variants.js';
import { getCommentStatus } from '../utils/status.js';
import { markMessageDistilling } from './messages.js';
import { toggleResolve } from './resolve.js';
import { pushUndoAction } from './undo.js';

const submittingReplies = new Set();

let savingMessageEdit = false;

export async function saveMessageEdit() {
  const ed = state.editingMessage;
  if (!ed || savingMessageEdit) return;
  const input = document.querySelector('[data-edit-msg-input]');
  const nextText = String(input ? input.value : ed.draft || '').trim();
  if (!nextText) {
    toast('Message cannot be empty');
    return;
  }
  savingMessageEdit = true;
  const existingCmt = state.comments.find((c) => c.id === ed.commentId);
  const prevMsgText = ed.replyId
    ? (existingCmt?.replies || []).find((r) => r.id === ed.replyId)?.text || ''
    : existingCmt?.text || '';
  try {
    const url = ed.replyId
      ? `api/comments/${encodeURIComponent(ed.commentId)}/replies/${encodeURIComponent(ed.replyId)}`
      : `api/comments/${encodeURIComponent(ed.commentId)}`;
    const res = await apiFetch(url, {
      method: 'PATCH',
      body: JSON.stringify({ text: nextText }),
    });
    if (res?.comment) {
      const idx = state.comments.findIndex((c) => c.id === ed.commentId);
      if (idx >= 0) state.comments[idx] = res.comment;
      state.lastSyncSig = computeSyncSig(state);
    }
    if (prevMsgText && prevMsgText !== nextText) {
      const targetUrl = url;
      const targetCid = ed.commentId;
      pushUndoAction(`edit message #${existingCmt?.number || ''}`, async () => {
        const uRes = await apiFetch(targetUrl, {
          method: 'PATCH',
          body: JSON.stringify({ text: prevMsgText }),
        });
        if (uRes?.comment) {
          const i = state.comments.findIndex((c) => c.id === targetCid);
          if (i >= 0) state.comments[i] = uRes.comment;
        }
      });
    }
    state.editingMessage = null;
    toast('Message updated');
    actions.render(true);
  } catch (err) {
    toast(`Could not save: ${err.message}`);
  } finally {
    savingMessageEdit = false;
  }
}

export async function submitReply(commentId, text) {
  const attList = Array.isArray(state.replyAttachments[commentId])
    ? state.replyAttachments[commentId].filter((a) => a && a.blob).slice(0, 6)
    : [];
  const clean = text.trim() || (attList.length > 0 ? (attList.length > 1 ? `Screenshots (${attList.length})` : 'Screenshot') : '');
  if (!clean || submittingReplies.has(commentId)) return;
  submittingReplies.add(commentId);
  try {
    const q = state.replyQuotes[commentId];
    const fullText = q
      ? `${q.text
          .split('\n')
          .map((line, i) => `> ${i === 0 && q.author ? `${q.author}: ` : ''}${line}`)
          .join('\n')}\n${clean}`
      : clean;
    const res = await apiFetch(`api/comments/${encodeURIComponent(commentId)}/replies`, {
      method: 'POST',
      body: JSON.stringify({ text: fullText, author: state.session?.author, role: state.session?.role }),
    });
    syncVariantGroupsFromResponse(res);
    delete state.replyQuotes[commentId];
    delete state.replyAttachments[commentId];
    if (!state.clearedReplyDraftIds) state.clearedReplyDraftIds = new Set();
    state.clearedReplyDraftIds.add(commentId);
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      const sel = `[data-reply-form="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(commentId) : commentId}"]`;
      document.querySelectorAll(`${sel} textarea, ${sel} input`).forEach((field) => {
        field.value = '';
      });
    }
    let updatedComment = res.comment;
    if (attList.length > 0 && res.reply?.id) {
      for (let ai = 0; ai < attList.length; ai += 1) {
        const att = attList[ai];
        const endpoint =
          ai === 0
            ? `./api/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(res.reply.id)}/shot${projectQueryString('?')}`
            : `./api/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(res.reply.id)}/attachments${projectQueryString('?')}`;
        try {
          const shotResp = await fetch(endpoint, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': att.mime || att.blob.type || 'image/webp' },
            body: att.blob,
          });
          if (shotResp.ok) {
            const shotData = await shotResp.json();
            if (shotData?.comment) updatedComment = shotData.comment;
          }
        } catch {
          // never lose reply text if image upload fails
        }
      }
    }
    const idx = state.comments.findIndex((c) => c.id === commentId);
    if (idx >= 0) state.comments[idx] = updatedComment;
    if (res.lifecycleStatus && res.screenId) {
      state.lifecycles[res.screenId] = { lifecycleStatus: res.lifecycleStatus, author: state.session?.author, updatedAt: updatedComment.updatedAt };
    }
    if (state.distillAvailable && state.session?.role === 'owner' && String(fullText || '').trim().length >= 35 && res.reply?.id && !res.reply.cleanText) {
      markMessageDistilling(`${commentId}:${res.reply.id}`);
    }
    state.lastSyncSig = computeSyncSig(state);
    state.activeCommentId = commentId;
    if (state.commentStatusFilter !== 'all') {
      state.pinnedVisibleCommentIds.add(commentId);
    }
    const scrollElBefore = document.querySelector('.inbox-drawer .drawer-scroll');
    const anchorElBefore =
      scrollElBefore?.querySelector(`[data-reply-form="${CSS.escape(commentId)}"]`) ||
      scrollElBefore?.querySelector(`[data-thread-card="${CSS.escape(commentId)}"]`);
    const anchorOffsetBefore =
      scrollElBefore && anchorElBefore
        ? anchorElBefore.getBoundingClientRect().top - scrollElBefore.getBoundingClientRect().top
        : null;
    actions.render(true);
    if (anchorOffsetBefore !== null) {
      const scrollElAfter = document.querySelector('.inbox-drawer .drawer-scroll');
      const anchorElAfter =
        scrollElAfter?.querySelector(`[data-reply-form="${CSS.escape(commentId)}"]`) ||
        scrollElAfter?.querySelector(`[data-thread-card="${CSS.escape(commentId)}"]`);
      if (scrollElAfter && anchorElAfter) {
        const anchorOffsetAfter = anchorElAfter.getBoundingClientRect().top - scrollElAfter.getBoundingClientRect().top;
        const delta = Math.round(anchorOffsetAfter - anchorOffsetBefore);
        if (Math.abs(delta) > 1) {
          scrollElAfter.scrollTop += delta;
        }
      }
    }
  } finally {
    submittingReplies.delete(commentId);
  }
}

export async function pickThreadDecision(commentId, decisionLabel) {
  const cur = state.comments.find((c) => c.id === commentId);
  if (!cur || !decisionLabel || submittingReplies.has(commentId)) return;
  submittingReplies.add(commentId);
  try {
    const prevStatus = getCommentStatus(cur);
    const scrollElBefore = document.querySelector('.inbox-drawer .drawer-scroll');
    const anchorElBefore =
      scrollElBefore?.querySelector(`[data-reply-form="${CSS.escape(commentId)}"]`) ||
      scrollElBefore?.querySelector(`[data-thread-card="${CSS.escape(commentId)}"]`);
    const anchorOffsetBefore =
      scrollElBefore && anchorElBefore
        ? anchorElBefore.getBoundingClientRect().top - scrollElBefore.getBoundingClientRect().top
        : null;

    const res = await apiFetch(`api/comments/${encodeURIComponent(commentId)}/replies`, {
      method: 'POST',
      body: JSON.stringify({
        text: `Selected **${decisionLabel}**`,
        status: 'in_progress',
        autoDistill: false,
        author: state.session?.author,
        role: state.session?.role,
      }),
    });
    const idx = state.comments.findIndex((c) => c.id === commentId);
    if (idx >= 0 && res?.comment) state.comments[idx] = res.comment;
    syncVariantGroupsFromResponse(res);
    if (res?.lifecycleStatus && res?.screenId) {
      state.lifecycles[res.screenId] = { lifecycleStatus: res.lifecycleStatus, author: state.session?.author, updatedAt: res.comment?.updatedAt };
    }
    state.lastSyncSig = computeSyncSig(state);
    state.activeCommentId = commentId;
    if (state.commentStatusFilter !== 'all') {
      state.pinnedVisibleCommentIds.add(commentId);
    }
    pushUndoAction(`choice ${decisionLabel} (#${cur.number})`, async () => {
      await toggleResolve(commentId, prevStatus, false);
    });
    actions.render(true);
    if (anchorOffsetBefore !== null) {
      const scrollElAfter = document.querySelector('.inbox-drawer .drawer-scroll');
      const anchorElAfter =
        scrollElAfter?.querySelector(`[data-reply-form="${CSS.escape(commentId)}"]`) ||
        scrollElAfter?.querySelector(`[data-thread-card="${CSS.escape(commentId)}"]`);
      if (scrollElAfter && anchorElAfter) {
        const anchorOffsetAfter = anchorElAfter.getBoundingClientRect().top - scrollElAfter.getBoundingClientRect().top;
        const delta = Math.round(anchorOffsetAfter - anchorOffsetBefore);
        if (Math.abs(delta) > 1) scrollElAfter.scrollTop += delta;
      }
    }
    toast(`Selected ${decisionLabel} · moved to In progress (⌘Z undo)`);
  } finally {
    submittingReplies.delete(commentId);
  }
}
