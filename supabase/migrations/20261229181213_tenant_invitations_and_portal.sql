begin;
-- An invitation belongs to exactly one unit and organization. Only the SHA-256
-- digest of a 256-bit random token is stored; the clear token is returned once.
create table public.tenant_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  unit_id uuid not null,
  email text not null check(length(email) between 3 and 254 and email=lower(trim(email))),
  token_hash bytea not null unique,
  monthly_rent_centavos bigint not null check(monthly_rent_centavos>=0),
  starts_on date not null,
  due_day smallint not null check(due_day between 1 and 28),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '7 days'),
  accepted_at timestamptz,
  accepted_user_id uuid references public.profiles(id) on delete set null,
  revoked_at timestamptz,
  foreign key(organization_id,unit_id) references public.rental_units(organization_id,id) on delete cascade,
  check(not (accepted_at is not null and revoked_at is not null))
);
create index tenant_invitations_org_created_idx on public.tenant_invitations(organization_id,created_at desc);
create index tenant_invitations_unit_idx on public.tenant_invitations(organization_id,unit_id);
create index tenant_invitations_created_by_idx on public.tenant_invitations(created_by);
create index tenant_invitations_accepted_user_idx on public.tenant_invitations(accepted_user_id);
create unique index tenant_invitations_pending_email_idx on public.tenant_invitations(organization_id,email) where accepted_at is null and revoked_at is null;
alter table public.tenant_invitations enable row level security;
create policy invitation_owner_read on public.tenant_invitations for select to authenticated using(private.is_owner(organization_id));
revoke all on public.tenant_invitations from public,anon,authenticated;
grant select(id,organization_id,unit_id,email,monthly_rent_centavos,starts_on,due_day,created_at,expires_at,accepted_at,revoked_at) on public.tenant_invitations to authenticated;

-- All elevated procedures are private, take no arbitrary caller identity,
-- and expose only narrow security-invoker RPC wrappers.
create function private.invite_tenant(p_org uuid,p_unit uuid,p_email text,p_starts_on date,p_due_day smallint) returns text
language plpgsql security definer set search_path='' as $$
declare
  caller uuid := auth.uid();
  target_email text := lower(trim(p_email));
  unit_row public.rental_units%rowtype;
  secret text;
begin
  if caller is null or not private.is_owner(p_org) then raise exception 'Invitation not authorized'; end if;
  if target_email is null or length(target_email)>254 or target_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or p_starts_on is null or p_starts_on < current_date-365 or p_starts_on > current_date+365
     or p_due_day is null or p_due_day not between 1 and 28 then raise exception 'Invalid invitation details'; end if;
  -- Lock the organization (same lock as quota enforcement and deletion) and
  -- then its unit; acceptance uses the same ordering.
  perform 1 from public.organizations where id=p_org and status='active' for update;
  if not found or not private.is_owner(p_org) then raise exception 'Invitation not authorized'; end if;
  select u.* into unit_row from public.rental_units u
    join public.properties p on p.organization_id=u.organization_id and p.id=u.property_id
    where u.organization_id=p_org and u.id=p_unit and p.archived_at is null for update of u;
  if not found or unit_row.status not in ('available','occupied') then raise exception 'Rental unit unavailable'; end if;
  if (select count(*) from public.tenancy_agreements a where a.organization_id=p_org and a.unit_id=p_unit and a.status='active' and (a.ends_on is null or a.ends_on>=p_starts_on)) >= unit_row.capacity then
    raise exception 'Rental unit is full';
  end if;
  -- Replace only expired invitations; a valid pending one must be explicitly revoked.
  update public.tenant_invitations set revoked_at=now()
    where organization_id=p_org and email=target_email and accepted_at is null and revoked_at is null and expires_at<=now();
  if exists(select 1 from public.tenant_invitations where organization_id=p_org and email=target_email and accepted_at is null and revoked_at is null) then
    raise exception 'A pending invitation already exists for this email';
  end if;
  secret := encode(extensions.gen_random_bytes(32),'hex');
  insert into public.tenant_invitations(organization_id,unit_id,email,token_hash,monthly_rent_centavos,starts_on,due_day,created_by)
    values(p_org,p_unit,target_email,extensions.digest(secret,'sha256'),unit_row.monthly_rent_centavos,p_starts_on,p_due_day,caller);
  return secret;
end $$;

create function private.revoke_tenant_invitation(p_org uuid,p_invitation uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not private.is_owner(p_org) then raise exception 'Invitation not authorized'; end if;
  perform 1 from public.organizations where id=p_org and status='active' for update;
  if not found or not private.is_owner(p_org) then raise exception 'Invitation not authorized'; end if;
  update public.tenant_invitations set revoked_at=now()
    where id=p_invitation and organization_id=p_org and accepted_at is null and revoked_at is null;
  if not found then raise exception 'Invitation no longer pending'; end if;
end $$;

-- Preview full terms only for the invited, verified email account.
create function private.preview_tenant_invitation(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'organization',o.name,'property',p.name,'address',p.address,'unit',u.name,
    'monthly_rent_centavos',i.monthly_rent_centavos,'starts_on',i.starts_on,
    'due_day',i.due_day,'expires_at',i.expires_at)
  from public.tenant_invitations i
  join public.organizations o on o.id=i.organization_id and o.status='active'
  join public.rental_units u on u.organization_id=i.organization_id and u.id=i.unit_id
  join public.properties p on p.organization_id=u.organization_id and p.id=u.property_id
  join auth.users a on a.id=auth.uid() and a.email_confirmed_at is not null and lower(a.email)=i.email
  where p_token ~ '^[a-f0-9]{64}$' and i.token_hash=extensions.digest(p_token,'sha256')
    and i.accepted_at is null and i.revoked_at is null and i.expires_at>now() and p.archived_at is null;
$$;

create function private.accept_tenant_invitation(p_token text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  caller uuid := auth.uid();
  caller_email text;
  caller_name text;
  invite public.tenant_invitations%rowtype;
  org_id uuid;
  unit_row public.rental_units%rowtype;
  tenant_key uuid;
  lease_key uuid;
  existing_role public.member_role;
begin
  if caller is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    raise exception 'Invitation unavailable';
  end if;
  select lower(a.email) into caller_email from auth.users a where a.id=caller and a.email_confirmed_at is not null;
  if not found then raise exception 'Verified email required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
  select full_name into caller_name from public.profiles where id=caller for update;
  if not found then raise exception 'Account unavailable'; end if;
  -- Do not expose whether an invitation belongs to another email.
  select organization_id into org_id from public.tenant_invitations
    where token_hash=extensions.digest(p_token,'sha256') and email=caller_email;
  if not found then raise exception 'Invitation unavailable'; end if;
  perform 1 from public.organizations where id=org_id and status='active' for update;
  if not found then raise exception 'Invitation unavailable'; end if;
  select * into invite from public.tenant_invitations
    where organization_id=org_id and token_hash=extensions.digest(p_token,'sha256') and email=caller_email
      and accepted_at is null and revoked_at is null and expires_at>now() for update;
  if not found then raise exception 'Invitation unavailable'; end if;

  select role into existing_role from public.organization_members where organization_id=org_id and user_id=caller;
  if existing_role is not null and existing_role<>'tenant' then raise exception 'Account already has a different workspace role'; end if;
  select u.* into unit_row from public.rental_units u
    join public.properties p on p.organization_id=u.organization_id and p.id=u.property_id
    where u.organization_id=org_id and u.id=invite.unit_id and p.archived_at is null for update of u;
  if not found or unit_row.status not in ('available','occupied') then raise exception 'Rental unit unavailable'; end if;
  if (select count(*) from public.tenancy_agreements a where a.organization_id=org_id and a.unit_id=unit_row.id and a.status='active' and (a.ends_on is null or a.ends_on>=invite.starts_on)) >= unit_row.capacity then
    raise exception 'Rental unit is full';
  end if;
  select id into tenant_key from public.tenants where organization_id=org_id and user_id=caller and archived_at is null;
  if tenant_key is null then
    -- Never silently attach historical records by email alone.
    if exists(select 1 from public.tenants where organization_id=org_id and (lower(email)=caller_email or user_id=caller)) then
      raise exception 'Existing tenant record requires landlord assistance';
    end if;
    insert into public.tenants(organization_id,user_id,full_name,email)
      values(org_id,caller,case when length(trim(caller_name))>=2 then left(trim(caller_name),100) else 'Tenant' end,caller_email)
      returning id into tenant_key;
  end if;
  if exists(select 1 from public.tenancy_agreements a where a.organization_id=org_id and a.tenant_id=tenant_key and a.status='active' and (a.ends_on is null or a.ends_on>=invite.starts_on)) then
    raise exception 'Tenant already has an active rental in this workspace';
  end if;
  insert into public.organization_members(organization_id,user_id,role) values(org_id,caller,'tenant') on conflict(organization_id,user_id) do nothing;
  insert into public.tenancy_agreements(organization_id,tenant_id,unit_id,starts_on,monthly_rent_centavos,due_day)
    values(org_id,tenant_key,unit_row.id,invite.starts_on,invite.monthly_rent_centavos,invite.due_day)
    returning id into lease_key;
  update public.rental_units set status='occupied' where organization_id=org_id and id=unit_row.id;
  update public.tenant_invitations set accepted_at=now(),accepted_user_id=caller where id=invite.id;
  insert into public.audit_logs(organization_id,actor_id,action,target_id) values(org_id,caller,'tenant.invitation_accepted',lease_key);
  return lease_key;
end $$;

create function public.invite_tenant(p_org uuid,p_unit uuid,p_email text,p_starts_on date,p_due_day smallint) returns text
language sql security invoker set search_path='' as $$ select private.invite_tenant(p_org,p_unit,p_email,p_starts_on,p_due_day); $$;
create function public.revoke_tenant_invitation(p_org uuid,p_invitation uuid) returns void
language sql security invoker set search_path='' as $$ select private.revoke_tenant_invitation(p_org,p_invitation); $$;
create function public.preview_tenant_invitation(p_token text) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.preview_tenant_invitation(p_token); $$;
create function public.accept_tenant_invitation(p_token text) returns uuid
language sql security invoker set search_path='' as $$ select private.accept_tenant_invitation(p_token); $$;
revoke all on function private.invite_tenant(uuid,uuid,text,date,smallint),private.revoke_tenant_invitation(uuid,uuid),private.preview_tenant_invitation(text),private.accept_tenant_invitation(text),
 public.invite_tenant(uuid,uuid,text,date,smallint),public.revoke_tenant_invitation(uuid,uuid),public.preview_tenant_invitation(text),public.accept_tenant_invitation(text) from public,anon,authenticated;
grant execute on function private.invite_tenant(uuid,uuid,text,date,smallint),private.revoke_tenant_invitation(uuid,uuid),private.preview_tenant_invitation(text),private.accept_tenant_invitation(text),
 public.invite_tenant(uuid,uuid,text,date,smallint),public.revoke_tenant_invitation(uuid,uuid),public.preview_tenant_invitation(text),public.accept_tenant_invitation(text) to authenticated;

-- Recursion-free tenant row predicates. Membership, tenant identity, and
-- organization status are checked together, not from editable user metadata.
create function private.tenant_owns_record(p_org uuid,p_tenant uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.tenants t
    join public.organization_members m on m.organization_id=t.organization_id and m.user_id=t.user_id and m.role='tenant'
    join public.organizations o on o.id=t.organization_id and o.status='active'
    where t.organization_id=p_org and t.id=p_tenant and t.user_id=auth.uid());
$$;
create function private.tenant_owns_lease(p_org uuid,p_lease uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.tenancy_agreements a where a.organization_id=p_org and a.id=p_lease and private.tenant_owns_record(a.organization_id,a.tenant_id));
$$;
create function private.tenant_owns_unit(p_org uuid,p_unit uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.tenancy_agreements a where a.organization_id=p_org and a.unit_id=p_unit and private.tenant_owns_record(a.organization_id,a.tenant_id));
$$;
create function private.tenant_owns_property(p_org uuid,p_property uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.rental_units u where u.organization_id=p_org and u.property_id=p_property and private.tenant_owns_unit(u.organization_id,u.id));
$$;
create function private.tenant_owns_invoice(p_org uuid,p_invoice uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.invoices i where i.organization_id=p_org and i.id=p_invoice and i.status<>'draft' and private.tenant_owns_lease(i.organization_id,i.tenancy_id));
$$;
create function private.tenant_owns_payment(p_org uuid,p_payment uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.payments p where p.organization_id=p_org and p.id=p_payment and private.tenant_owns_record(p.organization_id,p.tenant_id));
$$;
create function private.tenant_in_org(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.tenants t where t.organization_id=p_org and t.user_id=auth.uid() and private.tenant_owns_record(t.organization_id,t.id));
$$;
revoke all on function private.tenant_owns_record(uuid,uuid),private.tenant_owns_lease(uuid,uuid),private.tenant_owns_unit(uuid,uuid),private.tenant_owns_property(uuid,uuid),private.tenant_owns_invoice(uuid,uuid),private.tenant_owns_payment(uuid,uuid),private.tenant_in_org(uuid) from public,anon,authenticated;
grant execute on function private.tenant_owns_record(uuid,uuid),private.tenant_owns_lease(uuid,uuid),private.tenant_owns_unit(uuid,uuid),private.tenant_owns_property(uuid,uuid),private.tenant_owns_invoice(uuid,uuid),private.tenant_owns_payment(uuid,uuid),private.tenant_in_org(uuid) to authenticated;
create policy tenant_read_self on public.tenants for select to authenticated using(private.tenant_owns_record(organization_id,id));
create policy tenant_read_own_lease on public.tenancy_agreements for select to authenticated using(private.tenant_owns_record(organization_id,tenant_id));
create policy tenant_read_own_unit on public.rental_units for select to authenticated using(private.tenant_owns_unit(organization_id,id));
create policy tenant_read_own_property on public.properties for select to authenticated using(private.tenant_owns_property(organization_id,id));
create policy tenant_read_own_invoices on public.invoices for select to authenticated using(status<>'draft' and private.tenant_owns_lease(organization_id,tenancy_id));
create policy tenant_read_own_invoice_items on public.invoice_items for select to authenticated using(private.tenant_owns_invoice(organization_id,invoice_id));
create policy tenant_read_own_payments on public.payments for select to authenticated using(private.tenant_owns_record(organization_id,tenant_id));
create policy tenant_read_own_allocations on public.payment_allocations for select to authenticated using(private.tenant_owns_payment(organization_id,payment_id) and private.tenant_owns_invoice(organization_id,invoice_id));
create policy tenant_read_payment_instructions on public.organization_settings for select to authenticated using(private.tenant_in_org(organization_id));
create index tenant_lease_tenant_id_idx on public.tenancy_agreements(tenant_id,organization_id);
create index tenant_payment_tenant_id_idx on public.payments(tenant_id,organization_id);
create index tenant_invoice_lease_id_idx on public.invoices(tenancy_id,organization_id);
commit;
