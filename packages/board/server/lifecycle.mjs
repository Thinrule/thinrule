import { createBridgeProxy } from '../../bridge/proxy.mjs';
import { loadProjectRegistry } from '../projects/registry.mjs';
import { fetchStorybookIndexJson } from '../projects/storybook.mjs';
import fs from 'node:fs';

function createLifecycle(ctx, server) {
  const {
    host, port, dataDir, edition, teamEnabled, surfaceProfile, tokenLabEnabled, showScore, showChecks, defaultSkin,
    dsLabRouter, getPublicLicenseSummary, projectStores, proClientPath, bridgeClientPath, bridgeProxies,
    options, scheduleBackgroundThumbnailCapture, seedPath, storybookDir, shotsDir, appPreviewDir,
    buildAndRegisterProjectStores, captureAbortCtrl, sseClients, activeCapturesByProject,
    storageAdapter,
  } = ctx;

  return {
    server,
    host,
    port,
    dataDir,
    edition,
    teamEnabled,
    surfaceProfile,
    tokenLabEnabled,
    showScore,
    showChecks,
    defaultSkin,
    dsLabMounted: Boolean(dsLabRouter),
    license: getPublicLicenseSummary(),
    getProjectSummaries: () => Array.from(projectStores.values()).map((s) => s.getSummary()),
    start: () =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, async () => {
          try {
            const addr = server.address();
            const boundHost = typeof addr === 'object' && addr ? addr.address : host;
            const boundPort = typeof addr === 'object' && addr ? addr.port : port;
            ctx.activePort = boundPort;
            const boardOrigin = `http://${boundHost.includes(':') ? `[${boundHost}]` : boundHost}:${boundPort}`;
            ctx.activeBoardOrigin = boardOrigin;
            const proxyInfos = [];
            const storybookProxies = [];

            const proExtraScripts = fs.existsSync(proClientPath)
              ? [{ path: '/__thinrule/pro-client.js', filePath: proClientPath }]
              : [];
            const effectiveExtraScripts = tokenLabEnabled ? proExtraScripts : [];

            for (const store of projectStores.values()) {
              if (store.cfg.upstreamUrl) {
                const proxy = createBridgeProxy({
                  upstream: store.cfg.upstreamUrl,
                  host,
                  port: store.cfg.proxyPort ?? 0,
                  boardOrigin,
                  bridgeClientPath,
                  extraClientScripts: effectiveExtraScripts,
                });
                const proxyInfo = await proxy.start();
                bridgeProxies.push(proxy);
                store.attachProxyOrigin(proxyInfo.url);
                proxyInfos.push({
                  projectId: store.cfg.id,
                  url: proxyInfo.url,
                  port: proxyInfo.port,
                  upstream: store.cfg.upstreamUrl,
                });
              }

              if (store.cfg.storybookUrl) {
                const sbProxy = createBridgeProxy({
                  upstream: store.cfg.storybookUrl,
                  host,
                  port: store.cfg.storybookProxyPort ?? 0,
                  boardOrigin,
                  bridgeClientPath,
                  extraClientScripts: effectiveExtraScripts,
                });
                const sbProxyInfo = await sbProxy.start();
                bridgeProxies.push(sbProxy);
                const sbIndex = await fetchStorybookIndexJson(store.cfg.storybookUrl, 3000);
                const storiesCount = store.attachStorybookOrigin(sbProxyInfo.url, sbIndex);
                const sbChapter = (store.state.chapters || []).find((ch) => ch && ch.id === 'ch-storybook-ui');
                const totalStoriesCount = Number(sbChapter?.totalStoriesCount || storiesCount);
                storybookProxies.push({
                  projectId: store.cfg.id,
                  url: sbProxyInfo.url,
                  port: sbProxyInfo.port,
                  upstream: store.cfg.storybookUrl,
                  storiesCount,
                  totalStoriesCount,
                });
              }
            }

            if (options.autoCaptureThumbnails && process.env.THINRULE_SKIP_AUTO_CAPTURE !== '1') {
              for (const store of projectStores.values()) {
                scheduleBackgroundThumbnailCapture(store, { force: false });
              }
            }

            resolve({
              host: boundHost,
              port: boundPort,
              url: boardOrigin,
              proxies: proxyInfos,
              storybookProxies,
            });
          } catch (err) {
            reject(err);
          }
        });
      }),
    reloadProjects: () => {
      const nextReg = loadProjectRegistry(options, seedPath, {
        storybookDir,
        shotsDir,
        appPreviewDir,
      });
      buildAndRegisterProjectStores(nextReg);
      return Array.from(projectStores.values()).map((s) => s.getSummary());
    },
    stop: async () => {
      captureAbortCtrl.abort();
      for (const client of Array.from(sseClients)) {
        if (client.hb) clearInterval(client.hb);
        try {
          client.res.end();
        } catch {
          // ignore
        }
      }
      sseClients.clear();
      // Drain in-flight requests and project writes before closing their adapter.
      const closed = new Promise(resolve => server.close(() => resolve()));
      const stopped = await Promise.allSettled([
        closed,
        ...activeCapturesByProject.values(),
        ...bridgeProxies.map(proxy => proxy.stop()),
      ]);
      const flushed = await Promise.allSettled(Array.from(projectStores.values(), store => store.flush()));
      const adapter = typeof storageAdapter?.close === 'function'
        ? await Promise.allSettled([Promise.resolve().then(() => storageAdapter.close())])
        : [];
      return [...stopped.slice(1), ...flushed, ...adapter];
    },
  };
}

export { createLifecycle };
