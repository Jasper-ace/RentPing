import {redirect} from 'next/navigation';
import {requireUser} from './workspace';
import {manilaDate} from './format';

export async function requireTenant(){
  const {db,user}=await requireUser('tenant');
  const memberships=await db.from('organization_members').select('organization_id,role').eq('user_id',user.id);
  if(memberships.error) throw new Error('Could not load rental membership.');
  const orgIds=(memberships.data??[]).filter(m=>m.role==='tenant').map(m=>m.organization_id);
  const isOwner=(memberships.data??[]).some(m=>m.role==='owner');
  if(!orgIds.length) redirect(isOwner?'/dashboard':'/tenant/connect');
  const organizations=await db.from('organizations').select('id,name,timezone').in('id',orgIds);
  if(organizations.error||!organizations.data?.length) throw new Error('No active rental workspace is available.');
  return {db,user,organizations:organizations.data,orgIds:organizations.data.map(o=>o.id),isOwner};
}

export async function loadTenantPortal(){
  const context=await requireTenant(),{db,user,orgIds}=context;
  // Filter by this user's own records as well as RLS. An account can be an
  // owner in one organization and a tenant in another without mixing views.
  const people=await db.from('tenants').select('id,organization_id,full_name').eq('user_id',user.id).in('organization_id',orgIds);
  if(people.error) throw new Error('Could not load tenant details.');
  const ids=(people.data??[]).map(t=>t.id);
  const agreements=ids.length?await db.from('tenancy_agreements').select('id,organization_id,tenant_id,unit_id,starts_on,ends_on,monthly_rent_centavos,due_day,status').in('tenant_id',ids).in('organization_id',orgIds).order('starts_on',{ascending:false}):{data:[],error:null};
  if(agreements.error) throw new Error('Could not load rental agreements.');
  const leases=agreements.data??[],leaseIds=leases.map(a=>a.id),unitIds=[...new Set(leases.map(a=>a.unit_id))];
  const [units,invoices,payments,instructions]=await Promise.all([
    unitIds.length?db.from('rental_units').select('id,organization_id,property_id,name').in('id',unitIds).in('organization_id',orgIds):{data:[],error:null},
    leaseIds.length?db.from('invoices').select('id,organization_id,tenancy_id,reference,period_start,due_on,total_centavos,paid_centavos,status',{count:'exact'}).in('tenancy_id',leaseIds).in('organization_id',orgIds).neq('status','draft').order('due_on',{ascending:false}).limit(100):{data:[],error:null,count:0},
    ids.length?db.from('payments').select('id,organization_id,tenant_id,amount_centavos,method,transaction_reference,status,paid_at,created_at',{count:'exact'}).in('tenant_id',ids).in('organization_id',orgIds).order('created_at',{ascending:false}).limit(100):{data:[],error:null,count:0},
    db.from('organization_settings').select('organization_id,payment_instructions').in('organization_id',orgIds)
  ]);
  if(units.error||invoices.error||payments.error||instructions.error)throw new Error('Could not load rental records.');
  const propertyIds=[...new Set((units.data??[]).map(u=>u.property_id))];
  const properties=propertyIds.length?await db.from('properties').select('id,organization_id,name,address,kind').in('id',propertyIds).in('organization_id',orgIds):{data:[],error:null};
  if(properties.error)throw new Error('Could not load rental properties.');
  const unitMap=new Map((units.data??[]).map(u=>[u.id,u])),propertyMap=new Map((properties.data??[]).map(p=>[p.id,p])),orgMap=new Map(context.organizations.map(o=>[o.id,o.name]));
  const today=manilaDate();
  const rentals=leases.map(a=>{const unit=unitMap.get(a.unit_id),property=unit?propertyMap.get(unit.property_id):undefined;return {...a,unitName:unit?.name??'Rental unit',propertyName:property?.name??'Property',address:property?.address??'',organizationName:orgMap.get(a.organization_id)??'Rental workspace',active:a.status==='active'&&(!a.ends_on||a.ends_on>=today)};});
  return {...context,rentals,invoices:invoices.data??[],invoiceCount:invoices.count??0,payments:payments.data??[],paymentCount:payments.count??0,instructions:(instructions.data??[]).filter(i=>i.payment_instructions).map(i=>({name:orgMap.get(i.organization_id)??'Rental workspace',instructions:i.payment_instructions})),orgMap};
}
