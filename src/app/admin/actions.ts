'use server';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {AUTHENTICATION_FAILED_MESSAGE,supabaseConfigured} from '@/lib/config';
import {discardPortalSession} from '@/lib/active-session';
import {requireAdminIdentity} from '@/lib/admin';
import type {ActionState} from '@/app/actions';

export async function adminSignIn(_:ActionState,form:FormData):Promise<ActionState>{
  if(!supabaseConfigured())return {error:AUTHENTICATION_FAILED_MESSAGE};
  const parsed=z.object({email:z.email().max(254),password:z.string().min(1).max(128)}).safeParse({email:form.get('email'),password:form.get('password')});
  if(!parsed.success)return {error:AUTHENTICATION_FAILED_MESSAGE};
  const db=await createClient();
  const {data,error}=await db.auth.signInWithPassword(parsed.data);
  if(error||!data.user)return {error:AUTHENTICATION_FAILED_MESSAGE};
  const access=await db.rpc('platform_admin_access');
  if(access.error||!['mfa_required','ready'].includes(access.data)){await discardPortalSession(db);return {error:AUTHENTICATION_FAILED_MESSAGE};}
  redirect(access.data==='ready'?'/admin':'/admin/security');
}
export async function adminSignOut(){if(supabaseConfigured())await discardPortalSession(await createClient());redirect('/admin/login');}

export type EnrollmentState=ActionState&{factorId?:string;secret?:string;qr?:string};
export async function enrollAdminMfa(_:EnrollmentState):Promise<EnrollmentState>{
  void _;
  const {db,state}=await requireAdminIdentity();if(state==='ready')redirect('/admin');
  const factors=await db.auth.mfa.listFactors();
  if(factors.error||factors.data.totp.length)return {error:'Use your existing authenticator or reload this page.'};
  // Only remove abandoned, unverified enrollment attempts, never a verified factor.
  for(const f of factors.data.all.filter(f=>f.factor_type==='totp'&&f.status==='unverified'))await db.auth.mfa.unenroll({factorId:f.id});
  const result=await db.auth.mfa.enroll({factorType:'totp',friendlyName:'RentPing Admin',issuer:'RentPing'});
  if(result.error||!result.data)return {error:'Unable to start authenticator setup. Please try again.'};
  return {factorId:result.data.id,secret:result.data.totp.secret,qr:result.data.totp.qr_code};
}
export async function verifyAdminMfa(_:ActionState,form:FormData):Promise<ActionState>{
  const {db,state}=await requireAdminIdentity();if(state==='ready')redirect('/admin');
  const parsed=z.object({factorId:z.uuid(),code:z.string().regex(/^\d{6}$/)}).safeParse({factorId:form.get('factor_id'),code:form.get('code')});
  if(!parsed.success)return {error:'Enter the six-digit authenticator code.'};
  const factors=await db.auth.mfa.listFactors();
  if(factors.error||!factors.data.all.some(f=>f.id===parsed.data.factorId&&f.factor_type==='totp'))return {error:'Unable to verify the code. Try again.'};
  const {error}=await db.auth.mfa.challengeAndVerify(parsed.data);
  if(error)return {error:'Unable to verify the code. Try again.'};
  const access=await db.rpc('platform_admin_access');
  if(access.error||access.data!=='ready')return {error:'The secure session could not be established. Sign out and sign in again.'};
  redirect('/admin');
}
