export function getIframeTargetOrigin(iframe) {
  let targetOrigin = window.location.origin;
  try {
    const src = iframe?.getAttribute?.('src') || '';
    if (src) {
      const parsed = new URL(src, window.location.href);
      if (parsed.origin && parsed.origin !== 'null') targetOrigin = parsed.origin;
    }
  } catch {
    // fallback to board origin
  }
  return targetOrigin;
}

export function postToLiveIframe(payload, explicitIframe = null) {
  const iframe = explicitIframe || $('live-iframe');
  if (!iframe || !iframe.contentWindow) return false;
  try {
    iframe.contentWindow.postMessage(payload, getIframeTargetOrigin(iframe));
    return true;
  } catch {
    return false;
  }
}

export function hasSameOriginIframeDoc(iframe) {
  if (!iframe) return false;
  try {
    const doc = iframe.contentDocument;
    return Boolean(doc && doc.body && doc.documentElement);
  } catch {
    return false;
  }
}

export const $ = (id) => document.getElementById(id);

export function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

let toastTimer = null;

export function toast(msg) {
  const node = $('toast');
  node.textContent = msg;
  node.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.add('hidden'), 2400);
}

export const escAttr = esc;
