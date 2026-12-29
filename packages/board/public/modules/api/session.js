import { AUTHOR_KEY, preferences } from '../core/state.js';
import { state } from '../core/store.js';
import { $, esc, toast } from '../core/dom.js';
import { apiFetch } from './client.js';
import { formatTime } from '../utils/format.js';
import { loadState } from '../core/bootstrap.js';

export function canDeleteComment(c) {
  if (!state.session || !c || c.bucket === 'claude-archive') return false;
  if (state.session.role === 'owner') return true;
  return String(c.author || '').trim().toLowerCase() === String(state.session.author || '').trim().toLowerCase();
}

export function canEditMessage(msg) {
  if (!state.session || !msg) return false;
  if (state.session.role === 'owner') return true;
  return String(msg.author || '').trim().toLowerCase() === String(state.session.author || '').trim().toLowerCase();
}

export function bindSession() {
  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const author = $('login-author').value.trim() || 'Owner';
    const password = $('login-password').value;
    $('login-error').classList.add('hidden');
    try {
      await apiFetch('api/login', { method: 'POST', body: JSON.stringify({ author, password }) });
      preferences.setItem(AUTHOR_KEY, author);
      $('login-password').value = '';
      const rt = safeReturnPath(new URLSearchParams(window.location.search).get('returnTo'));
      if (rt) {
        window.location.href = rt;
        return;
      }
      await loadState();
    } catch (err) {
      $('login-error').textContent = err.message || 'Sign-in failed';
      $('login-error').classList.remove('hidden');
    }
  });

  (async () => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const authErr = sp.get('auth_error');
      if (authErr && $('login-error')) {
        $('login-error').textContent = authErr;
        $('login-error').classList.remove('hidden');
      }
      const resp = await fetch('./api/auth/config');
      if (!resp.ok) return;
      const cfg = await resp.json();
      if (cfg?.guestMode && $('login-password-wrap') && $('login-password')) {
        $('login-password-wrap').classList.add('hidden');
        $('login-password').removeAttribute('required');
        if ($('login-submit-btn')) $('login-submit-btn').textContent = 'Continue to board';
      }
      if (cfg?.googleEnabled && $('google-login-wrap') && $('google-login-btn')) {
        const currentRel = `${window.location.pathname || '/'}${window.location.search || ''}${window.location.hash || ''}`;
        const rt = safeReturnPath(sp.get('returnTo')) || (currentRel.startsWith('/') && !currentRel.startsWith('//') ? currentRel : '/');
        $('google-login-btn').href = `./api/auth/google/start?returnTo=${encodeURIComponent(rt)}`;
        if (cfg.allowedDomain) {
          $('google-login-btn').textContent = `Sign in with Google (@${cfg.allowedDomain})`;
        }
        $('google-login-wrap').classList.remove('hidden');
      }
    } catch {
      // ignore
    }
  })();
}

export async function openMcpAccessModal() {
  document.getElementById('mcp-access-modal')?.remove();
  const origin = window.location.origin;
  const mcpUrl = `${origin}/mcp`;
  let tokens = [];
  try {
    const res = await apiFetch('api/auth/tokens');
    tokens = Array.isArray(res?.tokens) ? res.tokens : [];
  } catch {
    tokens = [];
  }

  const backdrop = document.createElement('div');
  backdrop.id = 'mcp-access-modal';
  backdrop.className = 'mcp-modal-backdrop';
  const renderModal = (freshToken = '') => {
    backdrop.innerHTML = `
      <div class="mcp-modal-card" role="dialog" aria-label="Personal MCP tokens">
        <div class="mcp-modal-head">
          <h3>Personal MCP tokens</h3>
          <button type="button" class="btn btn-ghost btn-icon" data-close-mcp-modal="1" aria-label="Close">&times;</button>
        </div>
        <div class="mcp-modal-section">
          ${
            state.teamEnabled
              ? `<div class="mcp-modal-label">OAuth 2.1 endpoint</div>
          <div class="mcp-copy-row">
            <code>${esc(mcpUrl)}</code>
            <button type="button" class="btn btn-ghost" data-copy-mcp-url="${esc(mcpUrl)}">Copy</button>
          </div>
          <div class="mcp-modal-hint">Add this URL in Claude, Cursor, or Codex to authenticate automatically through the board.</div>`
              : `<div class="mcp-modal-label">Local MCP endpoint (Bearer token)</div>
          <div class="mcp-copy-row">
            <code>${esc(mcpUrl)}</code>
            <button type="button" class="btn btn-ghost" data-copy-mcp-url="${esc(mcpUrl)}">Copy</button>
          </div>
          <div class="mcp-modal-hint">Thinrule Pro authenticates with the local Bearer token in <code>.thinrule/token</code> (exported as <code>THINRULE_TOKEN</code> for <code>.mcp.json</code>).</div>`
          }
        </div>
        <div class="mcp-modal-section">
          <div class="mcp-modal-label">Personal access tokens (for CLI and headless agents)</div>
          ${
            freshToken
              ? `<div class="mcp-fresh-token">
                  <div><strong>New token (shown once):</strong></div>
                  <div class="mcp-copy-row">
                    <code>${esc(freshToken)}</code>
                    <button type="button" class="btn btn-primary" data-copy-mcp-url="${esc(freshToken)}">Copy token</button>
                  </div>
                </div>`
              : ''
          }
          <form class="mcp-create-form" data-create-mcp-token="1">
            <input type="text" class="text-input" name="label" placeholder="Token label (e.g. Codex CLI)" maxlength="64" />
            <button type="submit" class="btn btn-primary">Create token</button>
          </form>
          <div class="mcp-token-list">
            ${
              tokens.length === 0
                ? '<div class="mcp-modal-hint">No active personal tokens yet.</div>'
                : tokens
                    .map(
                      (tk) => `
                      <div class="mcp-token-row">
                        <div>
                          <div class="mcp-token-title">${esc(tk.label)} <span class="mono">${esc(tk.prefix)}...</span></div>
                          <div class="mcp-modal-hint">${esc(tk.author)} (${esc(tk.role)}) · created ${esc(formatTime(tk.createdAt))}</div>
                        </div>
                        <button type="button" class="btn btn-ghost" data-revoke-mcp-token="${esc(tk.id)}">Revoke</button>
                      </div>
                    `
                    )
                    .join('')
            }
          </div>
        </div>
      </div>
    `;
  };
  renderModal();
  document.body.appendChild(backdrop);

  backdrop.addEventListener('click', async (ev) => {
    if (ev.target === backdrop || ev.target.closest('[data-close-mcp-modal]')) {
      backdrop.remove();
      return;
    }
    const copyBtn = ev.target.closest('[data-copy-mcp-url]');
    if (copyBtn) {
      try {
        await navigator.clipboard.writeText(copyBtn.dataset.copyMcpUrl);
        toast('Copied');
      } catch {
        toast('Copy failed');
      }
      return;
    }
    const revBtn = ev.target.closest('[data-revoke-mcp-token]');
    if (revBtn) {
      const id = revBtn.dataset.revokeMcpToken;
      await apiFetch(`api/auth/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' });
      tokens = tokens.filter((x) => x.id !== id);
      renderModal();
      toast('Token revoked');
    }
  });

  backdrop.addEventListener('submit', async (ev) => {
    const form = ev.target.closest('[data-create-mcp-token]');
    if (!form) return;
    ev.preventDefault();
    const label = form.querySelector('input[name="label"]')?.value.trim() || 'MCP Token';
    const created = await apiFetch('api/auth/tokens', { method: 'POST', body: JSON.stringify({ label }) });
    if (created?.record) tokens.unshift(created.record);
    renderModal(created?.token || '');
    toast('Personal token created');
  });
}

export function getAccountDetails(session) {
  const isOwner = session?.role === 'owner';
  const authorName = session?.author || 'Team';
  const authorInitial = /^(owner|alex)$/i.test(String(authorName).trim())
    ? 'A' : String(authorName).trim().charAt(0).toUpperCase() || 'A';
  return { isOwner, authorName, authorInitial };
}

export function safeReturnPath(value) {
  if (!value?.startsWith('/') || /^\/[\\/]/.test(value) || /[\x00-\x1f]/.test(value)) return '';
  return value;
}
