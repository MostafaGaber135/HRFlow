// Response headers of the built web app. `vite preview` sends them, and security-headers.test.ts keeps
// docker/web/security-headers.inc.template (production) equal to them.
export const DEFAULT_TILE_ORIGIN = 'https://tile.openstreetmap.org';

/**
 * Scripts and data come from our own origin only; the office map may also load its tile pictures. Styles may be inline
 * because Radix (open menus and dialogs) and Sonner (toasts) insert <style> elements whose text changes at run time.
 */
export function contentSecurityPolicy(tileOrigin: string): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    `img-src 'self' data: blob: ${tileOrigin}`,
    "connect-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function securityHeaders(tileOrigin: string = DEFAULT_TILE_ORIGIN): Record<string, string> {
  return {
    'Content-Security-Policy': contentSecurityPolicy(tileOrigin),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    // OpenStreetMap refuses tile requests that do not say which site they come from.
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
}
