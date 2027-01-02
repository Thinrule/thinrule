import { approvalKey } from '../../threads/drawer.js';
import { exitVariantCompareMode } from '../../compare/variants.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { syncUrl } from '../../navigation/history.js';
import { resolveScreenId } from '../../navigation/screens.js';
import { toggleCleanViewMode } from '../../stage/panels.js';
import { render } from '../../stage/render.js';
import { saveVerdict } from '../../stage/verdict.js';
import { getVerdict } from '../../utils/screen-status.js';
import { VERDICTS } from '../../utils/status.js';
import { triggerZbsCelebration } from '../modals.js';

export async function clickVerdict(e, t, next) {
  const dismiss = t.closest('[data-dismiss-approve-prompt]');
  if (dismiss) {
    state.approvePromptDismissed.add(approvalKey(dismiss.dataset.dismissApprovePrompt));
    render(true);
    return;
  }
  const vBtn = t.closest('[data-set-verdict], [data-approve-screen-prompt]');
  if (vBtn) {
    const vId = vBtn.dataset.setVerdict || 'ok';
    const canonical = resolveScreenId(state.activeScreenId);
    const wasAccepted = getVerdict(canonical) === 'ok';
    state.openPopover = null;
    if (vId === 'clear') {
      await saveVerdict(state.activeScreenId, null, undefined, undefined, null);
      for (const k of Object.keys(state.verdicts)) {
        if (k.startsWith(`${canonical}@`)) delete state.verdicts[k];
      }
      render(true);
      toast('Approval cleared');
      return;
    }
    const vLbl = vId === 'ok' ? 'Screen approved' : VERDICTS.find((x) => x.id === vId)?.label || vId;
    await saveVerdict(state.activeScreenId, vId, undefined, undefined, null);
    if (vId === 'ok' && !wasAccepted) {
      triggerZbsCelebration('approved');
    }
    toast(vLbl);
    return;
  }

  if (t.closest('[data-toggle-clean-view]')) {
    e.stopPropagation();
    if (state.compareMode) {
      exitVariantCompareMode();
      syncUrl();
    }
    toggleCleanViewMode();
    return;
  }
  return next();
}
