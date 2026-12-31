import Link from 'next/link';
import {Search,SlidersHorizontal,Building2,ArrowLeft,ArrowRight,Heart} from 'lucide-react';
import {browseMarketplace} from '@/lib/marketplace';
import {marketplaceHref,readMarketplaceFilters} from '@/lib/marketplace-model';
import {propertyKinds} from '@/lib/format';
import {amenities} from '@/lib/amenities';
import {ListingCard} from '@/components/marketplace/listing-card';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const filters=readMarketplaceFilters(await searchParams);
  const {listings,photos,favorites,more,user,configured}=await browseMarketplace(filters);
  const invalidBudget=filters.minCentavos!==null&&filters.maxCentavos!==null&&filters.minCentavos>filters.maxCentavos;
  return <div className="market-wrap">
    <section className="market-hero"><div><h1>{filters.saved?'Your saved rentals':'Find your next place.'}</h1><p>{filters.saved?'Keep track of places you are interested in.':'Discover available rooms, apartments and homes published by RentPing landlords.'}</p></div>{!user&&<Link className="button button-outline" href="/dashboard/listings">List your rental <ArrowRight size={16}/></Link>}</section>
    <div className="market-explore-layout">
      <aside className="market-filters panel"><div className="market-filter-heading"><h3><SlidersHorizontal size={18}/> Filters</h3><Link className="inline-link" href={filters.saved?'/marketplace?saved=1':'/marketplace'}>Clear</Link></div>
        <form action="/marketplace" method="get" className="form">
          {filters.saved&&<input type="hidden" name="saved" value="1"/>}
          <label className="field"><span>Search location or name</span><input name="q" defaultValue={filters.q} maxLength={120} placeholder="e.g. San Fernando"/></label>
          <label className="field"><span>Property type</span><select name="kind" defaultValue={filters.kind}><option value="">All property types</option>{propertyKinds.map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label>
          <div className="form-grid"><label className="field"><span>Min rent (₱)</span><input name="min" type="number" min={0} step="0.01" defaultValue={filters.min} placeholder="0"/></label><label className="field"><span>Max rent (₱)</span><input name="max" type="number" min={0} step="0.01" defaultValue={filters.max} placeholder="Any"/></label></div>
          <label className="field"><span>Included amenity</span><select name="amenity" defaultValue={filters.amenity}><option value="">Any amenity</option>{Object.entries(amenities).map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label>
          {invalidBudget&&<p className="form-result error">Minimum rent must not exceed maximum rent.</p>}
          <button type="submit" className="button button-primary full"><Search size={17}/> Search rentals</button>
        </form>
      </aside>
      <section className="market-results">
        <div className="market-category-links" aria-label="Quick property filters"><Link className={!filters.kind?'active':''} href={marketplaceHref({...filters,kind:'',page:1})}>All rentals</Link>{propertyKinds.map(([id,label])=><Link key={id} className={filters.kind===id?'active':''} href={marketplaceHref({...filters,kind:id,page:1})}>{label}</Link>)}</div>
        <div className="market-results-heading"><h2>{filters.saved?'Saved places':'Available rentals'}</h2><span className="muted">{listings.length} {listings.length===1?'listing':'listings'}{more?' on this page':''}</span></div>
        {!configured?<div className="market-empty panel"><Building2 size={36}/><h3>Marketplace setup required</h3><p>Connect Supabase to publish and browse live rentals.</p></div>:filters.saved&&!user?<div className="market-empty panel"><Heart size={36}/><h3>Save your favorite rentals</h3><p>Sign in to view your saved places across devices.</p><Link className="button button-primary" href="/tenant/login?next=%2Fmarketplace">Sign in</Link></div>:listings.length?<div className="market-card-grid">{listings.map(l=><ListingCard key={l.id} listing={l} photos={photos} saved={favorites.has(l.id)} signedIn={Boolean(user)}/>)}</div>:<div className="market-empty panel"><Search size={36}/><h3>{filters.saved?'No available saved rentals':filters.q||filters.kind||filters.amenity||filters.min||filters.max?'No rentals match your filters':'No rentals published yet'}</h3><p>{filters.saved?'Save rentals you like while browsing.':filters.q||filters.kind||filters.amenity||filters.min||filters.max?'Try another location, type or budget.':'Landlord listings will appear here as soon as they are published.'}</p><Link className="button button-outline" href="/marketplace">Browse all rentals</Link></div>}
        {(filters.page>1||more)&&<div className="market-pagination">{filters.page>1&&<Link className="button button-outline" href={marketplaceHref({...filters,page:filters.page-1})}><ArrowLeft size={15}/> Previous</Link>}<span>Page {filters.page}</span>{more&&<Link className="button button-outline" href={marketplaceHref({...filters,page:filters.page+1})}>Next <ArrowRight size={15}/></Link>}</div>}
      </section>
    </div>
  </div>;
}
