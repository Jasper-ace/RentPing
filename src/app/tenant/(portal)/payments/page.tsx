import {Wallet,CalendarDays} from 'lucide-react';
import {PageHeading} from '@/components/dashboard-view';
import {loadTenantPortal} from '@/lib/tenant';
import {peso,remaining} from '@/lib/format';

export const metadata={title:'Rent and payments'};
export default async function Page(){
  const {invoices,payments,invoiceCount,paymentCount,instructions,orgMap,rentals}=await loadTenantPortal();
  const leaseMap=new Map(rentals.map(r=>[r.id,r]));
  return <div className="dashboard-content">
    <PageHeading title="Rent and payments" description="See invoices issued by your landlords and recorded payment activity."/>
    <section className="panel tenant-list-column" data-tour="tenant-invoices">
      <div className="panel-head"><div><h3>Rent invoices</h3><p>{invoiceCount>invoices.length?'Showing latest '+invoices.length+' of '+invoiceCount:'Your issued invoices'}</p></div><CalendarDays size={20} className="muted"/></div>
      {invoices.length?<div className="table-scroll"><table><thead><tr><th>Reference / rental</th><th>Due date</th><th>Invoiced</th><th>Outstanding</th><th>Status</th></tr></thead><tbody>{invoices.map(i=><tr key={i.id}><td><strong>{i.reference}</strong><small className="table-subtext">{leaseMap.get(i.tenancy_id)?.unitName??'Rental'} · {orgMap.get(i.organization_id)}</small></td><td>{i.due_on}</td><td>{peso(Number(i.total_centavos))}</td><td>{i.status==='cancelled'?'—':peso(remaining(Number(i.total_centavos),Number(i.paid_centavos)))}</td><td><span className={'badge '+(i.status==='paid'?'green':i.status==='overdue'?'amber':'blue')}>{i.status.replaceAll('_',' ')}</span></td></tr>)}</tbody></table></div>:<div className="tenant-empty"><CalendarDays size={25}/><h3>No invoices yet</h3><p>Issued invoices will appear here when your landlord creates them.</p></div>}
    </section>
    <section className="panel tenant-list-column" style={{marginTop:16}} data-tour="tenant-payments">
      <div className="panel-head"><div><h3>Payment history</h3><p>{paymentCount>payments.length?'Showing latest '+payments.length+' of '+paymentCount:'Recorded rental payments'}</p></div><Wallet size={20} className="muted"/></div>
      {payments.length?<div className="table-scroll"><table><thead><tr><th>Workspace</th><th>Date</th><th>Amount</th><th>Method</th><th>Reference</th><th>Status</th></tr></thead><tbody>{payments.map(p=><tr key={p.id}><td>{orgMap.get(p.organization_id)}</td><td>{(p.paid_at??p.created_at).slice(0,10)}</td><td>{peso(Number(p.amount_centavos))}</td><td>{p.method}</td><td>{p.transaction_reference??'—'}</td><td><span className={'badge '+(p.status==='approved'?'green':p.status==='pending'?'amber':'')}>{p.status}</span></td></tr>)}</tbody></table></div>:<div className="tenant-empty"><Wallet size={25}/><h3>No payments recorded</h3><p>Your recorded payment history will appear here.</p></div>}
    </section>
    {instructions.length>0&&<section className="panel" style={{marginTop:16}}><h3>Landlord payment instructions</h3>{instructions.map(i=><div className="payment-instruction" key={i.name}><strong>{i.name}</strong><p>{i.instructions}</p></div>)}</section>}
    <p className="form-note" style={{marginTop:16}}>Online payment submission and automatic billing are not enabled yet. Follow your landlord&apos;s payment instructions.</p>
  </div>;
}
