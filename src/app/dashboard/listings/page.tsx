import Link from 'next/link';
import {Building2,ClipboardList} from 'lucide-react';
import {requireWorkspace} from '@/lib/workspace';
import {PageHeading,EmptyState} from '@/components/dashboard-view';
import {ListingForm,PublicationButton,PhotoUpload,RemovePhoto,ApplicationDecision} from '@/components/marketplace/forms';
import {ListingPhoto} from '@/components/marketplace/listing-card';
import {VideoUpload} from '@/components/marketplace/video-upload';
import {signedPhotos,signedVideos} from '@/lib/marketplace';
import {applicationTone,type OwnerListing,type RentalApplication} from '@/lib/marketplace-model';
import {isActiveRental} from '@/lib/rental-connections';
import {manilaDate,peso,propertyLabel} from '@/lib/format';
import {formatRentDueDate} from '@/lib/rent-due';
export const metadata={title:'Rental listings'};
export default async function Page(){
  const {db,organization}=await requireWorkspace();
  const [properties,units,leases,listingsResult,applicationsResult]=await Promise.all([
    db.from('properties').select('id,name,kind').eq('organization_id',organization.id).is('archived_at',null),
    db.from('rental_units').select('id,organization_id,property_id,name,status,capacity,monthly_rent_centavos').eq('organization_id',organization.id).is('archived_at',null),
    db.from('tenancy_agreements').select('organization_id,unit_id,status,ends_on,leave_status').eq('organization_id',organization.id).eq('status','active'),
    db.from('rental_listings').select('id,unit_id,title,location,description,deposit_centavos,advance_centavos,due_day,photo_paths,video_path,video_ready,published_at').eq('organization_id',organization.id).order('created_at',{ascending:false}),
    db.from('rental_applications').select('id,listing_id,applicant_name,applicant_email,title,location,starts_on,due_day,monthly_rent_centavos,deposit_centavos,advance_centavos,note,status,decision_note,created_at').eq('organization_id',organization.id).order('created_at',{ascending:false}).limit(100)
  ]);
  if([properties,units,leases,listingsResult,applicationsResult].some(r=>r.error))throw new Error('Could not load rental listings.');
  const today=manilaDate(),listings=(listingsResult.data??[]) as OwnerListing[],applications=(applicationsResult.data??[]) as RentalApplication[];
  const choices=(units.data??[]).flatMap(u=>{const p=(properties.data??[]).find(p=>p.id===u.property_id);if(!p)return [];const assigned=(leases.data??[]).filter(a=>a.unit_id===u.id&&isActiveRental(a,today)).length;return [{id:u.id,name:u.name,property:p.name+' · '+propertyLabel(p.kind),monthly_rent_centavos:Number(u.monthly_rent_centavos),slots:['available','occupied'].includes(u.status)?Math.max(0,u.capacity-assigned):0}];});
  const unused=choices.filter(u=>!listings.some(l=>l.unit_id===u.id));
  const [photos,videos]=await Promise.all([signedPhotos(db,listings.flatMap(l=>l.photo_paths)),signedVideos(db,listings.flatMap(l=>l.video_ready&&l.video_path?[l.video_path]:[]))]);
  const pending=applications.filter(a=>a.status==='pending'),publicCount=listings.filter(l=>l.published_at&&choices.some(u=>u.id===l.unit_id&&u.slots>0)).length;
  return <div className="dashboard-content"><PageHeading title="Rental listings" description="Publish available units, receive rental applications and connect new tenants."/>
    <div className="market-owner-top"><div><span className="badge blue">{publicCount} live listing{publicCount===1?'':'s'}</span> <span className="badge amber">{pending.length} pending application{pending.length===1?'':'s'}</span></div></div>
    <div className="market-owner-grid">
      <div className="tenant-list-column">
        <section className="panel"><div className="panel-head"><div><h3>My listings</h3><p>Manage media, terms and visibility of each rental.</p></div><Building2 size={20} className="muted"/></div>
          {listings.length?<div className="market-owner-list">{listings.map(l=>{const unit=choices.find(u=>u.id===l.unit_id),live=Boolean(l.published_at&&unit&&unit.slots>0);return <article className="market-owner-card" key={l.id}><div className="market-owner-card-head"><div><h3>{l.title}</h3><p>{l.location} · {unit?.name??'Removed unit'}</p></div><span className={'badge '+(live?'green':l.published_at?'amber':'')}>{live?'Published':l.published_at?'Unavailable':'Draft'}</span></div>
            <div className="market-owner-preview"><ListingPhoto src={photos[l.photo_paths[0]]} alt={l.title} hasVideo={l.video_ready}/><div><strong className="market-owner-price">{unit?peso(unit.monthly_rent_centavos):'Removed unit'}</strong><p>{unit?unit.slots+' available slots':'No longer available'}</p><p>{l.photo_paths.length} photo{l.photo_paths.length===1?'':'s'}{l.video_ready?' · Video walkthrough':''}</p><div className="rental-action-buttons"><PublicationButton listing={l.id} published={Boolean(l.published_at)} canPublish={Boolean(unit&&unit.slots>0)}/>{live&&<Link href={'/dashboard/listings/'+l.id} className="button button-outline">Preview listing</Link>}</div></div></div>
            <details className="market-owner-edit"><summary>Edit details & media</summary>{unit&&<ListingForm units={choices} listing={l}/>}<div className="market-owner-photos">{l.photo_paths.map((p,i)=><div key={p}><ListingPhoto src={photos[p]} alt={l.title+' photo '+(i+1)}/><RemovePhoto listing={l.id} path={p}/></div>)}</div>{unit&&<PhotoUpload listing={l.id} count={l.photo_paths.length}/>}<VideoUpload listing={l.id} title={l.title} path={l.video_path??null} ready={Boolean(l.video_ready)} src={l.video_path?videos[l.video_path]:undefined} canUpload={Boolean(unit)}/></details>
          </article>;})}</div>:<EmptyState title="No rental listings yet" description="Create a draft from an existing rental unit, add photos or a video and publish it."/>}
        </section>
        <section className="panel" data-testid="marketplace-owner-applications"><div className="panel-head"><div><h3>Rental applications</h3><p>{pending.length} awaiting your decision</p></div><ClipboardList size={20} className="muted"/></div>
          {applications.length?<div className="market-owner-list">{applications.map(a=><article key={a.id} className="market-owner-card"><div className="market-application-head"><div><strong>{a.applicant_name}</strong><p>{a.applicant_email}</p><p>{a.title} · {a.location}</p></div><span className={'badge '+applicationTone(a.status)}>{a.status}</span></div><div className="market-application-terms"><div><span>Move-in</span><strong>{formatRentDueDate(a.starts_on)}</strong></div><div><span>Monthly rent</span><strong>{peso(a.monthly_rent_centavos)}</strong></div><div><span>Deposit / advance</span><strong>{peso(a.deposit_centavos)} / {peso(a.advance_centavos)}</strong></div></div>{a.note&&<p className="market-app-note">{a.note}</p>}{a.status==='pending'?<ApplicationDecision application={a}/>:a.decision_note?<p className="form-note">Reply: {a.decision_note}</p>:null}</article>)}</div>:<p className="muted">No rental applications yet.</p>}
        </section>
      </div>
      <section className="panel"><div className="panel-head"><div><h3>Create a listing</h3><p>Choose one of your existing rental units.</p></div></div>{unused.length?<ListingForm units={unused}/>:<EmptyState title="No unlisted units" description="Create a rental unit first, or edit one of your existing listings." href="/dashboard/units" label="Manage rental units"/>}</section>
    </div>
  </div>;
}
