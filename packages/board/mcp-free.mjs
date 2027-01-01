/**
 * Thinrule Free - Strictly Task-Scoped 3-Tool MCP Server (DEC-033).
 *
 * Physically exposes ONLY 3 tools scoped to the active task across any screens
 * of the user's running local project:
 *   1. board_list_threads - list pins/threads in the active task
 *   2. board_get_thread   - full DOM anchor, text diff, and replies for one pin in the active task
 *   3. board_reply_thread - post agent reply + set in_progress / ready_for_review (with expected_revision & idempotency_key)
 *
 * Hard physical boundary: zero Core imports, zero global product queue, zero Brain/Checks/Variants/Changes/Evidence.
 */

import crypto from 'node:crypto';
import { getAccessDenial } from './mcp/scope.mjs';
import { extractFreeElementContext, extractFreeLastReply, extractFreeViewport } from './mcp/free-element.mjs';

export const FREE_MCP_PROTOCOL_VERSIONS = Object.freeze([
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
]);

const FREE_TOOL_ACCESS = Object.freeze({
  board_list_threads: 'read',
  board_get_thread: 'read',
  board_reply_thread: 'write',
});
export const FREE_MCP_TOOL_NAMES = Object.freeze(Object.keys(FREE_TOOL_ACCESS));

const FREE_TOOL_DEFINITIONS = Object.freeze([
  Object.freeze({
    name: 'board_list_threads',
    description:
      'List all UI feedback pins in the current active Thinrule Free task across all screens of the project. Use this after switching chats or coding agents to pick up where the previous session left off.',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['all', 'open', 'in_progress', 'ready_for_review', 'resolved'],
          description: 'Optional status filter (default: "open").',
        },
        screen_id: {
          type: 'string',
          description: 'Optional screen ID filter within the active task.',
        },
      },
      additionalProperties: false,
    },
  }),
  Object.freeze({
    name: 'board_get_thread',
    description:
      'Get full details, DOM selector/component anchor, viewport width, route, optional manual screenshot path, inline text edit diff, and reply history for a single pin inside the active Thinrule Free task.',
    inputSchema: {
      type: 'object',
      properties: {
        thread_id: {
          type: 'string',
          description: 'Thread ID or UID (e.g. TR-1).',
        },
      },
      required: ['thread_id'],
      additionalProperties: false,
    },
  }),
  Object.freeze({
    name: 'board_reply_thread',
    description:
      'Post an engineering reply on a pin in the active Thinrule Free task and optionally move its status to in_progress or ready_for_review (owner acceptance stays human-only).',
    inputSchema: {
      type: 'object',
      properties: {
        thread_id: {
          type: 'string',
          description: 'Thread ID or UID (e.g. TR-1).',
        },
        text: {
          type: 'string',
          description: 'Concise reply explaining what changed or asking a clear question.',
        },
        status: {
          type: 'string',
          enum: ['in_progress', 'ready_for_review'],
          description: 'Optional next workflow status (agents cannot self-resolve).',
        },
        expected_revision: {
          type: 'number',
          description: 'Optional optimistic-concurrency revision from board_get_thread.',
        },
        idempotency_key: {
          type: 'string',
          description: 'Optional unique retry key so duplicate calls never double-post.',
        },
      },
      required: ['thread_id', 'text'],
      additionalProperties: false,
    },
  }),
]);

function getThreadTaskId(c) {
  return String(c?.taskId || 'default-task').trim() || 'default-task';
}

function getThreadRevision(c) {
  const rev = Number(c?.revision);
  return Number.isInteger(rev) && rev >= 1 ? rev : 1;
}

function projectFreeThreadSummary(c, screensById) {
  const sc = screensById.get(c.screenId) || null;
  const vp = extractFreeViewport(c);
  const element = extractFreeElementContext(c);
  const lastReply = extractFreeLastReply(c);
  return {
    id: c.id,
    uid: c.uid || c.id,
    taskId: getThreadTaskId(c),
    screenId: c.screenId || '',
    screenTitle: sc?.title || c.screenId || '',
    route: c.appRoute || sc?.route || '/',
    ...(c.presetId ? { presetId: c.presetId } : {}),
    ...(c.appViewState ? { appViewState: c.appViewState } : {}),
    status: c.status || 'in_progress',
    ...(c.verificationMode ? { verificationMode: c.verificationMode } : {}),
    revision: getThreadRevision(c),
    author: c.author || 'Owner',
    text: c.text || '',
    viewport: vp.viewport,
    viewportW: vp.viewportW,
    viewportH: vp.viewportH,
    ...(vp.viewportPreset ? { viewportPreset: vp.viewportPreset } : {}),
    pin: { x: c.pinX ?? 50, y: c.pinY ?? 50, w: c.pinW ?? 0, h: c.pinH ?? 0 },
    domAnchor: c.domAnchor || null,
    element,
    textEdit: c.textEdit || null,
    hasScreenshot: Boolean(c.shotFile),
    repliesCount: Array.isArray(c.replies) ? c.replies.length : 0,
    ...(lastReply ? { lastReply } : {}),
    createdAt: c.createdAt || '',
    updatedAt: c.updatedAt || c.createdAt || '',
  };
}

function projectFreeThreadDetail(c, screensById) {
  return {
    ...projectFreeThreadSummary(c, screensById),
    ...(c.shotFile ? { screenshotUrl: `/api/comments/${encodeURIComponent(c.id)}/shot` } : {}),
    replies: (Array.isArray(c.replies) ? c.replies : []).map((r) => ({
      id: r.id,
      author: r.author || '',
      role: r.role || 'team',
      text: r.text || '',
      createdAt: r.createdAt || '',
    })),
  };
}

function jsonRpcOk(id, result) {
  return { jsonrpc: '2.0', id: id ?? null, result };
}

function jsonRpcErr(id, code, message, data = undefined) {
  return {
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message, ...(data !== undefined ? { data } : {}) },
  };
}

export function createFreeMcpHandler({
  readonly = false,
  resolveProjectStore,
  defaultProjectId,
  canAccessProject,
  emitBoardEvent,
}) {
  function resolveActiveStore(session) {
    const store = resolveProjectStore(defaultProjectId);
    if (!store) return null;
    if (canAccessProject && !canAccessProject(store, session, 'read')) return null;
    return store;
  }

  function getActiveTaskId(store) {
    return String(store?.state?.settings?.activeTaskId || 'default-task').trim() || 'default-task';
  }

  function listTaskThreads(store, { status = 'open', screenId = '' } = {}) {
    const activeTask = getActiveTaskId(store);
    const screensById = new Map((store.state.screens || []).map((s) => [s.id, s]));
    const live = (store.state.comments || []).filter(
      (c) => c && c.bucket !== 'claude-archive' && getThreadTaskId(c) === activeTask
    );
    const filtered = live.filter((c) => {
      if (screenId && c.screenId !== screenId) return false;
      const st = c.status || 'in_progress';
      if (status === 'all') return true;
      if (status === 'open') return st !== 'resolved';
      return st === status;
    });
    const screensTouched = [...new Set(filtered.map((c) => c.screenId).filter(Boolean))];
    return {
      edition: 'free',
      taskId: activeTask,
      screensTouched,
      total: filtered.length,
      items: filtered.map((c) => projectFreeThreadSummary(c, screensById)),
    };
  }

  function findTaskThread(store, ref) {
    const activeTask = getActiveTaskId(store);
    const key = String(ref || '').trim();
    if (!key) return null;
    const upper = key.toUpperCase();
    return (
      (store.state.comments || []).find(
        (c) =>
          c &&
          c.bucket !== 'claude-archive' &&
          getThreadTaskId(c) === activeTask &&
          (c.id === key || (c.uid && String(c.uid).toUpperCase() === upper))
      ) || null
    );
  }

  async function handleToolCall(name, args, session) {
    if (!FREE_MCP_TOOL_NAMES.includes(name)) {
      return {
        rpcError: {
          code: -32601,
          message: `Tool "${name}" is not available in Thinrule Free (available tools: ${FREE_MCP_TOOL_NAMES.join(', ')}).`,
        },
      };
    }
    const denied = getAccessDenial(name, session, FREE_TOOL_ACCESS[name] !== 'read', readonly, args);
    if (denied) return { isError: true, text: denied.message };
    const store = resolveActiveStore(session);
    if (!store) {
      return {
        isError: true,
        text: 'Project store unavailable or forbidden.',
      };
    }
    const screensById = new Map((store.state.screens || []).map((s) => [s.id, s]));

    if (name === 'board_list_threads') {
      const payload = listTaskThreads(store, {
        status: typeof args?.status === 'string' ? args.status : 'open',
        screenId: typeof args?.screen_id === 'string' ? args.screen_id : '',
      });
      return {
        structured: payload,
        text: JSON.stringify(payload, null, 2),
      };
    }

    if (name === 'board_get_thread') {
      const ref = String(args?.thread_id || '').trim();
      const c = findTaskThread(store, ref);
      if (!c) {
        return {
          isError: true,
          text: `Thread "${ref}" not found in active task "${getActiveTaskId(store)}".`,
        };
      }
      const detail = projectFreeThreadDetail(c, screensById);
      return {
        structured: detail,
        text: JSON.stringify(detail, null, 2),
      };
    }

    if (name === 'board_reply_thread') {
      if (canAccessProject && !canAccessProject(store, session, 'write')) {
        return { isError: true, text: 'Forbidden: write permission required.' };
      }
      const ref = String(args?.thread_id || '').trim();
      const text = String(args?.text || '').trim().slice(0, 4000);
      if (!ref || !text) {
        return { isError: true, text: 'thread_id and text are required.' };
      }
      const c = findTaskThread(store, ref);
      if (!c) {
        return {
          isError: true,
          text: `Thread "${ref}" not found in active task "${getActiveTaskId(store)}".`,
        };
      }
      // Check idempotency BEFORE expected_revision so retrying a succeeded call returns cached result cleanly
      const idemKey = typeof args?.idempotency_key === 'string' ? args.idempotency_key.trim().slice(0, 128) : '';
      if (idemKey) {
        const existingIdem = store.state.idempotencyLog?.[`free_reply:${c.id}:${idemKey}`];
        if (existingIdem) {
          return {
            structured: existingIdem,
            text: JSON.stringify(existingIdem, null, 2),
          };
        }
      }
      if (args?.expected_revision !== undefined && args?.expected_revision !== null) {
        const exp = Number(args.expected_revision);
        const curRev = getThreadRevision(c);
        if (!Number.isInteger(exp) || exp !== curRev) {
          return {
            isError: true,
            text: `Revision conflict on ${c.uid || c.id}: expected ${exp}, current is ${curRev}.`,
          };
        }
      }
      const nextStatus =
        args?.status === 'in_progress' || args?.status === 'ready_for_review' ? args.status : null;
      const now = new Date().toISOString();
      const beforeSnapshot = store.snapshotMutableState();
      if (!Array.isArray(c.replies)) c.replies = [];
      const reply = {
        id: `rep_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        author: session?.author || 'Coding Agent',
        role: session?.role === 'owner' ? 'owner' : 'team',
        text,
        createdAt: now,
      };
      c.replies.push(reply);
      if (nextStatus) c.status = nextStatus;
      c.revision = getThreadRevision(c) + 1;
      c.updatedAt = now;
      const resultObj = {
        ok: true,
        edition: 'free',
        taskId: getThreadTaskId(c),
        thread: projectFreeThreadDetail(c, screensById),
        reply,
      };
      if (idemKey) {
        if (!store.state.idempotencyLog || typeof store.state.idempotencyLog !== 'object') {
          store.state.idempotencyLog = {};
        }
        const idemKeys = Object.keys(store.state.idempotencyLog);
        if (idemKeys.length >= 200) {
          for (const oldKey of idemKeys.slice(0, idemKeys.length - 199)) {
            delete store.state.idempotencyLog[oldKey];
          }
        }
        store.state.idempotencyLog[`free_reply:${c.id}:${idemKey}`] = resultObj;
      }
      await store.persistOrRevert(beforeSnapshot);
      if (typeof emitBoardEvent === 'function') {
        emitBoardEvent(store, 'thread.replied', c, {
          author: reply.author,
          role: reply.role,
          text: reply.text,
          createdAt: now,
        });
      }
      return {
        structured: resultObj,
        text: JSON.stringify(resultObj, null, 2),
      };
    }

    return { rpcError: { code: -32601, message: `Unknown tool: ${name}` } };
  }

  async function handleJsonRpcMessage(rpc, session) {
    if (!rpc || typeof rpc !== 'object' || Array.isArray(rpc)) {
      return jsonRpcErr(null, -32600, 'Invalid Request');
    }
    const { id, method, params } = rpc;
    const isNotification = id === undefined || id === null;

    if (method === 'initialize') {
      const requestedVer = String(params?.protocolVersion || '');
      const negotiated = FREE_MCP_PROTOCOL_VERSIONS.includes(requestedVer)
        ? requestedVer
        : FREE_MCP_PROTOCOL_VERSIONS[0];
      return jsonRpcOk(id, {
        protocolVersion: negotiated,
        capabilities: { tools: { listChanged: false }, resources: {}, prompts: {} },
        serverInfo: { name: 'thinrule-free', version: '0.3.7' },
        instructions:
          'Thinrule Free task-scoped MCP (3 tools: board_list_threads, board_get_thread, board_reply_thread). Always list pins for the active task, fix them across the affected screens, and reply with ready_for_review so the human can accept.',
      });
    }

    if (method === 'notifications/initialized') {
      return isNotification ? null : jsonRpcOk(id, {});
    }

    if (method === 'ping') {
      return jsonRpcOk(id, {});
    }

    if (method === 'tools/list') {
      return jsonRpcOk(id, { tools: FREE_TOOL_DEFINITIONS });
    }

    if (method === 'resources/list') {
      return jsonRpcOk(id, {
        resources: [
          {
            uri: 'thinrule://task/active',
            name: 'Active Task Pins',
            description: 'Open UI feedback pins for the active Thinrule Free task.',
            mimeType: 'application/json',
          },
        ],
      });
    }

    if (method === 'resources/read') {
      const denied = getAccessDenial(method, session, false, readonly);
      if (denied) return jsonRpcErr(id, -32003, denied.message);
      const uri = String(params?.uri || '');
      if (uri !== 'thinrule://task/active') {
        return jsonRpcErr(id, -32602, `Resource not available in Thinrule Free: ${uri}`);
      }
      const store = resolveActiveStore(session);
      const data = store ? listTaskThreads(store, { status: 'open' }) : { items: [] };
      return jsonRpcOk(id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }],
      });
    }

    if (method === 'prompts/list') {
      return jsonRpcOk(id, {
        prompts: [
          {
            name: 'work_active_task',
            description: 'Pick up and fix all open pins in the current Thinrule Free task.',
            arguments: [],
          },
        ],
      });
    }

    if (method === 'prompts/get') {
      if (params?.name !== 'work_active_task') {
        return jsonRpcErr(id, -32602, `Prompt not available in Thinrule Free: ${params?.name}`);
      }
      return jsonRpcOk(id, {
        description: 'Work on the active Thinrule Free task across its screens.',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: 'Call board_list_threads to read all open pins in the active task, inspect DOM anchors with board_get_thread, fix them in code, and reply with board_reply_thread (status="ready_for_review").',
            },
          },
        ],
      });
    }

    if (method === 'tools/call') {
      const toolName = String(params?.name || '');
      const toolArgs = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      const out = await handleToolCall(toolName, toolArgs, session);
      if (out.rpcError) {
        return jsonRpcErr(id, out.rpcError.code, out.rpcError.message);
      }
      return jsonRpcOk(id, {
        isError: Boolean(out.isError),
        content: [{ type: 'text', text: out.text || '' }],
        ...(out.structured ? { structuredContent: out.structured } : {}),
      });
    }

    return isNotification ? null : jsonRpcErr(id, -32601, `Method not found: ${method}`);
  }

  return {
    edition: 'free',
    toolNames: FREE_MCP_TOOL_NAMES,
    handleJsonRpcMessage,
  };
}
