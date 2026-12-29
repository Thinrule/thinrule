import { getTokenLab, loadTokenLab } from '../../tokens/lazy.js';

// Preserve the original priority, including controls nested in a token row.
// Stop propagation in the event turn, even when the chunk is still cold.
const controls = [
  ['token-stage-mode'],
  ['token-compare-toggle'],
  ['token-filter'],
  ['toggle-unbound-expand'],
  ['refresh-token-audit'],
  ['token-inspect-el'],
  ['toggle-default-scope'],
  ['clear-selected-element'],
  ['snap-outlier', true],
  ['toggle-change-scope', true],
  ['reset-token-change', true],
  ['select-token-row'],
  ['toggle-xray-pin'],
  ['send-token-diff'],
  ['copy-token-css'],
  ['reset-token-draft'],
  ['distill-taste-now'],
  ['verify-token-diff', true],
  ['toggle-verify-details', true],
];
const rowControls = 'input, button[data-snap-outlier], button[data-reset-token-change], button[data-toggle-change-scope]';

export async function clickTokens(e, t, next) {
  for (const [action, stop] of controls) {
    const control = t.closest(`[data-${action}]`);
    if (!control || (action === 'select-token-row' && t.closest(rowControls))) continue;
    if (stop) e.stopPropagation();
    const lab = getTokenLab() ?? await loadTokenLab();
    return lab.tokenActions[action](control);
  }
  return next();
}
