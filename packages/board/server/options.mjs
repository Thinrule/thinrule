import { isLoopbackHost, extractHostHeaderHostname } from '../auth/hosts.mjs';
import { assertNoLegacyViewpickEnv, normalizeSurfaceProfile, normalizeBasePath, normalizeDefaultSkin } from './config.mjs';
import { CORE_EDITION, TEAM_AUTH_MODULE } from './edition.mjs';
import { BRIDGE_CLIENT_PATH, PRO_CLIENT_PATH, __dirname } from './paths.mjs';
import fs from 'node:fs';
import path from 'node:path';

function createOptions(ctx) {
  const { options } = ctx;

  const envSource = options.env && typeof options.env === 'object' ? options.env : process.env;
  assertNoLegacyViewpickEnv(envSource);
  const host = options.host ?? envSource.HOST ?? '127.0.0.1';
  const port = options.port !== undefined ? Number(options.port) : Number(envSource.PORT ?? 4195);
  ctx.activePort = port;
  const password = String(options.password ?? envSource.THINRULE_PASSWORD ?? envSource.BOARD_PASSWORD ?? '');
  const ownerPassword = String(options.ownerPassword ?? envSource.THINRULE_OWNER_PASSWORD ?? '');
  const localBearerToken = String(options.localBearerToken ?? envSource.THINRULE_LOCAL_TOKEN ?? '').trim();
  const googleClientId = String(
    options.googleClientId ?? envSource.THINRULE_GOOGLE_CLIENT_ID ?? envSource.BOARD_GOOGLE_CLIENT_ID ?? ''
  ).trim();
  const googleClientSecret = String(
    options.googleClientSecret ?? envSource.THINRULE_GOOGLE_CLIENT_SECRET ?? envSource.BOARD_GOOGLE_CLIENT_SECRET ?? ''
  ).trim();
  const googleAllowedDomain = String(
    options.googleAllowedDomain ?? envSource.THINRULE_GOOGLE_ALLOWED_DOMAIN ?? envSource.BOARD_GOOGLE_ALLOWED_DOMAIN ?? ''
  ).trim();
  const ownerEmails = String(
    options.ownerEmails ?? envSource.THINRULE_OWNER_EMAILS ?? envSource.BOARD_OWNER_EMAILS ?? ''
  ).trim();
  const googleConfigured = Boolean(googleClientId && googleClientSecret);

  const isFreeEdition =
    !CORE_EDITION ||
    options.edition === 'free' ||
    String(envSource.THINRULE_EDITION || '').trim().toLowerCase() === 'free';
  const teamEnabled = !isFreeEdition && Boolean(TEAM_AUTH_MODULE);
  const edition = isFreeEdition ? 'free' : teamEnabled ? 'team' : 'solo';

  const bridgeClientPath = options.bridgeClientPath ? String(options.bridgeClientPath) : BRIDGE_CLIENT_PATH;
  const proClientPath = options.proClientPath ? String(options.proClientPath) : PRO_CLIENT_PATH;
  const axePath = options.axePath ? String(options.axePath) : undefined;
  const embeddedPublicAssets = options.embeddedPublicAssets instanceof Map ? options.embeddedPublicAssets : null;
  const embeddedDemoAssets = options.embeddedDemoAssets instanceof Map ? options.embeddedDemoAssets : null;
  const requestHook = typeof options.requestHook === 'function' ? options.requestHook : null;
  const htmlHeadInject = typeof options.htmlHeadInject === 'function' ? options.htmlHeadInject : null;
  const authHook = typeof options.authHook === 'function' ? options.authHook : null;
  const authorizeProjectHook = typeof options.authorizeProjectHook === 'function' ? options.authorizeProjectHook : null;
  const storageAdapter = options.storageAdapter && typeof options.storageAdapter === 'object' ? options.storageAdapter : null;
  const rawPublicDemoMode = String(options.publicDemoMode ?? envSource.THINRULE_PUBLIC_DEMO_MODE ?? 'off').trim().toLowerCase();
  const publicDemoMode = rawPublicDemoMode === 'ephemeral' || rawPublicDemoMode === 'readonly' ? rawPublicDemoMode : 'off';
  const disabledEndpoints = Array.isArray(options.disabledEndpoints) ? options.disabledEndpoints : [];
  const protectedCommentIds = options.protectedCommentIds ?? null;
  const extraHeadersOpt = options.extraHeaders && typeof options.extraHeaders === 'object' ? options.extraHeaders : null;
  const extraMcpTools = Array.isArray(options.extraMcpTools) ? options.extraMcpTools : [];
  const mergedExtraHeaders =
    publicDemoMode !== 'off' || extraHeadersOpt
      ? {
          ...(publicDemoMode !== 'off'
            ? {
                'X-Robots-Tag': 'noindex, nofollow, noarchive',
                'Referrer-Policy': 'no-referrer',
              }
            : {}),
          ...(extraHeadersOpt || {}),
        }
      : null;

  const proClientAvailable = fs.existsSync(proClientPath);
  const requestedSurfaceProfile = normalizeSurfaceProfile(
    options.surfaceProfile ?? envSource.THINRULE_SURFACE_PROFILE ?? 'board'
  );
  const surfaceProfile = proClientAvailable ? requestedSurfaceProfile : 'board';
  const tokenLabEnabled = proClientAvailable && (surfaceProfile === 'lab' || surfaceProfile === 'full');
  const showScore =
    options.showScore === true ||
    (options.showScore !== false && /^(1|true|yes|on)$/i.test(String(envSource.THINRULE_SHOW_SCORE || '').trim()));
  const showChecks =
    options.showChecks === true ||
    (options.showChecks !== false && /^(1|true|yes|on)$/i.test(String(envSource.THINRULE_SHOW_CHECKS || '').trim()));
  const defaultSkin = normalizeDefaultSkin(
    options.defaultSkin ?? envSource.THINRULE_DEFAULT_SKIN ?? (isFreeEdition ? 'glass-final' : 'base'),
    { isFreeEdition }
  );

  if (!teamEnabled) {
    const requestedTeamFeatures = [];
    if (password || ownerPassword) requestedTeamFeatures.push('shared/owner password auth');
    if (googleClientId || googleClientSecret || googleAllowedDomain) requestedTeamFeatures.push('Google Workspace OAuth');
    if (ownerEmails) requestedTeamFeatures.push('multi-user ownerEmails');
    if (!isLoopbackHost(host)) requestedTeamFeatures.push(`non-loopback bind (${host})`);
    if (requestedTeamFeatures.length > 0) {
      throw new Error(
        `Multi-user Team authentication (${requestedTeamFeatures.join(', ')}) requires Thinrule Team edition ($199 one-time, 5 seats). Thinrule Pro is licensed for 1 local developer seat on loopback.`
      );
    }
  }

  const trustProxy =
    options.trustProxy === true || /^(1|true|yes)$/i.test(String(envSource.THINRULE_TRUST_PROXY || '').trim());

  const authRequired = Boolean(
    password ||
      ownerPassword ||
      googleConfigured ||
      options.requireAuth === true ||
      envSource.THINRULE_REQUIRE_AUTH === '1'
  );
  if (!isLoopbackHost(host) && !authRequired && envSource.THINRULE_ALLOW_GUEST !== '1') {
    throw new Error('THINRULE_PASSWORD (or THINRULE_OWNER_PASSWORD / Google OAuth) is required when binding to a non-loopback host.');
  }

  const rawExplicitPublicUrl = String(
    options.publicBaseUrl ?? envSource.THINRULE_PUBLIC_URL ?? envSource.PUBLIC_BASE_URL ?? ''
  ).trim();
  const extraAllowedHostnames = [];
  const extraAllowedExactHosts = new Set();
  const pushAllowedHostEntry = (rawEntry) => {
    const clean = String(rawEntry || '').trim().toLowerCase();
    if (!clean) return;
    extraAllowedExactHosts.add(clean);
    const hn = extractHostHeaderHostname(clean);
    if (hn) extraAllowedHostnames.push(hn);
  };
  if (rawExplicitPublicUrl) {
    try {
      const pu = new URL(rawExplicitPublicUrl);
      if (pu.host) pushAllowedHostEntry(pu.host);
    } catch {
      // ignore invalid URL
    }
  }
  const rawAllowedHostsOpt = Array.isArray(options.allowedHosts)
    ? options.allowedHosts
    : String(envSource.THINRULE_ALLOWED_HOSTS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  for (const h of rawAllowedHostsOpt) {
    pushAllowedHostEntry(h);
  }

  const basePath = normalizeBasePath(options.basePath ?? process.env.BASE_PATH ?? '/');
  const dataDir = path.resolve(options.dataDir ?? process.env.DATA_DIR ?? path.join(__dirname, 'data'));
  const publicDir = path.resolve(options.publicDir ?? path.join(__dirname, 'public'));
  const seedPath = path.resolve(options.seedPath ?? path.join(__dirname, 'seed-catalog.json'));
  const storybookDir = options.storybookDir ?? process.env.STORYBOOK_DIR ?? '';
  const shotsDir = options.shotsDir ?? process.env.SHOTS_DIR ?? '';
  const appPreviewDir = options.appPreviewDir ?? process.env.APP_PREVIEW_DIR ?? '';
  const openaiApiKey = String(options.openaiApiKey ?? process.env.OPENAI_API_KEY ?? '').trim();
  const anthropicApiKey = String(options.anthropicApiKey ?? process.env.ANTHROPIC_API_KEY ?? '').trim();
  const geminiApiKey = String(options.geminiApiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  const transcribeUrl = String(
    options.transcribeUrl ?? process.env.BOARD_TRANSCRIBE_URL ?? 'https://api.openai.com/v1/audio/transcriptions'
  ).trim();
  const chatCompletionsUrl = String(
    options.chatCompletionsUrl ?? process.env.BOARD_CHAT_URL ?? 'https://api.openai.com/v1/chat/completions'
  ).trim();
  const anthropicMessagesUrl = String(
    options.anthropicMessagesUrl ?? process.env.BOARD_ANTHROPIC_URL ?? 'https://api.anthropic.com/v1/messages'
  ).trim();
  const geminiApiBaseUrl = String(
    options.geminiApiBaseUrl ?? process.env.BOARD_GEMINI_URL ?? 'https://generativelanguage.googleapis.com/v1beta/models'
  ).trim().replace(/\/+$/, '');

  return {
    envSource, host, port, password, ownerPassword, localBearerToken, googleClientId,
    googleClientSecret, googleAllowedDomain, ownerEmails, isFreeEdition, teamEnabled, edition,
    bridgeClientPath, proClientPath, axePath, embeddedPublicAssets, embeddedDemoAssets, requestHook,
    htmlHeadInject, authHook, authorizeProjectHook, storageAdapter, publicDemoMode, disabledEndpoints,
    protectedCommentIds, extraMcpTools, mergedExtraHeaders, surfaceProfile, tokenLabEnabled, showScore,
    showChecks, defaultSkin, trustProxy, authRequired, extraAllowedHostnames, extraAllowedExactHosts, basePath,
    dataDir, publicDir, seedPath, storybookDir, shotsDir, appPreviewDir, openaiApiKey, anthropicApiKey,
    geminiApiKey, transcribeUrl, chatCompletionsUrl, anthropicMessagesUrl, geminiApiBaseUrl,
  };
}

export { createOptions };
