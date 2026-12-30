import {Building2,CalendarDays,DoorOpen,Wallet,Clock3,ChevronRight} from 'lucide-react';
import Link from 'next/link';
import {loadTenantPortal} from '@/lib/tenant';
import {peso,remaining} from '@/lib/format';

export const metadata={title:'My rentals'};
export default async function Page(){
  const {user,rentals,invoices,invoiceCount}=await loadTenantPortal();
  const active=rentals.filter(r=>r.active),open=invoices.filter(i=>!['paid','cancelled'].includes(i.status));
  const monthly=active.reduce((sum,r)=>sum+Number(r.monthly_rent_centavos),0);
  const outstanding=open.reduce((sum,i)=>sum+remaining(Number(i.total_centavos),Number(i.paid_centavos)),0);
  return <div className="dashboard-content">
    <div className="page-heading" data-tour="tenant-heading"><div><span className="eyebrow">My rentals</span><h1>Welcome, {String(user.user_metadata?.full_name??'Tenant').split(' ')[0]}.</h1><p>View your connected rentals, rent information and payment records.</p></div><span className="badge green">{active.length} connected rental{active.length!==1?'s':''}</span></div>
    <div className="tenant-metric-grid" data-tour="tenant-overview-metrics">
      <div className="metric"><div className="metric-top"><span>Monthly rent</span><span className="metric-icon blue"><Wallet size={17}/></span></div><strong>{peso(monthly)}</strong><small>Active rental agreements</small></div>
      <div className="metric"><div className="metric-top"><span>Outstanding invoices</span><span className="metric-icon amber"><Clock3 size={17}/></span></div><strong>{peso(outstanding)}</strong><small>{invoiceCount>invoices.length?'Latest '+invoices.length+' invoices':open.length+' open invoice(s)'}</small></div>
      <div className="metric"><div className="metric-top"><span>Connected rentals</span><span className="metric-icon green"><DoorOpen size={17}/></span></div><strong>{active.length}</strong><small>Across your landlord workspaces</small></div>
    </div>
    <section className="panel tenant-rentals" data-tour="tenant-rental-panel">
      <div className="panel-head"><div><h3>Your rental agreements</h3><p>Information supplied by your landlord.</p></div><Building2 className="muted" size={20}/></div>
      {rentals.length?<div className="tenant-rental-grid">{rentals.map(r=><article key={r.id} className="tenant-rental-card">
        <div className="tenant-rental-card-head"><span className="feature-icon"><Building2 size={22}/></span><span className={'badge '+(r.active?'green':'')}>{r.active?'Connected':r.status}</span></div>
        <small className="muted">{r.organizationName}</small><h3>{r.propertyName}</h3><p>{r.address}</p>
        <div className="tenant-rental-unit"><DoorOpen size={16}/><strong>{r.unitName}</strong></div>
        <dl><div><dt>Monthly rent</dt><dd>{peso(Number(r.monthly_rent_centavos))}</dd></div><div><dt><CalendarDays size={14}/> Starts</dt><dd>{r.starts_on}</dd></div><div><dt>Due each month</dt><dd>Day {r.due_day}</dd></div></dl>
      </article>)}</div>:<div className="tenant-empty"><DoorOpen size={26}/><h3>No rental assignments yet</h3><p>Ask your landlord for a rental invitation.</p></div>}
    </section>
    <Link href="/tenant/payments" className="quick-link tenant-payment-link"><div><strong>Rent and payments</strong><span>Check actual invoices, due dates and payment history.</span></div><ChevronRight size={20}/></Link>
  </div>;
}
