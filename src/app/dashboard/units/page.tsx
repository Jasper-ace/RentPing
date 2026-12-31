import { requireWorkspace } from '@/lib/workspace';
import { manilaDate } from '@/lib/format';
import { PageHeading,EmptyState } from '@/components/dashboard-view';
import { UnitForm } from '@/components/forms';
import { UnitTable } from '@/components/unit-table';
export const metadata={title:'Rental units'};
export default async function Page(){
  const {db,organization}=await requireWorkspace();
  const [p,u,a]=await Promise.all([
    db.from('properties').select('id,name,kind').eq('organization_id',organization.id).is('archived_at',null).order('name'),
    db.from('rental_units').select('id,property_id,name,monthly_rent_centavos,capacity,status,amenities').eq('organization_id',organization.id).is('archived_at',null).order('name'),
    db.from('tenancy_agreements').select('unit_id,status,ends_on,leave_status').eq('organization_id',organization.id).or('status.eq.active,leave_status.eq.pending')
  ]);
  if(p.error||u.error||a.error)throw new Error('Could not load units.');
  const properties=p.data??[],units=u.data??[];
  return <div className="dashboard-content"><PageHeading title="Rental units" description="Manage rental rates, maximum occupancy and included amenities."/>
    <div className="management-grid unit-management-grid"><section className="panel"><div className="panel-head"><div><h3>All units</h3><p>{units.length} rental units in your workspace</p></div></div>
      {units.length?<UnitTable units={units} properties={properties} assignments={a.data??[]} today={manilaDate()}/>:<EmptyState title="No rental units yet" description="Set up your first room, apartment or bedspace."/>}
    </section><section className="panel" data-tour="unit-form-heading"><div className="panel-head"><div><h3>Add rental unit</h3><p>Set up a room or apartment.</p></div></div>{properties.length?<UnitForm properties={properties}/>:<EmptyState title="Create a property first" description="Rental units must belong to a property." href="/dashboard/properties" label="Add property"/>}</section></div>
  </div>;
}
