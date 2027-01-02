import { AUTHOR_KEY, preferences } from '../core/state.js';
import { $ } from '../core/dom.js';

export function showLoginGate() {
  $('workspace-shell').classList.add('hidden');
  $('login-gate').classList.remove('hidden');
  $('login-author').value = preferences.getItem(AUTHOR_KEY) || 'Owner';
  const pwWrap = $('login-password-wrap');
  if (pwWrap && !pwWrap.classList.contains('hidden')) {
    $('login-password')?.focus();
  } else {
    $('login-author')?.focus();
  }
}

export function showWorkspace() {
  $('login-gate').classList.add('hidden');
  $('workspace-shell').classList.remove('hidden');
}
