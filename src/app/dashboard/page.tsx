import { MetricCards, CollectionPanel, EmptyState, QuickLink } from '@/components/dashboard-view';
import type { Metric } from '@/components/demo-data';
import { requireWorkspace } from '@/lib/workspace';
import { peso,ratio,remaining,manilaDate } from '@/lib/format';

export default async function Page(){
  const {db,organization,user}=await requireWorkspace();
  const month=manilaDate().slice(0,7)+'-01';
  const [properties,units,invoices]=await Promise.all([
    db.from('properties').select('id',{count:'exact',head:true}).eq('organization_id',organization.id).is('archived_at',null),
    db.from('rental_units').select('id,status',{count:'exact'}).eq('organization_id',organization.id).is('archived_at',null),
    db.from('invoices').select('total_centavos,paid_centavos,status').eq('organization_id',organization.id).eq('period_start',month).not('status','in','(draft,cancelled)'),
  ]);
  if(properties.error||units.error||invoices.error)throw new Error('Could not load dashboard statistics.');
  const data=units.data??[], bills=invoices.data??[];
  const billed=bills.reduce((s,b)=>s+Number(b.total_centavos),0), collected=bills.reduce((s,b)=>s+Number(b.paid_centavos),0), outstanding=bills.reduce((s,b)=>s+remaining(Number(b.total_centavos),Number(b.paid_centavos)),0);
  const occupied=data.filter(u=>u.status==='occupied').length, total=units.count??data.length, rate=ratio(collected,billed);
  const metrics:Metric[]=[{title:'Monthly billed rent',value:peso(billed),note:`${bills.length} invoice${bills.length!==1?'s':''} this month`,icon:'wallet',tone:'blue'},{title:'Collected rent',value:peso(collected),note:`${rate}% collection rate`,icon:'check',tone:'green'},{title:'Outstanding balance',value:peso(outstanding),note:'Current billing period',icon:'clock',tone:'amber'},{title:'Occupancy',value:`${ratio(occupied,total)}%`,note:`${occupied} of ${total} units occupied`,icon:'building'}];
  return <div className="dashboard-content"><div className="page-heading" data-tour="dashboard-heading"><div><span className="eyebrow">Overview</span><h1>Welcome, {String(user.user_metadata?.full_name??'Owner').split(' ')[0]}.</h1><p>Here’s your current rental portfolio for {organization.name}.</p></div><span className="badge blue">{properties.count??0} properties</span></div><MetricCards metrics={metrics}/><div className="chart-grid"><div className="panel"><div className="panel-head"><div><h3>Portfolio status</h3><p>Get your workspace ready for billing.</p></div></div><EmptyState title={total?'Your units are organized':'Add your first rental unit'} description={total?'View all rental units and their current status. Billing workflows will be introduced in Phase 2.':'Create a property, then add its rooms or apartments.'} href={properties.count?'/dashboard/units':'/dashboard/properties'} label={properties.count?'Manage units':'Add property'}/></div><CollectionPanel rate={rate} collected={peso(collected)} outstanding={peso(outstanding)}/></div><div className="quick-grid"><QuickLink href="/dashboard/properties" title="Manage properties" description="Create and view your rental properties"/><QuickLink href="/dashboard/units" title="Manage rental units" description="Set monthly rent and capacity"/></div></div>;
}
