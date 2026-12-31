import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft,MapPin } from 'lucide-react';
import { requireWorkspace } from '@/lib/workspace';
import { propertyLabel,manilaDate } from '@/lib/format';
import { EmptyState } from '@/components/dashboard-view';
import { UnitTable } from '@/components/unit-table';
export default async function Page({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  const {db,organization}=await requireWorkspace();
  const {data:property,error}=await db.from('properties').select('id,name,kind,address').eq('organization_id',organization.id).eq('id',id).maybeSingle();
  if(error||!property)notFound();
  const [u,a]=await Promise.all([
    db.from('rental_units').select('id,property_id,name,monthly_rent_centavos,capacity,status,amenities').eq('organization_id',organization.id).eq('property_id',id).is('archived_at',null).order('name'),
    db.from('tenancy_agreements').select('unit_id,status,ends_on,leave_status').eq('organization_id',organization.id).or('status.eq.active,leave_status.eq.pending')
  ]);
  if(u.error||a.error)throw new Error('Could not load property units.');
  const units=u.data??[];
  return <div className="dashboard-content"><Link className="inline-link" href="/dashboard/properties"><ArrowLeft size={14} style={{display:'inline',marginRight:5}}/>Properties</Link>
    <div className="page-heading" style={{marginTop:14}}><div><h1>{property.name}</h1><p><MapPin size={14} style={{display:'inline',marginRight:5}}/>{property.address}</p></div><span className="badge blue">{propertyLabel(property.kind)}</span></div>
    <section className="panel"><div className="panel-head"><div><h3>Rental units</h3><p>All units assigned to this property.</p></div><Link className="button button-primary" href="/dashboard/units">Add unit</Link></div>
    {units.length?<UnitTable units={units} assignments={a.data??[]} today={manilaDate()}/>:<EmptyState title="No rental units yet" description="Add rooms or units to this property." href="/dashboard/units" label="Add unit"/>}</section>
  </div>;
}
