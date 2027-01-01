import { apiFetch } from '../../api/client.js';
import { openMcpAccessModal } from '../../api/session.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { getActivePreset, resolveScreenId } from '../../navigation/screens.js';
import { copyStandaloneDemoLink } from '../../stage/demo-link.js';
import { render } from '../../stage/render.js';
import { renderTopbar } from '../../stage/topbar.js';
import { closeThreadHistoryModal } from '../../threads/history.js';
import { getCommentUid } from '../../utils/status.js';
import { openFaultLogModal } from '../modals.js';

export async function clickDialogs(e, t, next) {
  if (t.closest('[data-close-thread-history-modal]')) {
    closeThreadHistoryModal();
    return;
  }
  const demoButton = t.closest('[data-copy-demo-link]');
  if (demoButton) {
    await copyStandaloneDemoLink(demoButton.dataset.copyDemoLink);
    return;
  }
  if (t.closest('[data-open-mcp-modal]:not([commandfor])')) {
    state.openPopover = null;
    renderTopbar();
    await openMcpAccessModal();
    return;
  }

  if (t.closest('[data-open-fault-log-modal]')) {
    state.openPopover = null;
    renderTopbar();
    await openFaultLogModal();
    return;
  }

  const reqStatesBtn = t.closest('[data-request-missing-states]');
  if (reqStatesBtn && state.session?.role === 'owner') {
    e.stopPropagation();
    const targetSid = reqStatesBtn.dataset.requestMissingStates;
    const sc = state.screens.find((s) => s.id === targetSid);
    const audit = sc?.stateAudit;
    if (!sc || !audit || audit.status !== 'incomplete') return;
    const existing = state.comments.find(
      (c) =>
        resolveScreenId(c.screenId) === sc.id &&
        c.status !== 'resolved' &&
        (c.componentKey === 'ux-states-gap' || /missing\s+ux\s+states|add\s+states:/i.test(String(c.title || c.text || '')))
    );
    if (existing) {
      state.activeCommentId = existing.id;
      state.hideRightDrawer = false;
      render(true);
      toast(`Open UX states task already exists (${getCommentUid(existing)})`);
      return;
    }
    const missingLabels = Array.isArray(audit.missingLabels) && audit.missingLabels.length > 0 ? audit.missingLabels : audit.missingStates || [];
    const presentLabels = Array.isArray(audit.presentLabels) ? audit.presentLabels : [];
    const stateWord = missingLabels.length === 1 ? 'state' : 'states';
    const bodyText = `Add missing ${missingLabels.join(', ')} ${stateWord} for "${sc.title}"${
      presentLabels.length > 0 ? ` (currently covers ${presentLabels.join(', ')})` : ''
    }.`;
    try {
      const res = await apiFetch('api/comments', {
        method: 'POST',
        body: JSON.stringify({
          screenId: sc.id,
          pinX: 50,
          pinY: 8,
          pinW: 0,
          pinH: 0,
          componentKey: 'ux-states-gap',
          title: `Add states: ${missingLabels.join(', ')}`.slice(0, 96),
          text: bodyText,
          stageMode: 'live',
          liveSource: 'app',
          presetId: getActivePreset(sc)?.id || '',
          bucket: 'live',
          author: state.session?.author,
          role: state.session?.role,
          autoDistill: false,
        }),
      });
      if (res?.comment) {
        state.comments.push(res.comment);
        state.activeCommentId = res.comment.id;
        state.hideRightDrawer = false;
        render(true);
        toast(`Created agent task: ${getCommentUid(res.comment)}`);
      }
    } catch (err) {
      toast(`Failed to create task: ${err?.message || 'error'}`);
    }
    return;
  }
  return next();
}
