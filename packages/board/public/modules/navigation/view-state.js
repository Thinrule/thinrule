import { state } from '../core/store.js';
import { $ } from '../core/dom.js';

export function cleanTabLabel(el) {
  if (!el) return '';
  return String(el.textContent || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*[·•]\s*\d+.*$/, '')
    .trim();
}

export function normalizeTabBase(label) {
  return String(label || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*[·•]\s*\d+.*$/, '')
    .replace(/\s*\d+\s*$/, '')
    .trim()
    .toLowerCase();
}

export function tabLabelsMatch(actual, wanted) {
  const a = String(actual || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const w = String(wanted || '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!a || !w) return false;
  if (a === w) return true;
  const ab = normalizeTabBase(a);
  const wb = normalizeTabBase(w);
  return Boolean(ab && wb && ab === wb);
}

export function getIframeActiveTabs(doc) {
  if (!doc || !doc.body) return [];
  const tabs = Array.from(doc.querySelectorAll('[role="tab"][aria-selected="true"], [role="tab"][data-state="active"]'));
  const out = [];
  for (const t of tabs) {
    const label = cleanTabLabel(t);
    if (label && !out.includes(label)) out.push(label);
  }
  return out;
}

export function getIframeOpenDialogTitle(doc) {
  if (!doc || !doc.body) return '';
  const dlg = doc.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="dialog"]:not([hidden])');
  if (!dlg) return '';
  const heading = dlg.querySelector('h1, h2, h3, [data-slot="dialog-title"], [data-slot="sheet-title"]');
  return String(heading?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48) || 'open';
}

export function getStorybookSubview(doc) {
  if (state.storybookSubroute?.subroute) {
    return {
      key: `subroute:${state.storybookSubroute.subroute}`,
      subroute: state.storybookSubroute.subroute,
      label: state.storybookSubroute.label || state.storybookSubroute.subroute,
      explicit: true,
    };
  }
  if (!doc || !doc.body) return null;
  const sbRoot = doc.getElementById('storybook-root');
  if (!sbRoot) return null;
  const marked = sbRoot.querySelector('[data-board-subroute]');
  if (marked) {
    const sub = String(marked.getAttribute('data-board-subroute') || '').trim().slice(0, 120);
    if (sub) {
      const lbl = String(marked.getAttribute('data-board-subroute-label') || sub).trim().slice(0, 120);
      return { key: `subroute:${sub}`, subroute: sub, label: lbl, explicit: true };
    }
  }
  // Automatic DOM subscreen fingerprint: active visible h1 outside open dialogs
  const h1Candidates = Array.from(sbRoot.querySelectorAll('main h1, [data-slot="sidebar-inset"] h1, h1')).filter(
    (el) => !el.closest('[role="dialog"], [role="alertdialog"], [hidden], [aria-hidden="true"]')
  );
  const h1 = h1Candidates.find((el) => {
    const t = String(el.textContent || '').replace(/\s+/g, ' ').trim();
    return Boolean(t);
  });
  if (h1) {
    const title = String(h1.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (title) return { key: `view:${title}`, subroute: '', label: title, explicit: false };
  }
  return null;
}

export function getIframeViewSignature(doc) {
  if (!doc || !doc.body) return '';
  const sbView = getStorybookSubview(doc)?.key || '';
  const tabs = getIframeActiveTabs(doc).join('>');
  const dlg = getIframeOpenDialogTitle(doc);
  return `${sbView}||${tabs}||${dlg}`;
}

function getSafeToggleLabel(doc, inp) {
  if (!inp) return '';
  const direct = String(inp.getAttribute('aria-label') || '').trim();
  if (direct) return direct.slice(0, 40);
  const wrappingLabel = inp.closest?.('label');
  if (wrappingLabel) {
    return String(wrappingLabel.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  }
  if (inp.id && doc) {
    const lbl = doc.querySelector(`label[for="${CSS.escape(inp.id)}"]`);
    if (lbl) return String(lbl.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  }
  return '';
}

function collectSafeToggles(doc, scopeEl) {
  if (!doc) return [];
  const root = scopeEl?.closest?.('form, section, main') || doc.querySelector('main') || doc.body;
  if (!root) return [];
  const inputs = Array.from(root.querySelectorAll('input[type="checkbox"], [role="switch"]')).slice(0, 8);
  const out = [];
  for (const inp of inputs) {
    const label = getSafeToggleLabel(doc, inp);
    if (!label) continue;
    const checked = inp.tagName === 'INPUT' ? Boolean(inp.checked) : inp.getAttribute('aria-checked') === 'true';
    out.push({ label, checked });
  }
  return out;
}

export function detectElementViewState(doc, el) {
  if (!doc || !el) return '';
  const dlg = el.closest?.('[role="dialog"], [role="alertdialog"]');
  if (dlg) {
    const heading = dlg.querySelector('h1, h2, h3, [data-slot="dialog-title"], [data-slot="sheet-title"]');
    const title = String(heading?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48);
    return `dialog:${title || 'open'}`;
  }
  // Walk up enclosing Radix/ARIA tabpanels to capture exact outer->inner tab path (e.g. tab:Request or tab:Questions>Needs review)
  const panelTabs = [];
  let cur = el.closest?.('[role="tabpanel"]');
  while (cur) {
    const lblId = cur.getAttribute('aria-labelledby');
    let label = '';
    if (lblId) {
      const tabBtn = doc.getElementById(lblId);
      label = cleanTabLabel(tabBtn);
    }
    if (label) panelTabs.unshift(label);
    cur = cur.parentElement?.closest?.('[role="tabpanel"]') || null;
  }
  if (panelTabs.length > 0) {
    return `tab:${panelTabs.join('>')}`;
  }
  // Fallback for screens whose filter tabs don't wrap content in [role="tabpanel"] (only inside main content, never sidebar/header chrome)
  const inChrome = Boolean(el.closest?.('[data-slot="sidebar"], nav, aside, header'));
  if (!inChrome && el.closest?.('main, #main-content, [data-slot="sidebar-inset"]')) {
    const mainEl = el.closest('main, #main-content, [data-slot="sidebar-inset"]');
    const mainTabs = Array.from(
      mainEl.querySelectorAll('[role="tab"][aria-selected="true"], [role="tab"][data-state="active"]')
    )
      .map(cleanTabLabel)
      .filter(Boolean);
    if (mainTabs.length > 0) {
      return `tab:${mainTabs.join('>')}`;
    }
  }
  const activeToggle = collectSafeToggles(doc, el).find((t) => t.checked);
  if (activeToggle) {
    return `toggle:${activeToggle.label.replace(/[|=]/g, ' ').trim()}=on`;
  }
  return '';
}

export function formatViewStateLabel(viewState) {
  const s = String(viewState || '').trim();
  if (!s) return '';
  const parts = s.split('|').map((p) => p.trim()).filter(Boolean);
  const labels = parts.map((part) => {
    if (part.startsWith('subroute:')) {
      const id = part.slice(9).trim();
      const friendly = state.storybookSubrouteLabels[id] || id;
      return `View: ${friendly}`;
    }
    if (part.startsWith('view:')) return `Screen: ${part.slice(5).trim()}`;
    if (part.startsWith('tab:')) return `Tab: ${part.slice(4).split('>').join(' / ')}`;
    if (part.startsWith('dialog:')) {
      const t = part.slice(7);
      return t && t !== 'open' ? `Dialog: ${t}` : 'Dialog';
    }
    if (part.startsWith('toggle:')) {
      const [lbl, val] = part.slice(7).split('=');
      return lbl ? `Option: ${lbl.trim()} (${val === 'off' ? 'off' : 'on'})` : 'Form option';
    }
    return part;
  });
  return labels.join(' · ');
}

export function hasIframeRenderedContent(doc) {
  if (!doc || !doc.body) return false;
  const knownRoot =
    doc.getElementById('storybook-root') ||
    doc.getElementById('root') ||
    doc.getElementById('app') ||
    doc.getElementById('__next') ||
    doc.getElementById('relay-root');
  if (knownRoot && knownRoot.innerHTML.trim().length > 0) {
    return true;
  }
  const mainEl = doc.querySelector('main');
  if (mainEl && (String(mainEl.innerText || '').trim().length > 0 || mainEl.children.length > 0)) {
    return true;
  }
  const nonMeta = Array.from(doc.body.children || []).filter(
    (el) => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'LINK', 'META', 'TEMPLATE'].includes(el.tagName)
  );
  if (nonMeta.length === 0) return false;
  return nonMeta.some((el) => {
    const txt = String(el.innerText || '').trim();
    if (txt.length > 0) return true;
    return Boolean(el.querySelector('main, header, section, article, canvas, svg, img, table, form, h1, h2, button, a'));
  });
}

export function isViewStateActiveInIframe(viewState) {
  const s = String(viewState || '').trim();
  if (!s) return true;
  const iframe = $('live-iframe');
  if (!iframe) return true;
  try {
    const doc = iframe.contentDocument;
    if (!doc || !doc.body) return true;
    if (!hasIframeRenderedContent(doc)) return true;
    const parts = s.split('|').map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      if (part.startsWith('subroute:')) {
        const wanted = part.slice(9).trim().toLowerCase();
        const cur = getStorybookSubview(doc);
        if (!cur) return false;
        if (cur.explicit) {
          if (cur.subroute.toLowerCase() !== wanted) return false;
        } else if (cur.label.toLowerCase() !== wanted) {
          return false;
        }
        continue;
      }
      if (part.startsWith('view:')) {
        const wanted = part.slice(5).trim().toLowerCase();
        const cur = getStorybookSubview(doc);
        if (!cur) return false;
        if (cur.label.toLowerCase() !== wanted && cur.key.toLowerCase() !== part.toLowerCase()) {
          return false;
        }
        continue;
      }
      if (part.startsWith('tab:')) {
        const wanted = part
          .slice(4)
          .split('>')
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean);
        if (wanted.length === 0) continue;
        const active = getIframeActiveTabs(doc);
        if (!wanted.every((w) => active.some((a) => tabLabelsMatch(a, w)))) return false;
        continue;
      }
      if (part.startsWith('dialog:')) {
        const curDlg = getIframeOpenDialogTitle(doc).toLowerCase();
        if (!curDlg) return false;
        const wanted = part.slice(7).trim().toLowerCase();
        if (!(wanted === 'open' || curDlg.includes(wanted))) return false;
      }
      if (part.startsWith('toggle:')) {
        const [lbl, val] = part.slice(7).split('=');
        const wantLbl = String(lbl || '').trim().toLowerCase();
        const wantChecked = val !== 'off';
        const match = collectSafeToggles(doc, null).find((t) => t.label.toLowerCase() === wantLbl);
        if (match && match.checked !== wantChecked) return false;
      }
    }
    return true;
  } catch {
    // ignore cross-origin or transient access
  }
  return true;
}
