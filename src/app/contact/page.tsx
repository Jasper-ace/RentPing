import { PublicNav,PublicFooter } from '@/components/public-nav';
import Link from 'next/link';
export const metadata={title:'Contact',alternates:{canonical:'/contact'}};
export default function Page(){return <><PublicNav/><main id="main" className="info-page"><h1>Contact RentPing</h1><p>Support contact channels are not yet configured for this development release.</p><p>Explore the sample dashboard or create a workspace once Supabase is configured.</p><Link className="button button-primary" href="/demo">Explore demo</Link></main><PublicFooter/></>;}
