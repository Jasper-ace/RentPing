import { PublicNav,PublicFooter } from '@/components/public-nav';
import { Pricing } from '@/components/pricing';
export const metadata={title:'Pricing',alternates:{canonical:'/pricing'}};
export default function Page(){return <><PublicNav/><main id="main" className="section wrap"><div className="section-heading"><h2>Simple plans for every rental business.</h2><p>Start with the free workspace. Paid plans and subscription billing are planned for a later release.</p></div><Pricing/></main><PublicFooter/></>;}
