import { redirect } from 'next/navigation';
import { supabaseConfigured, portalLoginHref, type Portal } from './config';
import { createClient } from './supabase/server';
import { preferredPortal } from './active-session';

export async function requireUser(portal?: Portal, next?: string) {
  const login = (notice?: string) => portal ? portalLoginHref(portal, next, notice) : '/login' + (notice ? '?notice=' + notice : '');
  if (!supabaseConfigured()) redirect(login('configure'));
  const db = await createClient();
  const {data:{user},error} = await db.auth.getUser();
  if (error || !user) redirect(login());
  return {db,user};
}

export async function requireWorkspace() {
  const {db,user}=await requireUser('landlord');
  const {data:membership,error}=await db.from('organization_members').select('organization_id,role').eq('user_id',user.id).eq('role','owner').order('created_at').limit(1).maybeSingle();
  if(error) throw new Error('Could not load workspace membership.');
  if(!membership) {
    const {data:tenant,error:tenantError}=await db.from('organization_members').select('organization_id').eq('user_id',user.id).eq('role','tenant').limit(1).maybeSingle();
    if(tenantError) throw new Error('Could not load rental membership.');
    redirect(tenant?'/tenant':(await preferredPortal(user.id))==='tenant'?'/tenant/connect':'/onboarding');
  }
  const {data:organization,error:orgError}=await db.from('organizations').select('id,name,timezone').eq('id',membership.organization_id).single();
  if(orgError || !organization) throw new Error('Workspace unavailable or suspended.');
  return {db,user,organization,role:membership.role};
}
