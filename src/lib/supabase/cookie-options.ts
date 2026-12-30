/**
 * Host-wide, server-only session cookies. The SSR library supplies the
 * persistence/expiry and removal options; Supabase controls session validity.
 */
export function authCookieOptions(origin: string, production: boolean) {
  const url = new URL(origin);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: url.protocol === 'https:' || (production && !local),
  };
}
