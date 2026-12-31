'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Revalidate when returning to a tab, including one restored from history. */
export function SessionRefresh() {
  const router = useRouter();
  useEffect(() => {
    let lastRefresh = 0;
    const refresh = () => {
      if (document.visibilityState !== 'visible' || Date.now()-lastRefresh<1000) return;
      lastRefresh=Date.now();
      router.refresh();
    };
    const onVisibility = () => {
      refresh();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) router.refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [router]);
  return null;
}
