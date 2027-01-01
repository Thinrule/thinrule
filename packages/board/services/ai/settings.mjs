import fs from 'node:fs';
import path from 'node:path';

function createSettings(ctx) {
  const { dataDir, openaiApiKey, anthropicApiKey, geminiApiKey } = ctx;

  const AI_PROVIDER_PRESETS = {
    openai: {
      id: 'openai',
      label: 'OpenAI',
      defaultModel: 'gpt-4.1-mini',
      models: ['gpt-4.1-mini', 'gpt-4o-mini', 'gpt-4o'],
      keyPlaceholder: 'sk-...',
    },
    anthropic: {
      id: 'anthropic',
      label: 'Anthropic',
      defaultModel: 'claude-haiku-4-5',
      models: ['claude-haiku-4-5', 'claude-haiku-4-5-20251001'],
      keyPlaceholder: 'sk-ant-...',
    },
    gemini: {
      id: 'gemini',
      label: 'Google Gemini',
      defaultModel: 'gemini-2.5-flash-lite',
      models: ['gemini-2.5-flash-lite', 'gemini-2.5-flash'],
      keyPlaceholder: 'AIza...',
    },
  };
  const VALID_AI_PROVIDERS = new Set(Object.keys(AI_PROVIDER_PRESETS));
  const aiSettingsPath = path.join(dataDir, 'ai-settings.json');

  function maskApiKey(rawKey) {
    const k = String(rawKey || '').trim();
    if (!k) return '';
    if (k.length <= 8) return `${k.slice(0, 2)}...${k.slice(-2)}`;
    return `${k.slice(0, 4)}...${k.slice(-4)}`;
  }

  function sanitizeModelId(raw) {
    return String(raw || '')
      .replace(/[^\w.:/@-]/g, '')
      .trim()
      .slice(0, 120);
  }

  function loadAiSettingsFromDisk() {
    const base = {
      enabled: false,
      provider: 'openai',
      model: AI_PROVIDER_PRESETS.openai.defaultModel,
      customModel: '',
      keys: { openai: '', anthropic: '', gemini: '' },
      updatedAt: null,
    };
    try {
      if (!fs.existsSync(aiSettingsPath)) return base;
      const raw = JSON.parse(fs.readFileSync(aiSettingsPath, 'utf8'));
      if (!raw || typeof raw !== 'object') return base;
      const provider = VALID_AI_PROVIDERS.has(String(raw.provider || '').toLowerCase())
        ? String(raw.provider).toLowerCase()
        : 'openai';
      const preset = AI_PROVIDER_PRESETS[provider];
      const model = sanitizeModelId(raw.model) || preset.defaultModel;
      const customModel = sanitizeModelId(raw.customModel);
      const keysObj = raw.keys && typeof raw.keys === 'object' ? raw.keys : {};
      return {
        enabled: Boolean(raw.enabled),
        provider,
        model,
        customModel,
        keys: {
          openai: String(keysObj.openai || '').trim().slice(0, 512),
          anthropic: String(keysObj.anthropic || '').trim().slice(0, 512),
          gemini: String(keysObj.gemini || '').trim().slice(0, 512),
        },
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
      };
    } catch {
      return base;
    }
  }

  ctx.aiSettings = loadAiSettingsFromDisk();

  const AI_CIRCUIT_BREAKER_TTL_MS = 10 * 60 * 1000;
  const aiProviderFailures = new Map();

  function isAiProviderPaused(provider) {
    const rec = aiProviderFailures.get(provider);
    if (!rec) return false;
    if (Date.now() >= rec.untilMs) {
      aiProviderFailures.delete(provider);
      return false;
    }
    return true;
  }

  function recordAiProviderFailure(provider, { status = 0, error = '' } = {}) {
    if (!VALID_AI_PROVIDERS.has(provider)) return;
    const msg = String(error || '').slice(0, 220);
    const isHardStop =
      status === 401 ||
      status === 403 ||
      status === 429 ||
      /credit|balance|quota|billing|insufficient|invalid.{0,12}key|deprecat/i.test(msg);
    if (!isHardStop) return;
    aiProviderFailures.set(provider, {
      status,
      error: msg,
      at: new Date().toISOString(),
      untilMs: Date.now() + AI_CIRCUIT_BREAKER_TTL_MS,
    });
  }

  function clearAiProviderFailures(provider = '') {
    if (provider) aiProviderFailures.delete(provider);
    else aiProviderFailures.clear();
  }

  function persistAiSettingsToDisk(next) {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmpPath = `${aiSettingsPath}.${process.pid}.${Date.now()}.tmp`;
    const payload = `${JSON.stringify(next, null, 2)}\n`;
    fs.writeFileSync(tmpPath, payload, { encoding: 'utf8', mode: 0o600 });
    try {
      fs.chmodSync(tmpPath, 0o600);
    } catch {
      // ignore chmod errors on non-POSIX filesystems
    }
    fs.renameSync(tmpPath, aiSettingsPath);
    try {
      fs.chmodSync(aiSettingsPath, 0o600);
    } catch {
      // ignore chmod errors on non-POSIX filesystems
    }
  }

  function getEnvKeyForProvider(provider) {
    if (provider === 'openai') return openaiApiKey;
    if (provider === 'anthropic') return anthropicApiKey;
    if (provider === 'gemini') return geminiApiKey;
    return '';
  }

  function getEffectiveAiKey(provider = ctx.aiSettings.provider, overrideKey = '') {
    const explicit = String(overrideKey || '').trim();
    if (explicit) return explicit;
    const saved = String(ctx.aiSettings.keys?.[provider] || '').trim();
    if (saved) return saved;
    return getEnvKeyForProvider(provider);
  }

  function getEffectiveOpenAiKey() {
    if (ctx.aiSettings.enabled && ctx.aiSettings.keys?.openai) return ctx.aiSettings.keys.openai;
    return openaiApiKey;
  }

  function getEffectiveAiModel(provider = ctx.aiSettings.provider, model = ctx.aiSettings.model, customModel = ctx.aiSettings.customModel) {
    const preset = AI_PROVIDER_PRESETS[provider] || AI_PROVIDER_PRESETS.openai;
    const custom = sanitizeModelId(customModel);
    if (custom) return custom;
    const chosen = sanitizeModelId(model);
    return chosen || preset.defaultModel;
  }

  function isAiDistillEnabled() {
    if (!ctx.aiSettings.enabled) return false;
    if (isAiProviderPaused(ctx.aiSettings.provider)) return false;
    return Boolean(getEffectiveAiKey(ctx.aiSettings.provider));
  }

  function getPublicAiSettings() {
    const provider = ctx.aiSettings.provider;
    const savedKey = String(ctx.aiSettings.keys?.[provider] || '').trim();
    const envKey = getEnvKeyForProvider(provider);
    const effectiveKey = savedKey || envKey;
    const providerErrors = {};
    for (const pid of VALID_AI_PROVIDERS) {
      if (isAiProviderPaused(pid)) {
        const rec = aiProviderFailures.get(pid);
        if (rec?.error) providerErrors[pid] = rec.error;
      }
    }
    return {
      enabled: Boolean(ctx.aiSettings.enabled),
      active: isAiDistillEnabled(),
      provider,
      model: ctx.aiSettings.model,
      customModel: ctx.aiSettings.customModel,
      effectiveModel: getEffectiveAiModel(provider, ctx.aiSettings.model, ctx.aiSettings.customModel),
      hasKey: Boolean(effectiveKey),
      hasSavedKey: Boolean(savedKey),
      keyPreview: savedKey ? maskApiKey(savedKey) : envKey ? 'env' : '',
      keySource: savedKey ? 'byok' : envKey ? 'env' : 'none',
      providerErrors,
      keysPresent: {
        openai: Boolean(ctx.aiSettings.keys?.openai),
        anthropic: Boolean(ctx.aiSettings.keys?.anthropic),
        gemini: Boolean(ctx.aiSettings.keys?.gemini),
      },
      envPresent: {
        openai: Boolean(openaiApiKey),
        anthropic: Boolean(anthropicApiKey),
        gemini: Boolean(geminiApiKey),
      },
      updatedAt: ctx.aiSettings.updatedAt,
      providers: Object.values(AI_PROVIDER_PRESETS),
    };
  }

  return {
    AI_PROVIDER_PRESETS, VALID_AI_PROVIDERS, maskApiKey, sanitizeModelId, recordAiProviderFailure,
    clearAiProviderFailures, persistAiSettingsToDisk, getEffectiveAiKey, getEffectiveOpenAiKey,
    getEffectiveAiModel, isAiDistillEnabled, getPublicAiSettings,
  };
}

export { createSettings };
