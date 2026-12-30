import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { rememberActivePortal } from '@/lib/active-session';
import { safeNext,siteUrl,supabaseConfigured,isTenantDestination,portalLoginHref } from '@/lib/config';
export async function GET(request:Request) {
  const url=new URL(request.url);
  const store=await cookies();
  const invitation=safeNext(store.get('rentping-invite-next')?.value);
  const next=safeNext(url.searchParams.get('next') || invitation);
  if(supabaseConfigured() && url.searchParams.get('code')) {
    const db=await createClient();
    const {data,error}=await db.auth.exchangeCodeForSession(url.searchParams.get('code')!);
    if(!error&&data.user) {
      if(next!=='/reset-password') await rememberActivePortal(data.user.id,next);
      const response=NextResponse.redirect(new URL(next,siteUrl()));
      response.cookies.delete('rentping-invite-next');
      return response;
    }
  }
  const fallback=new URL(portalLoginHref(isTenantDestination(next)?'tenant':'landlord',next,'callback'),siteUrl());
  return NextResponse.redirect(fallback);
}
