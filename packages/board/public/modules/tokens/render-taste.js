import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { getMatchedTasteRulesForKey } from './taste.js';

export function renderTokenTasteRulesInlineHtml(cacheKey, { tokenName = '', component = '', category = '' } = {}) {
  const matched = getMatchedTasteRulesForKey(cacheKey, { tokenName, component, category });
  if (matched.length === 0) {
    return `
      <div class="tr-inline-taste-card is-empty">
        <span class="tr-inline-taste-muted">No taste rules attached to ${esc(tokenName || category || 'this token')} yet · auto-learned from review threads</span>
      </div>
    `;
  }
  return `
    <div class="tr-inline-taste-card" role="region" aria-label="Attached taste rules">
      <div class="tr-inline-taste-head">
        <span>Taste rules</span>
        <span class="mono">${matched.length}</span>
      </div>
      <div class="tr-inline-taste-list">
        ${matched
          .slice(0, 4)
          .map((rule) => {
            const level = String(rule.scopeLevel || rule.level || rule.scope || rule.hierarchy || 'token').toLowerCase();
            const isMistake = /mistake|avoid|anti|bug|never/i.test(String(rule.kind || rule.type || ''));
            const kindLabel = isMistake ? 'Agent mistake' : 'Preference';
            const evidence = Number(rule.evidenceCount || rule.reviews || rule.count || 0);
            const ruleBody = rule.rule || rule.text || rule.summary || '';
            return `
              <div class="tr-taste-rule-row">
                <div class="tr-taste-rule-meta">
                  <span class="tr-taste-level-pill mono">${esc(level)}</span>
                  <span class="tr-taste-kind-pill ${isMistake ? 'is-mistake' : 'is-pref'}">${esc(kindLabel)}</span>
                  ${evidence > 0 ? `<span class="tr-taste-ev mono">${evidence} ${evidence === 1 ? 'review' : 'reviews'}</span>` : ''}
                </div>
                <div class="tr-taste-rule-text">${esc(ruleBody)}</div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderTasteMemoryStatusStripHtml() {
  const ts = state.tasteSummary || {};
  const activeCount = Number(ts.activeCount || (ts.rules || []).length || 0);
  const pendingSignals = Number(ts.pendingSignals || 0);
  const everyN = Math.max(1, Number(ts.distillEveryN || 5));
  const isOwner = state.session?.role === 'owner';
  return `
    <div class="tr-taste-status-strip">
      <span class="tr-taste-status-text mono">
        Taste memory: ${activeCount} active ${activeCount === 1 ? 'rule' : 'rules'} · ${pendingSignals}/${everyN} signals to next auto-distill
      </span>
      ${
        isOwner
          ? `<button type="button" class="tr-taste-distill-btn" data-distill-taste-now="1" ${state.tasteDistilling ? 'disabled' : ''}>
              ${state.tasteDistilling ? 'Synthesizing...' : 'Run synthesis now'}
            </button>`
          : ''
      }
    </div>
  `;
}
