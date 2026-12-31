import {cache} from 'react';
import {redirect} from 'next/navigation';
import {supabaseConfigured,portalLoginHref,type Portal} from './config';
import {createClient} from './supabase/server';
import {preferredPortal} from './active-session';
import {registeredPortal} from './account-portal';

// Memoization lasts only for this React server render, never across users or requests.
// Server Actions still obtain a freshly verified session before any mutation.
export const getVerifiedUser=cache(async()=>{
  const db=await createClient();
  const {data:{user},error}=await db.auth.getUser();
  return {db,user,error};
});

export async function requireUser(portal?:Portal,next?:string){
  const login=(notice?:string)=>portal?portalLoginHref(portal,next,notice):'/login'+(notice?'?notice='+notice:'');
  if(!supabaseConfigured())redirect(login('configure'));
  const {db,user,error}=await getVerifiedUser();
  if(error||!user)redirect(login());
  return {db,user};
}

type Organization={id:string;name:string;timezone:string;status:string};
type Membership={organization_id:string;role:'owner'|'tenant';organization:Organization|null};

export const requireWorkspace=cache(async function requireWorkspace(){
  const {db,user}=await requireUser('landlord');
  // The foreign key embeds organization details in the same RLS-protected query.
  // Owners sort before tenants; the oldest owner workspace remains the default.
  const {data,error}=await db.from('organization_members')
    .select('organization_id,role,organization:organizations(id,name,timezone,status)')
    .eq('user_id',user.id).in('role',['owner','tenant']).order('role').order('created_at')
    .overrideTypes<Membership[],{merge:false}>();
  if(error)throw new Error('Could not load workspace membership.');
  const memberships=data??[];
  const membership=memberships.find(m=>m.role==='owner');
  const hasTenantMembership=memberships.some(m=>m.role==='tenant');
  if(!membership){
    if(hasTenantMembership)redirect('/tenant');
    const portal=(await registeredPortal(db,user.id))??(await preferredPortal(user.id));
    redirect(portal==='admin'?'/admin':portal==='tenant'?'/tenant/connect':'/onboarding');
  }
  const organization=membership.organization;
  if(!organization||organization.id!==membership.organization_id||organization.status!=='active')throw new Error('Workspace unavailable or suspended.');
  return {db,user,organization,role:membership.role,hasTenantMembership};
});
