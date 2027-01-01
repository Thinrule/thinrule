/* Relay Cloud - Interactive 6-Screen Neutral SaaS Demo App for Thinrule */
(function () {
  'use strict';

  const NAV_ITEMS = [
    { id: 'overview', label: 'Overview', route: '/overview' },
    { id: 'billing', label: 'Billing', route: '/billing' },
    { id: 'api-keys', label: 'API Keys', route: '/settings/api-keys' },
    { id: 'team', label: 'Team', route: '/settings/team' },
    { id: 'webhooks', label: 'Webhooks', route: '/developers/webhooks' },
    { id: 'onboarding', label: 'Onboarding', route: '/onboarding' },
  ];

  const uiState = {
    billingCycle: 'annual',
    sdkLang: 'curl',
    pingStatus: 'listening',
    replayedWebhook: false,
    revokedKeys: new Set(),
    toastMsg: '',
    toastTimer: null,
    overrideState: null,
    overrideTheme: null,
  };

  function parseRouteAndParams() {
    const searchParams = new URLSearchParams(window.location.search);
    const rawHash = window.location.hash || '#/overview';
    const stripped = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
    const qIdx = stripped.indexOf('?');
    const pathPart = (qIdx >= 0 ? stripped.slice(0, qIdx) : stripped) || '/overview';
    const hashParams = new URLSearchParams(qIdx >= 0 ? stripped.slice(qIdx + 1) : '');

    const getParam = (key) => hashParams.get(key) || searchParams.get(key) || '';
    const demoParam = getParam('demo').toLowerCase();
    const stateParam = (uiState.overrideState || getParam('state') || (demoParam === 'empty' || demoParam === 'loading' ? demoParam : '') || 'filled').toLowerCase();
    const themeParam = (
      uiState.overrideTheme ||
      getParam('theme') ||
      (demoParam === 'dark' || demoParam === 'light' ? demoParam : '') ||
      'light'
    ).toLowerCase();
    const variantParam = getParam('variant').toLowerCase();

    const cleanPath = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
    return {
      path: cleanPath,
      variant: variantParam,
      viewState: stateParam,
      theme: themeParam === 'dark' ? 'dark' : 'light',
    };
  }

  function showToast(msg) {
    uiState.toastMsg = msg;
    clearTimeout(uiState.toastTimer);
    render();
    uiState.toastTimer = setTimeout(() => {
      uiState.toastMsg = '';
      render();
    }, 2400);
  }

  function notifyParentRoute(path, variant) {
    if (window.parent === window) return;
    try {
      const fullRoute = variant ? `${path}?variant=${variant}` : path;
      window.parent.postMessage({ type: 'thinrule:route', route: fullRoute }, window.location.origin);
    } catch {
      // Cross-origin parent ignored safely
    }
  }

  function renderTopbar(activeId, ctx) {
    return `
      <header class="rc-topbar">
        <div class="rc-topbar-left">
          <a class="rc-brand" href="#/overview">
            <span class="rc-logo" aria-hidden="true">R</span>
            <span>Relay Cloud</span>
          </a>
          <nav class="rc-nav" aria-label="Primary navigation">
            ${NAV_ITEMS.map((item) => {
              const suffix = item.id === 'billing' && ctx.variant ? `?variant=${encodeURIComponent(ctx.variant)}` : '';
              return `
              <a class="rc-nav-link${item.id === activeId ? ' active' : ''}" href="#${item.route}${suffix}" data-nav-route="${item.route}">${item.label}</a>
            `;
            }).join('')}
          </nav>
        </div>
        <div class="rc-topbar-right">
          <span class="rc-env-pill"><span class="rc-env-dot" aria-hidden="true"></span>prod-us-east</span>
          <button type="button" class="rc-theme-toggle" data-action="toggle-theme" aria-label="Switch demo theme">
            ${ctx.theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>
      </header>
    `;
  }

  function renderLoadingView(title) {
    return `
      <div class="rc-page-head">
        <div>
          <div class="rc-skeleton" style="width:210px;height:26px"></div>
          <div class="rc-skeleton" style="width:320px;height:14px;margin-top:8px"></div>
        </div>
        <div class="rc-skeleton" style="width:120px;height:34px"></div>
      </div>
      <div class="rc-grid-3">
        <div class="rc-card"><div class="rc-skeleton" style="width:45%;height:13px"></div><div class="rc-skeleton" style="width:65%;height:28px"></div><div class="rc-skeleton" style="width:100%;height:7px"></div></div>
        <div class="rc-card"><div class="rc-skeleton" style="width:50%;height:13px"></div><div class="rc-skeleton" style="width:58%;height:28px"></div><div class="rc-skeleton" style="width:100%;height:7px"></div></div>
        <div class="rc-card"><div class="rc-skeleton" style="width:42%;height:13px"></div><div class="rc-skeleton" style="width:72%;height:28px"></div><div class="rc-skeleton" style="width:100%;height:7px"></div></div>
      </div>
      <div class="rc-card">
        <div class="rc-skeleton" style="width:180px;height:15px"></div>
        <div class="rc-skeleton" style="width:100%;height:42px"></div>
        <div class="rc-skeleton" style="width:100%;height:42px"></div>
        <div class="rc-skeleton" style="width:100%;height:42px"></div>
        <span class="rc-sub" style="text-align:center">Loading ${title} telemetry...</span>
      </div>
    `;
  }

  function renderEmptyView(title, subtitle, ctaLabel) {
    return `
      <div class="rc-page-head">
        <div>
          <h1 class="rc-h1">${title}</h1>
          <p class="rc-sub">${subtitle}</p>
        </div>
      </div>
      <div class="rc-empty">
        <div class="rc-empty-icon" aria-hidden="true">+</div>
        <h2 style="margin:0;font-size:16px;font-weight:650">No ${title} yet</h2>
        <p class="rc-sub" style="max-width:420px;margin:0">${subtitle}</p>
        <div style="margin-top:8px;display:flex;gap:8px">
          <button type="button" class="rc-btn primary" data-action="load-sample">${ctaLabel}</button>
          <a class="rc-btn" href="#/onboarding" style="text-decoration:none">Open Onboarding</a>
        </div>
      </div>
    `;
  }

  function renderOverview() {
    return `
      <div class="rc-page-head">
        <div>
          <h1 class="rc-h1">Overview</h1>
          <p class="rc-sub">Production ingress metrics and edge deployment health across 14 global regions.</p>
        </div>
        <div class="rc-head-actions">
          <span class="rc-pill green">All 14 regions nominal</span>
          <button type="button" class="rc-btn" data-action="toast" data-msg="Exported 24h SLA summary CSV">Export CSV</button>
        </div>
      </div>

      <div class="rc-grid-4">
        <div class="rc-card">
          <div class="rc-kpi-label"><span>Global Uptime</span><span class="rc-pill green">+0.01%</span></div>
          <div class="rc-kpi-value">99.98%</div>
          <span class="rc-sub" style="margin:0">30-day rolling SLA</span>
        </div>
        <div class="rc-card">
          <div class="rc-kpi-label"><span>Ingested Events</span><span class="rc-pill accent">+14.2%</span></div>
          <div class="rc-kpi-value">4.28M</div>
          <span class="rc-sub" style="margin:0">Last 24 hours</span>
        </div>
        <div class="rc-card">
          <div class="rc-kpi-label"><span>p95 Edge Latency</span><span class="rc-pill green">-6 ms</span></div>
          <div class="rc-kpi-value">38.4 ms</div>
          <span class="rc-sub" style="margin:0">Global median 19 ms</span>
        </div>
        <div class="rc-card">
          <div class="rc-kpi-label"><span>Error Rate</span><span class="rc-pill">Target &lt;0.1%</span></div>
          <div class="rc-kpi-value">0.02%</div>
          <span class="rc-sub" style="margin:0">0 critical incidents</span>
        </div>
      </div>

      <div class="rc-grid-split">
        <div class="rc-card">
          <div class="rc-kpi-label"><span>Throughput (req/sec, 24h window)</span><span class="rc-mono">peak 18,400/s</span></div>
          <div class="rc-bars" aria-label="24 hour throughput bar chart">
            <span style="height:44%"></span><span style="height:56%"></span><span style="height:64%"></span>
            <span style="height:52%"></span><span style="height:72%"></span><span style="height:84%"></span>
            <span style="height:78%"></span><span style="height:92%"></span><span style="height:88%"></span>
            <span style="height:96%"></span><span style="height:82%"></span><span style="height:76%"></span>
          </div>
        </div>
        <div class="rc-card">
          <div class="rc-kpi-label"><span>Recent Edge Deploys</span><span class="rc-mono">v2.14.3</span></div>
          <div style="display:flex;flex-direction:column;gap:11px;margin-top:4px">
            <div class="rc-row"><span class="rc-mono">prod-us-east</span><span class="rc-pill green">Live · 4m ago</span></div>
            <div class="rc-row"><span class="rc-mono">prod-eu-west</span><span class="rc-pill green">Live · 4m ago</span></div>
            <div class="rc-row"><span class="rc-mono">edge-ap-south</span><span class="rc-pill accent">Synced · 5m ago</span></div>
            <div class="rc-row"><span class="rc-mono">edge-sa-east</span><span class="rc-pill green">Live · 6m ago</span></div>
          </div>
        </div>
      </div>

      <div class="rc-card">
        <div class="rc-row">
          <span>Latest release <strong class="rc-mono">v2.14.3</strong> deployed by Elena Vance</span>
          <a class="rc-btn sm" href="#/developers/webhooks" style="text-decoration:none">Inspect webhook traces</a>
        </div>
      </div>
    `;
  }

  function renderBilling(variant) {
    if (variant === 'b') {
      const annual = uiState.billingCycle === 'annual';
      const starterPrice = annual ? '$39' : '$49';
      const scalePrice = annual ? '$239' : '$299';
      return `
        <div class="rc-page-head">
          <div>
            <h1 class="rc-h1">Plans &amp; Billing</h1>
            <p class="rc-sub">Compare capacity tiers or adjust enterprise SLA coverage.</p>
          </div>
          <div class="rc-tabs" role="tablist" aria-label="Billing cycle">
            <button type="button" class="rc-tab${!annual ? ' active' : ''}" data-action="cycle" data-cycle="monthly">Monthly</button>
            <button type="button" class="rc-tab${annual ? ' active' : ''}" data-action="cycle" data-cycle="annual">Annual (-20%)</button>
          </div>
        </div>

        <div class="rc-grid-3">
          <div class="rc-card">
            <div class="rc-kpi-label"><span>Starter</span><span class="rc-pill">Hobby</span></div>
            <div class="rc-price">${starterPrice}<small>/mo</small></div>
            <p class="rc-sub" style="margin:0">For prototypes and staging environments.</p>
            <ul class="rc-list">
              <li>1M events included</li>
              <li>3 team seats</li>
              <li>7-day payload logs</li>
            </ul>
            <button type="button" class="rc-btn" style="margin-top:auto" data-action="toast" data-msg="Starter downgrade preview opened">Downgrade</button>
          </div>

          <div class="rc-card featured">
            <div class="rc-kpi-label"><strong style="color:var(--rc-text)">Scale</strong><span class="rc-pill accent">Current Plan</span></div>
            <div class="rc-price">${scalePrice}<small>/mo</small></div>
            <p class="rc-sub" style="margin:0">Predictable throughput for production SaaS.</p>
            <ul class="rc-list">
              <li>10M events included</li>
              <li>15 seats + SAML 2.0 SSO</li>
              <li>30-day trace replay</li>
            </ul>
            <button type="button" class="rc-btn primary" style="margin-top:auto" data-action="toast" data-msg="Scale add-on configurator opened">Configure add-ons</button>
          </div>

          <div class="rc-card">
            <div class="rc-kpi-label"><span>Enterprise</span><span class="rc-pill green">99.99% SLA</span></div>
            <div class="rc-price">Custom</div>
            <p class="rc-sub" style="margin:0">Dedicated edge clusters and SOC 2 BAA.</p>
            <ul class="rc-list">
              <li>Unlimited custom volume</li>
              <li>Private VPC peering</li>
              <li>Dedicated Slack channel</li>
            </ul>
            <button type="button" class="rc-btn" style="margin-top:auto" data-action="toast" data-msg="Enterprise request queued">Talk to sales</button>
          </div>
        </div>

        <div class="rc-card">
          <div class="rc-row">
            <span>Current cycle spend: <strong class="rc-mono">$342.80</strong> (6.84M / 10M events consumed)</span>
            <button type="button" class="rc-btn sm" data-action="toast" data-msg="Downloaded 12-month invoice archive">View 12 invoices</button>
          </div>
        </div>
      `;
    }

    // Default & Variant A: Compact Metered Strip (invoices visible above the fold)
    return `
      <div class="rc-card elevated">
        <div class="rc-row">
          <div>
            <div style="display:flex;align-items:center;gap:9px">
              <h1 class="rc-h1" style="font-size:18px">Scale Plan</h1>
              <span class="rc-pill green">Active</span>
              ${variant === 'a' ? '<span class="rc-pill accent">Compact Strip</span>' : ''}
            </div>
            <p class="rc-sub">Renews Jan 1 · Visa ending 4242 · Auto-scale enabled</p>
          </div>
          <div style="display:flex;align-items:center;gap:16px">
            <div style="text-align:right">
              <div class="rc-price" style="font-size:22px">$299<small>/mo</small></div>
              <div class="rc-mono" style="color:var(--rc-amber)">+$43.80 metered</div>
            </div>
            <button type="button" class="rc-btn primary" data-action="toast" data-msg="Manage plan dialog opened">Manage plan</button>
          </div>
        </div>
      </div>

      <div class="rc-grid-3">
        <div class="rc-card">
          <div class="rc-kpi-label"><span>Ingested Events</span><span class="rc-mono">68%</span></div>
          <div class="rc-kpi-value" style="font-size:20px">6.84M <span style="font-size:12px;font-weight:400;color:var(--rc-muted)">/ 10M</span></div>
          <div class="rc-meter"><div class="rc-meter-fill" style="width:68%"></div></div>
        </div>
        <div class="rc-card">
          <div class="rc-kpi-label"><span>Team Seats</span><span class="rc-mono">73%</span></div>
          <div class="rc-kpi-value" style="font-size:20px">11 <span style="font-size:12px;font-weight:400;color:var(--rc-muted)">/ 15</span></div>
          <div class="rc-meter"><div class="rc-meter-fill green" style="width:73%"></div></div>
        </div>
        <div class="rc-card">
          <div class="rc-kpi-label"><span>Log Retention</span><span class="rc-mono">85%</span></div>
          <div class="rc-kpi-value" style="font-size:20px">25.4 GB <span style="font-size:12px;font-weight:400;color:var(--rc-muted)">/ 30 GB</span></div>
          <div class="rc-meter"><div class="rc-meter-fill amber" style="width:85%"></div></div>
        </div>
      </div>

      <div class="rc-card flush">
        <table class="rc-table">
          <thead>
            <tr><th>Invoice</th><th>Period</th><th>Events</th><th>Amount</th><th>Status</th></tr>
          </thead>
          <tbody>
            <tr><td class="rc-mono">INV-2026-12</td><td>Dec 1 - Dec 31</td><td>6.84M</td><td class="rc-mono">$342.80</td><td><span class="rc-pill amber">Accruing</span></td></tr>
            <tr><td class="rc-mono">INV-2026-11</td><td>Nov 1 - Nov 30</td><td>9.12M</td><td class="rc-mono">$318.40</td><td><span class="rc-pill green">Paid</span></td></tr>
            <tr><td class="rc-mono">INV-2026-10</td><td>Oct 1 - Oct 31</td><td>7.90M</td><td class="rc-mono">$299.00</td><td><span class="rc-pill green">Paid</span></td></tr>
          </tbody>
        </table>
      </div>
    `;
  }

  function renderApiKeys() {
    const keys = [
      { id: 'k1', name: 'Production Ingest', prefix: 'rk_live_98a4...f21c', scopes: ['Write', 'Hooks'], expires: '42d' },
      { id: 'k2', name: 'Staging Replay', prefix: 'rk_test_31b0...8e9d', scopes: ['Read'], expires: '14d' },
      { id: 'k3', name: 'CI Deploy Bot', prefix: 'rk_ci_77c2...10ab', scopes: ['Deploy'], expires: '3d left', warn: true },
    ];
    return `
      <div class="rc-page-head">
        <div>
          <h1 class="rc-h1">API Keys</h1>
          <p class="rc-sub">Scoped credentials for backend workers, CI pipelines, and CLI deployments.</p>
        </div>
        <button type="button" class="rc-btn primary" data-action="toast" data-msg="New scoped API key wizard opened">+ Issue Scoped Key</button>
      </div>

      <div class="rc-card flush">
        <table class="rc-table">
          <thead>
            <tr><th>Key Name</th><th>Prefix</th><th>Scopes</th><th>Expires</th><th style="text-align:right">Actions</th></tr>
          </thead>
          <tbody>
            ${keys
              .map((k) => {
                const revoked = uiState.revokedKeys.has(k.id);
                return `
                <tr style="${revoked ? 'opacity:0.48' : ''}">
                  <td><strong style="color:var(--rc-text)">${k.name}</strong></td>
                  <td class="rc-mono">${k.prefix}</td>
                  <td>${k.scopes.map((s) => `<span class="rc-pill accent">${s}</span>`).join(' ')}</td>
                  <td>${k.warn ? `<span class="rc-pill amber">${k.expires}</span>` : k.expires}</td>
                  <td style="text-align:right">
                    ${
                      revoked
                        ? '<span class="rc-pill red">Revoked</span>'
                        : `<div style="display:inline-flex;gap:12px;align-items:center">
                             <button type="button" class="rc-btn sm" data-action="toast" data-msg="Copied prefix ${k.prefix}">Copy</button>
                             <button type="button" class="rc-btn sm danger" data-action="revoke-key" data-key-id="${k.id}">Revoke</button>
                           </div>`
                    }
                  </td>
                </tr>
              `;
              })
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="rc-grid-2">
        <div class="rc-card">
          <div class="rc-kpi-label"><span>Webhook Signing Secret</span><span class="rc-pill green">HMAC-SHA256</span></div>
          <div class="rc-mono">whsec_7a19d82c••••••••91ef</div>
          <span class="rc-sub" style="margin:0">Verified across 1,420 webhook requests in the last 24h.</span>
        </div>
        <div class="rc-card">
          <div class="rc-kpi-label"><span>Key Rotation Policy</span><span class="rc-mono">90 days</span></div>
          <p class="rc-sub" style="margin:0">Owners receive automated alerts 7 days before any production key expires.</p>
        </div>
      </div>
    `;
  }

  function renderTeam() {
    const members = [
      { init: 'EV', bg: '#4f46e5', name: 'Elena Vance', email: 'elena@relaycloud.dev', role: 'Owner', scope: 'All Envs' },
      { init: 'MC', bg: '#0284c7', name: 'Marcus Chen', email: 'marcus@relaycloud.dev', role: 'Admin', scope: 'Production' },
      { init: 'PN', bg: '#059669', name: 'Priya Nair', email: 'priya@relaycloud.dev', role: 'Engineer', scope: 'Staging + CI' },
      { init: 'JL', bg: '#d97706', name: 'Jonas Lind', email: 'jonas@relaycloud.dev', role: 'Viewer', scope: 'Read-only' },
    ];
    return `
      <div class="rc-page-head">
        <div>
          <div style="display:flex;align-items:center;gap:10px">
            <h1 class="rc-h1">Team Access</h1>
            <span class="rc-pill green">SAML 2.0 Verified</span>
          </div>
          <p class="rc-sub">Role-based access control and SCIM directory sync (11 of 15 seats active).</p>
        </div>
        <button type="button" class="rc-btn primary" data-action="toast" data-msg="Invite teammate modal opened">Invite member</button>
      </div>

      <div class="rc-card flush">
        <table class="rc-table">
          <thead>
            <tr><th>Member</th><th>Role</th><th>Environment Scope</th><th>Status</th></tr>
          </thead>
          <tbody>
            ${members
              .map(
                (m) => `
              <tr>
                <td>
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="rc-avatar" style="background:${m.bg}">${m.init}</span>
                    <div>
                      <div style="color:var(--rc-text);font-weight:600">${m.name}</div>
                      <div style="font-size:11.5px;color:var(--rc-muted)">${m.email}</div>
                    </div>
                  </div>
                </td>
                <td><span class="rc-pill">${m.role}</span></td>
                <td class="rc-mono">${m.scope}</td>
                <td><span class="rc-pill green">Active</span></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderWebhooks() {
    const statusPill = uiState.replayedWebhook
      ? '<span class="rc-pill green">200 Replayed</span>'
      : '<span class="rc-pill red">502 Retry</span>';
    return `
      <div class="rc-page-head">
        <div>
          <h1 class="rc-h1">Webhooks</h1>
          <p class="rc-sub">99.4% delivery rate across 3 active endpoints with automatic exponential backoff.</p>
        </div>
        <div class="rc-head-actions">
          <button type="button" class="rc-btn" data-action="replay-webhook">${uiState.replayedWebhook ? 'Replayed OK' : 'Replay failed'}</button>
          <button type="button" class="rc-btn primary" data-action="toast" data-msg="Add endpoint dialog opened">+ Add Endpoint</button>
        </div>
      </div>

      <div class="rc-grid-split">
        <div class="rc-card">
          <div class="rc-row">
            <span class="rc-mono">https://api.acme.io/hooks/relay</span>
            ${statusPill}
          </div>
          <div class="rc-bars green" style="height:82px">
            <span style="height:70%"></span><span style="height:82%"></span><span style="height:76%"></span>
            <span style="height:88%"></span><span class="${uiState.replayedWebhook ? '' : 'err'}" style="height:${uiState.replayedWebhook ? '86%' : '38%'}"></span><span style="height:90%"></span>
            <span style="height:84%"></span><span style="height:92%"></span><span style="height:80%"></span>
            <span style="height:94%"></span><span style="height:86%"></span><span style="height:78%"></span>
          </div>
          <div class="rc-row" style="font-size:12px;color:var(--rc-muted)">
            <span>Subscribed: invoice.paid, key.rotated, deploy.ready</span>
            <span class="rc-mono">142 ms avg</span>
          </div>
        </div>

        <pre class="rc-code">${
          uiState.replayedWebhook
            ? `<span style="color:#34d399">HTTP 200 OK · replayed manually</span>
{
  "event": "invoice.paid",
  "id": "evt_01jf8k2a",
  "delivered_ms": 88
}`
            : `<span style="color:#f87171">HTTP 502 Bad Gateway · attempt 2/5</span>
{
  "event": "invoice.paid",
  "id": "evt_01jf8k2a",
  "retry_in": "30s"
}`
        }</pre>
      </div>

      <div class="rc-card">
        <div class="rc-row">
          <div>
            <div class="rc-mono">https://hooks.slack.com/services/T09/B88/x92</div>
            <div class="rc-sub">Subscribed: incident.opened, budget.threshold</div>
          </div>
          <span class="rc-pill green">100% OK · 64 ms</span>
        </div>
      </div>
    `;
  }

  function renderOnboarding() {
    const snippets = {
      curl: `curl -X POST https://api.relaycloud.dev/v1/ping \\\n  -H "Authorization: Bearer rk_test_31b0" \\\n  -d '{"source":"onboarding"}'`,
      node: `await fetch('https://api.relaycloud.dev/v1/ping', {\n  method: 'POST',\n  headers: { Authorization: 'Bearer rk_test_31b0' },\n  body: JSON.stringify({ source: 'onboarding' }),\n});`,
      python: `requests.post(\n  "https://api.relaycloud.dev/v1/ping",\n  headers={"Authorization": "Bearer rk_test_31b0"},\n  json={"source": "onboarding"},\n)`,
      go: `req, _ := http.NewRequest("POST", "https://api.relaycloud.dev/v1/ping", body)\nreq.Header.Set("Authorization", "Bearer rk_test_31b0")`,
    };
    const verified = uiState.pingStatus === 'verified';
    return `
      <div class="rc-page-head">
        <div>
          <h1 class="rc-h1">Get Started with Relay Cloud</h1>
          <p class="rc-sub">Connect your app and verify your first live event in under a minute.</p>
        </div>
        <span class="rc-pill ${verified ? 'green' : 'accent'}">${verified ? '3 of 3 steps complete' : '2 of 3 steps'}</span>
      </div>

      <div class="rc-grid-2">
        <div style="display:flex;flex-direction:column;gap:10px">
          <div class="rc-step done">
            <span class="rc-step-num">1</span>
            <div><strong>Create workspace</strong><div class="rc-sub" style="margin:0">prod-us-east cluster provisioned</div></div>
          </div>
          <div class="rc-step ${verified ? 'done' : 'active'}">
            <span class="rc-step-num">2</span>
            <div><strong>Send first test event</strong><div class="rc-sub" style="margin:0">${verified ? 'Received 200 OK on /v1/ping' : 'Waiting on /v1/events/ping'}</div></div>
          </div>
          <div class="rc-step ${verified ? 'active' : ''}">
            <span class="rc-step-num">3</span>
            <div><strong>Verify webhook signing</strong><div class="rc-sub" style="margin:0">Optional HMAC-SHA256 verification</div></div>
          </div>
        </div>

        <div class="rc-card" style="justify-content:space-between">
          <div class="rc-tabs" role="tablist" aria-label="SDK language">
            ${['curl', 'node', 'python', 'go']
              .map(
                (lang) =>
                  `<button type="button" class="rc-tab${uiState.sdkLang === lang ? ' active' : ''}" data-action="sdk" data-lang="${lang}">${lang.toUpperCase()}</button>`
              )
              .join('')}
          </div>
          <pre class="rc-code">${snippets[uiState.sdkLang] || snippets.curl}</pre>
          <div class="rc-row">
            <span class="rc-pill green">${verified ? 'Event verified (42 ms)' : 'Listening live...'}</span>
            <button type="button" class="rc-btn primary" data-action="send-ping">${verified ? 'Ping verified' : 'Send test ping'}</button>
          </div>
        </div>
      </div>
    `;
  }

  function resolveScreen(path) {
    if (path === '/billing') return { id: 'billing', title: 'Billing & Usage', emptySub: 'Connect a Stripe billing profile to start tracking metered usage and invoices.', cta: 'Load billing sample' };
    if (path === '/settings/api-keys') return { id: 'api-keys', title: 'API Keys', emptySub: 'Issue your first scoped API key to authenticate backend workers and CI deploys.', cta: 'Load sample keys' };
    if (path === '/settings/team') return { id: 'team', title: 'Team Access', emptySub: 'Invite collaborators or configure SAML 2.0 SSO to manage workspace roles.', cta: 'Load sample directory' };
    if (path === '/developers/webhooks') return { id: 'webhooks', title: 'Webhooks', emptySub: 'Register an HTTPS endpoint to stream real-time invoice and deploy events.', cta: 'Load sample endpoints' };
    if (path === '/onboarding') return { id: 'onboarding', title: 'Onboarding', emptySub: 'Provision your first Relay Cloud workspace to start sending test pings.', cta: 'Start setup checklist' };
    return { id: 'overview', title: 'Overview', emptySub: 'Send your first ingress event to populate global uptime and latency telemetry.', cta: 'Load sample telemetry' };
  }

  function render() {
    const ctx = parseRouteAndParams();
    document.documentElement.dataset.theme = ctx.theme;
    const screen = resolveScreen(ctx.path);
    let bodyHtml = '';

    if (ctx.viewState === 'loading') {
      bodyHtml = renderLoadingView(screen.title);
    } else if (ctx.viewState === 'empty') {
      bodyHtml = renderEmptyView(screen.title, screen.emptySub, screen.cta);
    } else {
      switch (screen.id) {
        case 'billing':
          bodyHtml = renderBilling(ctx.variant);
          break;
        case 'api-keys':
          bodyHtml = renderApiKeys();
          break;
        case 'team':
          bodyHtml = renderTeam();
          break;
        case 'webhooks':
          bodyHtml = renderWebhooks();
          break;
        case 'onboarding':
          bodyHtml = renderOnboarding();
          break;
        default:
          bodyHtml = renderOverview();
          break;
      }
    }

    const root = document.getElementById('relay-root');
    root.innerHTML = `
      ${renderTopbar(screen.id, ctx)}
      <main class="rc-main">${bodyHtml}</main>
      ${uiState.toastMsg ? `<div class="rc-toast" role="status">${uiState.toastMsg}</div>` : ''}
    `;
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const act = btn.dataset.action;
    if (act === 'toggle-theme') {
      const cur = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
      uiState.overrideTheme = cur === 'dark' ? 'light' : 'dark';
      render();
    } else if (act === 'load-sample') {
      uiState.overrideState = 'filled';
      showToast('Loaded live sample data');
    } else if (act === 'cycle') {
      uiState.billingCycle = btn.dataset.cycle === 'monthly' ? 'monthly' : 'annual';
      render();
    } else if (act === 'sdk') {
      uiState.sdkLang = btn.dataset.lang || 'curl';
      render();
    } else if (act === 'send-ping') {
      uiState.pingStatus = 'verified';
      showToast('Received 200 OK on /v1/ping (42 ms)');
    } else if (act === 'replay-webhook') {
      uiState.replayedWebhook = true;
      showToast('Replayed evt_01jf8k2a (HTTP 200 OK)');
    } else if (act === 'revoke-key') {
      const kid = btn.dataset.keyId;
      if (kid) {
        uiState.revokedKeys.add(kid);
        showToast('API key revoked immediately');
      }
    } else if (act === 'toast') {
      showToast(btn.dataset.msg || 'Done');
    }
  });

  window.addEventListener('hashchange', () => {
    uiState.overrideState = null;
    const ctx = parseRouteAndParams();
    render();
    notifyParentRoute(ctx.path, ctx.variant);
  });

  window.addEventListener('message', (e) => {
    if (e.origin !== window.location.origin) return;
    const msg = e.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'thinrule:board-goto-subroute' && typeof msg.subroute === 'string') {
      window.location.hash = msg.subroute.startsWith('#') ? msg.subroute : `#${msg.subroute}`;
    } else if (msg.type === 'thinrule:set-theme' && (msg.theme === 'dark' || msg.theme === 'light')) {
      uiState.overrideTheme = msg.theme;
      render();
    }
  });

  if (!window.location.hash) {
    window.location.replace(`${window.location.pathname}${window.location.search}#/overview`);
  }
  const initialCtx = parseRouteAndParams();
  render();
  notifyParentRoute(initialCtx.path, initialCtx.variant);
})();
