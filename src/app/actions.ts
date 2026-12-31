'use server';

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { authCookieOptions } from '@/lib/supabase/cookie-options';
import { rememberActivePortal, clearActivePortal, discardPortalSession } from '@/lib/active-session';
import { accountAccess, resolvePortalSignIn } from '@/lib/account-portal';
import { accountPortal, canSignIntoPortal } from '@/lib/session-routing';
import { siteUrl, supabaseConfigured, googleAuthConfigured, safeNext, isTenantDestination, portalLoginHref, AUTHENTICATION_FAILED_MESSAGE } from '@/lib/config';
import { emailSchema,passwordSchema,workspaceSchema,propertySchema } from '@/lib/validation';
import { requireUser, requireWorkspace } from '@/lib/workspace';
import { parseCentavos } from '@/lib/format';
import { validateAmenities } from '@/lib/amenities';
import { recoveryCredential } from '@/lib/recovery';

export type ActionState = { error?: string; success?: string; invitationUrl?: string };
const missing = {error:'Supabase is not configured. Follow the setup in README.md, or explore the demo.'};
const input = (form:FormData,key:string) => String(form.get(key)??'');
async function rememberInvitation(next:string) {
  const store=await cookies();
  store.delete('rentping-auth-next');
  if(isTenantDestination(next)) store.set('rentping-invite-next',next,{...authCookieOptions(siteUrl(),process.env.NODE_ENV==='production'),maxAge:7*24*60*60});
  else store.delete('rentping-invite-next');
}

export async function signIn(_state:ActionState,form:FormData):Promise<ActionState> {
  if(!supabaseConfigured()) return missing;
  const credentials=z.object({email:emailSchema,password:z.string().min(1).max(128)}).safeParse({email:input(form,'email'),password:input(form,'password')});
  if(!credentials.success) return {error:'Enter your email and password.'};
  const db=await createClient();
  const {data,error}=await db.auth.signInWithPassword(credentials.data);
  if(error||!data.user) return {error:AUTHENTICATION_FAILED_MESSAGE};
  let result:Awaited<ReturnType<typeof resolvePortalSignIn>>;
  try{result=await resolvePortalSignIn(db,data.user.id,input(form,'next')||undefined);}catch{
    await discardPortalSession(db);return {error:AUTHENTICATION_FAILED_MESSAGE};
  }
  if(result.error){await discardPortalSession(db);return {error:AUTHENTICATION_FAILED_MESSAGE};}
  const next=result.next!;
  await rememberActivePortal(data.user.id,next);
  await rememberInvitation('/dashboard');
  redirect(next);
}
export async function register(_state:ActionState,form:FormData):Promise<ActionState> {
  if(!supabaseConfigured()) return missing;
  const parsed=z.object({fullName:z.string().trim().min(2).max(100),email:emailSchema,password:passwordSchema}).safeParse({fullName:input(form,'fullName'),email:input(form,'email'),password:input(form,'password')});
  if(!parsed.success) return {error:'Enter a name, a valid email and a password of at least 8 characters.'};
  const db=await createClient();
  const next = safeNext(input(form,'next') || '/onboarding');
  await rememberInvitation(next);
  const {data,error}=await db.auth.signUp({email:parsed.data.email,password:parsed.data.password,options:{data:{full_name:parsed.data.fullName,account_portal:isTenantDestination(next)?'tenant':'landlord'},emailRedirectTo:isTenantDestination(next)?`${siteUrl()}/auth/callback`:`${siteUrl()}/auth/callback?next=/onboarding`}});
  if(error) return {error:'Could not create an account at this time. Please try again.'};
  if(data.session&&data.user) {
    let result:Awaited<ReturnType<typeof resolvePortalSignIn>>;
    try{result=await resolvePortalSignIn(db,data.user.id,next);}catch{await discardPortalSession(db);return {error:'Could not create an account at this time. Please try again.'};}
    if(result.error){await discardPortalSession(db);return {error:'Could not create an account at this time. Please try again.'};}
    await rememberActivePortal(data.user.id,result.next!);await rememberInvitation('/dashboard');redirect(result.next!);
  }
  return {success:'Check your email for a verification link, then sign in.'};
}
export async function googleSignIn(form:FormData) {
  const requested=input(form,'next');
  const next=safeNext(requested);
  const portal=isTenantDestination(next)?'tenant':'landlord';
  if(!supabaseConfigured()) redirect(portalLoginHref(portal,next,'configure'));
  if(!googleAuthConfigured()) redirect(portalLoginHref(portal,next,'oauth'));
  const db=await createClient();
  await rememberInvitation(next);
  if(requested)(await cookies()).set('rentping-auth-next',next,{...authCookieOptions(siteUrl(),process.env.NODE_ENV==='production'),maxAge:600});
  const {data,error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:`${siteUrl()}/auth/callback`}});
  if(error || !data.url) redirect(portalLoginHref(portal,next,'oauth'));
  redirect(data.url);
}
export async function forgotPassword(_state:ActionState,form:FormData):Promise<ActionState> {
  if(!supabaseConfigured()) return missing;
  const email=emailSchema.safeParse(input(form,'email'));
  if(!email.success) return {error:'Enter a valid email address.'};
  const db=await createClient();
  await db.auth.resetPasswordForEmail(email.data,{redirectTo:`${siteUrl()}/auth/callback?next=/reset-password`});
  return {success:'If an account exists for this email, a password reset email will be sent.'};
}
export async function verifyRecoveryCode(_state:ActionState,form:FormData):Promise<ActionState> {
  if(!supabaseConfigured()) return missing;
  const email=emailSchema.safeParse(input(form,'email'));
  const credential=recoveryCredential(input(form,'code'),process.env.NEXT_PUBLIC_SUPABASE_URL);
  if(!email.success||!credential)return {error:'Enter your email address and a valid reset link or six-digit recovery code.'};
  const db=await createClient();
  // Verify the code or token hash directly with Supabase; never navigate to the pasted URL.
  const {data,error}=await db.auth.verifyOtp(credential.kind==='code'?{email:email.data,token:credential.token,type:'recovery'}:{token_hash:credential.token_hash,type:'recovery'});
  const invalid={error:'The recovery link or code is invalid or expired. Request a new reset email and try again.'};
  if(error||!data.user||!data.session)return invalid;
  if(data.user.email?.toLowerCase()!==email.data.toLowerCase()){await discardPortalSession(db);return invalid;}
  await clearActivePortal();
  const store=await cookies();
  store.delete('rentping-auth-next');
  store.delete('rentping-invite-next');
  redirect('/reset-password');
}
export async function resetPassword(_state:ActionState,form:FormData):Promise<ActionState> {
  const password=passwordSchema.safeParse(input(form,'password'));
  if(!password.success) return {error:'Use at least 8 characters.'};
  const {db,user}=await requireUser();
  const {error}=await db.auth.updateUser({password:password.data});
  if(error) return {error:'Unable to update your password. Choose a different password or request a new password reset email.'};
  let destination='/login?notice=password-reset';
  try{
    const {roles,registered}=await accountAccess(db,user.id);
    const portal=accountPortal(roles,registered);
    if(portal)destination=portal==='admin'?'/admin/login?notice=password-reset':portalLoginHref(portal,undefined,'password-reset');
  }catch{/* Generic sign-in is safe if routing information is unavailable. */}
  // A recovery session must not skip the normal sign-in or admin MFA challenge.
  try{await db.auth.signOut({scope:'global'});}catch{/* Always clear browser session below. */}
  await discardPortalSession(db);
  redirect(destination);
}
export async function logout(form?:FormData) { if(supabaseConfigured()){ const db=await createClient(); await db.auth.signOut(); } const next=safeNext(form ? input(form,'next') : null); await rememberInvitation('/dashboard'); await clearActivePortal(); redirect(portalLoginHref(isTenantDestination(next)?'tenant':'landlord',next)); }

export async function createWorkspace(_state:ActionState,form:FormData):Promise<ActionState> {
  const {db,user}=await requireUser();
  const {roles,registered}=await accountAccess(db,user.id);
  if(!canSignIntoPortal(roles,registered,'landlord'))return {error:'Tenant accounts cannot create landlord workspaces.'};
  const parsed=workspaceSchema.safeParse(Object.fromEntries(['ownerName','businessName','firstPropertyName','firstPropertyKind','firstPropertyAddress','instructions'].map(key=>[key,input(form,key)])));
  if(!parsed.success) return {error:parsed.error.issues[0]?.message??'Check your information.'};
  const v=parsed.data;
  const {error}=await db.rpc('create_workspace',{owner_name:v.ownerName,business_name:v.businessName,first_property_name:v.firstPropertyName||null,first_property_kind:v.firstPropertyKind,first_property_address:v.firstPropertyAddress||null,instructions:v.instructions});
  if(error) return {error:'Could not create the workspace. Check the database migration and try again.'};
  redirect('/dashboard');
}
export async function addProperty(_state:ActionState,form:FormData):Promise<ActionState> {
  const {db,organization}=await requireWorkspace();
  const parsed=propertySchema.safeParse({name:input(form,'name'),kind:input(form,'kind'),address:input(form,'address')});
  if(!parsed.success) return {error:'Enter a property name, type and address.'};
  const {error}=await db.from('properties').insert({...parsed.data,organization_id:organization.id});
  if(error) return {error:error.message.includes('Subscription limit')?'Your current plan has reached its property limit.':'Could not add property.'};
  revalidatePath('/dashboard/properties');revalidatePath('/dashboard');return {success:'Property added successfully.'};
}
export async function addUnit(_state:ActionState,form:FormData):Promise<ActionState> {
  const {db,organization}=await requireWorkspace();
  const parsed=z.object({property_id:z.string().uuid(),name:z.string().trim().min(1).max(100),capacity:z.coerce.number().int().min(1).max(100)}).safeParse({property_id:input(form,'property_id'),name:input(form,'name'),capacity:input(form,'capacity')});
  if(!parsed.success) return {error:'Choose a property, unit name and valid capacity.'};
  let monthly_rent_centavos:number; try {monthly_rent_centavos=parseCentavos(input(form,'rent'));}catch{return {error:'Enter a valid monthly rent.'};}
  const {data:property,error:propertyError}=await db.from('properties').select('kind').eq('id',parsed.data.property_id).eq('organization_id',organization.id).is('archived_at',null).maybeSingle();
  if(propertyError||!property)return {error:'Choose an active property in your workspace.'};
  const amenities=validateAmenities(property.kind,form.getAll('amenities'));
  if(amenities===null)return {error:'Choose valid inclusions for the selected property type.'};
  const {error}=await db.from('rental_units').insert({...parsed.data,organization_id:organization.id,monthly_rent_centavos,amenities});
  if(error) return {error:error.message.includes('Subscription limit')?'Your current plan has reached its unit limit.':'Could not add unit. Check its name and property.'};
  revalidatePath('/dashboard/units');revalidatePath('/dashboard/properties/'+parsed.data.property_id);revalidatePath('/dashboard/tenants');revalidatePath('/dashboard');return {success:'Unit added successfully.'};
}

async function refreshRentals(){
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/units');
  revalidatePath('/dashboard/properties/[id]','page');
  revalidatePath('/dashboard/tenants');
  revalidatePath('/tenant');
  revalidatePath('/tenant/payments');
  revalidatePath('/tenant/settings');
}

export async function deleteUnit(_state:ActionState,form:FormData):Promise<ActionState>{
  const {db,organization}=await requireWorkspace();
  const id=z.uuid().safeParse(input(form,'unit_id'));
  if(!id.success)return {error:'Invalid rental unit.'};
  const {error}=await db.rpc('delete_rental_unit',{p_org:organization.id,p_unit:id.data});
  if(error)return {error:error.message.includes('active agreements')?'A tenant still has an active rental in this unit. Resolve the rental before removing it.':error.message.includes('pending leave')?'Resolve pending leave requests first.':'The unit could not be removed.'};
  await refreshRentals();
  return {success:'Rental unit removed. Historical records are kept.'};
}

export async function requestRentalLeave(_state:ActionState,form:FormData):Promise<ActionState>{
  const {db}=await requireUser('tenant');
  const id=z.uuid().safeParse(input(form,'lease_id'));
  if(!id.success)return {error:'Invalid rental agreement.'};
  const {error}=await db.rpc('request_rental_leave',{p_lease:id.data});
  if(error)return {error:error.message.includes('already pending')?'A leave request is already awaiting approval.':'This rental is no longer eligible for a leave request.'};
  await refreshRentals();
  return {success:'Leave request sent to your landlord.'};
}

export async function resolveRentalLeave(_state:ActionState,form:FormData):Promise<ActionState>{
  const {db,organization}=await requireWorkspace();
  const parsed=z.object({id:z.uuid(),decision:z.enum(['approved','rejected'])}).safeParse({id:input(form,'lease_id'),decision:input(form,'decision')});
  if(!parsed.success)return {error:'Invalid leave request.'};
  const {error}=await db.rpc('resolve_rental_leave',{p_org:organization.id,p_lease:parsed.data.id,p_decision:parsed.data.decision});
  if(error)return {error:'This leave request is no longer available or could not be updated.'};
  await refreshRentals();
  return {success:parsed.data.decision==='approved'?'Leave approved. The rental has ended.':'Leave request declined.'};
}

export async function deleteAccount(_state: ActionState, form: FormData): Promise<ActionState> {
  const { db, user } = await requireUser();
  if (input(form, 'confirmation') !== 'DELETE') return {error:'Type DELETE to confirm permanent account deletion.'};
  const pendingEvidence = await db.from('landlord_verifications').select('id').eq('applicant_id',user.id).is('evidence_deleted_at',null).limit(1);
  if (pendingEvidence.error) return {error:'Unable to check identity verification records. Please try again.'};
  if (pendingEvidence.data?.length) return {error:'Withdraw any pending identity verification or remove its evidence before deleting your account.'};
  if (user.app_metadata.provider === 'email') {
    const password = z.string().min(1).max(128).safeParse(input(form, 'password'));
    if (!password.success || !user.email) return {error:'Enter your current password.'};
    const { data, error } = await db.auth.signInWithPassword({email:user.email,password:password.data});
    if (error || data.user?.id !== user.id) return {error:'Could not verify your password. Please try again.'};
  }
  const { error } = await db.rpc('delete_own_account', {confirmation:'DELETE'});
  if (error) {
    if (error.message.includes('Shared workspace must be resolved first'))
      return {error:'Your workspace has other members or tenant records. Contact support to arrange ownership transfer or data retention before deleting your account.'};
    if (error.message.includes('Fresh sign-in required'))
      return {error:'Please sign out and sign in again, then return here within five minutes to delete your account.'};
    return {error:'Your account was not deleted. Please try again or contact support.'};
  }
  // The deleted auth user has no live sessions. Remove local auth cookies even
  // if the auth service rejects sign-out with the now-invalid access token.
  try { await db.auth.signOut({scope:'local'}); } catch { /* clear below */ }
  const store = await cookies();
  const project = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split('.')[0];
  const key = 'sb-' + project + '-auth-token';
  for (const cookie of store.getAll()) {
    if (cookie.name === key || cookie.name.startsWith(key + '.') || cookie.name === key + '-code-verifier')
      store.delete(cookie.name);
  }
  await clearActivePortal();
  redirect('/login?notice=account-deleted');
}
export async function createTenantInvitation(_state:ActionState, form:FormData):Promise<ActionState> {
  const {db,organization}=await requireWorkspace();
  const parsed=z.object({unit:z.uuid(),email:emailSchema,startsOn:z.iso.date(),dueDay:z.coerce.number().int().min(1).max(28)})
    .safeParse({unit:input(form,'unit'),email:input(form,'email'),startsOn:input(form,'startsOn'),dueDay:input(form,'dueDay')});
  if(!parsed.success) return {error:'Select a rental unit and enter a valid email, start date and due day (1–28).'};
  const v=parsed.data;
  const {data,error}=await db.rpc('invite_tenant',{p_org:organization.id,p_unit:v.unit,p_email:v.email,p_starts_on:v.startsOn,p_due_day:v.dueDay});
  if(error || typeof data!=='string' || !/^[a-f0-9]{64}$/.test(data)) {
    const message=error?.message??'';
    if(message.includes('pending invitation')) return {error:'A pending invitation already exists for that email. Revoke it before creating another.'};
    if(message.includes('Rental unit is full')) return {error:'This unit is already at maximum occupancy.'};
    if(message.includes('Rental unit unavailable')) return {error:'This rental unit is unavailable.'};
    return {error:'Could not create the invitation. Check the rental details and try again.'};
  }
  revalidatePath('/dashboard/tenants');
  return {success:'Invitation created. Share this one-time link with the tenant.',invitationUrl:new URL('/invite/'+data,siteUrl()).href};
}

export async function revokeTenantInvitation(_state:ActionState, form:FormData):Promise<ActionState> {
  const {db,organization}=await requireWorkspace();
  const id=z.uuid().safeParse(input(form,'invitation'));
  if(!id.success) return {error:'Invalid invitation.'};
  const {error}=await db.rpc('revoke_tenant_invitation',{p_org:organization.id,p_invitation:id.data});
  if(error) return {error:'This invitation is no longer pending or could not be revoked.'};
  revalidatePath('/dashboard/tenants');
  return {success:'Invitation revoked.'};
}

export async function acceptTenantInvitation(_state:ActionState, form:FormData):Promise<ActionState> {
  const token=input(form,'token');
  if(!/^[a-f0-9]{64}$/.test(token)) return {error:'Invalid invitation. Ask your landlord for a new link.'};
  const {db,user}=await requireUser('tenant','/invite/'+token);
  const {error}=await db.rpc('accept_tenant_invitation',{p_token:token});
  if(error) {
    const m=error.message;
    if(m.includes('Rental unit is full')) return {error:'The rental unit is now full. Please ask your landlord for another unit.'};
    if(m.includes('Verified email')) return {error:'Verify your email address before accepting this invitation.'};
    if(m.includes('already has')||m.includes('different workspace role')||m.includes('Existing tenant record')) return {error:'An existing workspace or rental record needs your landlord’s assistance before you can accept.'};
    return {error:'This invitation is unavailable. Make sure you are signed in with the invited email or ask your landlord for a new link.'};
  }
  await rememberActivePortal(user.id,'/tenant');
  revalidatePath('/tenant');
  redirect('/tenant');
}
