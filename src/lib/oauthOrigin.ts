/**
 * Strict same-origin check for OAuth popup window.postMessage handlers.
 * Never allow wildcards (*.run.app, *.ai.studio, or *).
 */
export function isTrustedOAuthOrigin(origin: string): boolean {
  if (typeof window === 'undefined') return false;
  return origin === window.location.origin;
}
