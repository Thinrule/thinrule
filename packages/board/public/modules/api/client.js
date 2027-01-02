import { state } from '../core/store.js';
import { showLoginGate } from './login.js';

export function projectQueryString(leading = '?') {
  if (!state.projectId || state.projectId === state.defaultProject) return '';
  return `${leading}project=${encodeURIComponent(state.projectId)}`;
}

export function withProjectParam(relPath) {
  const clean = relPath.replace(/^\/+/, '');
  const withProject =
    clean.startsWith('api/') &&
    clean !== 'api/login' &&
    clean !== 'api/logout' &&
    clean !== 'api/projects' &&
    clean !== 'api/faults' &&
    !clean.startsWith('api/faults?') &&
    !clean.includes('project=')
      ? `${clean}${projectQueryString(clean.includes('?') ? '&' : '?')}`
      : clean;
  return './' + withProject;
}

export async function apiFetch(relPath, options = {}) {
  const clean = relPath.replace(/^\/+/, '');
  const url = withProjectParam(clean);
  const request = () => fetch(url, {
    ...options,
    mode: 'same-origin',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  let resp;
  try {
    resp = await request();
  } catch (error) {
    // Never replay mutations or cancelled requests.
    if (clean !== 'api/bootstrap' || (options.method || 'GET') !== 'GET' ||
        options.signal?.aborted || error.name !== 'TypeError') throw error;
    resp = await request();
  }
  let data = null;
  try {
    data = await resp.json();
  } catch {
    data = { ok: false };
  }
  if (resp.status === 401 && clean !== 'api/login') {
    showLoginGate();
    throw Object.assign(new Error('Sign in required'), { status: 401 });
  }
  if (!resp.ok) {
    throw Object.assign(new Error(data?.error || `HTTP ${resp.status}`), { status: resp.status, data });
  }
  return data;
}
