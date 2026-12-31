import {propertyKinds,parseCentavos} from './format.ts';
import {amenities} from './amenities.ts';
/** Workspace staff cannot use tenant marketplace features, even with a tenant membership elsewhere. */
export function hasLandlordRole(roles:readonly string[]){return roles.some(role=>role==='owner'||role==='manager');}
export const LISTING_PAGE_SIZE=24;
export const LISTING_PHOTO_BUCKET='rental-listing-photos';
export const MAX_PHOTOS=5;
export const MAX_PHOTO_BYTES=5*1024*1024;
export const PHOTO_MIME_TYPES={'jpg':'image/jpeg','png':'image/png','webp':'image/webp'} as const;
export const LISTING_VIDEO_BUCKET='rental-listing-videos';
export const MAX_VIDEO_BYTES=20*1024*1024;
export type MarketplaceListing={
  id:string;title:string;location:string;description:string;kind:string;landlord_name:string;
  monthly_rent_centavos:number;deposit_centavos:number;advance_centavos:number;due_day:number;
  capacity:number;available_slots:number;amenities:string[];photo_paths:string[];video_path:string|null;published_at:string;
  identity_reviewed?:boolean;
};
export type OwnerListing={
  id:string;unit_id:string;title:string;location:string;description:string;deposit_centavos:number;
  advance_centavos:number;due_day:number;photo_paths:string[];video_path:string|null;video_ready:boolean;published_at:string|null;
};
export type RentalApplication={
  id:string;listing_id:string;applicant_name:string;applicant_email:string;title:string;location:string;
  starts_on:string;due_day:number;monthly_rent_centavos:number;deposit_centavos:number;advance_centavos:number;
  note:string;status:'pending'|'approved'|'declined'|'withdrawn';decision_note:string;created_at:string;
};
export type Filters={q:string;kind:string;min:string;max:string;amenity:string;saved:boolean;page:number;minCentavos:number|null;maxCentavos:number|null};
type SearchParams=Record<string,string|string[]|undefined>;
const first=(value:string|string[]|undefined)=>typeof value==='string'?value:'';
function price(value:string){try{return value.trim()?parseCentavos(value.trim()):null;}catch{return null;}}
export function readMarketplaceFilters(params:SearchParams):Filters{
  const q=first(params.q).trim().slice(0,120),kind=first(params.kind);
  const amenity=first(params.amenity),min=first(params.min).trim(),max=first(params.max).trim();
  const rawPage=Number(first(params.page)||'1'),page=Number.isInteger(rawPage)&&rawPage>0?Math.min(400,rawPage):1;
  return {q,kind:propertyKinds.some(([value])=>value===kind)?kind:'',min:price(min)!==null?min:'',max:price(max)!==null?max:'',amenity:Object.hasOwn(amenities,amenity)?amenity:'',saved:first(params.saved)==='1',page,minCentavos:price(min),maxCentavos:price(max)};
}
export function marketplaceHref(filters:Partial<Filters>={}){
  const params=new URLSearchParams();
  for(const key of ['q','kind','min','max','amenity'] as const)if(filters[key])params.set(key,filters[key]!);
  if(filters.saved)params.set('saved','1');
  if(filters.page&&filters.page>1)params.set('page',String(filters.page));
  return '/marketplace'+(params.size?'?'+params.toString():'');
}
export function photoExtension(bytes:Uint8Array,mime:string){
  if(bytes.length>MAX_PHOTO_BYTES||bytes.length<12)return null;
  if(mime==='image/jpeg'&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'jpg';
  if(mime==='image/png'&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return 'png';
  if(mime==='image/webp'&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'webp';
  return null;
}
export function validPhotoSize(size:number){return Number.isInteger(size)&&size>=12&&size<=MAX_PHOTO_BYTES;}
export function listingPhotoPath(listing:string,path:string){return typeof path==='string'&&path.startsWith(listing+'/')&&/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path);}
export function validVideoSize(size:number){return Number.isInteger(size)&&size>=12&&size<=MAX_VIDEO_BYTES;}
/** Check the ISO BMFF file header. This does not guarantee browser-supported codecs. */
export function isMp4Video(header:Uint8Array,size:number,mime:string){
  return validVideoSize(size)&&header.length>=12&&(mime==='video/mp4'||mime==='')&&
    String.fromCharCode(...header.slice(4,8))==='ftyp'&&
    String.fromCharCode(...header.slice(8,12))!=='qt  ';
}
export function listingVideoPath(listing:string,path:string){
  return path.startsWith(listing+'/')&&/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.mp4$/.test(path);
}
export function applicationTone(status:string){return status==='approved'?'green':status==='pending'?'amber':'';}
