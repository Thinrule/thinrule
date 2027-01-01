import { apiFetch } from '../api/client.js';
import { esc, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { renderTopbar } from '../stage/topbar.js';
import { formatTime } from '../utils/format.js';

export async function openFaultLogModal() {
  if (state.session?.role !== 'owner') return;
  const existing = document.getElementById('fault-log-modal');
  if (existing) existing.remove();

  let activeSource = 'all';
  let items = [];
  let total = 0;
  let loading = true;

  const backdrop = document.createElement('div');
  backdrop.id = 'fault-log-modal';
  backdrop.className = 'mcp-modal-backdrop';

  const sourceLabels = {
    all: 'All',
    client: 'Board',
    iframe: 'Screen',
    server: 'Server',
  };

  const loadFaults = async () => {
    loading = true;
    renderModal();
    try {
      const q = new URLSearchParams({ source: activeSource, limit: '80' });
      const res = await apiFetch(`api/faults?${q.toString()}`);
      items = Array.isArray(res?.items) ? res.items : [];
      total = Number(res?.total || items.length);
      if (activeSource === 'all') {
        state.faultCount = total;
        renderTopbar();
      }
    } catch {
      items = [];
      total = 0;
    } finally {
      loading = false;
      renderModal();
    }
  };

  const renderModal = () => {
    backdrop.innerHTML = `
      <div class="mcp-modal-card fault-modal-card" role="dialog" aria-label="System issues">
        <div class="mcp-modal-head">
          <h3>System issues <span class="mono fault-total-pill">${total}</span></h3>
          <div class="fault-head-actions">
            <button type="button" class="btn btn-ghost" data-refresh-faults="1">Refresh</button>
            <button type="button" class="btn btn-ghost" data-copy-faults="1" ${items.length === 0 ? 'disabled' : ''}>Copy report</button>
            <button type="button" class="btn btn-ghost" data-clear-faults="1" ${total === 0 ? 'disabled' : ''}>Clear</button>
            <button type="button" class="btn btn-ghost" data-close-fault-modal="1">&times;</button>
          </div>
        </div>
        <div class="vp-client-tabs" role="tablist" aria-label="Issue source">
          ${Object.entries(sourceLabels)
            .map(
              ([id, lbl]) =>
                `<button type="button" class="vp-client-tab ${activeSource === id ? 'is-active' : ''}" role="tab" aria-selected="${activeSource === id}" data-fault-source="${esc(id)}">${esc(lbl)}</button>`
            )
            .join('')}
        </div>
        <div class="fault-list-body">
          ${
            loading
              ? '<div class="mcp-modal-hint">Loading recent issues...</div>'
              : items.length === 0
                ? '<div class="mcp-modal-hint">No recorded issues yet. Screen errors and unexpected hiccups appear here automatically.</div>'
                : items
                    .map((f) => {
                      const ctxParts = [f.projectId, f.screenId, f.presetId, f.chrome].filter(Boolean);
                      const crumbs = Array.isArray(f.breadcrumbs) ? f.breadcrumbs : [];
                      return `
                        <div class="fault-item">
                          <div class="fault-item-head">
                            <span class="fault-src-tag is-${esc(f.source)}">${esc(sourceLabels[f.source] || f.source)}</span>
                            <span class="fault-kind-tag mono">${esc(f.kind === 'network' && f.status ? `NET ${f.status}` : String(f.kind || 'err').toUpperCase())}</span>
                            ${f.count > 1 ? `<span class="fault-count-tag mono">&times;${f.count}</span>` : ''}
                            ${ctxParts.length ? `<span class="fault-ctx mono">${esc(ctxParts.join(' · '))}</span>` : ''}
                            <span class="fault-time mono">${esc(formatTime(f.lastSeenAt || f.ts))}</span>
                          </div>
                          <div class="fault-item-msg">${esc(f.message)}</div>
                          ${
                            f.stack || crumbs.length > 0 || f.url
                              ? `<details class="fault-item-details">
                                  <summary>Technical details &amp; last ${crumbs.length} steps</summary>
                                  ${f.url ? `<div class="fault-detail-url mono">${esc(f.method ? `${f.method} ${f.url}` : f.url)}</div>` : ''}
                                  ${f.stack ? `<pre class="fault-detail-pre mono">${esc(f.stack)}</pre>` : ''}
                                  ${
                                    crumbs.length > 0
                                      ? `<div class="fault-crumbs-label">Recent actions</div><ol class="fault-crumbs-list mono">${crumbs.map((b) => `<li>${esc(b)}</li>`).join('')}</ol>`
                                      : ''
                                  }
                                </details>`
                              : ''
                          }
                        </div>
                      `;
                    })
                    .join('')
          }
        </div>
      </div>
    `;
  };

  renderModal();
  document.body.appendChild(backdrop);

  backdrop.addEventListener('click', async (ev) => {
    if (ev.target === backdrop || ev.target.closest('[data-close-fault-modal]')) {
      backdrop.remove();
      return;
    }
    const srcTab = ev.target.closest('[data-fault-source]');
    if (srcTab) {
      activeSource = srcTab.dataset.faultSource || 'all';
      await loadFaults();
      return;
    }
    if (ev.target.closest('[data-refresh-faults]')) {
      await loadFaults();
      return;
    }
    if (ev.target.closest('[data-copy-faults]')) {
      try {
        await navigator.clipboard.writeText(JSON.stringify(items, null, 2));
        toast('Fault log copied (JSON)');
      } catch {
        toast('Failed to copy fault log');
      }
      return;
    }
    if (ev.target.closest('[data-clear-faults]')) {
      await apiFetch('api/faults', { method: 'DELETE' });
      items = [];
      total = 0;
      state.faultCount = 0;
      renderModal();
      renderTopbar();
      toast('Fault log cleared');
    }
  });

  await loadFaults();
}
