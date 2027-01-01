const VALID_SURFACE_PROFILES = Object.freeze(['board', 'lab', 'full']);
function normalizeSurfaceProfile(raw) {
  const clean = String(raw ?? '').trim().toLowerCase();
  return VALID_SURFACE_PROFILES.includes(clean) ? clean : 'board';
}

const VALID_BOARD_SKINS = Object.freeze([
  'base',
  'glass-final',
  'bdsr-final',
  'stealth-final',
  'matrix-final',
  'aluminum-final',
  'architect-final',
  'r1-titanium-final',
  'r1-nomad-final',
  'r1-precision-final',
]);

const FREE_ALLOWED_SKINS = Object.freeze(['base', 'glass-final']);

function normalizeDefaultSkin(raw, { isFreeEdition = false } = {}) {
  const clean = String(raw ?? '').trim().toLowerCase();
  const fallback = isFreeEdition ? 'glass-final' : 'base';
  if (!VALID_BOARD_SKINS.includes(clean)) return fallback;
  if (isFreeEdition && !FREE_ALLOWED_SKINS.includes(clean)) return 'glass-final';
  return clean;
}

const MAX_TOKEN_DIFF_CHANGES = 50;

function assertNoLegacyViewpickEnv(env = process.env) {
  if (!env || typeof env !== 'object') return;
  const legacyKeys = Object.keys(env)
    .filter((k) => /^VIEWPICK_/i.test(k) && String(env[k] ?? '').trim() !== '')
    .sort();
  if (legacyKeys.length === 0) return;
  const renameHints = legacyKeys
    .slice(0, 4)
    .map((k) => `${k} -> ${k.replace(/^VIEWPICK_/i, 'THINRULE_')}`)
    .join(', ');
  throw new Error(
    `Legacy VIEWPICK_* environment variable(s) detected (${legacyKeys.join(', ')}). Thinrule refuses to start so authentication and configuration cannot be silently bypassed. Rename to THINRULE_* (${renameHints}) and remove the old VIEWPICK_* variable(s).`
  );
}

function normalizeBasePath(raw) {
  const trimmed = String(raw ?? '/').trim();
  if (!trimmed || trimmed === '/') return '';
  const withLead = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLead.replace(/\/+$/, '');
}

export {
  normalizeSurfaceProfile, VALID_BOARD_SKINS, FREE_ALLOWED_SKINS, normalizeDefaultSkin,
  MAX_TOKEN_DIFF_CHANGES, assertNoLegacyViewpickEnv, normalizeBasePath,
};
