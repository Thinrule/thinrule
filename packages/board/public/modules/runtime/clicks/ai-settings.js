import { apiFetch } from '../../api/client.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { renderTopbar } from '../../stage/topbar.js';

export async function clickAiSettings(e, t, next) {
  if (t.closest('button[data-ai-toggle]')) {
    e.stopPropagation();
    const customInput = document.getElementById('studio-ai-custom-model');
    const keyInput = document.getElementById('studio-ai-key');
    if (customInput) state.aiDraft.customModel = customInput.value.trim();
    if (keyInput) state.aiDraft.apiKey = keyInput.value;
    state.aiDraft.enabled = !state.aiDraft.enabled;
    state.aiTestResult = null;
    renderTopbar();
    return;
  }

  const aiProvBtn = t.closest('button[data-ai-provider]');
  if (aiProvBtn) {
    e.stopPropagation();
    const nextProv = aiProvBtn.dataset.aiProvider || 'openai';
    const provList = Array.isArray(state.aiSettings?.providers) ? state.aiSettings.providers : [];
    const provObj = provList.find((p) => p.id === nextProv);
    const defaultByProv = { openai: 'gpt-4.1-mini', anthropic: 'claude-haiku-4-5', gemini: 'gemini-2.5-flash-lite' };
    state.aiDraft = {
      ...state.aiDraft,
      provider: nextProv,
      model: provObj?.defaultModel || defaultByProv[nextProv] || 'gpt-4.1-mini',
      customModel: '',
      apiKey: '',
    };
    state.aiTestResult = null;
    renderTopbar();
    return;
  }

  const aiModelBtn = t.closest('button[data-ai-model]');
  if (aiModelBtn) {
    e.stopPropagation();
    const keyInput = document.getElementById('studio-ai-key');
    if (keyInput) state.aiDraft.apiKey = keyInput.value;
    state.aiDraft.model = aiModelBtn.dataset.aiModel || state.aiDraft.model;
    state.aiDraft.customModel = '';
    state.aiTestResult = null;
    renderTopbar();
    return;
  }

  if (t.closest('button[data-ai-clear-key]')) {
    e.stopPropagation();
    state.aiSaving = true;
    state.aiTestResult = null;
    renderTopbar();
    try {
      const res = await apiFetch('api/ai-settings', {
        method: 'PUT',
        body: JSON.stringify({
          provider: state.aiDraft.provider,
          clearKey: true,
        }),
      });
      if (res?.settings) {
        state.aiSettings = res.settings;
        state.distillAvailable = Boolean(res.settings.active);
        state.aiDraft.apiKey = '';
        state.aiTestResult = { ok: true, message: 'Stored API key removed.' };
      }
    } catch (err) {
      state.aiTestResult = { ok: false, message: err.message || 'Could not remove API key' };
    } finally {
      state.aiSaving = false;
      renderTopbar();
    }
    return;
  }

  if (t.closest('button[data-ai-test]')) {
    e.stopPropagation();
    const customInput = document.getElementById('studio-ai-custom-model');
    const keyInput = document.getElementById('studio-ai-key');
    if (customInput) state.aiDraft.customModel = customInput.value.trim();
    if (keyInput) state.aiDraft.apiKey = keyInput.value;
    state.aiTesting = true;
    state.aiTestResult = null;
    renderTopbar();
    try {
      const res = await apiFetch('api/ai-settings/test', {
        method: 'POST',
        body: JSON.stringify({
          provider: state.aiDraft.provider,
          model: state.aiDraft.model,
          customModel: state.aiDraft.customModel,
          apiKey: state.aiDraft.apiKey,
        }),
      });
      if (res?.ok) {
        state.aiTestResult = { ok: true, message: `Verified in ${res.latencyMs || 0} ms · ${res.model}` };
      } else {
        state.aiTestResult = { ok: false, message: res?.error || 'Key verification failed' };
      }
    } catch (err) {
      state.aiTestResult = { ok: false, message: err.message || 'Key verification failed' };
    } finally {
      state.aiTesting = false;
      renderTopbar();
    }
    return;
  }

  if (t.closest('button[data-ai-save]')) {
    e.stopPropagation();
    const customInput = document.getElementById('studio-ai-custom-model');
    const keyInput = document.getElementById('studio-ai-key');
    if (customInput) state.aiDraft.customModel = customInput.value.trim();
    if (keyInput) state.aiDraft.apiKey = keyInput.value;
    state.aiSaving = true;
    state.aiTestResult = null;
    renderTopbar();
    try {
      const res = await apiFetch('api/ai-settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: Boolean(state.aiDraft.enabled),
          provider: state.aiDraft.provider,
          model: state.aiDraft.model,
          customModel: state.aiDraft.customModel,
          apiKey: state.aiDraft.apiKey,
        }),
      });
      if (res?.settings) {
        state.aiSettings = res.settings;
        state.distillAvailable = Boolean(res.settings.active);
        state.aiDraft = {
          enabled: Boolean(res.settings.enabled),
          provider: res.settings.provider,
          model: res.settings.model,
          customModel: res.settings.customModel || '',
          apiKey: '',
        };
        state.aiTestResult = {
          ok: true,
          message: res.settings.active
            ? `Saved · Auto-clean active (${res.settings.effectiveModel})`
            : res.settings.enabled
              ? 'Saved · Add an API key to activate'
              : 'Saved · Offline mode (AI off)',
        };
        toast(res.settings.active ? 'AI comment cleanup enabled' : 'AI settings saved');
      }
    } catch (err) {
      state.aiTestResult = { ok: false, message: err.message || 'Could not save AI settings' };
    } finally {
      state.aiSaving = false;
      renderTopbar();
    }
    return;
  }
  return next();
}
