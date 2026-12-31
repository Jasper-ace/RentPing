export const supabaseConfigured = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
// All authentication failures use one public message. Never expose the reason
// (including account existence, verification status or portal membership).
export const AUTHENTICATION_FAILED_MESSAGE = 'Unable to sign in. Check your email and password, then try again.';
export const googleAuthConfigured = () => supabaseConfigured() && process.env.SUPABASE_GOOGLE_AUTH_ENABLED === 'true';
export const siteUrl = () => {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  return new URL(configured).origin;
};
export function safeNext(value: string | null | undefined) {
  return typeof value === 'string' && (['/dashboard','/onboarding','/reset-password','/tenant'].includes(value) || /^\/invite\/[a-f0-9]{64}$/.test(value) || isMarketplaceDestination(value)) ? value : '/dashboard';
}
export function isMarketplaceDestination(value:string|null|undefined){
  return typeof value==='string' && (value==='/marketplace'||value==='/marketplace/applications'||/^\/marketplace\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value));
}

export type Portal = 'tenant' | 'landlord';
export function isTenantDestination(value: string | null | undefined) {
  const next = safeNext(value);
  return next === '/tenant' || next.startsWith('/invite/') || isMarketplaceDestination(next);
}
export function portalLoginHref(portal: Portal, next?: string | null, notice?: string) {
  const params = new URLSearchParams();
  const destination = safeNext(next);
  if (portal === 'tenant' && (destination.startsWith('/invite/')||isMarketplaceDestination(destination))) params.set('next', destination);
  if (notice) params.set('notice', notice);
  const query = params.toString();
  return '/' + portal + '/login' + (query ? '?' + query : '');
}
export function portalDestination(portal: Portal, next?: string | null) {
  return portal === 'tenant' ? (isTenantDestination(next) ? safeNext(next) : '/tenant') : '/dashboard';
}
