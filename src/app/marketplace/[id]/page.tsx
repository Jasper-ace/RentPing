import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ArrowLeft,Building2} from 'lucide-react';
import {z} from 'zod';
import {browseMarketplace} from '@/lib/marketplace';
import {readMarketplaceFilters} from '@/lib/marketplace-model';
import {ListingDetail} from '@/components/marketplace/listing-detail';
export const metadata={title:'Rental details'};
export default async function Page({params}:{params:Promise<{id:string}>}){
  const {id}=await params;if(!z.uuid().safeParse(id).success)notFound();
  const {listings,photos,videos,favorites,user}=await browseMarketplace(readMarketplaceFilters({}),id);
  const listing=listings[0];
  if(!listing)return <div className="market-wrap"><Link className="inline-link" href="/marketplace"><ArrowLeft size={15}/> Browse rentals</Link><div className="market-empty panel"><Building2 size={36}/><h1>This rental is no longer available</h1><p>It may have been filled or unpublished by the landlord.</p><Link className="button button-primary" href="/marketplace">Find another rental</Link></div></div>;
  return <ListingDetail listing={listing} photos={photos} videos={videos} saved={favorites.has(id)} signedIn={Boolean(user)}/>;
}
