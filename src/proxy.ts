import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { siteUrl, supabaseConfigured } from '@/lib/config';
import { authCookieOptions } from '@/lib/supabase/cookie-options';
import { ACTIVE_PORTAL_COOKIE, activePortalValue, portalForPath, readActivePortal } from '@/lib/session-routing';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({request});
  if (!supabaseConfigured()) return response;
  const options = authCookieOptions(siteUrl(), process.env.NODE_ENV === 'production');
  const changes = new Map<string, {value: string; options: CookieOptions}>();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: options,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: values => {
        for (const {name,value,options: cookie} of values) {
          request.cookies.set(name,value);
          changes.set(name,{value, options: {...cookie,...options}});
        }
        response = NextResponse.next({request});
        for (const [name,change] of changes) response.cookies.set(name,change.value,change.options);
      },
    },
  });
  // Refresh on the server and propagate the cookies to both the current
  // request and the browser. Never use an unverified cookie as authorization.
  const {data:{user},error}=await supabase.auth.getUser();
  const portal=portalForPath(request.nextUrl.pathname);
  const prefetch=request.headers.has('next-router-prefetch')||request.headers.has('next-router-segment-prefetch')||(request.headers.get('purpose')??'').includes('prefetch')||(request.headers.get('sec-purpose')??'').includes('prefetch');
  if(user&&!error&&portal&&request.method==='GET'&&!prefetch&&readActivePortal(request.cookies.get(ACTIVE_PORTAL_COOKIE)?.value,user.id)!==portal){
    const membership=await supabase.from('organization_members').select('role').eq('user_id',user.id).eq('role',portal==='tenant'?'tenant':'owner').limit(1).maybeSingle();
    if(!membership.error&&membership.data) response.cookies.set(ACTIVE_PORTAL_COOKIE,activePortalValue(user.id,portal),{...options,maxAge:365*24*60*60});
  }
  response.headers.set('Cache-Control','private, no-store');
  return response;
}
export const config = { matcher: ['/','/dashboard/:path*','/onboarding','/account/:path*','/invite/:path*','/login','/register','/reset-password','/tenant/:path*','/landlord/:path*','/admin/:path*'] };
