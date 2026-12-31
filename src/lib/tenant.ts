import {redirect} from 'next/navigation';
import {cache} from 'react';
import {requireUser} from './workspace';
import {manilaDate} from './format';
import {hasLandlordRole} from './marketplace-model';
import {classifyTenantWorkspaces,isActiveRental} from './rental-connections';
import {registeredPortal} from './account-portal';

export const requireTenant=cache(async function requireTenant(){
  const {db,user}=await requireUser('tenant');
  const memberships=await db.from('organization_members').select('organization_id,role').eq('user_id',user.id);
  if(memberships.error) throw new Error('Could not load rental membership.');
  const orgIds=(memberships.data??[]).filter(m=>m.role==='tenant').map(m=>m.organization_id);
  const isOwner=(memberships.data??[]).some(m=>m.role==='owner');
  const canUseMarketplace=!hasLandlordRole((memberships.data??[]).map(m=>m.role));
  if(!orgIds.length){if(isOwner)redirect('/dashboard');const portal=await registeredPortal(db,user.id);redirect(portal==='admin'?'/admin':portal==='landlord'?'/onboarding':'/tenant/connect');}
  const [organizations,people]=await Promise.all([
    db.from('organizations').select('id,name,timezone').in('id',orgIds).order('name'),
    db.from('tenants').select('id,organization_id,full_name').eq('user_id',user.id).in('organization_id',orgIds)
  ]);
  if(organizations.error||!organizations.data?.length) throw new Error('No rental workspace is available.');
  if(people.error) throw new Error('Could not load tenant details.');
  const visibleOrgIds=organizations.data.map(o=>o.id);
  // Filter by this user's own records as well as RLS. An account can be an
  // owner in one organization and a tenant in another without mixing views.
  const ids=(people.data??[]).filter(t=>visibleOrgIds.includes(t.organization_id)).map(t=>t.id);
  const agreements=ids.length?await db.from('tenancy_agreements').select('id,organization_id,tenant_id,unit_id,starts_on,ends_on,monthly_rent_centavos,deposit_centavos,advance_centavos,due_day,status,leave_status,leave_requested_at,leave_resolved_at').in('tenant_id',ids).in('organization_id',visibleOrgIds).order('starts_on',{ascending:false}):{data:[],error:null};
  if(agreements.error) throw new Error('Could not load rental agreements.');
  const leases=agreements.data??[],today=manilaDate();
  const connections=classifyTenantWorkspaces(organizations.data,leases,today);
  return {db,user,organizations:organizations.data,orgIds:visibleOrgIds,isOwner,canUseMarketplace,ids,leases,today,...connections};
});

export async function loadTenantPortal(){
  const context=await requireTenant(),{db,orgIds,ids,leases,today}=context;
  const leaseIds=leases.map(a=>a.id),unitIds=[...new Set(leases.map(a=>a.unit_id))];
  const [units,invoices,payments,instructions]=await Promise.all([
    unitIds.length?db.from('rental_units').select('id,organization_id,property_id,name,capacity,amenities').in('id',unitIds).in('organization_id',orgIds):{data:[],error:null},
    leaseIds.length?db.from('invoices').select('id,organization_id,tenancy_id,reference,period_start,due_on,total_centavos,paid_centavos,status',{count:'exact'}).in('tenancy_id',leaseIds).in('organization_id',orgIds).neq('status','draft').order('due_on',{ascending:false}).limit(100):{data:[],error:null,count:0},
    ids.length?db.from('payments').select('id,organization_id,tenant_id,amount_centavos,method,transaction_reference,status,paid_at,created_at',{count:'exact'}).in('tenant_id',ids).in('organization_id',orgIds).order('created_at',{ascending:false}).limit(100):{data:[],error:null,count:0},
    db.from('organization_settings').select('organization_id,payment_instructions').in('organization_id',orgIds)
  ]);
  if(units.error||invoices.error||payments.error||instructions.error)throw new Error('Could not load rental records.');
  const propertyIds=[...new Set((units.data??[]).map(u=>u.property_id))];
  const properties=propertyIds.length?await db.from('properties').select('id,organization_id,name,address,kind').in('id',propertyIds).in('organization_id',orgIds):{data:[],error:null};
  if(properties.error)throw new Error('Could not load rental properties.');
  const unitMap=new Map((units.data??[]).map(u=>[u.id,u])),propertyMap=new Map((properties.data??[]).map(p=>[p.id,p])),orgMap=new Map(context.organizations.map(o=>[o.id,o.name]));
  const rentals=leases.map(a=>{const unit=unitMap.get(a.unit_id),property=unit?propertyMap.get(unit.property_id):undefined;return {...a,unitName:unit?.name??'Rental unit',capacity:unit?.capacity??null,amenities:unit?.amenities??[],propertyName:property?.name??'Property',address:property?.address??'',organizationName:orgMap.get(a.organization_id)??'Rental workspace',active:isActiveRental(a,today)};});
  return {...context,rentals,invoices:invoices.data??[],invoiceCount:invoices.count??0,payments:payments.data??[],paymentCount:payments.count??0,instructions:(instructions.data??[]).filter(i=>i.payment_instructions).map(i=>({name:orgMap.get(i.organization_id)??'Rental workspace',instructions:i.payment_instructions})),orgMap};
}
