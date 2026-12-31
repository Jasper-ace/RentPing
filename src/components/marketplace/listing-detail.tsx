import Link from 'next/link';
import {ArrowLeft,MapPin,Users,Building2,CalendarDays,ShieldCheck,Settings} from 'lucide-react';
import {manilaDate,peso,propertyLabel} from '@/lib/format';
import type {MarketplaceListing} from '@/lib/marketplace-model';
import {AmenityList} from '@/components/amenities';
import {ListingMediaGallery} from './listing-media';
import {ApplyForm,FavoriteButton} from './forms';

export function ListingDetail({listing,photos,videos,saved=false,signedIn=false,ownerPreview=false}:{listing:MarketplaceListing;photos:Record<string,string>;videos:Record<string,string>;saved?:boolean;signedIn?:boolean;ownerPreview?:boolean}){
  const id=listing.id;
  const login='/tenant/login?next='+encodeURIComponent('/marketplace/'+id);
  return <div className={ownerPreview?"dashboard-content market-detail":"market-wrap market-detail"}>
    <Link href={ownerPreview?"/dashboard/listings":"/marketplace"} className="market-back inline-link"><ArrowLeft size={15}/> {ownerPreview?"Back to listings":"All rentals"}</Link>
    <div className="market-detail-heading"><div><span className="badge blue">{propertyLabel(listing.kind)}</span>{ownerPreview&&<> <span className="badge">Your listing</span></>}<h1>{listing.title}</h1><p className="market-location"><MapPin size={18}/>{listing.location}</p></div><span className="badge green">{listing.available_slots} available</span></div>
    <div className="market-detail-grid">
      <div className="market-detail-left">
        <ListingMediaGallery key={id} title={listing.title} photoPaths={listing.photo_paths} photos={photos} videoPath={listing.video_path} videoSrc={listing.video_path?videos[listing.video_path]:undefined} favorite={!ownerPreview&&<FavoriteButton id={id} saved={saved} signedIn={signedIn}/>}/>
        <section className="panel market-detail-panel"><h2>About this rental</h2><p className="market-description">{listing.description}</p><div className="market-detail-meta"><span><Users size={19}/> Up to {listing.capacity} {listing.capacity===1?'person':'people'}</span><span><Building2 size={19}/>{propertyLabel(listing.kind)}</span><span><CalendarDays size={19}/> Rent due day {listing.due_day}</span></div></section>
        <section className="panel market-detail-panel"><h2>What this place offers</h2><AmenityList items={listing.amenities}/></section>
        <section className="panel market-detail-panel"><h2>Listed by</h2><div className="market-landlord"><span className="feature-icon"><Building2 size={24}/></span><div><strong>{listing.landlord_name}</strong><p>RentPing landlord workspace</p>{listing.identity_reviewed&&<><span className="badge green admin-status"><ShieldCheck size={14}/> Identity reviewed</span><p className="form-note">Manual identity review only; not a guarantee of ownership or the rental.</p></>}</div></div></section>
      </div>
      <aside className="panel market-apply-panel"><div className="market-price"><strong>{peso(Number(listing.monthly_rent_centavos))}</strong><span>/ month</span></div>
        <dl className="market-costs"><div><dt>Security deposit</dt><dd>{peso(Number(listing.deposit_centavos))}</dd></div><div><dt>Advance rent</dt><dd>{peso(Number(listing.advance_centavos))}</dd></div><div><dt>Monthly due day</dt><dd>Day {listing.due_day}</dd></div></dl>
        {ownerPreview?<div className="form" data-testid="owner-listing-preview"><h3>Listing preview</h3><p className="muted">You are previewing your published rental. Only tenant accounts can submit applications.</p><Link className="button button-primary full" href="/dashboard/listings"><Settings size={16}/> Manage listings</Link></div>:<><h3>Rental application</h3>
        {signedIn?<ApplyForm listing={listing} today={manilaDate()}/>:<div className="form"><p>Sign in or create a tenant account to apply.</p><Link className="button button-primary full" href={login}>Sign in to apply</Link><Link className="button button-outline full" href={'/register?next='+encodeURIComponent('/marketplace/'+id)}>Create tenant account</Link></div>}
        <div className="market-safety-note"><ShieldCheck size={19}/><p>Visit the rental and confirm details with the landlord before sending money. RentPing does not process payments for this listing.</p></div></>}
      </aside>
    </div>
  </div>;
}
