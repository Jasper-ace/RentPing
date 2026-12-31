begin;

alter table public.rental_units
  add column amenities text[] not null default '{}',
  add column archived_at timestamptz,
  add constraint rental_units_valid_amenities check (
    cardinality(amenities)<=31 and array_position(amenities,null) is null
    and amenities <@ array['wifi','air_conditioning','fan','bed','wardrobe','desk','private_bathroom','shared_bathroom','water_heater','kitchen','shared_kitchen','stove','refrigerator','microwave','dining_area','sofa','tv','washing_machine','laundry_area','balcony','parking','elevator','security_cameras','security_guard','individual_locker','water_included','electricity_included','pool','gym','garden','pet_friendly']::text[]
  ),
  add constraint archived_unit_inactive check (archived_at is null or status='inactive');
grant insert(amenities) on public.rental_units to authenticated;
-- Archived units retain historical foreign keys, but no longer reserve names or quotas.
alter table public.rental_units drop constraint rental_units_property_id_name_key;
create unique index rental_units_live_property_name_idx on public.rental_units(property_id,name) where archived_at is null;
create index rental_units_live_org_idx on public.rental_units(organization_id) where archived_at is null;

alter table public.tenancy_agreements
  add column leave_status text not null default 'none',
  add column leave_requested_at timestamptz,
  add column leave_resolved_at timestamptz,
  add constraint tenancy_leave_state check (
    (leave_status='none' and leave_requested_at is null and leave_resolved_at is null)
    or (leave_status='pending' and leave_requested_at is not null and leave_resolved_at is null)
    or (leave_status in ('approved','rejected') and leave_requested_at is not null and leave_resolved_at is not null)
  );
create index tenancy_pending_leave_idx on public.tenancy_agreements(organization_id,leave_requested_at) where leave_status='pending';

create or replace function private.enforce_plan_limit() returns trigger language plpgsql security definer set search_path='' as $$
declare allowed int; used int;
begin
  perform 1 from public.organizations where id=new.organization_id and status='active' for update;
  if not found then raise exception 'Organization unavailable'; end if;
  if tg_table_name='properties' then
    select p.property_limit into allowed from public.subscriptions s join public.subscription_plans p on p.id=s.plan_id where s.organization_id=new.organization_id and s.status in ('active','grace') and (s.current_period_end is null or s.current_period_end>now() or s.status='grace');
    select count(*) into used from public.properties where organization_id=new.organization_id;
  else
    select p.unit_limit into allowed from public.subscriptions s join public.subscription_plans p on p.id=s.plan_id where s.organization_id=new.organization_id and s.status in ('active','grace') and (s.current_period_end is null or s.current_period_end>now() or s.status='grace');
    select count(*) into used from public.rental_units where organization_id=new.organization_id and archived_at is null;
  end if;
  if allowed is null or used>=allowed then raise exception 'Subscription limit reached'; end if;
  return new;
end $$;

-- Tenant may request only their own lease. No direct UPDATE grant is added.
create function private.request_rental_leave(p_lease uuid) returns void
language plpgsql security definer set search_path='' as $$
declare org uuid; lease public.tenancy_agreements%rowtype; today date := (now() at time zone 'Asia/Manila')::date;
begin
  if auth.uid() is null then raise exception 'Leave request not authorized'; end if;
  select a.organization_id into org from public.tenancy_agreements a
    where a.id=p_lease and private.tenant_owns_lease(a.organization_id,a.id);
  if not found then raise exception 'Leave request not authorized'; end if;
  perform 1 from public.organizations where id=org and status='active' for update;
  if not found then raise exception 'Leave request not authorized'; end if;
  select * into lease from public.tenancy_agreements where id=p_lease and organization_id=org for update;
  if not found or not private.tenant_owns_lease(org,p_lease) then raise exception 'Leave request not authorized'; end if;
  if lease.status<>'active' or (lease.ends_on is not null and lease.ends_on<today) then raise exception 'Rental is no longer active'; end if;
  if lease.leave_status='pending' then raise exception 'Leave request already pending'; end if;
  update public.tenancy_agreements set leave_status='pending',leave_requested_at=now(),leave_resolved_at=null where id=p_lease;
  insert into public.audit_logs(organization_id,actor_id,action,target_id) values(org,auth.uid(),'rental.leave_requested',p_lease);
end $$;

-- Serialize all unit/lease mutations on the organization, matching invite acceptance.
create function private.resolve_rental_leave(p_org uuid,p_lease uuid,p_decision text) returns void
language plpgsql security definer set search_path='' as $$
declare lease public.tenancy_agreements%rowtype; today date := (now() at time zone 'Asia/Manila')::date;
begin
  if auth.uid() is null or not private.is_owner(p_org) then raise exception 'Leave decision not authorized'; end if;
  if p_decision is null or p_decision not in ('approved','rejected') then raise exception 'Invalid leave decision'; end if;
  perform 1 from public.organizations where id=p_org and status='active' for update;
  if not found or not private.is_owner(p_org) then raise exception 'Leave decision not authorized'; end if;
  select * into lease from public.tenancy_agreements where id=p_lease and organization_id=p_org for update;
  if not found or lease.leave_status<>'pending' then raise exception 'No pending leave request'; end if;
  update public.tenancy_agreements set leave_status=p_decision,leave_resolved_at=now() where id=p_lease;
  if p_decision='approved' then
    if lease.status='active' then
      update public.tenancy_agreements
      set status=case when starts_on>today then 'cancelled' else 'ended' end,
          ends_on=case when starts_on>today then ends_on else least(coalesce(ends_on,today),today) end
      where id=p_lease;
    end if;
    update public.rental_units u
      set status=case when exists(select 1 from public.tenancy_agreements a
                 where a.organization_id=p_org and a.unit_id=u.id and a.status='active' and (a.ends_on is null or a.ends_on>=today))
                 then 'occupied'::public.unit_status else 'available'::public.unit_status end
      where u.id=lease.unit_id and u.organization_id=p_org and u.archived_at is null and u.status in ('occupied','available');
  end if;
  insert into public.audit_logs(organization_id,actor_id,action,target_id) values(p_org,auth.uid(),'rental.leave_'||p_decision,p_lease);
end $$;

-- Soft deletion is intentional: never cascade into leases, invoices or payments.
create function private.delete_rental_unit(p_org uuid,p_unit uuid) returns void
language plpgsql security definer set search_path='' as $$
declare today date := (now() at time zone 'Asia/Manila')::date;
begin
  if auth.uid() is null or not private.is_owner(p_org) then raise exception 'Unit deletion not authorized'; end if;
  perform 1 from public.organizations where id=p_org and status='active' for update;
  if not found or not private.is_owner(p_org) then raise exception 'Unit deletion not authorized'; end if;
  perform 1 from public.rental_units where id=p_unit and organization_id=p_org and archived_at is null for update;
  if not found then raise exception 'Rental unit unavailable'; end if;
  if exists(select 1 from public.tenancy_agreements where organization_id=p_org and unit_id=p_unit and status='active' and (ends_on is null or ends_on>=today)) then
    raise exception 'Rental unit has active agreements';
  end if;
  if exists(select 1 from public.tenancy_agreements where organization_id=p_org and unit_id=p_unit and leave_status='pending') then
    raise exception 'Rental unit has pending leave requests';
  end if;
  update public.tenant_invitations set revoked_at=now() where organization_id=p_org and unit_id=p_unit and accepted_at is null and revoked_at is null;
  update public.rental_units set archived_at=now(),status='inactive' where id=p_unit and organization_id=p_org;
  insert into public.audit_logs(organization_id,actor_id,action,target_id) values(p_org,auth.uid(),'rental.unit_deleted',p_unit);
end $$;

create function public.request_rental_leave(p_lease uuid) returns void
language sql security invoker set search_path='' as $$ select private.request_rental_leave(p_lease); $$;
create function public.resolve_rental_leave(p_org uuid,p_lease uuid,p_decision text) returns void
language sql security invoker set search_path='' as $$ select private.resolve_rental_leave(p_org,p_lease,p_decision); $$;
create function public.delete_rental_unit(p_org uuid,p_unit uuid) returns void
language sql security invoker set search_path='' as $$ select private.delete_rental_unit(p_org,p_unit); $$;
revoke all on function private.request_rental_leave(uuid), private.resolve_rental_leave(uuid,uuid,text), private.delete_rental_unit(uuid,uuid),
 public.request_rental_leave(uuid), public.resolve_rental_leave(uuid,uuid,text), public.delete_rental_unit(uuid,uuid) from public,anon,authenticated;
grant execute on function private.request_rental_leave(uuid), private.resolve_rental_leave(uuid,uuid,text), private.delete_rental_unit(uuid,uuid),
 public.request_rental_leave(uuid), public.resolve_rental_leave(uuid,uuid,text), public.delete_rental_unit(uuid,uuid) to authenticated;
commit;
