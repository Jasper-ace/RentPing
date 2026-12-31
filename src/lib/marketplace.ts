import {cache} from 'react';
import {supabaseConfigured} from './config';
import {createClient} from './supabase/server';
import {getVerifiedUser} from './workspace';
import {redirect} from 'next/navigation';
import {accountAccess} from './account-portal';
import {LISTING_PHOTO_BUCKET,LISTING_VIDEO_BUCKET,LISTING_PAGE_SIZE,hasLandlordRole,type Filters,type MarketplaceListing} from './marketplace-model';

type MarketplaceDb=Awaited<ReturnType<typeof createClient>>;
export async function isLandlordAccount(db:MarketplaceDb,userId:string){
  const {roles,registered}=await accountAccess(db,userId);
  return hasLandlordRole(roles)||registered==='landlord'||registered==='admin';
}

export const marketplaceContext=cache(async()=>{
  if(!supabaseConfigured())return {db:null,user:null,landlordAccount:false};
  const {db,user,error}=await getVerifiedUser();
  if(error||!user)return {db,user:null,landlordAccount:false};
  return {db,user,landlordAccount:await isLandlordAccount(db,user.id)};
});

export async function requireMarketplaceVisitor(){
  const context=await marketplaceContext();
  if(context.landlordAccount)redirect('/dashboard/listings');
  return context;
}
async function signedMedia(db:Awaited<ReturnType<typeof createClient>>,bucket:string,paths:string[]){
  const unique=[...new Set(paths)].filter(Boolean);
  const output:Record<string,string>={};
  if(!unique.length)return output;
  const {data}=await db.storage.from(bucket).createSignedUrls(unique,300);
  for(const photo of data??[])if(photo.path&&photo.signedUrl)output[photo.path]=photo.signedUrl;
  return output;
}
export async function signedPhotos(db:Awaited<ReturnType<typeof createClient>>,paths:string[]){return signedMedia(db,LISTING_PHOTO_BUCKET,paths);}
export async function signedVideos(db:Awaited<ReturnType<typeof createClient>>,paths:string[]){return signedMedia(db,LISTING_VIDEO_BUCKET,paths);}
export async function browseMarketplace(filters:Filters,id?:string){
  const {db,user}=await requireMarketplaceVisitor();
  if(!db)return {listings:[] as MarketplaceListing[],photos:{},videos:{},favorites:new Set<string>(),more:false,user,configured:false};
  if(filters.saved&&!user)return {listings:[] as MarketplaceListing[],photos:{},videos:{},favorites:new Set<string>(),more:false,user,configured:true};
  const [catalog,favs]=await Promise.all([
    db.rpc('browse_marketplace',{p_id:id??null,p_search:filters.q,p_kind:filters.kind,p_min:filters.minCentavos,p_max:filters.maxCentavos,p_amenity:filters.amenity,p_saved:filters.saved,p_offset:id?0:(filters.page-1)*LISTING_PAGE_SIZE,p_limit:id?1:LISTING_PAGE_SIZE+1}),
    user?db.from('rental_favorites').select('listing_id').eq('user_id',user.id):Promise.resolve({data:[],error:null})
  ]);
  if(catalog.error||favs.error)throw new Error('Could not load rental listings.');
  const data=(Array.isArray(catalog.data)?catalog.data:[]) as MarketplaceListing[];
  const listings=data.slice(0,LISTING_PAGE_SIZE);
  const paths=listings.flatMap(l=>id?l.photo_paths:l.photo_paths.slice(0,1));
  const [photos,videos,verified]=await Promise.all([signedPhotos(db,paths),signedVideos(db,id?listings.flatMap(l=>l.video_path?[l.video_path]:[]):[]),listings.length?db.rpc('verified_marketplace_listing_ids',{p_ids:listings.map(l=>l.id)}):Promise.resolve({data:[],error:null})]);
  const verifiedIds=new Set<string>(!verified.error&&Array.isArray(verified.data)?verified.data:[]);
  for(const listing of listings)listing.identity_reviewed=verifiedIds.has(listing.id);
  return {listings,photos,videos,favorites:new Set<string>((favs.data??[]).map(f=>f.listing_id)),more:data.length>LISTING_PAGE_SIZE,user,configured:true};
}
