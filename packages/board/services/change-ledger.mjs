import crypto from 'node:crypto';

function createChangeLedger(state) {
  function recordChangeLedgerEntry(entry) {
    if (!entry || typeof entry !== 'object') return null;
    if (!Array.isArray(state.changeLedger)) state.changeLedger = [];
    if (entry.replyId && state.changeLedger.some((x) => x && x.replyId === entry.replyId)) {
      return state.changeLedger.find((x) => x && x.replyId === entry.replyId) || null;
    }
    const maxSeq = state.changeLedger.reduce((m, x) => Math.max(m, Number(x?.seq || 0)), 0);
    const seq = maxSeq + 1;
    const rec = {
      id: `chg_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      seq,
      uid: `CHG-${seq}`,
      kind: String(entry.kind || 'delivery'),
      screenId: String(entry.screenId || ''),
      screenTitle: String(entry.screenTitle || entry.screenId || ''),
      commentId: String(entry.commentId || ''),
      commentUid: String(entry.commentUid || ''),
      replyId: String(entry.replyId || ''),
      title: String(entry.title || 'UI change').slice(0, 120),
      where: String(entry.where || '').slice(0, 180),
      whatWas: String(entry.whatWas || '').slice(0, 420),
      whatChanged: String(entry.whatChanged || '').slice(0, 480),
      why: String(entry.why || '').slice(0, 260),
      components: Array.isArray(entry.components)
        ? Array.from(new Set(entry.components.map((v) => String(v || '').trim()).filter(Boolean))).slice(0, 20)
        : [],
      affectedScreens: Array.isArray(entry.affectedScreens)
        ? entry.affectedScreens
            .filter((s) => s && s.screenId)
            .map((s) => ({ screenId: String(s.screenId), title: String(s.title || s.screenId) }))
            .slice(0, 30)
        : [],
      beforeShotUrl: String(entry.beforeShotUrl || ''),
      afterShotUrl: String(entry.afterShotUrl || ''),
      releaseId: String(entry.releaseId || ''),
      appHeadSha: String(entry.appHeadSha || ''),
      author: String(entry.author || 'Agent').slice(0, 64),
      createdAt: String(entry.createdAt || new Date().toISOString()),
    };
    state.changeLedger.push(rec);
    return rec;
  }

  function recordQualitySnapshot(scoreReport, { note = 'Auto snapshot', force = false } = {}) {
    if (!scoreReport || typeof scoreReport !== 'object') return null;
    if (!Array.isArray(state.qualitySnapshots)) state.qualitySnapshots = [];
    const latest = state.qualitySnapshots[0] || null;
    const scoreVal = Number(scoreReport.score ?? scoreReport.overall ?? 0);
    if (!force && latest && latest.overall === scoreVal && latest.releaseId === (scoreReport.releaseId || '')) {
      return latest;
    }
    const snap = {
      id: `qsnap_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      overall: scoreVal,
      score: scoreVal,
      grade: String(scoreReport.grade || 'D'),
      releaseId: String(scoreReport.releaseId || ''),
      note: String(note || 'Snapshot').replace(/\u2014/g, '-').slice(0, 120),
      axes: scoreReport.axes
        ? Object.fromEntries(
            Object.entries(scoreReport.axes).map(([k, v]) => [k, v?.score ?? null])
          )
        : {},
      createdAt: new Date().toISOString(),
    };
    state.qualitySnapshots.unshift(snap);
    if (state.qualitySnapshots.length > 24) {
      state.qualitySnapshots.length = 24;
    }
    return snap;
  }

  return { recordChangeLedgerEntry, recordQualitySnapshot };
}

export { createChangeLedger };
