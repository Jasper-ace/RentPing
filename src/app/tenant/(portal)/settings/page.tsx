import Link from 'next/link';
import {PageHeading} from '@/components/dashboard-view';
import {requireTenant} from '@/lib/tenant';

export const metadata={title:'Tenant settings'};
export default async function Page(){
  const {user,connectedOrganizations,previousOrganizations,isOwner}=await requireTenant();
  return <div className="dashboard-content">
    <PageHeading title="Account settings" description="Manage your RentPing tenant account and connected landlords."/>
    <div className="chart-grid">
      <section className="panel" data-tour="tenant-settings"><h3>Your account</h3><div className="form" style={{marginTop:14}}><div><p>Name</p><strong>{String(user.user_metadata?.full_name??'Tenant')}</strong></div><div><p>Email address</p><strong>{user.email}</strong></div><div><p>Account role</p><span className="badge blue">Tenant</span></div></div></section>
      <section className="panel">
        <h3>Connected workspaces</h3>
        <div className="form" style={{marginTop:14}} data-testid="connected-workspaces">
          {connectedOrganizations.length?connectedOrganizations.map(o=><div className="tenant-workspace-row" key={o.id}><strong>{o.name}</strong><span className="badge green">Connected</span></div>):<p className="muted">No connected workspaces. Accept a new landlord invitation to connect a rental.</p>}
        </div>
        {previousOrganizations.length>0&&<div className="tenant-workspace-history" data-testid="previous-workspaces">
          <h3>Previous workspaces</h3>
          <div className="form">{previousOrganizations.map(o=><div className="tenant-workspace-row" key={o.id}><strong>{o.name}</strong><span className="badge">Disconnected</span></div>)}</div>
          <p className="form-note">Past rental and payment records are still available.</p>
          <Link className="inline-link" href="/tenant/payments">View payment history</Link>
        </div>}
        {isOwner&&<Link className="inline-link" href="/dashboard">Open landlord dashboard</Link>}
      </section>
    </div>
    <section className="panel account-danger-zone"><div><h3>Account deletion</h3><p>Delete your sign-in and disconnect your account. Shared rental and financial records are retained.</p></div><Link href="/account/delete" className="button button-danger-outline">Delete account</Link></section>
  </div>;
}
