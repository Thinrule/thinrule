import { captureScreenThumbnails } from '../../server/edition.mjs';

function createThumbnails(ctx) {
  const { isFreeEdition } = ctx;

  const bridgeProxies = [];
  const captureAbortCtrl = new AbortController();
  const activeCapturesByProject = new Map();
  ctx.activeBoardOrigin = '';

  function resolveCaptureUrlForScreen(store, sc) {
    if (!sc) return '';
    const raw = String(sc.liveAppUrl || sc.route || '').trim();
    if (!raw || /^storybook:\/\//i.test(raw)) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    if (store.proxyOrigin && raw.startsWith('/')) {
      return `${store.proxyOrigin}${raw}`;
    }
    if (ctx.activeBoardOrigin) {
      if (raw.startsWith('./')) return `${ctx.activeBoardOrigin}/${raw.slice(2)}`;
      if (raw.startsWith('/')) return `${ctx.activeBoardOrigin}${raw}`;
    }
    return '';
  }

  async function runThumbnailCaptureForStore(store, { force = false } = {}) {
    if (isFreeEdition || !store?.cfg?.shotsDir || captureAbortCtrl.signal.aborted) {
      return { ok: false, skipped: true, reason: 'disabled' };
    }
    const existing = activeCapturesByProject.get(store.cfg.id);
    if (existing) return existing;
    const job = captureScreenThumbnails({
      screens: store.state.screens || [],
      shotsDir: store.cfg.shotsDir,
      resolveScreenUrl: (sc) => resolveCaptureUrlForScreen(store, sc),
      force,
      signal: captureAbortCtrl.signal,
      onCaptured: () => {
        store.state.updatedAt = new Date().toISOString();
      },
    })
      .catch((err) => ({ ok: false, skipped: false, reason: err?.message || String(err), captured: [], failed: [] }))
      .finally(() => {
        activeCapturesByProject.delete(store.cfg.id);
      });
    activeCapturesByProject.set(store.cfg.id, job);
    return job;
  }

  function scheduleBackgroundThumbnailCapture(store, { force = false } = {}) {
    if (isFreeEdition || captureAbortCtrl.signal.aborted) return;
    if (process.env.THINRULE_SKIP_AUTO_CAPTURE === '1') return;
    if (!store?.cfg?.shotsDir) return;
    const timer = setTimeout(() => {
      runThumbnailCaptureForStore(store, { force }).catch(() => {});
    }, 350);
    if (typeof timer.unref === 'function') timer.unref();
  }

  return {
    bridgeProxies, captureAbortCtrl, activeCapturesByProject, runThumbnailCaptureForStore,
    scheduleBackgroundThumbnailCapture,
  };
}

export { createThumbnails };
