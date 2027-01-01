import { buildDevParityBrief, clearFrameHighlights, highlightBlockInFrames, renderAllBlockOverlays } from '../../../dev-parity.js';
import { apiFetch } from '../../api/client.js';
import { saveDevBlockVerdict, saveDevScope, setDevCompareLayout, toggleDevCompareMode } from '../../compare/dev-mode.js';
import { getActiveDevCompareIframes, resetDevParityDiffState, runLiveDevParityScan, scheduleLiveDevParityScan } from '../../compare/dev-parity.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { getScreen } from '../../navigation/screens.js';
import { render } from '../../stage/render.js';

export async function clickDevCompare(e, t, next) {
  if (t.closest('[data-toggle-dev-compare]')) {
    e.stopPropagation();
    state.openPopover = null;
    toggleDevCompareMode();
    return;
  }

  const devLayoutBtn = t.closest('[data-dev-compare-layout]');
  if (devLayoutBtn) {
    e.stopPropagation();
    setDevCompareLayout(devLayoutBtn.dataset.devCompareLayout);
    return;
  }

  const devScopeBtn = t.closest('[data-set-dev-scope]');
  if (devScopeBtn) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    if (sc && devScopeBtn.dataset.setDevScope) {
      await saveDevScope(sc.id, devScopeBtn.dataset.setDevScope);
    }
    return;
  }

  const devDataModeBtn = t.closest('[data-set-dev-data-mode]');
  if (devDataModeBtn) {
    e.stopPropagation();
    const nextMode = devDataModeBtn.dataset.setDevDataMode;
    if (nextMode) {
      const data = await apiFetch('api/dev-parity/target', {
        method: 'POST',
        body: JSON.stringify({ dataMode: nextMode }),
      });
      if (data?.devParity) state.devParity = data.devParity;
      resetDevParityDiffState();
      toast(nextMode === 'golden_seed' ? 'Switched Dev to Golden 1:1' : 'Switched Dev to Mock data');
      render(false);
      scheduleLiveDevParityScan(getScreen(state.activeScreenId), 450, true);
    }
    return;
  }

  const focusBlockBtn = t.closest('[data-focus-parity-block]');
  if (focusBlockBtn) {
    e.stopPropagation();
    const key = focusBlockBtn.dataset.focusParityBlock;
    state.devParitySelectedBlock = state.devParitySelectedBlock === key ? '' : key;
    const { designDoc, devDoc } = getActiveDevCompareIframes();
    const item = state.devParityDiff?.items?.find((x) => x.key === state.devParitySelectedBlock) || null;
    if (item) highlightBlockInFrames(designDoc, devDoc, item, { scroll: true, locale: state.locale });
    else {
      clearFrameHighlights(designDoc);
      clearFrameHighlights(devDoc);
    }
    render(true);
    return;
  }

  const verdictBlockBtn = t.closest('[data-set-block-verdict]');
  if (verdictBlockBtn) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    const blockKey = verdictBlockBtn.dataset.blockKey;
    const verdict = verdictBlockBtn.dataset.setBlockVerdict;
    if (sc && blockKey && verdict) {
      await saveDevBlockVerdict(sc.id, blockKey, verdict);
    }
    return;
  }

  const saveReasonBtn = t.closest('[data-save-block-reason]');
  if (saveReasonBtn) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    const blockKey = saveReasonBtn.dataset.saveBlockReason;
    const input = document.querySelector(`[data-block-reason-input="${CSS.escape(blockKey)}"]`);
    const existing = state.devParity?.blockVerdicts?.[sc?.id]?.[blockKey];
    if (sc && blockKey && existing?.verdict) {
      await saveDevBlockVerdict(sc.id, blockKey, existing.verdict, input ? input.value : '');
      toast('Arbitration note saved');
    }
    return;
  }

  const clearVerdictBtn = t.closest('[data-clear-block-verdict]');
  if (clearVerdictBtn) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    const blockKey = clearVerdictBtn.dataset.clearBlockVerdict;
    if (sc && blockKey) {
      await saveDevBlockVerdict(sc.id, blockKey, 'clear', '');
    }
    return;
  }

  if (t.closest('[data-rescan-dev-parity]')) {
    e.stopPropagation();
    runLiveDevParityScan(getScreen(state.activeScreenId), { rescanAfterSettle: true });
    return;
  }

  if (t.closest('[data-toggle-parity-overlay]')) {
    e.stopPropagation();
    state.devParityOverlay = !state.devParityOverlay;
    const { designDoc, devDoc } = getActiveDevCompareIframes();
    renderAllBlockOverlays(designDoc, devDoc, state.devParityDiff, state.devParityOverlay);
    render(true);
    return;
  }

  if (t.closest('[data-copy-dev-brief]')) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    if (!state.devParityDiff?.ready || state.devParityScanning || state.devParityScanScreenId !== sc?.id) {
      toast('Wait for semantic block scan to finish');
      return;
    }
    const brief = buildDevParityBrief({
      sc,
      devParity: state.devParity,
      diffResult: state.devParityDiff,
      viewportW: state.viewportW || 1440,
      locale: state.locale,
    });
    if (brief) {
      try {
        await navigator.clipboard.writeText(brief);
        state.devBriefCopied = true;
        toast('Dev handoff brief copied');
        render(true);
        setTimeout(() => {
          state.devBriefCopied = false;
          render(true);
        }, 1800);
      } catch {
        toast('Could not copy to clipboard');
      }
    }
    return;
  }
  return next();
}
