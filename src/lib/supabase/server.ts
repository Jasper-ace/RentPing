import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { siteUrl, supabaseConfigured } from '@/lib/config';
import { authCookieOptions } from './cookie-options';

export async function createClient() {
  if (!supabaseConfigured()) throw new Error('Supabase configuration is missing.');
  const store = await cookies();
  const options = authCookieOptions(siteUrl(), process.env.NODE_ENV === 'production');
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: options,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => {
        try {
          for (const {name,value,options: cookie} of values) store.set(name,value,{...cookie,...options});
        } catch { /* Server components are read-only; proxy handles refresh. */ }
      },
    },
  });
}
