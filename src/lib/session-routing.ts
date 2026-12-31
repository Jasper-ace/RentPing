import type { Portal } from './config.ts';
export type RegisteredPortal=Portal|'admin';

export const ACTIVE_PORTAL_COOKIE='rentping-active-portal';
export function activePortalValue(userId: string, portal: Portal) {
  return userId+':'+portal;
}
export function readActivePortal(value: string | undefined, userId: string): Portal | undefined {
  if(value===activePortalValue(userId,'tenant')) return 'tenant';
  if(value===activePortalValue(userId,'landlord')) return 'landlord';
}
export function activePortalPath(roles: readonly string[], preferred?: Portal) {
  const tenant=roles.includes('tenant'), landlord=roles.includes('owner');
  if(tenant&&landlord) return preferred==='tenant'?'/tenant':'/dashboard';
  if(tenant) return '/tenant';
  if(landlord) return '/dashboard';
  return preferred==='tenant'?'/tenant/connect':'/onboarding';
}
// Actual memberships always prevail. A persisted registration choice matters
// before the first membership exists (and if all memberships are removed).
export function accountPortal(roles:readonly string[], registered?:RegisteredPortal, preferred?:Portal):RegisteredPortal|undefined {
  const tenant=roles.includes('tenant'), landlord=roles.some(r=>r==='owner'||r==='manager');
  if(tenant&&landlord)return preferred??'landlord';
  if(tenant)return 'tenant';
  if(landlord)return 'landlord';
  return registered;
}
export function canSignIntoPortal(roles:readonly string[], registered:RegisteredPortal|undefined, requested:Portal){
  if(roles.includes('tenant')&&roles.some(r=>r==='owner'||r==='manager'))return true;
  const actual=accountPortal(roles,registered);
  return !actual||actual===requested;
}
export function portalForPath(path: string): Portal | undefined {
  if(path==='/dashboard'||path.startsWith('/dashboard/')) return 'landlord';
  if(path==='/tenant'||path.startsWith('/tenant/')&&path!=='/tenant/login'&&path!=='/tenant/connect') return 'tenant';
}
