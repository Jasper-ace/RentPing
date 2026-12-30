begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.member_role as enum ('owner','manager','tenant');
create type public.property_kind as enum ('boarding_house','apartment','dormitory','condominium','house','bedspace');
create type public.unit_status as enum ('available','occupied','reserved','maintenance','inactive');
create type public.invoice_status as enum ('draft','unpaid','partially_paid','paid','overdue','cancelled');
create type public.payment_status as enum ('pending','approved','rejected','refunded','reversed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.organizations (
  id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 2 and 100),
  timezone text not null default 'Asia/Manila', status text not null default 'active' check(status in ('active','suspended')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  role public.member_role not null, created_at timestamptz not null default now(),
  primary key(organization_id,user_id)
);
create index organization_members_user_idx on public.organization_members(user_id);
create table public.organization_settings (
  organization_id uuid primary key references public.organizations(id) on delete restrict,
  payment_instructions text not null default '', reminder_offsets smallint[] not null default array[-7,-3,-1,0,3,7]::smallint[],
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.subscription_plans (
  id text primary key, name text not null, monthly_centavos bigint not null check(monthly_centavos>=0),
  property_limit int not null check(property_limit>0), unit_limit int not null check(unit_limit>0),
  manager_limit int not null default 0 check(manager_limit>=0), advanced_reports boolean not null default false
);
insert into public.subscription_plans values
 ('free','Free',0,1,3,0,false),('starter','Starter',19900,2,15,1,false),
 ('pro','Pro',49900,10,50,3,true),('business','Business',99900,30,200,10,true)
on conflict do nothing;
create table public.subscriptions (
  organization_id uuid primary key references public.organizations(id) on delete restrict,
  plan_id text not null default 'free' references public.subscription_plans(id),
  status text not null default 'active' check(status in ('active','expired','cancelled','grace')),
  current_period_end timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.properties (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null check(length(trim(name)) between 2 and 100), kind public.property_kind not null,
  address text not null check(length(trim(address)) between 3 and 500), description text not null default '',
  archived_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id,id)
);
create table public.rental_units (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
  property_id uuid not null, name text not null check(length(trim(name)) between 1 and 100),
  monthly_rent_centavos bigint not null check(monthly_rent_centavos>=0), capacity int not null default 1 check(capacity>0),
  status public.unit_status not null default 'available', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,id), unique(property_id,name), foreign key(organization_id,property_id) references public.properties(organization_id,id) on delete restrict
);
create table public.tenants (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
  user_id uuid references public.profiles(id) on delete set null, full_name text not null check(length(trim(full_name))>=2),
  email text, phone text, archived_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,id), unique(organization_id,user_id)
);
create table public.tenancy_agreements (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
  tenant_id uuid not null, unit_id uuid not null, starts_on date not null, ends_on date, monthly_rent_centavos bigint not null check(monthly_rent_centavos>=0),
  due_day smallint not null check(due_day between 1 and 28), deposit_centavos bigint not null default 0 check(deposit_centavos>=0),
  status text not null default 'active' check(status in ('active','ended','cancelled')), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check(ends_on is null or ends_on>=starts_on), unique(organization_id,id),
  foreign key(organization_id,tenant_id) references public.tenants(organization_id,id), foreign key(organization_id,unit_id) references public.rental_units(organization_id,id)
);
create table public.invoices (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
  tenancy_id uuid not null, reference text not null, period_start date not null check(extract(day from period_start)=1), due_on date not null,
  total_centavos bigint not null check(total_centavos>=0), paid_centavos bigint not null default 0 check(paid_centavos>=0 and paid_centavos<=total_centavos),
  status public.invoice_status not null default 'draft', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,id), unique(organization_id,reference), unique(tenancy_id,period_start),
  foreign key(organization_id,tenancy_id) references public.tenancy_agreements(organization_id,id)
);
create table public.invoice_items (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
  invoice_id uuid not null, label text not null, amount_centavos bigint not null, created_at timestamptz not null default now(),
  foreign key(organization_id,invoice_id) references public.invoices(organization_id,id)
);
create table public.payments (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
  tenant_id uuid not null, amount_centavos bigint not null check(amount_centavos>0), method text not null check(method in ('gcash','maya','bank','cash','online')),
  transaction_reference text, status public.payment_status not null default 'pending', paid_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,id), foreign key(organization_id,tenant_id) references public.tenants(organization_id,id)
);
create unique index payment_reference_unique on public.payments(organization_id,method,transaction_reference) where transaction_reference is not null and status in ('pending','approved');
create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
  payment_id uuid not null, invoice_id uuid not null, amount_centavos bigint not null check(amount_centavos>0), created_at timestamptz not null default now(),
  unique(payment_id,invoice_id), foreign key(organization_id,payment_id) references public.payments(organization_id,id), foreign key(organization_id,invoice_id) references public.invoices(organization_id,id)
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
  actor_id uuid references public.profiles(id), action text not null, target_id uuid, created_at timestamptz not null default now()
);

create index tenancy_unit_idx on public.tenancy_agreements(organization_id,unit_id,status);
create index tenancy_tenant_idx on public.tenancy_agreements(organization_id,tenant_id);
create index invoice_period_idx on public.invoices(organization_id,period_start,status);
create index invoices_due_idx on public.invoices(organization_id,due_on,status);
create index invoice_items_invoice_idx on public.invoice_items(organization_id,invoice_id);
create index payment_tenant_idx on public.payments(organization_id,tenant_id,created_at);
create index allocation_invoice_idx on public.payment_allocations(organization_id,invoice_id);
create index audit_org_date_idx on public.audit_logs(organization_id,created_at desc);
create function private.touch_updated_at() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end $$;
do $$ declare tbl text; begin
  foreach tbl in array array['profiles','organizations','organization_settings','subscriptions','properties','rental_units','tenants','tenancy_agreements','invoices','payments'] loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()',tbl);
  end loop;
end $$;

-- Security-definer helpers have an empty search path, explicit schema names and
-- no arbitrary user argument. They avoid recursion in membership RLS policies.
create function private.is_owner(org uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.organization_members m join public.organizations o on o.id=m.organization_id
    where m.organization_id=org and m.user_id=auth.uid() and m.role='owner' and o.status='active');
$$;
create function private.is_member(org uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.organization_members m join public.organizations o on o.id=m.organization_id
    where m.organization_id=org and m.user_id=auth.uid() and o.status='active');
$$;
revoke all on function private.is_owner(uuid), private.is_member(uuid) from public;
grant execute on function private.is_owner(uuid), private.is_member(uuid) to authenticated;

create function private.new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id, full_name) values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name',''),100)) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.new_user();
insert into public.profiles(id,full_name) select id,left(coalesce(raw_user_meta_data->>'full_name',''),100) from auth.users on conflict do nothing;

create function private.create_workspace(owner_name text, business_name text, first_property_name text default null, first_property_kind public.property_kind default 'apartment', first_property_address text default null, instructions text default '') returns uuid
language plpgsql security definer set search_path='' as $$
declare org uuid; member uuid := auth.uid();
begin
  if member is null then raise exception 'Authentication required'; end if;
  if coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then raise exception 'Registered account required'; end if;
  if owner_name is null or length(trim(owner_name)) not between 2 and 100 then raise exception 'Invalid owner name'; end if;
  if length(instructions)>2000 then raise exception 'Payment instructions too long'; end if;
  -- Serialize creation per user and make retries safe.
  perform pg_advisory_xact_lock(hashtextextended(member::text,0));
  select organization_id into org from public.organization_members where user_id=member and role='owner' order by created_at limit 1;
  if org is not null then return org; end if;
  insert into public.profiles(id,full_name) values(member,trim(owner_name)) on conflict(id) do update set full_name=excluded.full_name,updated_at=now();
  insert into public.organizations(name) values(trim(business_name)) returning id into org;
  insert into public.organization_members values(org,member,'owner',now());
  insert into public.organization_settings(organization_id,payment_instructions) values(org,coalesce(instructions,''));
  insert into public.subscriptions(organization_id) values(org);
  if nullif(trim(first_property_name),'') is not null then
    insert into public.properties(organization_id,name,kind,address) values(org,trim(first_property_name),first_property_kind,trim(first_property_address));
  end if;
  insert into public.audit_logs(organization_id,actor_id,action,target_id) values(org,member,'workspace.created',org);
  return org;
end $$;
revoke all on function private.create_workspace(text,text,text,public.property_kind,text,text) from public, anon, authenticated;
grant execute on function private.create_workspace(text,text,text,public.property_kind,text,text) to authenticated;
-- The API-facing function is an invoker. Only the internal implementation
-- needs elevated privileges, as it creates the initial membership atomically.
create function public.create_workspace(owner_name text, business_name text, first_property_name text default null, first_property_kind public.property_kind default 'apartment', first_property_address text default null, instructions text default '') returns uuid
language sql security invoker set search_path='' as $$
  select private.create_workspace(owner_name,business_name,first_property_name,first_property_kind,first_property_address,instructions);
$$;
revoke all on function public.create_workspace(text,text,text,public.property_kind,text,text) from public, anon;
grant execute on function public.create_workspace(text,text,text,public.property_kind,text,text) to authenticated;

-- Lock organization during inserts to prevent concurrent quota bypass.
create function private.enforce_plan_limit() returns trigger language plpgsql security definer set search_path='' as $$
declare allowed int; used int;
begin
  perform 1 from public.organizations where id=new.organization_id and status='active' for update;
  if not found then raise exception 'Organization unavailable'; end if;
  if tg_table_name='properties' then
    select p.property_limit into allowed from public.subscriptions s join public.subscription_plans p on p.id=s.plan_id where s.organization_id=new.organization_id and s.status in ('active','grace') and (s.current_period_end is null or s.current_period_end>now() or s.status='grace');
    select count(*) into used from public.properties where organization_id=new.organization_id;
  else
    select p.unit_limit into allowed from public.subscriptions s join public.subscription_plans p on p.id=s.plan_id where s.organization_id=new.organization_id and s.status in ('active','grace') and (s.current_period_end is null or s.current_period_end>now() or s.status='grace');
    select count(*) into used from public.rental_units where organization_id=new.organization_id;
  end if;
  if allowed is null or used>=allowed then raise exception 'Subscription limit reached'; end if;
  return new;
end $$;
create trigger properties_limit before insert on public.properties for each row execute function private.enforce_plan_limit();
create trigger units_limit before insert on public.rental_units for each row execute function private.enforce_plan_limit();
revoke all on function private.touch_updated_at(), private.new_user(), private.enforce_plan_limit() from public, anon, authenticated;

alter table public.profiles enable row level security;
create policy profile_read on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy profile_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
alter table public.organizations enable row level security;
create policy org_read on public.organizations for select to authenticated using(private.is_member(id));
alter table public.organization_members enable row level security;
create policy member_read on public.organization_members for select to authenticated using(user_id=(select auth.uid()) or private.is_owner(organization_id));
alter table public.subscription_plans enable row level security;
create policy plans_read on public.subscription_plans for select to anon,authenticated using(true);

do $$ declare tbl text; begin
  foreach tbl in array array['organization_settings','subscriptions','properties','rental_units','tenants','tenancy_agreements','invoices','invoice_items','payments','payment_allocations','audit_logs'] loop
    execute format('alter table public.%I enable row level security',tbl);
    execute format('create policy owner_read on public.%I for select to authenticated using(private.is_owner(organization_id))',tbl);
  end loop;
end $$;
-- No direct financial or membership writes are available; phase 2 introduces
-- verified transactional procedures. Initial property and unit inserts only.
create policy properties_insert on public.properties for insert to authenticated with check(private.is_owner(organization_id));
create policy units_insert on public.rental_units for insert to authenticated with check(private.is_owner(organization_id));
revoke all on public.subscription_plans,public.profiles,public.organizations,public.organization_members,public.organization_settings,public.subscriptions,public.properties,public.rental_units,public.tenants,public.tenancy_agreements,public.invoices,public.invoice_items,public.payments,public.payment_allocations,public.audit_logs from public,anon,authenticated;
grant select on public.subscription_plans to anon,authenticated;
grant select on public.profiles,public.organizations,public.organization_members,public.organization_settings,public.subscriptions,public.properties,public.rental_units,public.tenants,public.tenancy_agreements,public.invoices,public.invoice_items,public.payments,public.payment_allocations,public.audit_logs to authenticated;
grant update(full_name) on public.profiles to authenticated;
grant insert(organization_id,name,kind,address,description) on public.properties to authenticated;
grant insert(organization_id,property_id,name,monthly_rent_centavos,capacity) on public.rental_units to authenticated;
commit;
