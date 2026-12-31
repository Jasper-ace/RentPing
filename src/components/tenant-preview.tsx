import { Building2, CalendarDays, CheckCircle2, Clock3, DoorOpen, Wallet } from 'lucide-react';
import { peso } from '@/lib/format';

/** A public, read-only illustration of the tenant portal using fictional data. */
export function TenantPreview() {
  const rent = peso(750000);
  return (
    <figure className="product-preview tenant-portal-preview" aria-label="Tenant portal demo with sample data">
      <div className="preview-label">
        <span className="window-dots" aria-hidden="true"><i/><i/><i/></span>
        <span>Tenant portal</span>
        <span className="badge blue">Demo</span>
      </div>
      <div className="tenant-preview-content">
        <div className="tenant-preview-heading">
          <div><span className="eyebrow">My rentals</span><h3>Welcome, Maya.</h3><p>Manage your rental information in one place.</p></div>
          <span className="avatar">MF</span>
        </div>
        <div className="tenant-preview-metrics">
          <div className="metric">
            <div className="metric-top"><span>Monthly rent</span><span className="metric-icon blue"><Wallet size={14}/></span></div>
            <strong>{rent}</strong><small>Active agreement</small>
          </div>
          <div className="metric">
            <div className="metric-top"><span>Outstanding</span><span className="metric-icon amber"><Clock3 size={14}/></span></div>
            <strong>{peso(0)}</strong><small>0 open invoices</small>
          </div>
          <div className="metric">
            <div className="metric-top"><span>Rentals</span><span className="metric-icon green"><DoorOpen size={14}/></span></div>
            <strong>1</strong><small>Connected rental</small>
          </div>
        </div>
        <div className="panel tenant-preview-rental">
          <div className="tenant-preview-panel-heading"><h4>Your rental agreement</h4><Building2 size={15} className="muted"/></div>
          <div className="tenant-preview-property">
            <span className="feature-icon"><Building2 size={20}/></span>
            <div><strong>Sunrise Apartments</strong><p>Room 101</p></div>
            <span className="badge green">Connected</span>
          </div>
          <dl>
            <div><dt>Monthly rent</dt><dd>{rent}</dd></div>
            <div><dt><CalendarDays size={13}/> Due each month</dt><dd>Day 5</dd></div>
          </dl>
        </div>
        <div className="panel tenant-preview-payment">
          <span className="tenant-preview-paid-icon"><CheckCircle2 size={19}/></span>
          <div><h4>December rent</h4><p>Rent &amp; payments</p></div>
          <div className="tenant-preview-payment-value"><strong>{rent}</strong><span className="badge green">Paid</span></div>
        </div>
      </div>
    </figure>
  );
}
