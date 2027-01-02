import { hasIncomingSettledDecision } from '../storage/settled-decisions.mjs';

// Shared by both editions. Keep this module independent of the full tool registry.
export function getAccessDenial(name, session, write, readonly, args) {
  if (typeof session?.scope === 'string' && session.scope.trim()) {
    const requiredScope = write ? 'mcp:write' : 'mcp:read';
    if (!session.scope.trim().split(/\s+/).includes(requiredScope)) {
      return { code: 'INSUFFICIENT_SCOPE', message: 'Token lacks required scope "' + requiredScope + '" for ' + name + '.' };
    }
  }
  if (write && (readonly || session?.readonly || session?.readOnly ||
      session?.role === 'viewer' || session?.role === 'readonly' || session?.authMethod === 'public_demo_readonly')) {
    return { code: 'READONLY', message: 'Write permission required.' };
  }
  if (write && hasIncomingSettledDecision(args)) {
    return { code: 'SELF_SETTLING_FORBIDDEN', message: 'SELF_SETTLING_FORBIDDEN: Only an owner action can settle a decision.' };
  }
  return null;
}
