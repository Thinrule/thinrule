import { atomicWriteJson } from './backups.mjs';

function createCommentIds({ state, cfg, ephemeral, storageAdapter, statePath }) {
  function ensureCommentUids() {
    const live = (state.comments || []).filter((c) => c && c.bucket !== 'claude-archive');
    let maxSeq = 0;
    for (const c of live) {
      const n = Number(c.seq);
      if (Number.isInteger(n) && n > maxSeq) maxSeq = n;
    }
    const missing = live
      .filter((c) => !Number.isInteger(Number(c.seq)) || Number(c.seq) <= 0 || !c.uid)
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id || '').localeCompare(String(b.id || '')));
    if (missing.length === 0) return false;
    for (const c of missing) {
      if (!Number.isInteger(Number(c.seq)) || Number(c.seq) <= 0) {
        maxSeq += 1;
        c.seq = maxSeq;
      }
      if (!c.uid) {
        c.uid = `${cfg.uidPrefix}-${c.seq}`;
      }
    }
    if (!ephemeral) {
      if (storageAdapter && typeof storageAdapter.writeState === 'function') {
        void storageAdapter.writeState(cfg.id, state);
      } else {
        atomicWriteJson(statePath, state);
      }
    }
    return true;
  }

  ensureCommentUids();

  function nextCommentUid() {
    const live = (state.comments || []).filter((c) => c && c.bucket !== 'claude-archive');
    let maxSeq = 0;
    for (const c of live) {
      const n = Number(c.seq);
      if (Number.isInteger(n) && n > maxSeq) maxSeq = n;
    }
    const seq = maxSeq + 1;
    return { seq, uid: `${cfg.uidPrefix}-${seq}` };
  }

  function findComment(ref) {
    const key = String(ref || '').trim();
    if (!key) return null;
    const upper = key.toUpperCase();
    return (state.comments || []).find(
      (c) => c && (c.id === key || (c.uid && String(c.uid).toUpperCase() === upper))
    ) || null;
  }

  return { nextCommentUid, findComment };
}

export { createCommentIds };
