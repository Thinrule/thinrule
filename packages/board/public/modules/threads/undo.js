import { computeSyncSig } from '../api/events.js';
import { actions } from '../core/actions.js';
import { toast } from '../core/dom.js';
import { state } from '../core/store.js';

let undoRunning = false;

export function pushUndoAction(label, undoFn) {
  if (!label || typeof undoFn !== 'function') return;
  state.undoStack.push({ label, undo: undoFn, ts: Date.now() });
  if (state.undoStack.length > 25) {
    state.undoStack.splice(0, state.undoStack.length - 25);
  }
}

export async function runUndo() {
  if (undoRunning || state.undoStack.length === 0) {
    if (state.undoStack.length === 0) toast('Nothing to undo');
    return;
  }
  const entry = state.undoStack.pop();
  undoRunning = true;
  try {
    await entry.undo();
    state.lastSyncSig = computeSyncSig(state);
    toast(`Undone: ${entry.label}`);
    actions.render(true);
  } catch (err) {
    toast(`Undo failed: ${err.message || 'error'}`);
    actions.render(true);
  } finally {
    undoRunning = false;
  }
}
