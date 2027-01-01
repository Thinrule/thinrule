import { normalizeLifecyclesMap } from '../utils/status.js';
import { state } from '../core/store.js';
import { $ } from '../core/dom.js';
import { projectQueryString } from './client.js';
import { actions } from '../core/actions.js';

let liveSyncTimer = null;

let liveSyncSource = null;

let liveSyncSourceProject = '';

let liveSyncConnectTimer = null;

let liveSyncBusy = false;

export function computeSyncSig(src) {
  return JSON.stringify([
    src.comments || [],
    src.verdicts || {},
    normalizeLifecyclesMap(src.lifecycles || {}),
    src.priorities || {},
    src.dynamicVariantGroups || [],
    src.variantGroupOverrides || {},
  ]);
}

export async function pollLiveSync() {
  if (liveSyncBusy || document.hidden) return;
  if ($('workspace-shell').classList.contains('hidden')) return;
  if (state.pendingPin || state.editingMessage || actions.isEditingStage()) return;
  liveSyncBusy = true;
  try {
    const resp = await fetch(`./api/state${projectQueryString('?')}`, { credentials: 'same-origin' });
    if (!resp.ok) return;
    const data = await resp.json();
    if (data.projectId && data.projectId !== state.projectId) return;
    if (Number.isFinite(Number(data.latestEventSeq))) {
      state.latestEventSeq = Math.max(Number(state.latestEventSeq || 0), Math.floor(Number(data.latestEventSeq)));
    }
    if (Array.isArray(data.projects)) state.projects = data.projects;
    if (Object.hasOwn(data, 'demoShare') && JSON.stringify(data.demoShare) !== JSON.stringify(state.demoShare)) {
      state.demoShare = data.demoShare || null;
      actions.renderTopbar();
    }
    if (data.release) {
      const incomingRelId = data.release.releaseId || '';
      if (!state.initialReleaseId && incomingRelId) {
        state.initialReleaseId = incomingRelId;
      }
      state.release = data.release;
      if (Array.isArray(data.releaseHistory)) state.releaseHistory = data.releaseHistory;
      if (incomingRelId && state.initialReleaseId && incomingRelId !== state.initialReleaseId) {
        const prevPendingId = state.pendingNewRelease?.releaseId || '';
        state.pendingNewRelease = data.release;
        // Always bust iframe cache immediately so switching to another screen loads fresh index.html/chunks without manual Cmd+R
        if (state.iframeCacheBust !== incomingRelId) {
          state.iframeCacheBust = incomingRelId;
        }
        if (prevPendingId !== incomingRelId) {
          actions.renderTopbar();
        }
      }
    }
    if (data.checksLatest && typeof data.checksLatest === 'object') {
      const prevRunId = state.checksLatest?.run?.runId || '';
      const nextRunId = data.checksLatest?.run?.runId || '';
      const prevBusy = Boolean(state.checksLatest?.inProgress);
      const nextBusy = Boolean(data.checksLatest?.inProgress);
      if (prevRunId !== nextRunId || prevBusy !== nextBusy) {
        state.checksLatest = data.checksLatest;
        if (!nextBusy) state.checksRunning = false;
        actions.renderTopbar();
      }
    }
    if (data.brainContext && typeof data.brainContext === 'object') {
      const prevBrainSig = JSON.stringify(state.brainContext || {});
      const nextBrainSig = JSON.stringify(data.brainContext || {});
      if (prevBrainSig !== nextBrainSig) {
        state.brainContext = data.brainContext;
        actions.renderTopbar();
      }
    }
    const sig = computeSyncSig(data);
    if (sig === state.lastSyncSig) return;
    state.lastSyncSig = sig;

    // Preserve any in-progress reply text if the user is typing
    const activeEl = document.activeElement;
    const replyForm = activeEl?.closest?.('[data-reply-form]');
    const savedReply = replyForm
      ? {
          id: replyForm.dataset.replyForm,
          value: activeEl.value,
          selStart: activeEl.selectionStart,
          selEnd: activeEl.selectionEnd,
        }
      : null;

    const prevCleanKeys = new Set();
    for (const c of state.comments || []) {
      if (c.cleanText && String(c.cleanText).trim()) prevCleanKeys.add(`${c.id}:root`);
      for (const r of c.replies || []) {
        if (r.cleanText && String(r.cleanText).trim()) prevCleanKeys.add(`${c.id}:${r.id}`);
      }
    }

    state.verdicts = data.verdicts || {};
    state.lifecycles = normalizeLifecyclesMap(data.lifecycles || {});
    state.priorities = data.priorities || {};
    state.variantGroupOverrides =
      data.variantGroupOverrides && typeof data.variantGroupOverrides === 'object' && !Array.isArray(data.variantGroupOverrides)
        ? data.variantGroupOverrides
        : {};
    state.dynamicVariantGroups = Array.isArray(data.dynamicVariantGroups) ? data.dynamicVariantGroups : [];
    state.comments = data.comments || [];

    for (const c of state.comments) {
      const rootKey = `${c.id}:root`;
      if (c.cleanText && String(c.cleanText).trim() && !prevCleanKeys.has(rootKey)) {
        actions.markMessageShimmerReveal(rootKey);
      }
      for (const r of c.replies || []) {
        const rk = `${c.id}:${r.id}`;
        if (r.cleanText && String(r.cleanText).trim() && !prevCleanKeys.has(rk)) {
          actions.markMessageShimmerReveal(rk);
        }
      }
    }

    actions.render(state.level === 'inbox');

    if (savedReply) {
      if (state.clearedReplyDraftIds?.has(savedReply.id)) {
        state.clearedReplyDraftIds.delete(savedReply.id);
      } else {
        const nextInput = document.querySelector(`[data-reply-form="${CSS.escape(savedReply.id)}"] textarea, [data-reply-form="${CSS.escape(savedReply.id)}"] input`);
        if (nextInput) {
          nextInput.value = savedReply.value;
          nextInput.focus({ preventScroll: true });
          try {
            nextInput.setSelectionRange(savedReply.selStart, savedReply.selEnd);
          } catch {
            // ignore
          }
        }
      }
    }
  } catch {
    // ignore transient network errors during background poll
  } finally {
    liveSyncBusy = false;
  }
}

export function stopLiveSyncStream() {
  if (liveSyncConnectTimer) {
    clearTimeout(liveSyncConnectTimer);
    liveSyncConnectTimer = null;
  }
  if (liveSyncSource) {
    try {
      liveSyncSource.close();
    } catch {
      // ignore
    }
    liveSyncSource = null;
    liveSyncSourceProject = '';
  }
}

let reconnectDelay = 1000;
function retryStream(project) {
  stopLiveSyncStream();
  liveSyncConnectTimer = setTimeout(() => {
    liveSyncConnectTimer = null;
    if (project === state.projectId) connectLiveSyncStream();
  }, reconnectDelay);
  reconnectDelay = Math.min(30000, reconnectDelay * 2);
}

export function connectLiveSyncStream() {
  if (typeof EventSource === 'undefined') return;
  if ($('workspace-shell')?.classList.contains('hidden')) return;
  const targetProj = String(state.projectId || '').trim();
  if (liveSyncSource && liveSyncSourceProject === targetProj && liveSyncSource.readyState !== 2) {
    return;
  }
  stopLiveSyncStream();
  const params = new URLSearchParams();
  if (targetProj) params.set('project', targetProj);
  if (Number.isFinite(Number(state.latestEventSeq))) {
    params.set('sinceSeq', String(Math.max(0, Math.floor(Number(state.latestEventSeq)))));
  }
  const qs = params.toString() ? `?${params.toString()}` : '';
  try {
    const es = new EventSource(`./api/events${qs}`, { withCredentials: true });
    liveSyncSource = es;
    liveSyncSourceProject = targetProj;
    es.addEventListener('open', () => { if (es === liveSyncSource) reconnectDelay = 1000; });
    es.addEventListener('error', () => {
      if (es === liveSyncSource) retryStream(targetProj);
    });
    const onLiveEvent = () => {
      if (es !== liveSyncSource || targetProj !== state.projectId) return;
      if ($('workspace-shell')?.classList.contains('hidden')) return;
      pollLiveSync();
    };
    es.addEventListener('thread.created', onLiveEvent);
    es.addEventListener('thread.replied', onLiveEvent);
    es.addEventListener('thread.merged', onLiveEvent);
    es.addEventListener('thread.updated', onLiveEvent);
    es.addEventListener('message', onLiveEvent);
  } catch {
    retryStream(targetProj);
  }
}

export function scheduleLiveSyncStreamAfterLoad() {
  if (liveSyncConnectTimer) {
    clearTimeout(liveSyncConnectTimer);
    liveSyncConnectTimer = null;
  }
  const arm = () => {
    if (liveSyncConnectTimer) clearTimeout(liveSyncConnectTimer);
    liveSyncConnectTimer = setTimeout(() => {
      liveSyncConnectTimer = null;
      connectLiveSyncStream();
    }, 1300);
  };
  if (document.readyState === 'complete') {
    arm();
  } else {
    window.addEventListener('load', arm, { once: true });
  }
}

export function startLiveSync() {
  if (liveSyncTimer) clearInterval(liveSyncTimer);
  liveSyncTimer = setInterval(pollLiveSync, 4000);
  scheduleLiveSyncStreamAfterLoad();
}
