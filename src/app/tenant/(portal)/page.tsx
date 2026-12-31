import {Building2,CalendarDays,DoorOpen,Wallet,Clock3,ChevronRight,ChevronDown} from 'lucide-react';
import Link from 'next/link';
import {AmenityList} from '@/components/amenities';
import {LeaveRentalButton} from '@/components/rental-actions';
import {loadTenantPortal} from '@/lib/tenant';
import {peso,remaining} from '@/lib/format';
import {formatRentDueDate,getRentalDue,rentDueStatus} from '@/lib/rent-due';

export const metadata={title:'My rentals'};
export default async function Page(){
  const {user,rentals,invoices,invoiceCount,today}=await loadTenantPortal();
  const active=rentals.filter(r=>r.active),previous=rentals.filter(r=>!r.active),open=invoices.filter(i=>!['paid','cancelled'].includes(i.status));
  const monthly=active.reduce((sum,r)=>sum+Number(r.monthly_rent_centavos),0);
  const outstanding=open.reduce((sum,i)=>sum+remaining(Number(i.total_centavos),Number(i.paid_centavos)),0);
  const dueByRental=new Map(rentals.map(r=>[r.id,getRentalDue(r.active?r:{...r,status:'ended'},invoices,today)]));
  const nextDue=rentals.flatMap(r=>{const due=dueByRental.get(r.id);return due?[{rental:r,due}]:[];}).sort((a,b)=>a.due.date.localeCompare(b.due.date))[0];
  const renderRental=(r:typeof rentals[number])=>{const due=dueByRental.get(r.id);return <article key={r.id} className="tenant-rental-card">
        <div className="tenant-rental-card-head"><span className="feature-icon"><Building2 size={22}/></span><span className={'badge '+(r.active?'green':'')}>{r.active?'Connected':r.leave_status==='approved'?'Disconnected':r.status==='cancelled'?'Cancelled':'Ended'}</span></div>
        <small className="muted">{r.organizationName}</small><h3>{r.propertyName}</h3><p>{r.address}</p>
        <div className="tenant-rental-unit"><DoorOpen size={16}/><strong>{r.unitName}</strong></div>
        <dl><div><dt>Monthly rent</dt><dd>{peso(Number(r.monthly_rent_centavos))}</dd></div><div><dt><CalendarDays size={14}/> Starts</dt><dd>{r.starts_on}</dd></div>{r.capacity!==null&&<div><dt>Maximum occupancy</dt><dd>{r.capacity} {r.capacity===1?'person':'people'}</dd></div>}{Number(r.deposit_centavos??0)>0&&<div><dt>Security deposit (agreed)</dt><dd>{peso(Number(r.deposit_centavos))}</dd></div>}{Number(r.advance_centavos??0)>0&&<div><dt>Advance rent (agreed)</dt><dd>{peso(Number(r.advance_centavos))}</dd></div>}{r.active&&<div><dt>Due each month</dt><dd>Day {r.due_day}</dd></div>}{!r.active&&r.ends_on&&<div><dt>Ended</dt><dd>{formatRentDueDate(r.ends_on)}</dd></div>}<div className="tenant-rental-due"><dt><CalendarDays size={15}/> {due?.daysAway!==undefined&&due.daysAway<0?'Overdue rent':'Next rent due'}</dt><dd>{due?<><time dateTime={due.date}>{formatRentDueDate(due.date)}</time><small className={due.daysAway<0?'tenant-due-overdue':undefined}>{due.source==='scheduled'?'Scheduled · ':''}{rentDueStatus(due)}</small></>:'No upcoming date'}</dd></div></dl>
        <section className="tenant-rental-inclusions"><h4>What this place offers</h4><AmenityList items={r.amenities}/></section>
        <div className="tenant-rental-footer">{r.leave_status==='pending'&&r.active?<div className="rental-leave-status"><span className="badge amber">Leave request pending</span><p>Your rental remains active until your landlord approves.</p></div>:r.leave_status==='approved'?<div className="rental-leave-status"><span className="badge green">Leave approved</span><p>{r.ends_on?'Rental ended '+formatRentDueDate(r.ends_on)+'.':'Rental cancelled.'} Previous payment records remain available.</p></div>:r.active?<>{r.leave_status==='rejected'&&<p className="form-note">Your previous leave request was declined.</p>}<LeaveRentalButton id={r.id}/></>:null}</div>
      </article>;};
  return <div className="dashboard-content">
    <div className="page-heading" data-tour="tenant-heading"><div><span className="eyebrow">My rentals</span><h1>Welcome, {String(user.user_metadata?.full_name??'Tenant').split(' ')[0]}.</h1><p>View your connected rentals, rent information and payment records.</p></div><span className={'badge '+(active.length?'green':'')}>{active.length} connected rental{active.length!==1?'s':''}</span></div>
    <div className="tenant-metric-grid" data-tour="tenant-overview-metrics">
      <div className="metric"><div className="metric-top"><span>Monthly rent</span><span className="metric-icon blue"><Wallet size={17}/></span></div><strong>{peso(monthly)}</strong><small>Active rental agreements</small></div>
      <div className="metric"><div className="metric-top"><span>Outstanding invoices</span><span className="metric-icon amber"><Clock3 size={17}/></span></div><strong>{peso(outstanding)}</strong><small>{invoiceCount>invoices.length?'Latest '+invoices.length+' invoices':open.length+' open invoice(s)'}</small></div>
      <div className="metric"><div className="metric-top"><span>Connected rentals</span><span className="metric-icon green"><DoorOpen size={17}/></span></div><strong>{active.length}</strong><small>Across your landlord workspaces</small></div>
      <div className="metric tenant-due-metric" data-testid="tenant-next-due"><div className="metric-top"><span>{nextDue&&nextDue.due.daysAway<0?'Overdue rent':'Next rent due'}</span><span className={'metric-icon '+(nextDue&&nextDue.due.daysAway<=3?'amber':'blue')}><CalendarDays size={17}/></span></div>{nextDue?<><strong><time dateTime={nextDue.due.date}>{formatRentDueDate(nextDue.due.date)}</time></strong><small className={nextDue.due.daysAway<0?'tenant-due-overdue':undefined}>{nextDue.due.source==='scheduled'?'Scheduled · ':''}{rentDueStatus(nextDue.due)}</small>{rentals.length>1&&<small>{nextDue.rental.propertyName} · {nextDue.rental.unitName}</small>}</>:<><strong>—</strong><small>No upcoming rent due</small></>}</div>
    </div>
    <section className="panel tenant-rentals" data-tour="tenant-rental-panel">
      <div className="panel-head"><div><h3>Your rental agreements</h3><p>Information supplied by your landlord.</p></div><Building2 className="muted" size={20}/></div>
      {active.length?<div className="tenant-rental-grid">{active.map(renderRental)}</div>:<div className="tenant-empty"><DoorOpen size={26}/><h3>No connected rentals</h3><p>Ask your next landlord for a rental invitation. Your previous records stay available.</p></div>}
    </section>
    {previous.length>0&&<details className="panel tenant-rentals previous-rentals" data-testid="previous-rentals">
      <summary className="panel-head previous-rentals-summary">
        <div><h3>Previous rentals</h3><p>Ended agreements and historical rent records.</p></div>
        <span className="previous-rentals-controls">
          <span className="badge">{previous.length} rental{previous.length===1?'':'s'}</span>
          <ChevronDown className="previous-rentals-chevron muted" size={20} aria-hidden="true"/>
        </span>
      </summary>
      <div className="tenant-rental-grid">{previous.map(renderRental)}</div>
    </details>}
    <Link href="/tenant/payments" className="quick-link tenant-payment-link"><div><strong>Rent and payments</strong><span>Check actual invoices, due dates and payment history.</span></div><ChevronRight size={20}/></Link>
  </div>;
}
