'use client';

import {useActionState,useState,useTransition,useRef} from 'react';
import {createClient} from '@supabase/supabase-js';
import Link from 'next/link';
import {Heart,Upload,Trash2,ArrowRight,Check,X} from 'lucide-react';
import {saveListing,publishListing,prepareListingPhoto,completeListingPhoto,removeListingPhoto,applyForRental,resolveApplication,withdrawApplication,toggleFavorite} from '@/app/marketplace-actions';
import type {ActionState} from '@/app/actions';
import type {MarketplaceListing,OwnerListing,RentalApplication} from '@/lib/marketplace-model';
import {LISTING_PHOTO_BUCKET,PHOTO_MIME_TYPES,photoExtension,validPhotoSize} from '@/lib/marketplace-model';
import {peso} from '@/lib/format';

function Result({state}:{state:ActionState}){return <>{state.error&&<p className="form-result error" role="alert">{state.error}</p>}{state.success&&<p className="form-result success" role="status">{state.success}</p>}</>;}
type Unit={id:string;name:string;property:string;monthly_rent_centavos:number;slots:number};
const amount=(v:number)=>String(Number(v)/100);
export function ListingForm({units,listing}:{units:Unit[];listing?:OwnerListing}){
  const [state,action,pending]=useActionState(saveListing,{});
  const [selected,setSelected]=useState(listing?.unit_id??'');
  const unit=units.find(u=>u.id===selected);
  return <form className="form" action={action}>
    <Result state={state}/>
    {listing?<input type="hidden" name="unit" value={listing.unit_id}/>:<div className="field"><label htmlFor="market-unit">Rental unit</label><select id="market-unit" name="unit" required value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select a rental unit</option>{units.map(u=><option key={u.id} value={u.id}>{u.property} · {u.name} ({u.slots} available)</option>)}</select></div>}
    {unit&&<div className="invite-rent-summary"><span>Monthly rent (from unit)</span><strong>{peso(unit.monthly_rent_centavos)}</strong></div>}
    <label className="field"><span>Listing title</span><input name="title" required minLength={4} maxLength={100} placeholder="Furnished room near campus" defaultValue={listing?.title}/></label>
    <label className="field"><span>Public location</span><input name="location" required minLength={2} maxLength={120} placeholder="City, province or neighborhood" defaultValue={listing?.location}/><small className="form-note">Use a general area, not private room or home details.</small></label>
    <label className="field"><span>Description</span><textarea name="description" required minLength={10} maxLength={2000} placeholder="Describe the space, accessibility and house rules." defaultValue={listing?.description}/></label>
    <div className="form-grid"><label className="field"><span>Security deposit (₱)</span><input name="deposit" type="number" min={0} step="0.01" required defaultValue={amount(listing?.deposit_centavos??0)}/></label><label className="field"><span>Advance rent (₱)</span><input name="advance" type="number" min={0} step="0.01" required defaultValue={amount(listing?.advance_centavos??0)}/></label></div>
    <label className="field"><span>Monthly due day</span><input name="due_day" type="number" min={1} max={28} required defaultValue={listing?.due_day??1}/></label>
    <p className="form-note">Rent, capacity and amenities come from the assigned unit. Publishing shares the description, photos, video and workspace name publicly.</p>
    <button className="button button-primary full" type="submit" disabled={pending}>{pending?'Saving...':listing?'Save changes':'Create listing draft'}<ArrowRight size={16}/></button>
  </form>;
}
export function PublicationButton({listing,published,canPublish}:{listing:string;published:boolean;canPublish:boolean}){
  const [state,action,pending]=useActionState(publishListing,{});
  return <form action={action} className="market-action-form"><input type="hidden" name="listing" value={listing}/><input type="hidden" name="publish" value={String(!published)}/><button className={'button '+(published?'button-outline':'button-primary')} type="submit" disabled={pending||(!published&&!canPublish)}>{pending?'Updating...':published?'Unpublish':'Publish listing'}</button><Result state={state}/></form>;
}
export function PhotoUpload({listing,count}:{listing:string;count:number}){
  const [state,setState]=useState<ActionState>({});
  const [pending,startTransition]=useTransition();
  const [stage,setStage]=useState('');
  const input=useRef<HTMLInputElement>(null);
  function upload(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const file=input.current?.files?.[0];if(!file||pending)return;
    setState({});
    startTransition(async()=>{
      try{
        if(!validPhotoSize(file.size)){setState({error:'Choose a photo no larger than 5 MB.'});return;}
        const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
        const ext=file.type?photoExtension(header,file.type):Object.values(PHOTO_MIME_TYPES).map(m=>photoExtension(header,m)).find(Boolean);
        if(!ext){setState({error:'Choose a supported JPG, PNG or WebP photo.'});return;}
        setStage('Preparing photo upload...');
        const prepared=await prepareListingPhoto(listing,file.size,ext);
        if(prepared.error||!prepared.path||!prepared.token){setState({error:prepared.error??'Could not prepare the photo upload.'});return;}
        setStage('Uploading photo...');
        const mime=PHOTO_MIME_TYPES[ext];
        const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
        const {error}=await db.storage.from(LISTING_PHOTO_BUCKET).uploadToSignedUrl(prepared.path,prepared.token,new Blob([file],{type:mime}),{contentType:mime,upsert:false});
        setStage('Finishing photo...');
        const result=await completeListingPhoto(listing,prepared.path);
        if(result.error&&error){setState({error:'Photo upload did not complete. Please try again.'});return;}
        setState(result);if(result.success&&input.current)input.current.value='';
      }catch{setState({error:'Photo upload was interrupted. Please try again.'});}
      finally{setStage('');}
    });
  }
  if(count>=5)return <p className="form-note">5 of 5 photos uploaded.</p>;
  return <form onSubmit={upload} className="form market-photo-upload"><label className="field"><span>Add a rental photo ({count}/5)</span><input ref={input} name="photo" type="file" accept="image/jpeg,image/png,image/webp" required disabled={pending}/></label><button className="button button-outline" type="submit" disabled={pending}><Upload size={15}/>{pending?'Uploading...':'Upload photo'}</button><p className="form-note">JPG, PNG or WebP, up to 5 MB each. Only share images you have permission to publish.</p>{pending&&<p className="form-note" role="status">{stage||'Preparing upload...'}</p>}<Result state={state}/></form>;
}
export function RemovePhoto({listing,path}:{listing:string;path:string}){
  const [state,action,pending]=useActionState(removeListingPhoto,{});
  return <form action={action} className="market-photo-remove"><input type="hidden" name="listing" value={listing}/><input type="hidden" name="path" value={path}/><button type="submit" className="button button-outline rental-small-button" disabled={pending} aria-label="Remove photo"><Trash2 size={14}/> Remove</button><Result state={state}/></form>;
}
export function FavoriteButton({id,saved,signedIn}:{id:string;saved:boolean;signedIn:boolean}){
  const [state,action,pending]=useActionState(toggleFavorite,{});
  const label=saved?'Remove from saved rentals':'Save rental';
  if(!signedIn)return <Link href={'/tenant/login?next='+encodeURIComponent('/marketplace/'+id)} className="market-save-button" aria-label="Sign in to save rental"><Heart size={20}/></Link>;
  return <form action={action} className="market-favorite-form"><input type="hidden" name="listing" value={id}/><input type="hidden" name="save" value={String(!saved)}/><button type="submit" className={'market-save-button'+(saved?' saved':'')} aria-label={label} title={label} aria-pressed={saved} disabled={pending}><Heart size={20} fill={saved?'currentColor':'none'}/></button>{state.error&&<span role="alert" className="market-favorite-error">{state.error}</span>}</form>;
}
export function ApplyForm({listing,today}:{listing:MarketplaceListing;today:string}){
  const [state,action,pending]=useActionState(applyForRental,{});
  if(state.success)return <div className="form"><Result state={state}/><Link href="/marketplace/applications" className="button button-primary">My applications <ArrowRight size={16}/></Link></div>;
  return <form className="form" action={action}>
    <Result state={state}/>
    <input type="hidden" name="listing" value={listing.id}/><input type="hidden" name="rent" value={listing.monthly_rent_centavos}/><input type="hidden" name="deposit" value={listing.deposit_centavos}/><input type="hidden" name="advance" value={listing.advance_centavos}/><input type="hidden" name="due_day" value={listing.due_day}/>
    <label className="field"><span>Preferred move-in date</span><input name="starts_on" type="date" required defaultValue={today} min={today}/></label>
    <label className="field"><span>Message to landlord (optional)</span><textarea name="note" maxLength={1000} placeholder="Introduce yourself or ask a question about the rental."/></label>
    <label className="market-agreement"><input name="agree" type="checkbox" required/><span>I agree to the listed rent, deposit, advance, due day and move-in date. If approved, my RentPing account will be connected to this rental.</span></label>
    <p className="form-note">Submitting shares your verified email, name and message with the landlord. No payment is collected here.</p>
    <button type="submit" className="button button-primary full" disabled={pending}>{pending?'Submitting...':'Apply for this rental'}<ArrowRight size={16}/></button>
  </form>;
}
export function ApplicationDecision({application}:{application:RentalApplication}){
  const [state,action,pending]=useActionState(resolveApplication,{});
  const [decision,setDecision]=useState<'approved'|'declined'|null>(null);
  return <form className="form" action={action}><input type="hidden" name="application" value={application.id}/><Result state={state}/>{decision?<><input type="hidden" name="decision" value={decision}/><p className="form-note">{decision==='approved'?'Approval creates a rental agreement at the requested terms and uses one availability slot. It does not collect payment.':'Declining does not create a rental agreement.'}</p><label className="field"><span>Reply to applicant (optional)</span><textarea name="decision_note" maxLength={1000} placeholder="Write a short reply"/></label><div className="rental-action-buttons"><button type="button" className="button button-outline" disabled={pending} onClick={()=>setDecision(null)}>Cancel</button><button type="submit" className="button button-primary" disabled={pending}>{pending?'Saving...':decision==='approved'?'Confirm approval':'Confirm decline'}</button></div></>:<div className="rental-action-buttons"><button type="button" className="button button-primary" onClick={()=>setDecision('approved')}><Check size={16}/> Approve</button><button type="button" className="button button-outline" onClick={()=>setDecision('declined')}><X size={16}/> Decline</button></div>}</form>;
}
export function WithdrawApplication({id}:{id:string}){
  const [state,action,pending]=useActionState(withdrawApplication,{});
  return <form action={action} className="market-action-form"><input type="hidden" name="application" value={id}/><button type="submit" className="button button-outline" disabled={pending}>{pending?'Withdrawing...':'Withdraw application'}</button><Result state={state}/></form>;
}
