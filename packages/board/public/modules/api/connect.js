import { actions } from '../core/actions.js';
import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { openMcpAccessModal } from './session.js';

export function bindConnectDialog() {
  let activeMcpClient = 'claude';

  function getMcpCommandForClient(client) {
    const mcpEndpoint = state.mcpConnectEnabled === false ? 'http://127.0.0.1:4195/mcp' : `${window.location.origin}/mcp`;
    if (client === 'cursor') return `thinrule init --url http://127.0.0.1:3000 --client cursor`;
    if (client === 'codex') return `codex mcp add thinrule --url ${mcpEndpoint}`;
    if (client === 'other') return mcpEndpoint;
    return `claude mcp add --transport http thinrule ${mcpEndpoint}`;
  }

  function hydrateConnectDialogUrls() {
    actions.syncConnectDialogSubtitle();
    const cmdEl = $('mcp-active-cmd');
    if (cmdEl) cmdEl.textContent = getMcpCommandForClient(activeMcpClient);
    const dlg = $('connect-dialog');
    if (dlg) {
      dlg.querySelectorAll('[data-mcp-client]').forEach((btn) => {
        const isAct = btn.dataset.mcpClient === activeMcpClient;
        btn.classList.toggle('is-active', isAct);
        btn.setAttribute('aria-checked', isAct ? 'true' : 'false');
        btn.setAttribute('tabindex', isAct ? '0' : '-1');
      });
    }
  }

  function updateCodeScrollMasks(scope) {
    (scope || document).querySelectorAll('.vp-code-scroll').forEach((el) => {
      el.classList.toggle('fits', el.scrollWidth <= el.clientWidth + 2);
    });
  }

  const copyTimers = new WeakMap();
  let lastAnnouncedCopy = '';

  function legacyCopy(text) {
    const previousFocus = document.activeElement;
    const field = Object.assign(document.createElement('textarea'), { value: text });
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
    document.body.append(field);
    field.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      field.remove();
      previousFocus?.focus?.({ preventScroll: true });
    }
  }

  function reportCopy(button, ok) {
    const tip = button?.nextElementSibling;
    clearTimeout(copyTimers.get(button));
    button.removeAttribute('data-copied');
    button.removeAttribute('data-failed');

    let message = ok ? 'Copied' : 'Copy failed';
    if (message === lastAnnouncedCopy) message += '\u00A0';
    lastAnnouncedCopy = message;

    if (tip) tip.textContent = '';
    void button.offsetWidth;
    button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
    requestAnimationFrame(() => {
      if (tip) tip.textContent = message;
    });
    copyTimers.set(
      button,
      setTimeout(() => {
        button.removeAttribute('data-copied');
        button.removeAttribute('data-failed');
        if (tip) tip.textContent = '';
      }, 1800)
    );
  }

  async function runDeclarativeCopy(button, target) {
    if (!button || !target) return;
    const text = target.matches('input, textarea')
      ? target.value
      : (target.innerText || target.textContent || '').trim();
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (!legacyCopy(text)) {
        throw new Error('Copy failed');
      }
      reportCopy(button, true);
    } catch {
      if (legacyCopy(text)) reportCopy(button, true);
      else reportCopy(button, false);
    }
  }

  hydrateConnectDialogUrls();

  if ('CommandEvent' in window) {
    document.addEventListener(
      'command',
      (event) => {
        if (event.command && event.command.startsWith('--copy')) {
          runDeclarativeCopy(event.source, event.target);
        } else if (event.command === 'show-modal' && event.target instanceof HTMLDialogElement) {
          hydrateConnectDialogUrls();
          requestAnimationFrame(() => {
            updateCodeScrollMasks(event.target);
            $('mcp-copy-primary')?.focus();
          });
        }
      },
      true
    );
  } else {
    document.addEventListener('click', (event) => {
      if (event.defaultPrevented) return;
      const button = event.target?.closest?.('button[command][commandfor]');
      if (!button) return;
      const cmd = button.getAttribute('command');
      const target = document.getElementById(button.getAttribute('commandfor'));
      if (!target) return;
      if (cmd === 'show-modal' && target instanceof HTMLDialogElement) {
        hydrateConnectDialogUrls();
        if (!target.open) target.showModal();
        requestAnimationFrame(() => {
          updateCodeScrollMasks(target);
          $('mcp-copy-primary')?.focus();
        });
      } else if (cmd === 'close' && target instanceof HTMLDialogElement) {
        if (target.open) target.close();
      } else if (cmd && cmd.startsWith('--copy')) {
        runDeclarativeCopy(button, target);
      }
    });
  }

  const connectDlg = $('connect-dialog');
  if (connectDlg) {
    const CLIENT_ORDER = ['claude', 'cursor', 'codex', 'other'];
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      connectDlg.addEventListener('click', (event) => {
        if (event.target !== connectDlg) return;
        const rect = connectDlg.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) connectDlg.close();
      });
    }
    connectDlg.addEventListener('keydown', (event) => {
      const radioGroup = event.target?.closest?.('[role="radiogroup"]');
      if (!radioGroup) return;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const curIdx = Math.max(0, CLIENT_ORDER.indexOf(activeMcpClient));
      let nextIdx = curIdx;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIdx = (curIdx + 1) % CLIENT_ORDER.length;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIdx = (curIdx - 1 + CLIENT_ORDER.length) % CLIENT_ORDER.length;
      else if (event.key === 'Home') nextIdx = 0;
      else if (event.key === 'End') nextIdx = CLIENT_ORDER.length - 1;
      activeMcpClient = CLIENT_ORDER[nextIdx];
      hydrateConnectDialogUrls();
      const copyPrimary = $('mcp-copy-primary');
      if (copyPrimary) {
        copyPrimary.removeAttribute('data-copied');
        copyPrimary.removeAttribute('data-failed');
      }
      const activeBtn = connectDlg.querySelector(`[data-mcp-client="${activeMcpClient}"]`);
      activeBtn?.focus();
      requestAnimationFrame(() => updateCodeScrollMasks(connectDlg));
    });
    connectDlg.addEventListener('click', (event) => {
      const tabBtn = event.target?.closest?.('[data-mcp-client]');
      if (tabBtn) {
        activeMcpClient = tabBtn.dataset.mcpClient || 'claude';
        hydrateConnectDialogUrls();
        const copyPrimary = $('mcp-copy-primary');
        if (copyPrimary) {
          copyPrimary.removeAttribute('data-copied');
          copyPrimary.removeAttribute('data-failed');
        }
        requestAnimationFrame(() => updateCodeScrollMasks(connectDlg));
        return;
      }
      if (event.target?.closest?.('[data-open-mcp-tokens]')) {
        connectDlg.close();
        openMcpAccessModal();
      }
    });
  }
}

export function syncConnectDialogSubtitle() {
  const mcpDisabled = state.mcpConnectEnabled === false;
  const sub = document.querySelector('#connect-dialog .vp-dialog-subtitle');
  if (sub) {
    sub.textContent = mcpDisabled
      ? 'Hosted preview is read-only for MCP. Run Thinrule locally (npx thinrule) to connect Claude Code, Cursor, or Codex directly to your repo.'
      : state.tokenLabEnabled
        ? 'Give your agent live access to pins, Token Lab diffs, threads, and A/B variants via MCP.'
        : 'Give your agent live access to pins, threads, UX states, and A/B variants via MCP.';
  }
  const tokensBtn = document.querySelector('#connect-dialog [data-open-mcp-tokens]');
  if (tokensBtn) {
    tokensBtn.classList.toggle('hidden', mcpDisabled);
  }
  const oauthBadge = document.querySelector('#connect-dialog .vp-oauth-badge');
  if (oauthBadge) {
    oauthBadge.classList.toggle('hidden', mcpDisabled || !state.teamEnabled);
  }
}
