import Link from 'next/link';
import {Brand} from '@/components/brand';
import {requireMarketplaceVisitor} from '@/lib/marketplace';
import {SessionRefresh} from '@/components/session-refresh';
import {logout} from '@/app/actions';
import {Heart,ClipboardList,DoorOpen} from 'lucide-react';
export const metadata={title:'Find rentals',description:'Explore available rentals published by landlords on RentPing.',alternates:{canonical:'/marketplace'}};
export default async function Layout({children}:{children:React.ReactNode}){
  const {user}=await requireMarketplaceVisitor();
  return <div className="market-shell">{user&&<SessionRefresh/>}
    <header className="market-header"><div className="market-header-inner"><Brand/><nav aria-label="Marketplace navigation"><Link href="/marketplace">Browse rentals</Link><Link href="/marketplace?saved=1"><Heart size={17}/> Saved</Link><Link href="/marketplace/applications"><ClipboardList size={17}/> Applications</Link></nav><div className="market-header-actions">{user?<><Link className="button button-outline" href="/tenant"><DoorOpen size={16}/> My rentals</Link><form action={logout}><input type="hidden" name="next" value="/tenant"/><button className="button button-ghost" type="submit">Sign out</button></form></>:<Link className="button button-primary" href="/tenant/login?next=%2Fmarketplace">Sign in</Link>}</div></div></header>
    <main id="main" className="market-main">{children}</main>
  </div>;
}
