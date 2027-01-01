import { safeSliceUtf16 } from '../http/body.mjs';
import { readCommentBody } from '../http/comment-body.mjs';
import { sendJson } from '../http/responses.mjs';
import { sanitizeNextAction, sanitizeEngineeringNotes } from '../server/edition.mjs';
import { hashRestIdempotencyPayload, getRestIdempotencyEntry, saveRestIdempotencyEntry } from '../storage/idempotency.mjs';
import { normalizeCommentStatus } from '../storage/settled-decisions.mjs';
import crypto from 'node:crypto';

async function handleComments(ctx, { req, pathname, queryProject, res, session }) {
  const {
    resolveAuthorizedProjectStore, tokenLabEnabled, resolveSessionActor, isFreeEdition, sanitizeTaskId,
    getActiveTaskIdForStore, sanitizePinDiagnostics, sanitizeTextEdit, sanitizeTokenDiff,
    triggerAutoDistillSafe, scheduleDistill, scheduleRecurrenceCheck, shouldAutoTranslateTeamMessage,
    scheduleTeamProductTranslate, scheduleActiveDuplicateCheck, emitBoardEvent,
  } = ctx;

  if (req.method === 'POST' && pathname === '/api/comments') {
    const body = await readCommentBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const hasTokenDiffField =
      (body.tokenDiff !== undefined && body.tokenDiff !== null) ||
      (body.token_diff !== undefined && body.token_diff !== null);
    if (hasTokenDiffField && !tokenLabEnabled) {
      sendJson(res, 403, {
        ok: false,
        code: 'TOKEN_LAB_DISABLED',
        error: 'Token Lab diffs require Design System Lab profile (surfaceProfile="lab" or "full").',
      });
      return;
    }
    const st = store.state;
    const restIdemKey = String(body.idempotency_key ?? body.idempotencyKey ?? req.headers['idempotency-key'] ?? '').trim();
    if (restIdemKey.length > 128) {
      sendJson(res, 400, { ok: false, error: 'idempotency_key must be at most 128 characters' });
      return;
    }
    const restIdemHash = restIdemKey
      ? hashRestIdempotencyPayload({
          ...body,
          idempotency_key: undefined,
          idempotencyKey: undefined,
        })
      : '';
    if (restIdemKey) {
      const prior = getRestIdempotencyEntry(store, 'rest_create_comment', restIdemKey);
      if (prior) {
        if (prior.hash !== restIdemHash) {
          sendJson(res, 409, {
            ok: false,
            code: 'IDEMPOTENCY_CONFLICT',
            error: `idempotency_key "${restIdemKey}" was already used with different payload`,
          });
          return;
        }
        const replayComment = prior.result?.comment?.id ? store.findComment(prior.result.comment.id) : null;
        sendJson(res, 200, {
          ...(prior.result || {}),
          ...(replayComment ? { comment: replayComment } : {}),
          idempotent_replay: true,
        });
        return;
      }
    }
    const rawScreenId = String(body.screenId || '').trim();
    const screenId = store.resolveCanonicalScreenId(rawScreenId);
    if (!screenId) {
      sendJson(res, 400, { ok: false, error: `Unknown screenId: ${rawScreenId}` });
      return;
    }
    const text = String(body.text || '').trim();
    if (!text) {
      sendJson(res, 400, { ok: false, error: 'Comment text is required' });
      return;
    }
    const { author, role } = resolveSessionActor(session, body);
    const pinX = Math.max(0, Math.min(100, Number(body.pinX ?? 50)));
    const pinY = Math.max(0, Math.min(100, Number(body.pinY ?? 50)));
    const pinW = Math.max(0, Math.min(100, Number(body.pinW ?? 0)));
    const pinH = Math.max(0, Math.min(100, Number(body.pinH ?? 0)));
    const rawNativeY = body.nativeY;
    const rawNativeH = body.nativeH;
    const nativeY =
      rawNativeY !== undefined && rawNativeY !== null && Number.isFinite(Number(rawNativeY))
        ? Math.max(0, Math.min(20000, Math.round(Number(rawNativeY))))
        : null;
    const nativeH =
      rawNativeH !== undefined && rawNativeH !== null && Number.isFinite(Number(rawNativeH))
        ? Math.max(0, Math.min(20000, Math.round(Number(rawNativeH))))
        : null;
    const componentKey = String(body.componentKey || `${screenId}:frame`).slice(0, 160);
    const appRoute = typeof body.appRoute === 'string' ? body.appRoute.trim().slice(0, 240) : '';
    const appViewState = typeof body.appViewState === 'string' ? body.appViewState.trim().slice(0, 160) : '';
    const stageMode = body.stageMode === 'live' || body.stageMode === 'shots' ? body.stageMode : '';
    const liveSource = body.liveSource === 'app' || body.liveSource === 'storybook' ? body.liveSource : '';
    const rawDemo = typeof body.demoMode === 'string' ? body.demoMode.trim() : '';
    const demoMode = /^[a-z0-9_-]{1,32}$/i.test(rawDemo) ? rawDemo : '';
    const rawPreset = typeof body.presetId === 'string' ? body.presetId.trim() : '';
    const presetId = /^[a-z0-9_-]{1,48}$/i.test(rawPreset) ? rawPreset : '';
    const rawVpObj = body.viewport && typeof body.viewport === 'object' && !Array.isArray(body.viewport) ? body.viewport : null;
    const rawVpW = Number(body.viewportW ?? rawVpObj?.width ?? rawVpObj?.w ?? 0);
    const rawVpH = Number(body.viewportH ?? rawVpObj?.height ?? rawVpObj?.h ?? 0);
    const rawVpPreset = String(body.viewportPreset || rawVpObj?.preset || '').trim().toLowerCase().slice(0, 24);
    const viewportW = Number.isFinite(rawVpW) && rawVpW >= 320 && rawVpW <= 3840 ? Math.round(rawVpW) : null;
    const viewportH = Number.isFinite(rawVpH) && rawVpH >= 240 && rawVpH <= 3840 ? Math.round(rawVpH) : null;
    const viewportPreset = /^[a-z0-9_-]{1,24}$/.test(rawVpPreset) ? rawVpPreset : '';
    const viewport =
      viewportW || viewportH || viewportPreset
        ? {
            ...(viewportW ? { width: viewportW } : {}),
            ...(viewportH ? { height: viewportH } : {}),
            ...(viewportPreset ? { preset: viewportPreset } : {}),
          }
        : null;
    let domAnchor = null;
    if (body.domAnchor && typeof body.domAnchor === 'object' && !Array.isArray(body.domAnchor)) {
      const a = body.domAnchor;
      const selector = typeof a.selector === 'string' ? a.selector.trim().slice(0, 240) : '';
      const aText = typeof a.text === 'string' ? a.text.trim().slice(0, 120) : '';
      const rowText = typeof a.rowText === 'string' ? a.rowText.trim().slice(0, 120) : '';
      const tag = typeof a.tag === 'string' ? a.tag.trim().slice(0, 32) : '';
      const roleAttr = typeof a.role === 'string' ? a.role.trim().slice(0, 32) : '';
      if (selector || aText || rowText) {
        domAnchor = {
          selector,
          text: aText,
          rowText,
          tag,
          role: roleAttr,
          relX: Number.isFinite(Number(a.relX)) ? Math.max(0, Math.min(1, Number(a.relX))) : 0.5,
          relY: Number.isFinite(Number(a.relY)) ? Math.max(0, Math.min(1, Number(a.relY))) : 0.5,
        };
      }
    }

    const existingForScreen = st.comments.filter((c) => store.resolveCanonicalScreenId(c.screenId) === screenId);
    const nextNum = existingForScreen.reduce((m, c) => Math.max(m, Number(c.number || 0)), 0) + 1;
    const { seq, uid } = store.nextCommentUid();
    const now = new Date().toISOString();

    let parentCommentId = null;
    if (typeof body.parentCommentId === 'string' && body.parentCommentId.trim()) {
      const parentRef = body.parentCommentId.trim();
      const parentObj = st.comments.find((c) => c && (c.id === parentRef || c.uid === parentRef));
      if (!parentObj || (isFreeEdition && sanitizeTaskId(parentObj.taskId || 'default-task') !== getActiveTaskIdForStore(store))) {
        sendJson(res, 404, { ok: false, error: `Parent comment not found: ${parentRef}` });
        return;
      }
      if (parentObj.parentCommentId) {
        sendJson(res, 400, { ok: false, error: 'Nested subthreads deeper than 1 level are not supported' });
        return;
      }
      parentCommentId = parentObj.id;
    }
    const initialStatusRaw = typeof body.status === 'string' ? body.status.trim() : '';
    const initialStatus =
      initialStatusRaw && normalizeCommentStatus(initialStatusRaw, '')
        ? initialStatusRaw === 'reopened'
          ? 'open'
          : initialStatusRaw === 'open' ? 'open' : normalizeCommentStatus(initialStatusRaw)
        : parentCommentId && role === 'team'
          ? 'ready_for_review'
          : 'open';
    const initialOwnerActionAllowed = initialStatus !== 'in_progress' && initialStatus !== 'resolved';
    const initialNextAction = initialOwnerActionAllowed
      ? sanitizeNextAction(body.nextAction || body.next_action_for_owner || '')
      : '';
    const initialEngineeringNotes = sanitizeEngineeringNotes(
      body.engineeringNotes || body.engineering_notes || body.techText || ''
    );
    const initialAuditKey =
      typeof (body.auditKey || body.audit_key) === 'string'
        ? String(body.auditKey || body.audit_key).trim().slice(0, 120)
        : '';
    const pinDiagnostics = sanitizePinDiagnostics(body.pinDiagnostics ?? body.pin_diagnostics);
    const textEdit = sanitizeTextEdit(body.textEdit ?? body.text_edit);
    let tokenDiff = null;
    try {
      tokenDiff = sanitizeTokenDiff(body.tokenDiff ?? body.token_diff);
    } catch (tdErr) {
      if (tdErr && tdErr.code === 'TOKEN_DIFF_LIMIT_EXCEEDED') {
        sendJson(res, 400, {
          ok: false,
          code: tdErr.code,
          limit: tdErr.limit,
          count: tdErr.count,
          error: tdErr.message,
        });
        return;
      }
      throw tdErr;
    }

    const taskId = isFreeEdition
      ? getActiveTaskIdForStore(store)
      : sanitizeTaskId(body.taskId || body.task_id || getActiveTaskIdForStore(store));
    const comment = {
      id: `cmt_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      seq,
      uid,
      taskId,
      revision: 1,
      number: nextNum,
      screenId,
      ...(parentCommentId ? { parentCommentId } : {}),
      pinX: Math.round(pinX * 100) / 100,
      pinY: Math.round(pinY * 100) / 100,
      pinW: Math.round(pinW * 100) / 100,
      pinH: Math.round(pinH * 100) / 100,
      ...(nativeY !== null ? { nativeY } : {}),
      ...(nativeH !== null ? { nativeH } : {}),
      componentKey,
      ...(domAnchor ? { domAnchor } : {}),
      ...(textEdit ? { textEdit } : {}),
      ...(pinDiagnostics ? { pinDiagnostics } : {}),
      ...(!isFreeEdition && tokenDiff ? { tokenDiff } : {}),
      ...(viewport ? { viewport } : {}),
      ...(viewportW ? { viewportW } : {}),
      ...(viewportH ? { viewportH } : {}),
      ...(viewportPreset ? { viewportPreset } : {}),
      ...(appRoute ? { appRoute } : {}),
      ...(appViewState ? { appViewState } : {}),
      ...(stageMode ? { stageMode } : {}),
      ...(!isFreeEdition && liveSource ? { liveSource } : {}),
      ...(demoMode ? { demoMode } : {}),
      ...(presetId ? { presetId } : {}),
      ...(typeof body.title === 'string' && body.title.trim()
        ? { title: safeSliceUtf16(body.title.replaceAll('\u2014', '-').replace(/\s+/g, ' ').trim(), 120) }
        : {}),
      ...(initialNextAction ? { nextAction: initialNextAction } : {}),
      ...(initialEngineeringNotes ? { engineeringNotes: initialEngineeringNotes } : {}),
      ...(initialAuditKey ? { auditKey: initialAuditKey } : {}),
      text: safeSliceUtf16(text, 4000),
      author,
      role,
      bucket: 'live',
      status: initialStatus,
      replies: [],
      createdAt: now,
      updatedAt: now,
      resolvedBy: null,
      resolvedAt: null,
    };

    const beforeSnapshot = store.snapshotMutableState();
    st.comments.push(comment);
    const synced = store.syncScreenLifecycleFromComments(screenId, author, role, now);
    const createResponsePayload = {
      ok: true,
      projectId: store.cfg.id,
      comment,
      screenId,
      lifecycleStatus: synced?.lifecycleStatus || null,
      verdictRevoked: Boolean(synced?.verdictRevoked),
    };
    if (restIdemKey) {
      saveRestIdempotencyEntry(store, 'rest_create_comment', restIdemKey, restIdemHash, createResponsePayload);
    }
    await store.persistOrRevert(beforeSnapshot);
    if (!isFreeEdition) {
      if (tokenDiff) {
        await triggerAutoDistillSafe(store);
      }
      if (role === 'owner' && body.autoDistill !== false) {
        scheduleDistill(store, comment.id, null);
        scheduleRecurrenceCheck(store, comment.id);
      } else if (role === 'team' && !initialEngineeringNotes && body.autoDistill !== false && shouldAutoTranslateTeamMessage(text)) {
        scheduleTeamProductTranslate(store, comment.id, null);
      }
      if (body.autoDistill !== false && !parentCommentId) {
        scheduleActiveDuplicateCheck(store, comment.id);
      }
    }
    emitBoardEvent(store, 'thread.created', comment, { author, role, text: comment.text, createdAt: now });
    sendJson(res, 201, createResponsePayload);
    return;
  }
  return false;
}

export { handleComments };
