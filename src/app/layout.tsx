import type { Metadata } from 'next';
import './globals.css';
import './tour.css';
import { siteUrl } from '@/lib/config';

export const metadata: Metadata = {
  metadataBase:new URL(siteUrl()),
  title:{default:'RentPing — Manage rentals. Collect smarter.',template:'%s | RentPing'},
  description:'A simple rental management workspace for Philippine landlords. Manage properties, track rent, and stay organized.',
  openGraph:{title:'RentPing — Manage rentals. Collect smarter.',description:'A modern rental management workspace for Philippine landlords.',type:'website',siteName:'RentPing'},
  alternates:{canonical:'/'},
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en" data-scroll-behavior="smooth"><body><a className="skip-link" href="#main">Skip to content</a>{children}</body></html>;
}
