import Link from 'next/link';
import {notFound} from 'next/navigation';
import {z} from 'zod';
import {requireWorkspace} from '@/lib/workspace';
import {signedPhotos,signedVideos} from '@/lib/marketplace';
import type {MarketplaceListing} from '@/lib/marketplace-model';
import {ListingDetail} from '@/components/marketplace/listing-detail';

export const metadata={title:'Listing preview'};
export default async function Page({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!z.uuid().safeParse(id).success)notFound();
  const {db,organization}=await requireWorkspace();
  // A preview may only open a listing in the landlord's own authorized workspace.
  const {data:own,error}=await db.from('rental_listings').select('id').eq('id',id).eq('organization_id',organization.id).maybeSingle();
  if(error)throw new Error('Could not verify listing ownership.');
  if(!own)notFound();
  const {data,error:catalogError}=await db.rpc('browse_marketplace',{p_id:id,p_limit:1});
  if(catalogError)throw new Error('Could not load listing preview.');
  const listing=(Array.isArray(data)?data[0]:null) as MarketplaceListing|null;
  if(!listing)return <div className="dashboard-content"><h1>Listing unavailable</h1><p className="muted">Publish an available rental before previewing its public listing.</p><Link className="button button-outline" href="/dashboard/listings">Back to listings</Link></div>;
  const [photos,videos]=await Promise.all([signedPhotos(db,listing.photo_paths),signedVideos(db,listing.video_path?[listing.video_path]:[])]);
  return <ListingDetail listing={listing} photos={photos} videos={videos} ownerPreview/>;
}
