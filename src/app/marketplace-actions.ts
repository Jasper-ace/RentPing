'use server';

import {revalidatePath} from 'next/cache';
import {z} from 'zod';
import {requireUser,requireWorkspace} from '@/lib/workspace';
import {isLandlordAccount} from '@/lib/marketplace';
import {parseCentavos} from '@/lib/format';
import {LISTING_PHOTO_BUCKET,LISTING_VIDEO_BUCKET,PHOTO_MIME_TYPES,validPhotoSize,listingPhotoPath,validVideoSize,listingVideoPath} from '@/lib/marketplace-model';
import type {ActionState} from '@/app/actions';

const value=(form:FormData,key:string)=>String(form.get(key)??'');
const uuid=(v:string)=>z.uuid().safeParse(v);
const errorMessage=(message:string,fallback:string)=>{
  if(message.includes('already pending'))return 'An application is already pending.';
  if(message.includes('terms changed'))return 'Listing terms changed. Refresh the listing or ask the applicant to reapply.';
  if(message.includes('full')||message.includes('unavailable'))return 'This rental is full or unavailable.';
  if(message.includes('Verified email'))return 'Verify your email address before applying.';
  if(message.includes('Landlord accounts cannot'))return 'Landlord accounts cannot apply for rentals. Use a separate tenant account.';
  if(message.includes('own workspace')||message.includes('different workspace role'))return 'You cannot apply for a rental in your own landlord workspace.';
  if(message.includes('active rental'))return 'The applicant already has an active rental in this workspace.';
  if(message.includes('Move-in date'))return 'The move-in date has passed. Ask the applicant to submit a new application.';
  if(message.includes('daily limit'))return 'Daily application limit reached. Try again tomorrow.';
  if(message.includes('no longer pending'))return 'This application is no longer pending.';
  if(message.includes('Existing tenant record'))return 'An existing tenant record needs landlord assistance.';
  return fallback;
};
function refresh(){
  revalidatePath('/marketplace');
  revalidatePath('/marketplace/[id]','page');
  revalidatePath('/marketplace/applications');
  revalidatePath('/dashboard/listings');
  revalidatePath('/dashboard/tenants');
  revalidatePath('/dashboard/units');
  revalidatePath('/dashboard');
  revalidatePath('/tenant');
  revalidatePath('/tenant/settings');
}
export async function saveListing(_state:ActionState,form:FormData):Promise<ActionState>{
  const {db,organization}=await requireWorkspace();
  const parsed=z.object({unit:z.uuid(),title:z.string().trim().min(4).max(100),location:z.string().trim().min(2).max(120),description:z.string().trim().min(10).max(2000),due:z.coerce.number().int().min(1).max(28)}).safeParse({unit:value(form,'unit'),title:value(form,'title'),location:value(form,'location'),description:value(form,'description'),due:value(form,'due_day')});
  if(!parsed.success)return {error:'Enter a title, public area, description and due day between 1 and 28.'};
  let deposit:number,advance:number;try{deposit=parseCentavos(value(form,'deposit')||'0');advance=parseCentavos(value(form,'advance')||'0');}catch{return {error:'Enter valid deposit and advance amounts.'};}
  const p=parsed.data;
  const {error}=await db.rpc('save_marketplace_listing',{p_org:organization.id,p_unit:p.unit,p_title:p.title,p_location:p.location,p_description:p.description,p_deposit:deposit,p_advance:advance,p_due_day:p.due});
  if(error)return {error:errorMessage(error.message,'Could not save listing.')};
  refresh();return {success:'Listing saved. Add photos or a video and publish when ready.'};
}
export async function publishListing(_state:ActionState,form:FormData):Promise<ActionState>{
  const {db,organization}=await requireWorkspace();const id=uuid(value(form,'listing'));
  const publish=value(form,'publish');
  if(!id.success||!['true','false'].includes(publish))return {error:'Invalid listing.'};
  const {error}=await db.rpc('publish_marketplace_listing',{p_org:organization.id,p_listing:id.data,p_publish:publish==='true'});
  if(error)return {error:errorMessage(error.message,'Could not change publication status.')};
  refresh();return {success:publish==='true'?'Listing published.':'Listing unpublished.'};
}
export async function prepareListingPhoto(listingId:string,size:number,extension:string):Promise<{error?:string;path?:string;token?:string}>{
  const {db,organization}=await requireWorkspace(),id=uuid(listingId);
  if(!id.success||!validPhotoSize(size)||!Object.hasOwn(PHOTO_MIME_TYPES,extension))return {error:'Choose a JPG, PNG or WebP photo no larger than 5 MB.'};
  const {data:listing,error:listingError}=await db.from('rental_listings').select('id,photo_paths').eq('id',id.data).eq('organization_id',organization.id).maybeSingle();
  if(listingError||!listing)return {error:'Listing unavailable.'};
  if((listing.photo_paths??[]).length>=5)return {error:'You can upload up to five photos.'};
  const path=id.data+'/'+crypto.randomUUID()+'.'+extension;
  const {data,error}=await db.storage.from(LISTING_PHOTO_BUCKET).createSignedUploadUrl(path,{upsert:false});
  if(error||!data)return {error:'Could not authorize the photo upload. Please try again.'};
  return {path,token:data.token};
}
export async function completeListingPhoto(listingId:string,path:string):Promise<ActionState>{
  const {db,organization}=await requireWorkspace(),id=uuid(listingId);
  if(!id.success||!listingPhotoPath(id.data,path))return {error:'Invalid photo path.'};
  const {data:listing,error:listingError}=await db.from('rental_listings').select('photo_paths').eq('id',id.data).eq('organization_id',organization.id).maybeSingle();
  if(listingError||!listing)return {error:'Listing unavailable.'};
  const {error:attachError}=await db.rpc('change_marketplace_photo',{p_org:organization.id,p_listing:id.data,p_path:path,p_add:true});
  if(attachError){
    // Never remove a successfully attached photo after a lost response or retry.
    const {data:current}=await db.from('rental_listings').select('photo_paths').eq('id',id.data).eq('organization_id',organization.id).maybeSingle();
    if(!current?.photo_paths?.includes(path)){
      if(current)await db.storage.from(LISTING_PHOTO_BUCKET).remove([path]);
      return {error:'Photo could not be attached. Check its format, size or the five-photo limit and try again.'};
    }
  }
  refresh();return {success:'Photo uploaded.'};
}
export async function removeListingPhoto(_state:ActionState,form:FormData):Promise<ActionState>{
  const {db,organization}=await requireWorkspace(),id=uuid(value(form,'listing')),path=value(form,'path');
  if(!id.success||!path.startsWith(id.data+'/'))return {error:'Invalid photo.'};
  const {error}=await db.rpc('change_marketplace_photo',{p_org:organization.id,p_listing:id.data,p_path:path,p_add:false});
  if(error)return {error:'Could not remove photo.'};
  const {error:storageError}=await db.storage.from(LISTING_PHOTO_BUCKET).remove([path]);
  refresh();return storageError?{success:'Photo removed from listing. Storage cleanup could not complete.'}:{success:'Photo removed.'};
}
// Only a small authorization request reaches Next.js. The video itself travels
// directly from the browser to Storage through a path-scoped signed upload.
export async function prepareListingVideo(listingId:string,size:number):Promise<{error?:string;path?:string;token?:string;completed?:boolean}>{
  const {db,organization}=await requireWorkspace(),id=uuid(listingId);
  if(!id.success||!validVideoSize(size))return {error:'Choose an MP4 video no larger than 20 MB.'};
  const {data:path,error:reserveError}=await db.rpc('reserve_marketplace_video',{p_org:organization.id,p_listing:id.data});
  if(reserveError||typeof path!=='string'||!listingVideoPath(id.data,path))return {error:reserveError?.message.includes('Remove the existing video')?'Remove the existing video before uploading another.':'Unable to prepare this listing for a video upload.'};
  // A previous transfer may have succeeded even if the client lost its response.
  const storage=db.storage.from(LISTING_VIDEO_BUCKET);
  const {data:existing}=await storage.info(path);
  if(existing){
    const {error}=await db.rpc('finish_marketplace_video',{p_org:organization.id,p_listing:id.data,p_path:path});
    if(!error){refresh();return {completed:true};}
    return {path,error:'An unfinished video is stored. Remove it before retrying.'};
  }
  const {data,error}=await storage.createSignedUploadUrl(path,{upsert:false});
  if(error||!data)return {path,error:'Could not authorize the upload. Please retry.'};
  return {path,token:data.token};
}
export async function completeListingVideo(listingId:string,path:string):Promise<ActionState>{
  const {db,organization}=await requireWorkspace(),id=uuid(listingId);
  if(!id.success||!listingVideoPath(id.data,path))return {error:'Invalid video path.'};
  const {error}=await db.rpc('finish_marketplace_video',{p_org:organization.id,p_listing:id.data,p_path:path});
  if(error)return {error:'The video could not be confirmed. Retry the upload or discard the unfinished video.'};
  refresh();return {success:'Walkthrough video uploaded.'};
}
export async function removeListingVideo(listingId:string,path:string):Promise<ActionState>{
  const {db,organization}=await requireWorkspace(),id=uuid(listingId);
  if(!id.success||!listingVideoPath(id.data,path))return {error:'Invalid video path.'};
  const {data:listing,error:listingError}=await db.from('rental_listings').select('video_path').eq('id',id.data).eq('organization_id',organization.id).maybeSingle();
  if(listingError||listing?.video_path!==path)return {error:'Video unavailable.'};
  const {error:removeError}=await db.storage.from(LISTING_VIDEO_BUCKET).remove([path]);
  if(removeError)return {error:'Could not remove the stored video. Try again.'};
  const {error}=await db.rpc('clear_marketplace_video',{p_org:organization.id,p_listing:id.data,p_path:path});
  if(error)return {error:'Video file removed, but the listing could not be updated. Try again.'};
  refresh();return {success:'Video removed.'};
}
export async function applyForRental(_state:ActionState,form:FormData):Promise<ActionState>{
  const id=uuid(value(form,'listing'));if(!id.success)return {error:'Invalid listing.'};
  const {db,user}=await requireUser('tenant','/marketplace/'+id.data);
  // Membership is authoritative, not the current portal, URL or client form.
  try{
    if(await isLandlordAccount(db,user.id))return {error:'Landlord accounts cannot apply for rentals. Use a separate tenant account.'};
  }catch{return {error:'Could not verify your account role. Please try again.'};}
  const parsed=z.object({start:z.iso.date(),note:z.string().trim().max(1000),rent:z.coerce.number().int().min(0).max(999999999999),deposit:z.coerce.number().int().min(0).max(999999999999),advance:z.coerce.number().int().min(0).max(999999999999),due:z.coerce.number().int().min(1).max(28)}).safeParse({start:value(form,'starts_on'),note:value(form,'note'),rent:value(form,'rent'),deposit:value(form,'deposit'),advance:value(form,'advance'),due:value(form,'due_day')});
  if(!parsed.success||value(form,'agree')!=='on')return {error:'Enter a valid move-in date and agree to the displayed rental terms.'};
  const p=parsed.data;
  const {error}=await db.rpc('apply_marketplace_listing',{p_listing:id.data,p_start:p.start,p_note:p.note,p_rent:p.rent,p_deposit:p.deposit,p_advance:p.advance,p_due_day:p.due});
  if(error)return {error:errorMessage(error.message,'Could not submit your application. Check your move-in date.')};
  refresh();return {success:'Application sent. Check My applications for the landlord’s decision.'};
}
export async function resolveApplication(_state:ActionState,form:FormData):Promise<ActionState>{
  const {db,organization}=await requireWorkspace();
  const id=uuid(value(form,'application')),decision=value(form,'decision'),note=value(form,'decision_note').trim();
  if(!id.success||!['approved','declined'].includes(decision)||note.length>1000)return {error:'Invalid application decision.'};
  const {error}=await db.rpc('resolve_marketplace_application',{p_org:organization.id,p_application:id.data,p_decision:decision,p_note:note});
  if(error)return {error:errorMessage(error.message,'Could not update the application.')};
  refresh();return {success:decision==='approved'?'Application approved and rental agreement created.':'Application declined.'};
}
export async function withdrawApplication(_state:ActionState,form:FormData):Promise<ActionState>{
  const {db,user}=await requireUser('tenant','/marketplace/applications');const id=uuid(value(form,'application'));
  try{
    if(await isLandlordAccount(db,user.id))return {error:'Landlord accounts cannot use tenant applications.'};
  }catch{return {error:'Could not verify your account role. Please try again.'};}
  if(!id.success)return {error:'Invalid application.'};
  const {error}=await db.rpc('withdraw_marketplace_application',{p_application:id.data});
  if(error)return {error:errorMessage(error.message,'Could not withdraw application.')};
  refresh();return {success:'Application withdrawn.'};
}
export async function toggleFavorite(_state:ActionState,form:FormData):Promise<ActionState>{
  const id=uuid(value(form,'listing'));if(!id.success)return {error:'Invalid listing.'};
  const {db,user}=await requireUser('tenant','/marketplace/'+id.data);
  const save=value(form,'save')==='true';
  try{
    if(await isLandlordAccount(db,user.id))return {error:'Landlord accounts cannot save rentals.'};
  }catch{return {error:'Could not verify your account role. Please try again.'};}
  const result=save?await db.from('rental_favorites').insert({user_id:user.id,listing_id:id.data}):await db.from('rental_favorites').delete().eq('user_id',user.id).eq('listing_id',id.data);
  if(result.error&&result.error.code!=='23505')return {error:'Could not update saved rentals.'};
  refresh();return {};
}
