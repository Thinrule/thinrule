import { apiFetch, withProjectParam } from '../../api/client.js';
import { loadState } from '../../core/bootstrap.js';
import { toast } from '../../core/dom.js';
import { getSkinChromeKey } from '../../core/skins.js';
import { CHROME_KEY, preferences } from '../../core/state.js';
import { state } from '../../core/store.js';
import { applyPreviewThemeToIframes } from '../../core/theme.js';
import { render } from '../../stage/render.js';
import { refreshLiveTokensFromStage } from '../../tokens/lazy.js';

export async function clickChanges(e, t, next) {
  if (t.closest('button[data-copy-quality-md]')) {
    try {
      const resp = await fetch(withProjectParam('api/quality-report?format=md'));
      const md = await resp.text();
      await navigator.clipboard.writeText(md);
      toast('Quality report copied (Markdown)');
    } catch {
      toast('Could not copy report');
    }
    return;
  }

  const chgScopeBtn = t.closest('button[data-changes-scope]');
  if (chgScopeBtn) {
    state.changesScope = chgScopeBtn.dataset.changesScope || 'all';
    render(true);
    return;
  }

  const toggleLinkChgBtn = t.closest('[data-toggle-link-change]');
  if (toggleLinkChgBtn) {
    e.stopPropagation();
    const cid = toggleLinkChgBtn.getAttribute('data-toggle-link-change') || '';
    state.linkingChangeCommentId = state.linkingChangeCommentId === cid ? '' : cid;
    render(true);
    return;
  }

  const linkChgOptBtn = t.closest('[data-link-change-id]');
  if (linkChgOptBtn) {
    e.stopPropagation();
    const changeId = linkChgOptBtn.getAttribute('data-link-change-id') || '';
    const cid = linkChgOptBtn.getAttribute('data-link-comment-id') || '';
    if (!changeId || !cid || state.linkingChangeBusy) return;
    state.linkingChangeBusy = true;
    render(true);
    try {
      const res = await apiFetch(`api/comments/${encodeURIComponent(cid)}/linked-changes`, {
        method: 'POST',
        body: JSON.stringify({ changeId, action: 'link' }),
      });
      if (res?.changeEntry) {
        const idx = state.changeLedger.findIndex((x) => x && x.id === res.changeEntry.id);
        if (idx >= 0) state.changeLedger[idx] = res.changeEntry;
        else state.changeLedger.unshift(res.changeEntry);
        toast(`Linked ${res.changeEntry.uid || 'change'} to thread`);
      }
    } catch (err) {
      toast(`Failed to link change: ${err?.message || 'error'}`);
    } finally {
      state.linkingChangeBusy = false;
      render(true);
    }
    return;
  }

  const unlinkChgBtn = t.closest('[data-unlink-change-id]');
  if (unlinkChgBtn) {
    e.stopPropagation();
    const changeId = unlinkChgBtn.getAttribute('data-unlink-change-id') || '';
    const cid = unlinkChgBtn.getAttribute('data-unlink-comment-id') || '';
    if (!changeId || !cid || state.linkingChangeBusy) return;
    state.linkingChangeBusy = true;
    try {
      const res = await apiFetch(`api/comments/${encodeURIComponent(cid)}/linked-changes`, {
        method: 'POST',
        body: JSON.stringify({ changeId, action: 'unlink' }),
      });
      if (res?.changeEntry) {
        const idx = state.changeLedger.findIndex((x) => x && x.id === res.changeEntry.id);
        if (idx >= 0) state.changeLedger[idx] = res.changeEntry;
        toast(`Unlinked ${res.changeEntry.uid || 'change'}`);
      }
    } catch (err) {
      toast(`Failed to unlink change: ${err?.message || 'error'}`);
    } finally {
      state.linkingChangeBusy = false;
      render(true);
    }
    return;
  }

  const openLinkedChgBtn = t.closest('[data-open-linked-change]');
  if (openLinkedChgBtn) {
    e.stopPropagation();
    const ref = openLinkedChgBtn.getAttribute('data-open-linked-change') || '';
    state.changesScope = 'all';
    state.changesQuery = ref;
    state.openPopover = 'changes';
    render(true);
    return;
  }

  const rbBtn = t.closest('button[data-rollback-change]');
  if (rbBtn) {
    const chgId = rbBtn.dataset.rollbackChange;
    if (chgId) {
      try {
        const res = await apiFetch(`api/changes/${encodeURIComponent(chgId)}/rollback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        toast(`Rollback thread ${res.comment?.uid || ''} created`);
        await loadState();
      } catch (err) {
        toast(err?.message || 'Rollback failed');
      }
    }
    return;
  }

  if (t.closest('[data-toggle-chrome]')) {
    state.chrome = state.chrome === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.chrome = state.chrome;
    try {
      preferences.setItem(getSkinChromeKey(state.theme), state.chrome);
      preferences.setItem(CHROME_KEY, state.chrome);
    } catch {
      // ignore storage errors
    }
    render(true);
    return;
  }

  const prevThemeBtn = t.closest('[data-set-preview-theme]');
  if (prevThemeBtn) {
    const nextPt = prevThemeBtn.dataset.setPreviewTheme;
    if (nextPt === 'sync' || nextPt === 'light' || nextPt === 'dark') {
      choosePreviewTheme(nextPt);
    }
    return;
  }
  return next();
}

export function choosePreviewTheme(nextPt) {
  state.openPopover = null;
  state.previewTheme = nextPt;
  try {
    preferences.setItem('thinrule_preview_theme', nextPt);
  } catch {
    // ignore
  }
  applyPreviewThemeToIframes();
  setTimeout(() => {
    refreshLiveTokensFromStage();
    if (state.drawerTab === 'tokens') render(true);
  }, 60);
  render(true);
}
