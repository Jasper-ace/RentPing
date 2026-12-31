import {cache} from 'react';
import {redirect} from 'next/navigation';
import {supabaseConfigured} from './config';
import {getVerifiedUser} from './workspace';
export type AdminAccess='none'|'mfa_required'|'ready';
export const adminContext=cache(async()=>{
  if(!supabaseConfigured())return null;
  const {db,user,error}=await getVerifiedUser();
  if(error||!user)return null;
  const access=await db.rpc('platform_admin_access');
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
