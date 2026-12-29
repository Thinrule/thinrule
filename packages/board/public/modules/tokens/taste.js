import { apiFetch } from '../api/client.js';
import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { updateTasteSummaryFromPayload } from '../core/token-summary.js';
import { render } from '../stage/render.js';

export async function fetchTasteRulesForContext({ token = '', component = '', route = '', cacheKey = '' } = {}) {
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (component) params.set('component', component);
  if (route) params.set('route', route);
  const qs = params.toString();
  try {
    const res = await apiFetch(`api/taste-rules${qs ? `?${qs}` : ''}`);
    if (res && typeof res === 'object') {
      updateTasteSummaryFromPayload(res);
      if (cacheKey) {
        state.tasteRelevantByKey[cacheKey] = {
          rules: Array.isArray(res.relevant) ? res.relevant : [],
          fetchedAt: Date.now(),
        };
      }
      if (state.drawerTab === 'tokens' || (state.level === 'map' && state.sidebarWorld === 'design_system')) {
        render(state.level === 'inbox');
      }
    }
  } catch {
    // Gracefully handle unavailable taste-rules endpoint
  }
}

export function getMatchedTasteRulesForKey(cacheKey, { tokenName = '', component = '', category = '' } = {}) {
  const cached = state.tasteRelevantByKey[cacheKey];
  if (cached && Array.isArray(cached.rules) && cached.rules.length > 0) {
    return cached.rules;
  }
  const allRules = Array.isArray(state.tasteSummary?.rules) ? state.tasteSummary.rules : [];
  if (allRules.length === 0) return [];
  const tokLower = String(tokenName || '').toLowerCase();
  const compLower = String(component || '').toLowerCase();
  const catLower = String(category || '').toLowerCase();
  return allRules.filter((r) => {
    const hay = `${r.rule || ''} ${r.rationale || ''} ${r.text || ''} ${r.summary || ''} ${r.token || ''} ${(r.tokens || []).join(' ')} ${r.target || ''} ${r.targetLabel || ''} ${r.component || ''} ${(r.components || []).join(' ')} ${r.scopeLevel || ''} ${r.scope || ''} ${r.property || ''} ${(r.tags || []).join(' ')}`.toLowerCase();
    if (tokLower && hay.includes(tokLower)) return true;
    if (compLower && hay.includes(compLower)) return true;
    if (catLower && hay.includes(catLower)) return true;
    return false;
  });
}

export async function triggerTasteDistillNow() {
  if (state.tasteDistilling) return;
  state.tasteDistilling = true;
  render(state.level === 'inbox');
  try {
    const res = await apiFetch('api/taste-rules/distill', { method: 'POST', body: JSON.stringify({}) });
    if (res?.store) {
      updateTasteSummaryFromPayload({ ...res.store, pendingSignals: Number(res.pendingSignals ?? 0) });
    } else if (res) {
      updateTasteSummaryFromPayload({ ...res, pendingSignals: Number(res.pendingSignals ?? 0) });
    }
    state.tasteRelevantByKey = {};
    toast(`Taste memory updated (${state.tasteSummary.activeCount} active rules)`);
  } catch (err) {
    toast(`Taste synthesis failed: ${err.message}`);
  } finally {
    state.tasteDistilling = false;
    render(state.level === 'inbox');
  }
}
