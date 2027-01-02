export const XRAY_STORAGE_KEY = 'thinrule_experimental_xray';

let xrayActive = false;
let xrayBaseline = null;

function resolveStorage() {
  try {
    if (typeof window !== 'undefined' && window?.localStorage) return window.localStorage;
  } catch { /* restricted storage */ }
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch { /* restricted storage */ }
  return null;
}

function readQueryFlag() {
  try {
    if (typeof window === 'undefined' || !window?.location?.search) return false;
    const raw = new URLSearchParams(String(window.location.search)).get('xray');
    if (raw === null) return false;
    const val = String(raw).trim().toLowerCase();
    return val === '1' || val === 'true';
  } catch {
    return false;
  }
}

export function isXrayFlagEnabled() {
  if (readQueryFlag()) return true;
  const store = resolveStorage();
  if (!store || typeof store.getItem !== 'function') return false;
  try {
    return store.getItem(XRAY_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setXrayFlag(enabled) {
  const next = Boolean(enabled);
  const store = resolveStorage();
  if (store) {
    try {
      if (next && typeof store.setItem === 'function') store.setItem(XRAY_STORAGE_KEY, '1');
      else if (!next && typeof store.removeItem === 'function') store.removeItem(XRAY_STORAGE_KEY);
    } catch { /* restricted storage */ }
  }
  if (!next) xrayActive = false;
  return next;
}

export function isXrayActive() { return xrayActive; }
export function setXrayActive(on) { xrayActive = Boolean(on); return xrayActive; }
export function toggleXrayActive() { xrayActive = !xrayActive; return xrayActive; }
export function getXrayBaseline() { return xrayBaseline; }
export function setXrayBaseline(snap) { xrayBaseline = snap || null; return xrayBaseline; }
export function clearXrayBaseline() { xrayBaseline = null; return null; }
