import { toast } from '../core/dom.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { getCurrentLiveAppRoute } from '../navigation/live-route.js';
import { normalizeAppRoute } from '../navigation/routes.js';
import { getActivePreset, getScreen, getScreenPresets } from '../navigation/screens.js';
import { copyText } from '../utils/clipboard.js';
import { icon } from '../utils/icons.js';

function getDemoStartScreen() {
  return (state.screens || []).find((s) => s && !isStorybookChapterId(s.chapterId) && s.liveAppUrl) || null;
}

export function buildStandaloneDemoUrl(kind = 'root') {
  const shareBaseUrl = String(state.demoShare?.shareBaseUrl || '').trim();
  if (!state.appPreviewAvailable || !state.demoShare?.enabled || !shareBaseUrl) return '';
  let base;
  try { base = new URL(shareBaseUrl); } catch { return ''; }
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) return '';
  const baseWithSlash = shareBaseUrl.endsWith('/') ? shareBaseUrl : `${shareBaseUrl}/`;
  const activeSc = state.level === 'inbox' ? getScreen(state.activeScreenId) : null;
  const canUseActiveScreen = Boolean(
    kind === 'screen' && activeSc && !isStorybookChapterId(activeSc.chapterId) && activeSc.liveAppUrl
  );
  const targetSc = canUseActiveScreen ? activeSc : getDemoStartScreen();
  if (!targetSc || !targetSc.liveAppUrl) return baseWithSlash;

  const preset = canUseActiveScreen ? getActivePreset(targetSc) : getScreenPresets(targetSc)[0] || null;
  const rawUrl = String(preset?.url || targetSc.liveAppUrl || '');
  // The active route owns the entire query. Keep repeated values and only carry demo state across routes.
  const route = (canUseActiveScreen && getCurrentLiveAppRoute(targetSc)) || normalizeAppRoute(rawUrl);
  let original;
  try { original = new URL(rawUrl, base.origin); } catch { return ''; }
  const target = route.startsWith('/') ? new URL(base.origin + route) : original;
  const params = target.searchParams;
  const existingDemo = params.get('demo') || original.searchParams.get('demo');
  if (existingDemo && !params.has('demo')) params.set('demo', existingDemo);
  const presetDemo = typeof preset?.demo === 'string' ? preset.demo.trim() : '';
  const screenUsesDemo = Boolean(
    existingDemo ||
      presetDemo ||
      getScreenPresets(targetSc).some((p) => Boolean(p?.demo))
  );
  if (screenUsesDemo) {
    const explicitDemo = canUseActiveScreen ? (presetDemo || state.demoMode || '') : presetDemo;
    if (
      !(
        existingDemo &&
        existingDemo !== 'populated' &&
        existingDemo !== 'empty' &&
        (!explicitDemo || explicitDemo === 'populated' || explicitDemo === existingDemo)
      )
    ) {
      const cleanDemo = explicitDemo || existingDemo || 'populated';
      if (cleanDemo === 'empty') {
        params.set('demo', 'empty');
        params.set('sample', 'empty');
      } else {
        params.set('demo', cleanDemo);
        params.delete('sample');
      }
    }
  }

  const hash = route.startsWith('#') ? route : '';
  const file = original.pathname.split('/').pop();
  const fileSuffix = hash
    ? (/\.html$/i.test(file) && !/^index\.html$/i.test(file) ? file : '')
    : target.pathname.replace(/^\/+/, '').replace(/^index\.html$/i, '');
  for (const key of ['_v', '_tb', '_cb']) params.delete(key);
  const qs = params.toString();
  return baseWithSlash + fileSuffix + (qs ? '?' + qs : '') + hash;
}

export async function copyStandaloneDemoLink(kind = 'root') {
  const url = buildStandaloneDemoUrl(kind);
  if (!url) return toast('External demo link is not enabled yet');
  const copied = await copyText(url);
  toast(copied ? (kind === 'screen' ? 'Demo screen link copied' : 'Demo link copied') : 'Failed to copy link');
}

export function renderDemoCopyButton(kind) {
  if (!buildStandaloneDemoUrl(kind)) return '';
  return '<button type="button" class="btn btn-ghost" data-copy-demo-link="' + kind + '">' +
    icon('link', 'ic-sm') + (kind === 'screen' ? 'Copy demo screen link' : 'Copy demo link') + '</button>';
}
