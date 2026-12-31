import Link from 'next/link';
import {UserRound,Mail,UserPlus} from 'lucide-react';
import {requireWorkspace} from '@/lib/workspace';
import {PageHeading} from '@/components/dashboard-view';
import {InviteTenantForm,RevokeInvitation} from '@/components/tenant/invitation-forms';
import {manilaDate,peso} from '@/lib/format';
import {ResolveLeaveButtons} from '@/components/rental-actions';

export const metadata={title:'Tenants'};
export default async function Page(){
  const {db,organization}=await requireWorkspace();
  const [properties,units,tenants,leases,invites]=await Promise.all([
    db.from('properties').select('id,name').eq('organization_id',organization.id).is('archived_at',null).order('name'),
    db.from('rental_units').select('id,property_id,name,monthly_rent_centavos,capacity,status,archived_at').eq('organization_id',organization.id).order('name'),
    db.from('tenants').select('id,full_name,email,user_id,archived_at').eq('organization_id',organization.id).order('full_name'),
    db.from('tenancy_agreements').select('id,tenant_id,unit_id,starts_on,ends_on,status,monthly_rent_centavos,leave_status,leave_requested_at,leave_resolved_at').eq('organization_id',organization.id),
    db.from('tenant_invitations').select('id,unit_id,email,expires_at,accepted_at,revoked_at,monthly_rent_centavos,starts_on,due_day,created_at').eq('organization_id',organization.id).order('created_at',{ascending:false}).limit(100)
  ]);
  if(properties.error||units.error||tenants.error||leases.error||invites.error) throw new Error('Could not load tenants and invitations.');
  const today=manilaDate();
  const active=(leases.data??[]).filter(l=>l.status==='active'&&(!l.ends_on||l.ends_on>=today));
  const propertyNames=new Map((properties.data??[]).map(p=>[p.id,p.name]));
  const unitNames=new Map((units.data??[]).map(u=>[u.id,(propertyNames.get(u.property_id)??'Property')+' · '+u.name]));
  const choices=(units.data??[]).filter(u=>!u.archived_at&&propertyNames.has(u.property_id)&&['available','occupied'].includes(u.status)).map(u=>({id:u.id,name:u.name,property:propertyNames.get(u.property_id)!,monthly_rent_centavos:Number(u.monthly_rent_centavos),capacity:u.capacity,occupied:active.filter(l=>l.unit_id===u.id).length}));
  const invitations=invites.data??[],people=tenants.data??[];
  const pendingLeaves=(leases.data??[]).filter(l=>l.leave_status==='pending');
  const pending=invitations.filter(i=>!i.accepted_at&&!i.revoked_at&&new Date(i.expires_at)>new Date()).length;
  return <div className="dashboard-content">
    <PageHeading title="Tenants" description="Connect tenants to the correct property and rental unit using a secure invitation."/>
    <div className="tenant-management-grid">
      <div className="tenant-list-column">
        <section className="panel" data-testid="leave-requests"><div className="panel-head"><div><h3>Leave requests</h3><p>{pendingLeaves.length} awaiting your decision</p></div>{pendingLeaves.length>0&&<span className="badge amber">{pendingLeaves.length} pending</span>}</div>
          {pendingLeaves.length?<div className="leave-request-list">{pendingLeaves.map(l=><article key={l.id} className="leave-request-card"><div><strong>{people.find(t=>t.id===l.tenant_id)?.full_name??'Tenant'}</strong><p>{unitNames.get(l.unit_id)??'Rental unit'}</p><small className="muted">Requested {l.leave_requested_at?new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'}).format(new Date(l.leave_requested_at)):''}</small></div><ResolveLeaveButtons id={l.id}/></article>)}</div>:<p className="form-note">No pending leave requests.</p>}
        </section>
        <section className="panel" data-tour="tenant-list">
          <div className="panel-head"><div><h3>Connected tenants</h3><p>{people.filter(t=>t.user_id&&!t.archived_at).length} linked account(s)</p></div><UserRound size={20} className="muted"/></div>
          {people.length?<div className="table-scroll"><table><thead><tr><th>Tenant</th><th>Rental unit</th><th>Monthly rent</th><th>Account</th></tr></thead><tbody>
            {people.map(t=>{const lease=active.find(l=>l.tenant_id===t.id);return <tr key={t.id}><td><strong>{t.full_name}</strong><small className="table-subtext">{t.email??'No email'}</small></td><td>{lease?unitNames.get(lease.unit_id):'No active rental'}{lease?.leave_status==='pending'&&<small className="table-subtext">Leave requested</small>}</td><td>{lease?peso(Number(lease.monthly_rent_centavos)):'—'}</td><td><span className={'badge '+(t.user_id&&!t.archived_at?'green':'amber')}>{lease&&t.user_id&&!t.archived_at?'Connected':t.user_id&&!t.archived_at?'Former tenant':'Not linked'}</span></td></tr>})}
          </tbody></table></div>:<div className="tenant-empty"><UserRound size={25}/><h3>No tenants yet</h3><p>Create an invitation to connect your first tenant.</p></div>}
        </section>
        <section className="panel">
          <div className="panel-head"><div><h3>Invitations</h3><p>{pending} pending in the latest {invitations.length} invitation(s)</p></div><Mail size={20} className="muted"/></div>
          {invitations.length?<div className="table-scroll"><table><thead><tr><th>Email / unit</th><th>Status</th><th>Expires</th><th>Action</th></tr></thead><tbody>
            {invitations.map(i=>{const status=i.accepted_at?'Accepted':i.revoked_at?'Revoked':new Date(i.expires_at)<=new Date()?'Expired':'Pending';return <tr key={i.id}><td><strong>{i.email}</strong><small className="table-subtext">{unitNames.get(i.unit_id)??'Rental unit'}</small></td><td><span className={'badge '+(status==='Accepted'?'green':status==='Pending'?'blue':'')}>{status}</span></td><td>{new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'}).format(new Date(i.expires_at))}</td><td>{status==='Pending'?<RevokeInvitation id={i.id}/>: '—'}</td></tr>})}
          </tbody></table></div>:<p className="muted">No invitations have been generated.</p>}
        </section>
      </div>
      <section className="panel" data-tour="invite-tenant-panel">
        <div className="panel-head"><div><h3>Invite tenant</h3><p>Share a one-time rental invitation.</p></div><UserPlus size={20} className="muted"/></div>
        {choices.length?<InviteTenantForm units={choices} today={today}/>:<div className="tenant-empty"><p>Create an available rental unit before inviting a tenant.</p><Link className="button button-primary" href="/dashboard/units">Manage rental units</Link></div>}
      </section>
    </div>
  </div>;
}
