import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { rememberActivePortal,discardPortalSession } from '@/lib/active-session';
import {resolvePortalSignIn} from '@/lib/account-portal';
import { safeNext,siteUrl,supabaseConfigured,isTenantDestination,portalLoginHref } from '@/lib/config';
export async function GET(request:Request) {
  const url=new URL(request.url);
  const store=await cookies();
  const requested=url.searchParams.get('next')||store.get('rentping-auth-next')?.value||store.get('rentping-invite-next')?.value;
  const next=safeNext(requested);
  if(supabaseConfigured() && url.searchParams.get('code')) {
    const db=await createClient();
    const {data,error}=await db.auth.exchangeCodeForSession(url.searchParams.get('code')!);
    if(!error&&data.user) {
      let destination=next;
      if(next!=='/reset-password'){
        try{
          const result=await resolvePortalSignIn(db,data.user.id,requested);
          if(result.error){await discardPortalSession(db);destination=portalLoginHref(isTenantDestination(next)?'tenant':'landlord',next,'callback');}
          else{destination=result.next!;await rememberActivePortal(data.user.id,destination);}
        }catch{await discardPortalSession(db);destination=portalLoginHref(isTenantDestination(next)?'tenant':'landlord',next,'callback');}
      }
      const response=NextResponse.redirect(new URL(destination,siteUrl()));
      response.cookies.delete('rentping-invite-next');
      response.cookies.delete('rentping-auth-next');
      return response;
    }
  }
  if(next==='/reset-password')return NextResponse.redirect(new URL('/forgot-password?notice=recovery-expired',siteUrl()));
  const fallback=new URL(portalLoginHref(isTenantDestination(next)?'tenant':'landlord',next,'callback'),siteUrl());
  return NextResponse.redirect(fallback);
}
