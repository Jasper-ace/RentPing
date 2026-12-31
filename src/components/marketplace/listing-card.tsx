import Link from 'next/link';
import {MapPin,Users,ArrowUpRight,Play,ShieldCheck} from 'lucide-react';
import {peso,propertyLabel} from '@/lib/format';
import {knownAmenities,amenities} from '@/lib/amenities';
import {AmenityIcon} from '@/components/amenities';
import {FavoriteButton} from './forms';
import type {MarketplaceListing} from '@/lib/marketplace-model';
import {ListingPhoto} from './listing-media';
export {ListingPhoto} from './listing-media';

export function ListingCard({listing,photos,saved,signedIn}:{listing:MarketplaceListing;photos:Record<string,string>;saved:boolean;signedIn:boolean}){
  const href='/marketplace/'+listing.id,items=knownAmenities(listing.amenities).slice(0,4);
  return <article className="market-listing-card">
    <div className="market-card-photo-wrap"><Link href={href} aria-label={'View '+listing.title}><ListingPhoto src={photos[listing.photo_paths[0]]} alt={listing.title} hasVideo={Boolean(listing.video_path)}/>{listing.video_path&&<span className="market-video-badge"><Play size={13} fill="currentColor"/> Video tour</span>}</Link><span className="market-available badge green">{listing.available_slots} available</span><FavoriteButton id={listing.id} saved={saved} signedIn={signedIn}/></div>
    <div className="market-card-content">
      <div className="market-price"><strong>{peso(Number(listing.monthly_rent_centavos))}</strong><span>/ month</span></div>
      <Link className="market-title-link" href={href}><h3>{listing.title}</h3><ArrowUpRight size={17}/></Link>
      <p className="market-location"><MapPin size={15}/>{listing.location}</p>
      {listing.identity_reviewed&&<span className="badge green admin-status"><ShieldCheck size={14}/> Identity reviewed</span>}
      <div className="market-listing-meta"><span>{propertyLabel(listing.kind)}</span><span><Users size={14}/>{listing.capacity} max</span></div>
      {items.length>0&&<ul className="market-amenity-preview">{items.map(id=><li key={id}><AmenityIcon id={id}/><span>{amenities[id]}</span></li>)}</ul>}
    </div>
  </article>;
}
