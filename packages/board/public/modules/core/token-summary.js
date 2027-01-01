import { state } from './store.js';

export function getLiveTokensSignature(tokens) {
  const audit = state.tokenAudit;
  const tokSig = (tokens || []).map((t) => `${t.name}=${t.value}:${t.usageCount || 0}`).join('|');
  const outSig = (audit?.unboundOutliers || []).map((o) => `${o.id}:${o.count}`).join('|');
  return `${audit?.mode || ''}|${tokSig}|${outSig}`;
}

export function updateTasteSummaryFromPayload(data) {
  if (!data || typeof data !== 'object') return;
  const rules = Array.isArray(data.rules) ? data.rules : state.tasteSummary.rules || [];
  const candidates = Array.isArray(data.candidates) ? data.candidates : state.tasteSummary.candidates || [];
  state.tasteSummary = {
    activeCount: Number(data.activeCount ?? rules.length ?? 0),
    candidatesCount: Number(data.candidatesCount ?? candidates.length ?? 0),
    pendingSignals: Number(data.pendingSignals ?? state.tasteSummary.pendingSignals ?? 0),
    distillEveryN: Number(data.distillEveryN ?? state.tasteSummary.distillEveryN ?? 5),
    rules,
    candidates,
    lastDistilledAt: data.lastDistilledAt ?? state.tasteSummary.lastDistilledAt ?? null,
  };
}
