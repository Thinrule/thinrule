import { setHardwareAudioVolume } from '../../hardware-audio.js';
import { $, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { render } from '../stage/render.js';
import { saveVerdict } from '../stage/verdict.js';
import { saveMessageEdit, submitReply } from '../threads/reply.js';
import { toggleResolve } from '../threads/resolve.js';
import { autoResizeTextarea } from '../threads/voice.js';
import { applyTokenDraftToStageImmediate, postXrayHighlight, setTokenDraftChange, syncPinnedXrayHighlight, updateTokenImpactDomInPlace } from '../tokens/lazy.js';
import { parseCssColorToRgb, rgbToHex } from '../utils/colors.js';
import { lsLabel } from '../utils/screen-status.js';
import { prioLabel } from '../utils/status.js';

function readTokenControlSpec(el, afterValue) {
  let selectors = [];
  try {
    selectors = JSON.parse(el.dataset.tokenSelectors || '[]');
  } catch {
    selectors = [];
  }
  const id =
    el.dataset.tokenColorPicker ||
    el.dataset.tokenColorText ||
    el.dataset.tokenRangeScrubber ||
    el.dataset.tokenPxInput ||
    '';
  const scope = el.dataset.tokenScope || (el.dataset.tokenName ? 'token' : 'cluster');
  const selector = scope === 'selected' && state.tokenSelectedElement?.selector ? state.tokenSelectedElement.selector : selectors[0] || '';
  return {
    id,
    scope,
    category: el.dataset.tokenCat || 'color',
    property: el.dataset.tokenProp || 'color',
    tokenName: el.dataset.tokenName || '',
    selector,
    selectors,
    before: el.dataset.tokenBefore || '',
    after: afterValue,
    sourceType: el.dataset.tokenSource || (el.dataset.tokenName ? 'token' : 'unbound_hardcoded'),
    fallbackUsageCount: Number(el.dataset.tokenUsage || 0),
  };
}

export function bindInputHandlers() {
  document.addEventListener('mousedown', (e) => {
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('[data-comment-status]')) {
      e.stopPropagation();
    }
  });

  document.addEventListener('change', async (e) => {
    if (e.target.matches('[data-token-color-picker], [data-token-color-text], [data-token-range-scrubber], [data-token-px-input]')) {
      render(true);
      return;
    }
    if (e.target.matches('[data-set-priority]')) {
      await saveVerdict(state.activeScreenId, undefined, e.target.value, undefined);
      toast(`Priority: ${prioLabel(e.target.value)}`);
    } else if (e.target.matches('[data-set-lifecycle]')) {
      await saveVerdict(state.activeScreenId, undefined, undefined, e.target.value);
      toast(`Status: ${lsLabel(e.target.value)}`);
    } else if (e.target.matches('[data-comment-status]')) {
      e.stopPropagation();
      await toggleResolve(e.target.dataset.commentStatus, e.target.value);
    } else if (e.target.id === 'toggle-resolved-vis') {
      state.showResolvedComments = e.target.checked;
      render(true);
    }
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.matches('[data-token-color-picker]')) {
      const val = String(el.value || '').trim();
      const wrap = el.closest('[data-token-row-id]');
      const face = el.parentElement?.querySelector('.tr-color-swatch-face');
      if (face) face.style.background = val;
      const textInp = wrap?.querySelector('[data-token-color-text]');
      if (textInp && textInp !== el) textInp.value = val;
      wrap?.classList.toggle('is-modified', val.toLowerCase() !== String(el.dataset.tokenBefore || '').toLowerCase());
      setTokenDraftChange(readTokenControlSpec(el, val));
      return;
    }
    if (el.matches('[data-token-color-text]')) {
      const val = String(el.value || '').trim();
      const parsed = parseCssColorToRgb(val);
      if (parsed || /^var\(--[a-zA-Z0-9_-]+\)$/.test(val)) {
        const wrap = el.closest('[data-token-row-id]');
        const face = wrap?.querySelector('.tr-color-swatch-face');
        if (face) face.style.background = val;
        const picker = wrap?.querySelector('[data-token-color-picker]');
        if (picker && parsed) picker.value = rgbToHex(parsed.r, parsed.g, parsed.b);
        wrap?.classList.toggle('is-modified', val.toLowerCase() !== String(el.dataset.tokenBefore || '').toLowerCase());
        setTokenDraftChange(readTokenControlSpec(el, val));
      }
      return;
    }
    if (el.matches('[data-token-range-scrubber]')) {
      const px = Math.max(0, Math.min(64, Math.round(Number(el.value) || 0)));
      el.style.setProperty('--attr-min', el.min || '0');
      el.style.setProperty('--attr-max', el.max || '64');
      el.style.setProperty('--control-value', String(px));
      el.setAttribute('aria-valuetext', `${px}px`);
      const wrap = el.closest('[data-token-row-id]');
      const numInp = wrap?.querySelector('[data-token-px-input]');
      if (numInp && numInp !== el) numInp.value = String(px);
      const valStr = `${px}px`;
      wrap?.classList.toggle('is-modified', valStr.toLowerCase() !== String(el.dataset.tokenBefore || '').toLowerCase());
      const deltaChip = wrap?.querySelector('.tr-delta-chip');
      if (deltaChip) deltaChip.textContent = `${el.dataset.tokenBefore || ''} \u2192 ${valStr}`;
      setTokenDraftChange(readTokenControlSpec(el, valStr));
      return;
    }
    if (el.matches('[data-token-px-input]')) {
      const rawNum = Number(el.value);
      if (!Number.isFinite(rawNum)) return;
      const px = Math.max(0, Math.min(64, Math.round(rawNum)));
      const wrap = el.closest('[data-token-row-id]');
      const slider = wrap?.querySelector('[data-token-range-scrubber]');
      if (slider) {
        slider.value = String(px);
        slider.style.setProperty('--control-value', String(px));
        slider.setAttribute('aria-valuetext', `${px}px`);
      }
      const valStr = `${px}px`;
      wrap?.classList.toggle('is-modified', valStr.toLowerCase() !== String(el.dataset.tokenBefore || '').toLowerCase());
      setTokenDraftChange(readTokenControlSpec(el, valStr));
      return;
    }
    if (el.matches('.reply-textarea')) {
      autoResizeTextarea(el);
      if (el.matches('[data-edit-msg-input]') && state.editingMessage) {
        state.editingMessage.draft = el.value;
      }
    }
  });

  let activeScrubRowEl = null;
  document.addEventListener('pointerdown', (e) => {
    const slider = e.target?.closest?.('[data-token-range-scrubber]');
    if (slider) {
      activeScrubRowEl = slider.closest('.tr-scrubber-row');
      activeScrubRowEl?.classList.add('is-scrubbing');
    }
  });
  const clearActiveScrubbingState = () => {
    if (activeScrubRowEl) {
      activeScrubRowEl.classList.remove('is-scrubbing');
      activeScrubRowEl = null;
    }
  };
  document.addEventListener('pointerup', clearActiveScrubbingState);
  document.addEventListener('pointercancel', clearActiveScrubbingState);

  let lastHoveredXrayRow = null;
  document.addEventListener('mouseover', (e) => {
    const row = e.target?.closest?.('[data-xray-payload]');
    if (row === lastHoveredXrayRow) return;
    lastHoveredXrayRow = row || null;
    if (!row) {
      if (state.drawerTab === 'tokens') syncPinnedXrayHighlight();
      return;
    }
    if (state.tokenXrayPinned) return;
    try {
      const payload = JSON.parse(row.dataset.xrayPayload || '{}');
      postXrayHighlight({
        active: true,
        boundSelectors: payload.boundSelectors || [],
        unboundSelectors: payload.unboundSelectors || [],
        label: payload.label || '',
        unboundLabel: payload.unboundLabel || '',
      });
    } catch {
      // ignore malformed payload
    }
  });

  document.addEventListener('mouseout', (e) => {
    if (!lastHoveredXrayRow) return;
    const toEl = e.relatedTarget;
    if (toEl && lastHoveredXrayRow.contains(toEl)) return;
    if (toEl?.closest?.('[data-xray-payload]')) return;
    lastHoveredXrayRow = null;
    if (state.drawerTab === 'tokens') {
      syncPinnedXrayHighlight();
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && state.tokenComparePeekBase) {
      state.tokenComparePeekBase = false;
      applyTokenDraftToStageImmediate();
      updateTokenImpactDomInPlace();
    }
  });

  document.addEventListener('submit', async (e) => {
    const editForm = e.target.closest('[data-edit-msg-form]');
    if (editForm) {
      e.preventDefault();
      await saveMessageEdit();
      return;
    }
    const form = e.target.closest('[data-reply-form]');
    if (!form) return;
    e.preventDefault();
    const input = form.querySelector('textarea, input');
    await submitReply(form.dataset.replyForm, input?.value || '');
  });
}

export function bindPopoverInput() {
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el) return;
    if (el.id === 'studio-audio-vol') {
      setHardwareAudioVolume(Number(el.value || 0) / 100);
      const valEl = el.nextElementSibling;
      if (valEl) valEl.textContent = `${Math.round(Number(el.value || 0))}%`;
    } else if (el.id === 'changes-pop-search') {
      state.changesQuery = String(el.value || '');
      render(true);
      const again = $('changes-pop-search');
      if (again) {
        again.focus();
        again.setSelectionRange(again.value.length, again.value.length);
      }
    }
  });
}
