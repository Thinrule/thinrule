function createDuplicates(ctx) {
  function extractGroupIdsFromComment(comment) {
    const out = new Set();
    if (!comment || typeof comment !== 'object') return out;
    const texts = [comment.text, comment.cleanText, comment.productText, comment.nextAction];
    for (const r of Array.isArray(comment.replies) ? comment.replies : []) {
      if (!r) continue;
      texts.push(r.text, r.cleanText, r.productText, r.nextAction);
    }
    const re = /[?&]group=([a-zA-Z0-9_-]+)/g;
    for (const raw of texts) {
      const str = String(raw || '');
      if (!str.includes('group=')) continue;
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(str)) !== null) {
        if (m[1]) out.add(m[1]);
      }
    }
    return out;
  }

  function formatStoreCommentUid(store, c) {
    if (!c) return '';
    if (c.uid) return String(c.uid);
    const prefix = store?.cfg?.uidPrefix || 'TR';
    const num = Number(c.seq || c.number || 0);
    return num > 0 ? `${prefix}-${num}` : String(c.id || '');
  }

  function isPairDismissed(a, b) {
    if (!a || !b) return false;
    const da = Array.isArray(a.dismissedDuplicates) ? a.dismissedDuplicates : [];
    const db = Array.isArray(b.dismissedDuplicates) ? b.dismissedDuplicates : [];
    return da.includes(b.id) || db.includes(a.id);
  }

  function boxesIoU(a, b) {
    const ax1 = Number(a?.pinX || 0);
    const ay1 = Number(a?.pinY || 0);
    const aw = Number(a?.pinW || 0);
    const ah = Number(a?.pinH || 0);
    const bx1 = Number(b?.pinX || 0);
    const by1 = Number(b?.pinY || 0);
    const bw = Number(b?.pinW || 0);
    const bh = Number(b?.pinH || 0);
    if (aw < 2 || ah < 2 || bw < 2 || bh < 2) return 0;
    const ix1 = Math.max(ax1, bx1);
    const iy1 = Math.max(ay1, by1);
    const ix2 = Math.min(ax1 + aw, bx1 + bw);
    const iy2 = Math.min(ay1 + ah, by1 + bh);
    const iw = Math.max(0, ix2 - ix1);
    const ih = Math.max(0, iy2 - iy1);
    const inter = iw * ih;
    if (inter <= 0) return 0;
    const union = aw * ah + bw * bh - inter;
    return union > 0 ? inter / union : 0;
  }

  function findDeterministicActiveDuplicates(store, comment) {
    if (!store || !comment || comment.bucket === 'claude-archive' || comment.status === 'resolved' || comment.parentCommentId) {
      return [];
    }
    const comments = Array.isArray(store.state?.comments) ? store.state.comments : [];
    const myCanonScreen = store.resolveCanonicalScreenId(comment.screenId) || comment.screenId;
    const myGroups = extractGroupIdsFromComment(comment);
    const myCompKey = String(comment.componentKey || '').trim();
    const hasSpecificCompKey = Boolean(myCompKey && !myCompKey.endsWith(':frame'));
    const out = [];
    const seen = new Set();

    for (const other of comments) {
      if (!other || other.id === comment.id || other.bucket === 'claude-archive' || other.status === 'resolved' || other.parentCommentId) {
        continue;
      }
      if (isPairDismissed(comment, other)) continue;
      let reason = '';
      const otherGroups = extractGroupIdsFromComment(other);
      for (const gid of myGroups) {
        if (otherGroups.has(gid)) {
          reason = `Both threads reference the same variant group (${gid})`;
          break;
        }
      }
      if (!reason) {
        const otherCanonScreen = store.resolveCanonicalScreenId(other.screenId) || other.screenId;
        if (myCanonScreen && myCanonScreen === otherCanonScreen) {
          const otherCompKey = String(other.componentKey || '').trim();
          if (hasSpecificCompKey && otherCompKey && otherCompKey === myCompKey) {
            reason = `Both threads target the same element (${myCompKey})`;
          } else if (boxesIoU(comment, other) >= 0.45) {
            reason = 'Both threads highlight the same region on screen';
          }
        }
      }
      if (reason && !seen.has(other.id)) {
        seen.add(other.id);
        out.push({
          commentId: other.id,
          uid: formatStoreCommentUid(store, other),
          screenId: store.resolveCanonicalScreenId(other.screenId) || other.screenId,
          title: String(other.title || String(other.cleanText || other.text || '').slice(0, 80)).replaceAll('\u2014', '-').trim(),
          status: other.status || 'open',
          reason,
          confidence: 'high',
          source: 'rule',
        });
      }
    }
    return out.slice(0, 4);
  }

  function computePossibleDuplicatesForComment(store, comment) {
    if (!store || !comment || comment.bucket === 'claude-archive' || comment.status === 'resolved' || comment.parentCommentId) {
      return [];
    }
    const byId = new Map();
    for (const d of findDeterministicActiveDuplicates(store, comment)) {
      byId.set(d.commentId, d);
    }
    const stored = Array.isArray(comment.duplicateSignals) ? comment.duplicateSignals : [];
    const comments = Array.isArray(store.state?.comments) ? store.state.comments : [];
    for (const sig of stored) {
      if (!sig || !sig.commentId || byId.has(sig.commentId)) continue;
      const other = comments.find((x) => x && x.id === sig.commentId);
      if (!other || other.id === comment.id || other.bucket === 'claude-archive' || other.status === 'resolved' || other.parentCommentId) {
        continue;
      }
      if (isPairDismissed(comment, other)) continue;
      byId.set(other.id, {
        commentId: other.id,
        uid: formatStoreCommentUid(store, other),
        screenId: store.resolveCanonicalScreenId(other.screenId) || other.screenId,
        title: String(other.title || String(other.cleanText || other.text || '').slice(0, 80)).replaceAll('\u2014', '-').trim(),
        status: other.status || 'open',
        reason: String(sig.reason || 'Similar task in another open thread').replaceAll('\u2014', '-').trim(),
        confidence: sig.confidence === 'high' ? 'high' : 'medium',
        source: sig.source === 'rule' ? 'rule' : 'ai',
      });
    }
    return Array.from(byId.values()).slice(0, 4);
  }

  return { formatStoreCommentUid, isPairDismissed, computePossibleDuplicatesForComment };
}

export { createDuplicates };
