import { readCommentBody } from '../http/comment-body.mjs';
import { sendJson } from '../http/responses.mjs';
import { listStoreVariantGroups, manageVariantGroupsInStore } from '../server/edition.mjs';

async function handleVariants(ctx, { req, pathname, res, queryProject, session }) {
  const { resolveAuthorizedProjectStore, resolveSessionActor, publicBaseUrl, triggerAutoDistillSafe } = ctx;

  if (req.method === 'GET' && pathname === '/api/variant-groups') {
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const groups = listStoreVariantGroups(store);
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      activeCount: groups.filter((g) => g.status === 'active').length,
      groups,
      variantGroupOverrides: store.state.variantGroupOverrides || {},
      dynamicVariantGroups: Array.isArray(store.state.dynamicVariantGroups) ? store.state.dynamicVariantGroups : [],
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/variant-groups/manage') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only the board owner can manage or pick variants.' });
      return;
    }
    const body = await readCommentBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const actor = resolveSessionActor(session, body, 'Owner', true);
    try {
      const result = await manageVariantGroupsInStore(
        store,
        {
          action: body.action,
          groupId: body.groupId || body.group_id || '',
          hostScreenId: body.hostScreenId || body.host_screen_id || '',
          threadId: body.threadId || body.thread_id || '',
          title: body.title || '',
          userStory: body.userStory || body.user_story || '',
          whatWeCompare: body.whatWeCompare || body.what_we_compare || '',
          variants: body.variants,
          chosenKey: body.chosenKey || body.chosen_key || '',
          reason: body.reason || '',
        },
        actor,
        { publicBaseUrl }
      );
      if (body.action === 'resolve' || body.chosenKey || body.chosen_key) {
        await triggerAutoDistillSafe(store);
      }
      sendJson(res, 200, { ok: true, projectId: store.cfg.id, ...result });
    } catch (err) {
      sendJson(res, err?.statusCode || 400, { ok: false, error: err?.message || 'Variant group update failed' });
    }
    return;
  }
  return false;
}

export { handleVariants };
