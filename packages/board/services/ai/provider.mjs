function createProvider(ctx) {
  const {
    anthropicMessagesUrl, geminiApiBaseUrl, chatCompletionsUrl, isAiDistillEnabled, getEffectiveAiKey,
    AI_PROVIDER_PRESETS, getEffectiveAiModel, clearAiProviderFailures, recordAiProviderFailure,
  } = ctx;

  async function callSingleAiProviderJson({
    provider,
    apiKey,
    model,
    sysPrompt,
    userPrompt,
    maxTokens = 640,
    timeoutMs = 20000,
  }) {
    if (!apiKey || !model) {
      return { ok: false, status: 400, error: 'Missing API key or model', parsed: null, model };
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let upRes;
    try {
      if (provider === 'anthropic') {
        upRes = await fetch(anthropicMessagesUrl, {
          method: 'POST',
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model,
            max_tokens: maxTokens,
            temperature: 0.1,
            system: sysPrompt,
            messages: [{ role: 'user', content: userPrompt }],
          }),
          signal: ctrl.signal,
        });
      } else if (provider === 'gemini') {
        const url = `${geminiApiBaseUrl}/${encodeURIComponent(model)}:generateContent`;
        upRes = await fetch(url, {
          method: 'POST',
          headers: {
            'x-goog-api-key': apiKey,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: maxTokens,
              responseMimeType: 'application/json',
            },
          }),
          signal: ctrl.signal,
        });
      } else {
        upRes = await fetch(chatCompletionsUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: maxTokens,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: sysPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
          signal: ctrl.signal,
        });
      }
    } catch (err) {
      return {
        ok: false,
        status: 0,
        error: err?.name === 'AbortError' ? 'Request timed out' : String(err?.message || 'Network error').slice(0, 180),
        parsed: null,
        model,
      };
    } finally {
      clearTimeout(timer);
    }

    if (!upRes.ok) {
      let detail = `Provider returned HTTP ${upRes.status}`;
      try {
        const errJson = await upRes.json();
        const msg = errJson?.error?.message || errJson?.message || '';
        if (msg) detail = `${detail}: ${String(msg).slice(0, 160)}`;
      } catch {
        // ignore non-JSON error body
      }
      return { ok: false, status: upRes.status, error: detail, parsed: null, model };
    }

    try {
      const payload = await upRes.json();
      let content = '';
      if (provider === 'anthropic') {
        content = Array.isArray(payload?.content)
          ? payload.content.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n').trim()
          : '';
      } else if (provider === 'gemini') {
        const parts = payload?.candidates?.[0]?.content?.parts;
        content = Array.isArray(parts)
          ? parts.map((p) => (p && typeof p.text === 'string' ? p.text : '')).join('\n').trim()
          : '';
      } else {
        content = String(payload?.choices?.[0]?.message?.content || '').trim();
      }
      const parsed = ctx.parseDistillJson(content);
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, status: upRes.status, error: 'Model returned non-JSON response', parsed: null, model };
      }
      return { ok: true, status: upRes.status, error: '', parsed, model };
    } catch (err) {
      return { ok: false, status: upRes.status, error: String(err?.message || 'Invalid response JSON').slice(0, 160), parsed: null, model };
    }
  }

  async function callConfiguredAiJson({ sysPrompt, userPrompt, maxTokens = 640, timeoutMs = 8000 }) {
    if (!isAiDistillEnabled()) return null;
    const provider = ctx.aiSettings.provider;
    const apiKey = getEffectiveAiKey(provider);
    if (!apiKey) return null;
    const preset = AI_PROVIDER_PRESETS[provider] || AI_PROVIDER_PRESETS.openai;
    const primaryModel = getEffectiveAiModel(provider, ctx.aiSettings.model, ctx.aiSettings.customModel);
    const modelsToTry = ctx.aiSettings.customModel
      ? [primaryModel]
      : Array.from(new Set([primaryModel, ...preset.models]));
    for (const modelName of modelsToTry) {
      const res = await callSingleAiProviderJson({
        provider,
        apiKey,
        model: modelName,
        sysPrompt,
        userPrompt,
        maxTokens,
        timeoutMs,
      });
      if (res.ok && res.parsed) {
        clearAiProviderFailures(provider);
        return { parsed: res.parsed, model: res.model, provider };
      }
      recordAiProviderFailure(provider, { status: res.status, error: res.error });
      if (res.status === 401 || res.status === 403 || res.status === 429) break;
    }
    return null;
  }

  return { callSingleAiProviderJson, callConfiguredAiJson };
}

export { createProvider };
