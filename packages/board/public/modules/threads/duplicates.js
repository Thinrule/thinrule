import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { resolveScreenId } from '../navigation/screens.js';
import { findVariantGroupById } from '../navigation/variants.js';
import { getCommentDisplayTitle } from '../utils/comments.js';
import { formatComponentTargetLabel, getCommentStatus, getCommentUid } from '../utils/status.js';

function extractCommentGroupIdsClient(c) {
  const out = new Set();
  if (!c) return out;
  const texts = [c.text, c.cleanText, c.productText, c.nextAction];
  for (const r of Array.isArray(c.replies) ? c.replies : []) {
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

function isDuplicatePairDismissedClient(a, b) {
  const da = Array.isArray(a?.dismissedDuplicates) ? a.dismissedDuplicates : [];
  const db = Array.isArray(b?.dismissedDuplicates) ? b.dismissedDuplicates : [];
  return da.includes(b?.id) || db.includes(a?.id);
}

function clientBoxesIoU(a, b) {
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
  const inter = Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1);
  if (inter <= 0) return 0;
  const union = aw * ah + bw * bh - inter;
  return union > 0 ? inter / union : 0;
}

function getClientActiveDuplicates(c) {
  if (!c || c.bucket === 'claude-archive' || getCommentStatus(c) === 'resolved' || c.parentCommentId) return [];
  const activeScreenIds = new Set((state.screens || []).map((s) => s.id));
  const myCanonSid = resolveScreenId(c.screenId) || c.screenId;
  const myGroups = extractCommentGroupIdsClient(c);
  const myCompKey = String(c.componentKey || '').trim();
  const LAYOUT_WRAPPER_RE = /(?:^|[:/.\s])(?:SidebarInset|SidebarProvider|Sidebar|AppShell|PageLayout|MainLayout|RootLayout)$/i;
  const hasSpecificComp = Boolean(myCompKey && !myCompKey.endsWith(':frame') && !LAYOUT_WRAPPER_RE.test(myCompKey));
  const byId = new Map();

  for (const other of state.comments || []) {
    if (!other || other.id === c.id || other.bucket === 'claude-archive' || getCommentStatus(other) === 'resolved' || other.parentCommentId) {
      continue;
    }
    if (isDuplicatePairDismissedClient(c, other)) continue;
    const otherCanonSid = resolveScreenId(other.screenId) || other.screenId;
    if (!otherCanonSid || !activeScreenIds.has(otherCanonSid)) continue;
    if (c.textEdit && other.textEdit) {
      const b1 = String(c.textEdit.before || '').replace(/\s+/g, ' ').trim();
      const b2 = String(other.textEdit.before || '').replace(/\s+/g, ' ').trim();
      if (b1 && b2 && b1 !== b2) continue;
    }
    let reason = '';
    let sharedGroupId = '';
    const otherGroups = extractCommentGroupIdsClient(other);
    for (const gid of myGroups) {
      if (otherGroups.has(gid)) {
        sharedGroupId = gid;
        reason = `Both threads reference variant group (${gid})`;
        break;
      }
    }
    if (!reason && myCanonSid && myCanonSid === otherCanonSid) {
      const otherCompKey = String(other.componentKey || '').trim();
      if (hasSpecificComp && otherCompKey && otherCompKey === myCompKey) {
        reason = `Same screen and component (${formatComponentTargetLabel(myCompKey)})`;
      } else if (clientBoxesIoU(c, other) >= 0.45) {
        reason = 'Overlapping region on this screen';
      }
    }
    if (reason) {
      byId.set(other.id, { target: other, canonSid: otherCanonSid, reason, source: 'rule', sharedGroupId });
    }
  }

  for (const sig of Array.isArray(c.duplicateSignals) ? c.duplicateSignals : []) {
    if (!sig || !sig.commentId || byId.has(sig.commentId)) continue;
    const other = (state.comments || []).find(
      (x) => x && x.id === sig.commentId && x.id !== c.id && x.bucket !== 'claude-archive' && getCommentStatus(x) !== 'resolved' && !x.parentCommentId
    );
    if (!other || isDuplicatePairDismissedClient(c, other)) continue;
    const otherCanonSid = resolveScreenId(other.screenId) || other.screenId;
    if (!otherCanonSid || !activeScreenIds.has(otherCanonSid)) continue;
    byId.set(other.id, {
      target: other,
      canonSid: otherCanonSid,
      reason: String(sig.reason || 'Similar open thread'),
      source: sig.source === 'rule' ? 'rule' : 'ai',
      sharedGroupId: '',
    });
  }

  return Array.from(byId.values()).slice(0, 3);
}

function pickCanonicalMergeTarget(c, other, sharedGroupId = '') {
  const cSid = resolveScreenId(c.screenId) || c.screenId;
  const oSid = resolveScreenId(other.screenId) || other.screenId;
  if (sharedGroupId) {
    const vg = findVariantGroupById(sharedGroupId);
    const hosts = Array.isArray(vg?.hostScreenIds) ? vg.hostScreenIds : [];
    const cIsHost = hosts.includes(cSid);
    const oIsHost = hosts.includes(oSid);
    if (cIsHost && !oIsHost) return c;
    if (oIsHost && !cIsHost) return other;
  }
  const cSc = (state.screens || []).find((s) => s.id === cSid);
  const oSc = (state.screens || []).find((s) => s.id === oSid);
  const cHasVg = Boolean(cSc?.attachedVariantGroup || cSc?.variantGroup);
  const oHasVg = Boolean(oSc?.attachedVariantGroup || oSc?.variantGroup);
  if (cHasVg && !oHasVg) return c;
  if (oHasVg && !cHasVg) return other;
  const cMsgs = 1 + (Array.isArray(c.replies) ? c.replies.length : 0);
  const oMsgs = 1 + (Array.isArray(other.replies) ? other.replies.length : 0);
  if (cMsgs !== oMsgs) return cMsgs > oMsgs ? c : other;
  return Number(c.seq || c.number || 0) <= Number(other.seq || other.number || 0) ? c : other;
}

export function renderMergedIntoBannerHtml(c) {
  const m = c?.mergedInto;
  if (!m || !m.id) return '';
  const target = (state.comments || []).find((x) => x && x.id === m.id);
  const targetSid = resolveScreenId(target?.screenId || m.screenId) || m.screenId;
  const uid = m.uid || (target ? getCommentUid(target) : 'primary thread');
  return `
    <div class="thread-merged-banner" aria-label="Merged thread">
      <span>Merged into</span>
      <button type="button" class="thread-merged-jump" data-jump-comment-screen="${esc(targetSid)}" data-jump-comment-id="${esc(m.id)}">
        ${esc(uid)} \u2197
      </button>
    </div>
  `;
}

export function renderDuplicateBoxHtml(c, isRes) {
  if (isRes) return '';
  const dups = getClientActiveDuplicates(c);
  if (dups.length === 0) return '';
  return `
    <div class="thread-duplicate-box" data-duplicate-box="${esc(c.id)}" aria-label="Possible duplicate thread">
      <div class="thread-duplicate-head">
        <span class="thread-duplicate-badge">Possible duplicate</span>
        <span class="thread-duplicate-hint">${dups.length > 1 ? `${dups.length} similar threads` : 'Merge in one click'}</span>
      </div>
      ${dups
        .map((dup) => {
          const other = dup.target;
          const otherUid = getCommentUid(other);
          const otherSc = (state.screens || []).find((s) => s.id === dup.canonSid);
          const otherScShort = String(otherSc?.title || other.screenId).split(' · ')[0];
          const otherTitle = getCommentDisplayTitle(other).text;
          const otherSt = getCommentStatus(other);
          const preferredTarget = pickCanonicalMergeTarget(c, other, dup.sharedGroupId);
          const mergeIntoOther = preferredTarget.id === other.id;
          const srcId = mergeIntoOther ? c.id : other.id;
          const dstId = mergeIntoOther ? other.id : c.id;
          const btnLabel = mergeIntoOther ? `Merge into ${otherUid}` : `Merge ${otherUid} here`;
          return `
            <div class="thread-duplicate-item">
              <button type="button" class="thread-duplicate-link" data-jump-comment-screen="${esc(dup.canonSid)}" data-jump-comment-id="${esc(other.id)}" title="${esc(`${otherUid} · ${otherScShort}: ${otherTitle}`)}">
                <span class="thread-duplicate-uid cmt-st-${esc(otherSt)}">${esc(otherUid)}</span>
                <span class="thread-duplicate-name">${esc(otherScShort)} · ${esc(otherTitle)}</span>
              </button>
              <div class="thread-duplicate-reason">${esc(dup.reason)}</div>
              <div class="thread-duplicate-actions">
                <button type="button" class="thread-duplicate-merge-btn" data-merge-source="${esc(srcId)}" data-merge-target="${esc(dstId)}" data-merge-reason="${esc(dup.reason)}" title="Move context to primary thread and close duplicate">
                  ${esc(btnLabel)}
                </button>
                <button type="button" class="thread-duplicate-dismiss-btn" data-dismiss-dup-a="${esc(c.id)}" data-dismiss-dup-b="${esc(other.id)}" title="Dismiss duplicate hint">
                  Not duplicate
                </button>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}
