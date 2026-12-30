import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from './supabase/server';
import { authCookieOptions } from './supabase/cookie-options';
import { siteUrl, supabaseConfigured, isTenantDestination, safeNext } from './config';
import { ACTIVE_PORTAL_COOKIE, activePortalPath, activePortalValue, readActivePortal } from './session-routing';

export async function preferredPortal(userId: string) {
  return readActivePortal((await cookies()).get(ACTIVE_PORTAL_COOKIE)?.value,userId);
}
export async function rememberActivePortal(userId: string, next: string) {
  (await cookies()).set(ACTIVE_PORTAL_COOKIE,activePortalValue(userId,isTenantDestination(next)?'tenant':'landlord'),{...authCookieOptions(siteUrl(),process.env.NODE_ENV==='production'),maxAge:365*24*60*60});
}
export async function clearActivePortal() {
  (await cookies()).delete(ACTIVE_PORTAL_COOKIE);
}

/** Only verified sessions and actual database memberships determine access. */
export async function redirectActiveSession(next?: string) {
  if(!supabaseConfigured()) return;
  const db=await createClient();
  const {data:{user},error}=await db.auth.getUser();
  if(!user||error) return;
  const destination=safeNext(next);
  // Invitations and password reset flows intentionally bypass default routing.
  if(destination.startsWith('/invite/')||destination==='/reset-password') redirect(destination);
  const memberships=await db.from('organization_members').select('role').eq('user_id',user.id);
  if(memberships.error) throw new Error('Could not determine your active portal.');
  redirect(activePortalPath((memberships.data??[]).map(m=>m.role),await preferredPortal(user.id)));
}
