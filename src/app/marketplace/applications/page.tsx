import Link from 'next/link';
import {ClipboardList,ArrowRight} from 'lucide-react';
import {requireUser} from '@/lib/workspace';
import {requireMarketplaceVisitor} from '@/lib/marketplace';
import {WithdrawApplication} from '@/components/marketplace/forms';
import {applicationTone,type RentalApplication} from '@/lib/marketplace-model';
import {peso} from '@/lib/format';
import {formatRentDueDate} from '@/lib/rent-due';
export const metadata={title:'My rental applications',robots:{index:false,follow:false}};
export default async function Page(){
  await requireMarketplaceVisitor();
  const {db,user}=await requireUser('tenant','/marketplace/applications');
  const {data,error}=await db.from('rental_applications').select('id,listing_id,applicant_name,applicant_email,title,location,starts_on,due_day,monthly_rent_centavos,deposit_centavos,advance_centavos,note,status,decision_note,created_at').eq('applicant_id',user.id).order('created_at',{ascending:false}).limit(100);
  if(error)throw new Error('Could not load applications.');
  const applications=(data??[]) as RentalApplication[];
  return <div className="market-wrap"><div className="market-hero"><div><h1>My applications</h1><p>Track the rental requests you sent to landlords.</p></div><Link href="/marketplace" className="button button-primary">Find rentals <ArrowRight size={16}/></Link></div>
    {applications.length?<div className="market-applications">{applications.map(a=><article className="panel market-application-card" key={a.id}><div className="market-application-head"><div><h3>{a.title}</h3><p>{a.location}</p></div><span className={'badge '+applicationTone(a.status)}>{a.status}</span></div><div className="market-application-terms"><div><span>Monthly rent</span><strong>{peso(a.monthly_rent_centavos)}</strong></div><div><span>Move-in date</span><strong>{formatRentDueDate(a.starts_on)}</strong></div><div><span>Deposit / advance</span><strong>{peso(a.deposit_centavos)} / {peso(a.advance_centavos)}</strong></div></div>{a.note&&<p className="market-description">{a.note}</p>}{a.decision_note&&<div className="payment-instruction"><strong>Landlord reply</strong><p>{a.decision_note}</p></div>}<div className="rental-action-buttons">{a.status==='pending'?<WithdrawApplication id={a.id}/>:a.status==='approved'?<Link href="/tenant" className="button button-primary">Open my rentals <ArrowRight size={16}/></Link>:null}<Link className="button button-ghost" href={'/marketplace/'+a.listing_id}>View listing</Link></div></article>)}</div>:<div className="market-empty panel"><ClipboardList size={36}/><h3>No applications yet</h3><p>Find an available rental and send an application to the landlord.</p><Link href="/marketplace" className="button button-primary">Browse rentals</Link></div>}
  </div>;
}
