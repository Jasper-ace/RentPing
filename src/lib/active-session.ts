import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from './supabase/server';
import { authCookieOptions } from './supabase/cookie-options';
import { siteUrl, supabaseConfigured, isTenantDestination, isMarketplaceDestination, safeNext } from './config';
import {hasLandlordRole} from './marketplace-model';
import { ACTIVE_PORTAL_COOKIE, activePortalPath, activePortalValue, readActivePortal } from './session-routing';
import {accountAccess} from './account-portal';
import {accountPortal} from './session-routing';

export async function preferredPortal(userId: string) {
  return readActivePortal((await cookies()).get(ACTIVE_PORTAL_COOKIE)?.value,userId);
}
export async function rememberActivePortal(userId: string, next: string) {
  (await cookies()).set(ACTIVE_PORTAL_COOKIE,activePortalValue(userId,isTenantDestination(next)?'tenant':'landlord'),{...authCookieOptions(siteUrl(),process.env.NODE_ENV==='production'),maxAge:365*24*60*60});
}
export async function clearActivePortal() {
  (await cookies()).delete(ACTIVE_PORTAL_COOKIE);
}

// Only discard the newly authenticated browser session, not other devices.
export async function discardPortalSession(db:Awaited<ReturnType<typeof createClient>>){
  try{await db.auth.signOut({scope:'local'});}catch{/* Remove local cookies even if Auth is unavailable. */}
  const store=await cookies();
  const key='sb-'+new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split('.')[0]+'-auth-token';
  for(const cookie of store.getAll())if(cookie.name===key||cookie.name.startsWith(key+'.')||cookie.name===key+'-code-verifier')store.delete(cookie.name);
  store.delete('rentping-auth-next');
  store.delete('rentping-invite-next');
  await clearActivePortal();
}

/** Only verified sessions and actual database memberships determine access. */
export async function redirectActiveSession(next?: string) {
  if(!supabaseConfigured()) return;
  const db=await createClient();
  const {data:{user},error}=await db.auth.getUser();
  if(!user||error) return;
  const destination=safeNext(next);
  // Invitations and password reset flows intentionally bypass default routing.
  if(destination==='/reset-password') redirect(destination);
  const {roles,registered}=await accountAccess(db,user.id);
  const preferred=await preferredPortal(user.id);
  const portal=accountPortal(roles,registered,preferred);
  if(portal==='admin')redirect('/admin');
  if(destination.startsWith('/invite/')&&portal!=='landlord')redirect(destination);
  if(isMarketplaceDestination(destination))redirect(hasLandlordRole(roles)||portal==='landlord'?'/dashboard/listings':destination);
  redirect(activePortalPath(roles,portal??preferred));
}
