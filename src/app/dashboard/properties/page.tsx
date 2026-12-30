import Link from 'next/link';
import { Building2, MapPin } from 'lucide-react';
import { PageHeading,EmptyState } from '@/components/dashboard-view';
import { PropertyForm } from '@/components/forms';
import { propertyLabel } from '@/lib/format';
import { requireWorkspace } from '@/lib/workspace';
export const metadata={title:'Properties'};
export default async function Page(){const {db,organization}=await requireWorkspace();const {data,error}=await db.from('properties').select('id,name,kind,address,created_at').eq('organization_id',organization.id).is('archived_at',null).order('created_at',{ascending:false});if(error)throw new Error('Could not load properties.');return <div className="dashboard-content"><PageHeading title="Properties" description="Manage the rental properties in your workspace."/><div className="management-grid"><div>{!data?.length?<EmptyState title="No properties yet" description="Start by creating your first boarding house, apartment, dormitory or rental property."/>:<div className="property-grid">{data.map(p=><Link className="property-card" href={`/dashboard/properties/${p.id}`} key={p.id}><span className="feature-icon"><Building2 size={23}/></span><h3>{p.name}</h3><span className="badge blue">{propertyLabel(p.kind)}</span><p><MapPin size={14} style={{display:'inline',marginRight:4}}/>{p.address}</p></Link>)}</div>}</div><section className="panel" data-tour="property-form-heading"><div className="panel-head"><div><h3>Add property</h3><p>Enter basic property details.</p></div></div><PropertyForm/></section></div></div>;}
