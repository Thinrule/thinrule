/**
 * Thinrule Free Edition Module Registry (DEC-033).
 *
 * Physically imports ONLY Free-safe modules:
 *   - ../mcp-free.mjs (strictly 3 task-scoped MCP tools)
 *   - ../../bridge/checks-lite.mjs (strictly 4 UI checks: G01, G02, T01, T04)
 *
 * Zero imports of any Core module (mcp.mjs, variants.mjs, taste-memory.mjs,
 * thumbnail-capture.mjs, quality-score.mjs, checks.mjs, license.mjs, verification.mjs).
 */

import { createFreeMcpHandler, FREE_MCP_TOOL_NAMES } from '../mcp-free.mjs';
import {
  LITE_ENGINE_VERSION,
  LITE_RULE_IDS,
  LITE_RULES,
  runLiteChecks,
} from '../../bridge/checks-lite.mjs';

export const EDITION_ID = 'free';
export const MCP_TOOL_NAMES = FREE_MCP_TOOL_NAMES;
export const CHECK_RULES = LITE_RULES;
export const CHECK_RULE_IDS = LITE_RULE_IDS;
export const CHECK_ENGINE_VERSION = LITE_ENGINE_VERSION;

export function createEditionMcpHandler(ctx) {
  return createFreeMcpHandler(ctx);
}

export async function runEditionChecks({
  url,
  width = 1440,
  height = 900,
  waitMs = 450,
  chromePath = '',
  allowedOrigins = null,
} = {}) {
  return runLiteChecks({ url, width, height, waitMs, chromePath, allowedOrigins });
}
