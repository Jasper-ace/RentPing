import type {createClient} from './supabase/server';
import {isTenantDestination,safeNext,AUTHENTICATION_FAILED_MESSAGE} from './config';
import {accountPortal,canSignIntoPortal,type RegisteredPortal} from './session-routing';

type Db=Awaited<ReturnType<typeof createClient>>;
export async function registeredPortal(db:Db,userId:string):Promise<RegisteredPortal|undefined>{
  const {data,error}=await db.from('profiles').select('account_portal').eq('id',userId).single();
  if(error)throw new Error('Could not verify account portal.');
  return data.account_portal==='tenant'||data.account_portal==='landlord'||data.account_portal==='admin'?data.account_portal:undefined;
}
export async function accountAccess(db:Db,userId:string){
  const {data,error}=await db.from('organization_members').select('role').eq('user_id',userId);
  if(error)throw new Error('Could not verify account membership.');
  const roles=(data??[]).map(m=>m.role as string);
  return {roles,registered:accountPortal(roles)?undefined:await registeredPortal(db,userId)};
}
/** Validate successful password/OAuth authentication before keeping its session. */
export async function resolvePortalSignIn(db:Db,userId:string,requestedNext?:string){
  const next=safeNext(requestedNext),requested=isTenantDestination(next)?'tenant':'landlord';
  const {roles,registered}=await accountAccess(db,userId);
  if(requestedNext&&!canSignIntoPortal(roles,registered,requested))return {error:AUTHENTICATION_FAILED_MESSAGE} as const;
  let portal=accountPortal(roles,registered,requested);
  if(portal==='admin')return {error:AUTHENTICATION_FAILED_MESSAGE} as const;
  if(!portal){
    // Legacy unclassified and first-time OAuth accounts choose once. The RPC
    // serializes this choice and returns the already-persisted role on retries.
    const {data,error}=await db.rpc('claim_account_portal',{p_portal:requested});
    if(error||data!=='tenant'&&data!=='landlord')throw new Error('Could not establish account portal.');
    portal=data;
    if(requestedNext&&portal!==requested)return {error:AUTHENTICATION_FAILED_MESSAGE} as const;
  }
  return {next:portal==='tenant'?(isTenantDestination(next)?next:'/tenant'):(isTenantDestination(next)?'/dashboard':next)} as const;
}
