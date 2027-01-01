#!/usr/bin/env node
/**
 * Thinrule Board server (Node.js stdlib only, zero npm dependencies).
 * Pure atomic JSON persistence, Streamable HTTP MCP, OAuth 2.1, and optional Bridge Proxy.
 */

import { fileURLToPath } from 'node:url';
import { createContext } from './server/context.mjs';
import { createHttpServer } from './http/router.mjs';
import { createLifecycle } from './server/lifecycle.mjs';
import { runCli } from './server/cli.mjs';

export { BOARD_EDITION } from './server/edition.mjs';
export { normalizeSurfaceProfile, assertNoLegacyViewpickEnv } from './server/config.mjs';
export { encodeProjectStorageKey } from './projects/registry.mjs';

export function createBoardServer(options = {}) {
  const ctx = createContext(options);
  return createLifecycle(ctx, createHttpServer(ctx));
}

runCli(createBoardServer, fileURLToPath(import.meta.url));
