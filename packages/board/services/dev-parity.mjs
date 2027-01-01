import { safeSliceUtf16 } from '../http/body.mjs';
import { sanitizeCatalogDevUrl } from '../projects/catalog.mjs';

function createDevParity(ctx) {
  const VALID_DEV_SCOPES = new Set(['now', 'later', 'synced']);
  const VALID_BLOCK_VERDICTS = new Set(['fix_dev', 'accept_dev', 'hybrid', 'defer_p1']);
  const RESERVED_OBJ_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);

  function stripUnsafeAngles(raw, maxLen = 320) {
    return safeSliceUtf16(String(raw || '').replace(/[<>]/g, '').trim(), maxLen);
  }

  function normalizeDevParity(raw, screens = [], cfgDevTarget = null) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const cfgT = cfgDevTarget && typeof cfgDevTarget === 'object' ? cfgDevTarget : {};
    const defaultTarget = {
      label: stripUnsafeAngles(cfgT.label || 'Live Dev', 120) || 'Live Dev',
      repo: stripUnsafeAngles(cfgT.repo || '', 160),
      commit: stripUnsafeAngles(cfgT.commit || '', 64),
      branch: stripUnsafeAngles(cfgT.branch || 'main', 80),
      baseUrl: sanitizeCatalogDevUrl(cfgT.baseUrl || '', cfgT.baseUrl || ''),
      dataMode: ['faker_mock', 'golden_seed', 'live_dev_db'].includes(cfgT.dataMode)
        ? cfgT.dataMode
        : 'golden_seed',
      dataNote: stripUnsafeAngles(cfgT.dataNote || '', 320),
    };
    const rawTarget = src.devTarget && typeof src.devTarget === 'object' ? src.devTarget : {};
    const devTarget = {
      label: stripUnsafeAngles(rawTarget.label || defaultTarget.label, 120) || defaultTarget.label,
      repo: stripUnsafeAngles(rawTarget.repo ?? defaultTarget.repo, 160),
      commit: stripUnsafeAngles(rawTarget.commit ?? defaultTarget.commit, 64),
      branch: stripUnsafeAngles(rawTarget.branch ?? defaultTarget.branch, 80),
      baseUrl: sanitizeCatalogDevUrl(rawTarget.baseUrl ?? defaultTarget.baseUrl, defaultTarget.baseUrl),
      dataMode: ['faker_mock', 'golden_seed', 'live_dev_db'].includes(rawTarget.dataMode)
        ? rawTarget.dataMode
        : defaultTarget.dataMode,
      dataNote: stripUnsafeAngles(rawTarget.dataNote ?? defaultTarget.dataNote, 320),
      updatedAt: rawTarget.updatedAt || null,
    };

    const scopes = {};
    for (const sc of Array.isArray(screens) ? screens : []) {
      if (!sc || !sc.id) continue;
      const defaultScope = VALID_DEV_SCOPES.has(sc.defaultDevScope)
        ? sc.defaultDevScope
        : sc.devAppUrl
          ? 'now'
          : 'later';
      scopes[sc.id] = { scope: defaultScope, source: 'default', updatedAt: null, author: null };
    }
    const rawScopes = src.scopes && typeof src.scopes === 'object' ? src.scopes : {};
    for (const [sid, entry] of Object.entries(rawScopes)) {
      if (!entry || typeof entry !== 'object') continue;
      if (VALID_DEV_SCOPES.has(entry.scope)) {
        scopes[sid] = {
          scope: entry.scope,
          source: 'saved',
          updatedAt: entry.updatedAt || null,
          author: entry.author || null,
        };
      }
    }

    const blockVerdicts = {};
    const rawVerdicts = src.blockVerdicts && typeof src.blockVerdicts === 'object' ? src.blockVerdicts : {};
    for (const [sid, byBlock] of Object.entries(rawVerdicts)) {
      if (!byBlock || typeof byBlock !== 'object' || RESERVED_OBJ_KEYS.has(sid)) continue;
      const cleanMap = {};
      for (const [bKey, v] of Object.entries(byBlock)) {
        if (!v || typeof v !== 'object' || RESERVED_OBJ_KEYS.has(bKey) || !VALID_BLOCK_VERDICTS.has(v.verdict)) continue;
        cleanMap[bKey] = {
          verdict: v.verdict,
          reason: safeSliceUtf16(String(v.reason || ''), 600),
          blockLabel: safeSliceUtf16(String(v.blockLabel || bKey), 120),
          etalonSummary: safeSliceUtf16(String(v.etalonSummary || ''), 400),
          devSummary: safeSliceUtf16(String(v.devSummary || ''), 400),
          designFingerprint: safeSliceUtf16(String(v.designFingerprint || ''), 120),
          devFingerprint: safeSliceUtf16(String(v.devFingerprint || ''), 120),
          devCommit: safeSliceUtf16(String(v.devCommit || devTarget.commit || ''), 64),
          author: String(v.author || ''),
          updatedAt: v.updatedAt || null,
        };
      }
      if (Object.keys(cleanMap).length > 0) blockVerdicts[sid] = cleanMap;
    }

    return { devTarget, scopes, blockVerdicts };
  }

  return {
    VALID_DEV_SCOPES, VALID_BLOCK_VERDICTS, RESERVED_OBJ_KEYS, stripUnsafeAngles, normalizeDevParity,
  };
}

export { createDevParity };
