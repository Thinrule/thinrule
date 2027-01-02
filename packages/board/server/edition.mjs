import { __dirname } from './paths.mjs';
import fs from 'node:fs';
import path from 'node:path';

const CORE_EDITION_PATH = path.resolve(__dirname, 'editions/core.mjs');
const CORE_EDITION = fs.existsSync(CORE_EDITION_PATH) ? await import('../editions/core.mjs') : null;
const TEAM_AUTH_PATH = path.resolve(__dirname, 'team-auth.mjs');
const TEAM_AUTH_MODULE = CORE_EDITION && fs.existsSync(TEAM_AUTH_PATH) ? await import('../team-auth.mjs') : null;
const BOARD_EDITION = !CORE_EDITION ? 'free' : TEAM_AUTH_MODULE ? 'team' : 'solo';

const createMcpHandler = CORE_EDITION?.mcpFull?.createMcpHandler || null;
const detectEngineeringJargon = CORE_EDITION?.mcpFull?.detectEngineeringJargon || (() => []);
const sanitizeEngineeringNotes =
  CORE_EDITION?.mcpFull?.sanitizeEngineeringNotes || ((s) => String(s || '').trim().slice(0, 2000));
const sanitizeNextAction =
  CORE_EDITION?.mcpFull?.sanitizeNextAction || ((s) => String(s || '').trim().slice(0, 300));
const sanitizeReplyOptions = CORE_EDITION?.mcpFull?.sanitizeReplyOptions || (() => []);
const thinruleProfile = CORE_EDITION?.mcpFull?.thinruleProfile || 'default';

const closeVariantGroupsForThread = CORE_EDITION?.variants?.closeVariantGroupsForThread || (() => null);
const listStoreVariantGroups = CORE_EDITION?.variants?.listStoreVariantGroups || (() => []);
const manageVariantGroupsInStore =
  CORE_EDITION?.variants?.manageVariantGroupsInStore || (async () => ({ ok: false, error: 'Thinrule Pro edition required' }));
const syncVariantGroupFromThreadOptions = CORE_EDITION?.variants?.syncVariantGroupFromThreadOptions || (() => null);

const auditCatalogStates =
  CORE_EDITION?.stateAudit?.auditCatalogStates ||
  (() => ({
    mode: 'off',
    checkedCount: 0,
    completeCount: 0,
    incompleteCount: 0,
    exemptCount: 0,
    incompleteScreens: [],
    byScreenId: {},
  }));
const resolveStateGateMode = CORE_EDITION?.stateAudit?.resolveStateGateMode || (() => 'off');

const DEFAULT_CHECKS_VIEWPORTS =
  Object.freeze((CORE_EDITION?.checksFull?.DEFAULT_VIEWPORTS || [{ label: '1440px', width: 1440, height: 900 }])
    .map(viewport => Object.freeze({ ...viewport })));
const compareCheckRuns = CORE_EDITION?.checksFull?.compareRuns || (() => null);
const formatChecksHandoffMarkdown = CORE_EDITION?.checksFull?.formatAgentHandoffMarkdown || (() => '');
const loadLatestCheckRun = CORE_EDITION?.checksFull?.loadLatestRun || (() => null);
const loadCheckRunById = CORE_EDITION?.checksFull?.loadRunById || (() => null);
const runDeterministicChecks = CORE_EDITION?.checksFull?.runChecks || null;

const distillTasteRules =
  CORE_EDITION?.tasteMemory?.distillTasteRules || (async ({ existingStore }) => ({ store: existingStore, stats: null }));
const getRelevantTasteRules = CORE_EDITION?.tasteMemory?.getRelevantTasteRules || (() => []);
const loadTasteStore =
  CORE_EDITION?.tasteMemory?.loadTasteStore ||
  (() => ({ rules: [], candidates: [], distillEveryN: 5, lastDistilledAt: null }));
const saveTasteStore = CORE_EDITION?.tasteMemory?.saveTasteStore || ((_p, s) => s);
const shouldAutoDistill =
  CORE_EDITION?.tasteMemory?.shouldAutoDistill || (() => ({ shouldDistill: false, pendingSignals: 0, everyN: 5 }));

const normalizeTokenDiffVerification = CORE_EDITION?.verification?.normalizeTokenDiffVerification || ((v) => v || null);
const loadAndVerifyLicense =
  CORE_EDITION?.license?.loadAndVerifyLicense ||
  (({ edition: ed }) => ({
    status: 'free',
    valid: true,
    edition: ed || 'free',
    licensedTo: '',
    tier: 'free',
    seats: 1,
    updatesUntil: null,
    buildDate: null,
    renewalRequired: false,
    tierMismatch: false,
    revoked: false,
  }));

const buildActionableQualityReport = CORE_EDITION?.qualityScore?.buildActionableQualityReport || (() => null);
const computeProjectQualityScore = CORE_EDITION?.qualityScore?.computeProjectQualityScore || (() => null);
const normalizeBrainContext =
  CORE_EDITION?.qualityScore?.normalizeBrainContext || (() => ({ productPassport: null, screens: {} }));

const captureScreenThumbnails =
  CORE_EDITION?.thumbnailCapture?.captureScreenThumbnails || (async () => ({ ok: false, skipped: true }));
const sanitizeShotFileName =
  CORE_EDITION?.thumbnailCapture?.sanitizeShotFileName ||
  ((id) => `${String(id || 'screen').replace(/[^a-zA-Z0-9._-]/g, '_')}.png`);

const DS_LAB_SERVER_PATH = path.resolve(__dirname, '../ds-lab/server.mjs');
const DS_LAB_MODULE = await loadLab();
async function loadLab() {
  let DS_LAB_MODULE = null;
  try {
    if (fs.existsSync(DS_LAB_SERVER_PATH)) {
      DS_LAB_MODULE = await import('../../ds-lab/server.mjs');
    }
  } catch {
    DS_LAB_MODULE = null;
  }
  return DS_LAB_MODULE;
}

export {
  CORE_EDITION, TEAM_AUTH_MODULE, BOARD_EDITION, createMcpHandler, detectEngineeringJargon,
  sanitizeEngineeringNotes, sanitizeNextAction, sanitizeReplyOptions, thinruleProfile,
  closeVariantGroupsForThread, listStoreVariantGroups, manageVariantGroupsInStore,
  syncVariantGroupFromThreadOptions, auditCatalogStates, resolveStateGateMode,
  DEFAULT_CHECKS_VIEWPORTS, compareCheckRuns, formatChecksHandoffMarkdown, loadLatestCheckRun,
  loadCheckRunById, runDeterministicChecks, distillTasteRules, getRelevantTasteRules, loadTasteStore,
  saveTasteStore, shouldAutoDistill, normalizeTokenDiffVerification, loadAndVerifyLicense,
  buildActionableQualityReport, computeProjectQualityScore, normalizeBrainContext,
  captureScreenThumbnails, sanitizeShotFileName, DS_LAB_MODULE,
};
