import { apiFetch } from '../api/client.js';
import { actions } from '../core/actions.js';
import { state } from '../core/store.js';
import { pushUndoAction } from '../threads/undo.js';
import { lsLabel, verdictLabel } from '../utils/screen-status.js';
import { prioLabel } from '../utils/status.js';

export async function saveVerdict(screenId, verdict, priority, lifecycleStatus, presetId = null, recordUndo = true) {
  const key = presetId ? `${screenId}@${presetId}` : screenId;
  const prevVerdict = state.verdicts[key]?.verdict ?? null;
  const prevPriority = state.priorities[screenId]?.priority ?? undefined;
  const prevLifecycle = state.lifecycles[screenId]?.lifecycleStatus ?? undefined;

  const payload = { screenId, author: state.session?.author };
  if (presetId) payload.presetId = presetId;
  if (verdict !== undefined) payload.verdict = verdict;
  if (priority !== undefined) payload.priority = priority;
  if (lifecycleStatus !== undefined) payload.lifecycleStatus = lifecycleStatus;
  const res = await apiFetch('api/verdict', { method: 'POST', body: JSON.stringify(payload) });
  const targetVerdictKey = res.verdictKey || key;
  if (res.verdict === null) {
    delete state.verdicts[targetVerdictKey];
  } else if (res.verdict) {
    state.verdicts[targetVerdictKey] = { verdict: res.verdict, author: state.session?.author, updatedAt: res.updatedAt };
  }
  if (res.priority) {
    state.priorities[screenId] = { priority: res.priority, author: state.session?.author, updatedAt: res.updatedAt };
  }
  if (res.lifecycleStatus) {
    state.lifecycles[screenId] = { lifecycleStatus: res.lifecycleStatus, author: state.session?.author, updatedAt: res.updatedAt };
  }
  if (recordUndo) {
    const label = verdict !== undefined
      ? `verdict (${verdictLabel(verdict)})`
      : lifecycleStatus !== undefined
        ? `screen status (${lsLabel(lifecycleStatus)})`
        : `priority (${prioLabel(priority)})`;
    pushUndoAction(label, async () => {
      await saveVerdict(
        screenId,
        verdict !== undefined ? prevVerdict : undefined,
        priority !== undefined ? prevPriority : undefined,
        lifecycleStatus !== undefined ? prevLifecycle : undefined,
        presetId,
        false
      );
    });
  }
  actions.render(true);
}
