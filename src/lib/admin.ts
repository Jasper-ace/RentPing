import {cache} from 'react';
import {redirect} from 'next/navigation';
import {supabaseConfigured} from './config';
import {createClient} from './supabase/server';
export type AdminAccess='none'|'mfa_required'|'ready';
export const adminContext=cache(async()=>{
  if(!supabaseConfigured())return null;
  const db=await createClient();
  // Request-scoped only. Both independent checks must succeed before any admin
  // data is loaded. The RPC checks the live admin grant, session and MFA factor.
  const [{data:{user},error},access]=await Promise.all([
    db.auth.getUser(),db.rpc('platform_admin_access')
  ]);
  if(error||!user)return null;
  if(access.error)throw new Error('Could not verify administrative access.');
  const state:AdminAccess=access.data==='ready'||access.data==='mfa_required'?access.data:'none';
  return {db,user,state};
});
export async function requireAdminIdentity(){
  const context=await adminContext();
  if(!context||context.state==='none')redirect('/admin/login');
  return context;
}
export const requireAdmin=cache(async()=>{
  const context=await requireAdminIdentity();
  if(context.state!=='ready')redirect('/admin/security');
  return context;
});
