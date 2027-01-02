import { readJsonBody, readBinaryBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';
import { ALLOWED_AUDIO_MIME_EXT, MAX_AUDIO_BYTES } from '../server/constants.mjs';

async function handleAiSettings(ctx, { req, pathname, session, res }) {
  const {
    getPublicAiSettings, VALID_AI_PROVIDERS, AI_PROVIDER_PRESETS, sanitizeModelId, maskApiKey,
    clearAiProviderFailures, persistAiSettingsToDisk, getEffectiveAiModel, getEffectiveAiKey,
    callSingleAiProviderJson, getEffectiveOpenAiKey, transcribeUrl,
  } = ctx;

  if (req.method === 'GET' && pathname === '/api/ai-settings') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Owner access required' });
      return;
    }
    sendJson(res, 200, { ok: true, settings: getPublicAiSettings() });
    return;
  }

  if (req.method === 'PUT' && pathname === '/api/ai-settings') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Owner access required' });
      return;
    }
    const body = await readJsonBody(req);
    const nextProvider = VALID_AI_PROVIDERS.has(String(body.provider || '').toLowerCase())
      ? String(body.provider).toLowerCase()
      : ctx.aiSettings.provider;
    const preset = AI_PROVIDER_PRESETS[nextProvider];
    const nextModel =
      body.model !== undefined
        ? sanitizeModelId(body.model) || preset.defaultModel
        : nextProvider !== ctx.aiSettings.provider
          ? preset.defaultModel
          : ctx.aiSettings.model;
    const nextCustomModel =
      body.customModel !== undefined ? sanitizeModelId(body.customModel) : ctx.aiSettings.customModel;
    const nextKeys = { ...ctx.aiSettings.keys };
    if (body.clearKey === true) {
      nextKeys[nextProvider] = '';
    } else if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
      const incomingKey = body.apiKey.trim().slice(0, 512);
      const prevMasked = nextKeys[nextProvider] ? maskApiKey(nextKeys[nextProvider]) : '';
      const looksMasked =
        incomingKey.includes('\u2022\u2022\u2022') ||
        incomingKey.includes('****') ||
        (prevMasked && incomingKey === prevMasked);
      if (!looksMasked) {
        nextKeys[nextProvider] = incomingKey;
      }
    }
    const nextEnabled =
      body.enabled !== undefined ? Boolean(body.enabled) : Boolean(ctx.aiSettings.enabled);
    ctx.aiSettings = {
      enabled: nextEnabled,
      provider: nextProvider,
      model: nextModel,
      customModel: nextCustomModel,
      keys: nextKeys,
      updatedAt: new Date().toISOString(),
    };
    clearAiProviderFailures();
    persistAiSettingsToDisk(ctx.aiSettings);
    sendJson(res, 200, { ok: true, settings: getPublicAiSettings() });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/ai-settings/test') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Owner access required' });
      return;
    }
    const body = await readJsonBody(req);
    const provider = VALID_AI_PROVIDERS.has(String(body.provider || '').toLowerCase())
      ? String(body.provider).toLowerCase()
      : ctx.aiSettings.provider;
    const model = getEffectiveAiModel(
      provider,
      body.model !== undefined ? body.model : ctx.aiSettings.model,
      body.customModel !== undefined ? body.customModel : ctx.aiSettings.customModel
    );
    const apiKey = getEffectiveAiKey(provider, typeof body.apiKey === 'string' ? body.apiKey : '');
    if (!apiKey) {
      sendJson(res, 400, { ok: false, error: `Enter or save an API key for ${AI_PROVIDER_PRESETS[provider].label} first.` });
      return;
    }
    const startedAt = Date.now();
    const testRes = await callSingleAiProviderJson({
      provider,
      apiKey,
      model,
      sysPrompt: 'Return strictly {"ok":true} with no extra text.',
      userPrompt: 'Ping',
      maxTokens: 24,
      timeoutMs: 12000,
    });
    const latencyMs = Date.now() - startedAt;
    if (!testRes.ok) {
      sendJson(res, 200, {
        ok: false,
        provider,
        model,
        status: testRes.status,
        latencyMs,
        error: testRes.error || 'Key verification failed',
      });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      provider,
      model,
      status: testRes.status,
      latencyMs,
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/transcribe') {
    const activeOpenAiKey = getEffectiveOpenAiKey();
    if (!activeOpenAiKey) {
      sendJson(res, 503, { ok: false, error: 'Voice transcription requires an OpenAI API key in AI settings or OPENAI_API_KEY.' });
      return;
    }
    const rawCt = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const ext = ALLOWED_AUDIO_MIME_EXT[rawCt];
    if (!ext) {
      sendJson(res, 415, { ok: false, error: `Unsupported audio format: ${rawCt || 'empty'}` });
      return;
    }
    const audioBuf = await readBinaryBody(req, MAX_AUDIO_BYTES);
    if (!audioBuf || audioBuf.length < 32) {
      sendJson(res, 400, { ok: false, error: 'Empty audio recording' });
      return;
    }
    const modelsToTry = ['gpt-4o-transcribe', 'gpt-4o-mini-transcribe'];
    let transcribedText = null;
    let lastErrStatus = 502;
    let lastErrMsg = 'Could not transcribe audio';
    for (const modelName of modelsToTry) {
      try {
        const form = new FormData();
        form.append('file', new Blob([audioBuf], { type: rawCt }), `voice.${ext}`);
        form.append('model', modelName);
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 35000);
        let upRes;
        try {
          upRes = await fetch(transcribeUrl, {
            method: 'POST',
            headers: { Authorization: `Bearer ${activeOpenAiKey}` },
            body: form,
            signal: ctrl.signal,
          });
        } finally {
          clearTimeout(timer);
        }
        if (upRes.ok) {
          const payload = await upRes.json();
          transcribedText = String(payload?.text || '').replaceAll('\u2014', '-').trim();
          break;
        }
        lastErrStatus = upRes.status >= 400 && upRes.status < 600 ? upRes.status : 502;
        const errBody = await upRes.text().catch(() => '');
        lastErrMsg = `Transcription failed (${lastErrStatus})`;
        if (lastErrStatus === 401 || lastErrStatus === 429) {
          if (errBody && errBody.includes('quota')) lastErrMsg = 'OpenAI API quota exceeded';
          break;
        }
      } catch {
        lastErrStatus = 502;
        lastErrMsg = 'Transcription timed out or network failed';
      }
    }
    if (transcribedText === null) {
      sendJson(res, lastErrStatus === 401 ? 502 : lastErrStatus, { ok: false, error: lastErrMsg });
      return;
    }
    sendJson(res, 200, { ok: true, text: transcribedText });
    return;
  }
  return false;
}

export { handleAiSettings };
