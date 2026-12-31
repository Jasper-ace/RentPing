begin;

alter table public.tenancy_agreements add column advance_centavos bigint not null default 0 check(advance_centavos>=0);
create table public.rental_listings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  unit_id uuid not null unique,
  title text not null check(length(trim(title)) between 4 and 100),
  location text not null check(length(trim(location)) between 2 and 120),
  description text not null check(length(trim(description)) between 10 and 2000),
  deposit_centavos bigint not null default 0 check(deposit_centavos between 0 and 999999999999),
  advance_centavos bigint not null default 0 check(advance_centavos between 0 and 999999999999),
  due_day smallint not null default 1 check(due_day between 1 and 28),
  photo_paths text[] not null default '{}' check(cardinality(photo_paths)<=5 and array_position(photo_paths,null) is null),
  published_at timestamptz,
  created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
  unique(organization_id,id),
  foreign key(organization_id,unit_id) references public.rental_units(organization_id,id) on delete cascade
);
create index rental_listings_org_idx on public.rental_listings(organization_id);
create index rental_listings_public_idx on public.rental_listings(published_at desc,id) where published_at is not null;
create trigger rental_listings_touch before update on public.rental_listings for each row execute function private.touch_updated_at();

create table public.rental_applications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  listing_id uuid not null,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  applicant_name text not null,
  applicant_email text not null,
  title text not null, location text not null,
  starts_on date not null, due_day smallint not null check(due_day between 1 and 28),
  monthly_rent_centavos bigint not null check(monthly_rent_centavos>=0),
  deposit_centavos bigint not null check(deposit_centavos>=0),
  advance_centavos bigint not null check(advance_centavos>=0),
  note text not null default '' check(length(note)<=1000),
  status text not null default 'pending' check(status in ('pending','approved','declined','withdrawn')),
  decision_note text not null default '' check(length(decision_note)<=1000),
  lease_id uuid,
  created_at timestamptz not null default now(), resolved_at timestamptz,
  foreign key(organization_id,listing_id) references public.rental_listings(organization_id,id) on delete cascade,
  foreign key(organization_id,lease_id) references public.tenancy_agreements(organization_id,id),
  check((status='approved')=(lease_id is not null)),
  check((status='pending')=(resolved_at is null))
);
create unique index rental_application_pending_idx on public.rental_applications(listing_id,applicant_id) where status='pending';
create index rental_applications_org_idx on public.rental_applications(organization_id,created_at desc);
create index rental_applications_applicant_idx on public.rental_applications(applicant_id,created_at desc);
create index rental_applications_lease_idx on public.rental_applications(organization_id,lease_id) where lease_id is not null;
create index rental_applications_listing_idx on public.rental_applications(organization_id,listing_id);

create table public.rental_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid not null references public.rental_listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,listing_id)
);
create index rental_favorites_listing_idx on public.rental_favorites(listing_id);

alter table public.rental_listings enable row level security;
alter table public.rental_applications enable row level security;
alter table public.rental_favorites enable row level security;
revoke all on public.rental_listings,public.rental_applications,public.rental_favorites from public,anon,authenticated;
grant select on public.rental_listings,public.rental_applications to authenticated;
grant select,insert,delete on public.rental_favorites to authenticated;
create policy listing_owner_read on public.rental_listings for select to authenticated using(private.is_owner(organization_id));
create policy application_participant_read on public.rental_applications for select to authenticated using(applicant_id=(select auth.uid()) or private.is_owner(organization_id));
create policy favorite_read on public.rental_favorites for select to authenticated using(user_id=(select auth.uid()));
create policy favorite_delete on public.rental_favorites for delete to authenticated using(user_id=(select auth.uid()));

-- The unit is authoritative. Future bookings reserve capacity too; a deleted/disabled
-- unit or suspended workspace cannot appear in the public catalog.
create function private.marketplace_slots(p_org uuid,p_unit uuid) returns integer
language sql stable security definer set search_path='' as $$
  select coalesce((select greatest(0,u.capacity-(select count(*)::integer from public.tenancy_agreements a
    where a.organization_id=p_org and a.unit_id=p_unit and a.status='active' and a.leave_status<>'approved'
      and (a.ends_on is null or a.ends_on>=(now() at time zone 'Asia/Manila')::date)))
    from public.rental_units u join public.properties p on p.id=u.property_id and p.organization_id=u.organization_id
    join public.organizations o on o.id=u.organization_id and o.status='active'
    where u.id=p_unit and u.organization_id=p_org and u.archived_at is null and p.archived_at is null and u.status in ('available','occupied')),0);
$$;
create function private.marketplace_listing_visible(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.rental_listings l where l.id=p_id and l.published_at is not null
    and private.marketplace_slots(l.organization_id,l.unit_id)>0);
$$;
create policy favorite_insert on public.rental_favorites for insert to authenticated with check(user_id=(select auth.uid()) and private.marketplace_listing_visible(listing_id));

-- Only explicitly public columns are ever exposed to anonymous visitors.
create function private.browse_marketplace(p_id uuid,p_search text,p_kind text,p_min bigint,p_max bigint,p_amenity text,p_saved boolean,p_offset integer,p_limit integer) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.published_at desc,q.id),'[]'::jsonb) from (
    select l.id,l.title,l.location,l.description,l.deposit_centavos,l.advance_centavos,l.due_day,l.photo_paths,l.published_at,
      p.kind::text as kind,u.monthly_rent_centavos,u.capacity,u.amenities,o.name as landlord_name,
      private.marketplace_slots(l.organization_id,l.unit_id) as available_slots
    from public.rental_listings l join public.rental_units u on u.id=l.unit_id and u.organization_id=l.organization_id
      join public.properties p on p.id=u.property_id and p.organization_id=u.organization_id
      join public.organizations o on o.id=l.organization_id
    where l.published_at is not null and private.marketplace_slots(l.organization_id,l.unit_id)>0
      and (p_id is null or l.id=p_id)
      and (coalesce(p_search,'')='' or strpos(lower(l.title||' '||l.location||' '||l.description),lower(left(p_search,120)))>0)
      and (coalesce(p_kind,'')='' or p.kind::text=p_kind)
      and (p_min is null or u.monthly_rent_centavos>=p_min) and (p_max is null or u.monthly_rent_centavos<=p_max)
      and (coalesce(p_amenity,'')='' or p_amenity=any(u.amenities))
      and (not coalesce(p_saved,false) or exists(select 1 from public.rental_favorites f where f.listing_id=l.id and f.user_id=auth.uid()))
    order by l.published_at desc,l.id
    limit least(greatest(coalesce(p_limit,25),1),51) offset least(greatest(coalesce(p_offset,0),0),10000)
  ) q;
$$;

create function private.save_marketplace_listing(p_org uuid,p_unit uuid,p_title text,p_location text,p_description text,p_deposit bigint,p_advance bigint,p_due_day smallint) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if auth.uid() is null or not private.is_owner(p_org) then raise exception 'Listing not authorized'; end if;
  perform 1 from public.organizations where id=p_org and status='active' for update;
  if not found or not private.is_owner(p_org) then raise exception 'Listing not authorized'; end if;
  perform 1 from public.rental_units u join public.properties p on p.id=u.property_id and p.organization_id=u.organization_id
    where u.id=p_unit and u.organization_id=p_org and u.archived_at is null and p.archived_at is null for update of u;
  if not found then raise exception 'Rental unit unavailable'; end if;
  insert into public.rental_listings(organization_id,unit_id,title,location,description,deposit_centavos,advance_centavos,due_day)
    values(p_org,p_unit,trim(p_title),trim(p_location),trim(p_description),p_deposit,p_advance,p_due_day)
  on conflict(unit_id) do update set title=excluded.title,location=excluded.location,description=excluded.description,
    deposit_centavos=excluded.deposit_centavos,advance_centavos=excluded.advance_centavos,due_day=excluded.due_day
    where rental_listings.organization_id=p_org
  returning id into result;
  return result;
end $$;

create function private.publish_marketplace_listing(p_org uuid,p_listing uuid,p_publish boolean) returns void
language plpgsql security definer set search_path='' as $$
declare l public.rental_listings%rowtype;
begin
  if auth.uid() is null or not private.is_owner(p_org) then raise exception 'Listing not authorized'; end if;
  perform 1 from public.organizations where id=p_org and status='active' for update;
  if not found or not private.is_owner(p_org) then raise exception 'Listing not authorized'; end if;
  select * into l from public.rental_listings where organization_id=p_org and id=p_listing for update;
  if not found then raise exception 'Listing unavailable'; end if;
  if p_publish and private.marketplace_slots(p_org,l.unit_id)<=0 then raise exception 'Rental unit is full or unavailable'; end if;
  update public.rental_listings set published_at=case when p_publish then coalesce(published_at,now()) else null end where id=p_listing;
end $$;

-- Private image bucket. Readers can access only photos attached to currently
-- visible listings; owners can manage their own draft photos.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('rental-listing-photos','rental-listing-photos',false,2097152,array['image/jpeg','image/png','image/webp']);
create function private.marketplace_photo_owner(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.rental_listings l
    where l.id::text=split_part(p_path,'/',1) and private.is_owner(l.organization_id));
$$;
create function private.marketplace_photo_read(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.marketplace_photo_owner(p_path) or exists(select 1 from public.rental_listings l
    where l.id::text=split_part(p_path,'/',1) and p_path=any(l.photo_paths) and private.marketplace_listing_visible(l.id));
$$;
create function private.marketplace_photo_upload(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
  select p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
    and private.marketplace_photo_owner(p_path)
    and (select count(*) from storage.objects s where s.bucket_id='rental-listing-photos' and split_part(s.name,'/',1)=split_part(p_path,'/',1))<5;
$$;
create policy marketplace_photo_select on storage.objects for select to anon,authenticated using(bucket_id='rental-listing-photos' and private.marketplace_photo_read(name));
create policy marketplace_photo_insert on storage.objects for insert to authenticated with check(bucket_id='rental-listing-photos' and private.marketplace_photo_upload(name));
create policy marketplace_photo_delete on storage.objects for delete to authenticated using(bucket_id='rental-listing-photos' and private.marketplace_photo_owner(name));
create function private.change_marketplace_photo(p_org uuid,p_listing uuid,p_path text,p_add boolean) returns void
language plpgsql security definer set search_path='' as $$
declare l public.rental_listings%rowtype;
begin
  if auth.uid() is null or not private.is_owner(p_org) or split_part(p_path,'/',1)<>p_listing::text then raise exception 'Photo not authorized'; end if;
  select * into l from public.rental_listings where id=p_listing and organization_id=p_org for update;
  if not found then raise exception 'Listing unavailable'; end if;
  if p_add then
    if cardinality(l.photo_paths)>=5 or not exists(select 1 from storage.objects where bucket_id='rental-listing-photos' and name=p_path) then raise exception 'Photo unavailable or limit reached'; end if;
    if not p_path=any(l.photo_paths) then update public.rental_listings set photo_paths=array_append(photo_paths,p_path) where id=p_listing; end if;
  else
    update public.rental_listings set photo_paths=array_remove(photo_paths,p_path) where id=p_listing;
  end if;
end $$;

-- An application consents to the displayed rent and move-in terms before
-- approval. No billing or payment is triggered by submitting or accepting.
create function private.apply_marketplace_listing(p_listing uuid,p_start date,p_note text,p_rent bigint,p_deposit bigint,p_advance bigint,p_due_day smallint) returns uuid
language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); org uuid; l public.rental_listings%rowtype; rent bigint; person_email text; person_name text; result uuid; today date:=(now() at time zone 'Asia/Manila')::date;
begin
  if caller is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Verified account required'; end if;
  select lower(email) into person_email from auth.users where id=caller and email_confirmed_at is not null;
  if not found or person_email is null then raise exception 'Verified email required'; end if;
  if p_start is null or p_start<today or p_start>today+365 or length(coalesce(p_note,''))>1000 then raise exception 'Invalid application details'; end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
  select full_name into person_name from public.profiles where id=caller for update;
  if not found then raise exception 'Account unavailable'; end if;
  select organization_id into org from public.rental_listings where id=p_listing and published_at is not null;
  if not found then raise exception 'Listing unavailable'; end if;
  perform 1 from public.organizations where id=org and status='active' for update;
  if not found then raise exception 'Listing unavailable'; end if;
  select * into l from public.rental_listings where id=p_listing and organization_id=org and published_at is not null for update;
  if not found or private.marketplace_slots(org,l.unit_id)<=0 then raise exception 'Listing unavailable'; end if;
  if exists(select 1 from public.organization_members m where m.organization_id=org and m.user_id=caller and m.role<>'tenant') then raise exception 'Cannot apply to your own workspace'; end if;
  if exists(select 1 from public.tenants t join public.tenancy_agreements a on a.tenant_id=t.id and a.organization_id=t.organization_id where t.organization_id=org and t.user_id=caller and a.status='active' and (a.ends_on is null or a.ends_on>=p_start)) then raise exception 'Already has an active rental'; end if;
  select monthly_rent_centavos into rent from public.rental_units where id=l.unit_id;
  if rent is distinct from p_rent or l.deposit_centavos is distinct from p_deposit or l.advance_centavos is distinct from p_advance or l.due_day is distinct from p_due_day then raise exception 'Listing terms changed'; end if;
  if exists(select 1 from public.rental_applications where applicant_id=caller and listing_id=p_listing and status='pending') then raise exception 'Application already pending'; end if;
  if (select count(*) from public.rental_applications where applicant_id=caller and created_at>now()-interval '24 hours')>=20 then raise exception 'Application daily limit reached'; end if;
  insert into public.rental_applications(organization_id,listing_id,applicant_id,applicant_name,applicant_email,title,location,starts_on,due_day,monthly_rent_centavos,deposit_centavos,advance_centavos,note)
    values(org,p_listing,caller,person_name,person_email,l.title,l.location,p_start,l.due_day,rent,l.deposit_centavos,l.advance_centavos,trim(coalesce(p_note,''))) returning id into result;
  return result;
end $$;

create function private.withdraw_marketplace_application(p_application uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Application not authorized'; end if;
  update public.rental_applications set status='withdrawn',resolved_at=now()
    where id=p_application and applicant_id=auth.uid() and status='pending';
  if not found then raise exception 'Application no longer pending'; end if;
end $$;

create function private.resolve_marketplace_application(p_org uuid,p_application uuid,p_decision text,p_note text) returns void
language plpgsql security definer set search_path='' as $$
declare app public.rental_applications%rowtype; l public.rental_listings%rowtype; u public.rental_units%rowtype; applicant uuid; tenant_key uuid; lease_key uuid;
  verified_email text; profile_name text; today date:=(now() at time zone 'Asia/Manila')::date;
begin
  if auth.uid() is null or not private.is_owner(p_org) then raise exception 'Application not authorized'; end if;
  if p_decision is null or p_decision not in ('approved','declined') or length(coalesce(p_note,''))>1000 then raise exception 'Invalid decision'; end if;
  select applicant_id into applicant from public.rental_applications where id=p_application and organization_id=p_org and status='pending';
  if not found then raise exception 'Application no longer pending'; end if;
  -- Match invitation/account-deletion lock order, and recheck the decision after locking.
  perform pg_advisory_xact_lock(hashtextextended(applicant::text,0));
  select full_name into profile_name from public.profiles where id=applicant for update;
  if not found then raise exception 'Applicant unavailable'; end if;
  perform 1 from public.organizations where id=p_org and status='active' for update;
  if not found or not private.is_owner(p_org) then raise exception 'Application not authorized'; end if;
  select * into app from public.rental_applications where id=p_application and organization_id=p_org and status='pending' for update;
  if not found then raise exception 'Application no longer pending'; end if;
  if p_decision='declined' then
    update public.rental_applications set status='declined',decision_note=trim(coalesce(p_note,'')),resolved_at=now() where id=app.id;
    return;
  end if;
  select lower(email) into verified_email from auth.users where id=applicant and email_confirmed_at is not null;
  if not found or verified_email is distinct from app.applicant_email then raise exception 'Applicant email changed'; end if;
  select * into l from public.rental_listings where organization_id=p_org and id=app.listing_id and published_at is not null for update;
  if not found or private.marketplace_slots(p_org,l.unit_id)<=0 then raise exception 'Rental unit is full or unavailable'; end if;
  select * into u from public.rental_units where id=l.unit_id and organization_id=p_org and archived_at is null for update;
  if not found then raise exception 'Rental unit unavailable'; end if;
  if app.starts_on<today then raise exception 'Move-in date has passed'; end if;
  if u.monthly_rent_centavos<>app.monthly_rent_centavos or l.deposit_centavos<>app.deposit_centavos or l.advance_centavos<>app.advance_centavos or l.due_day<>app.due_day or l.title<>app.title or l.location<>app.location then raise exception 'Listing terms changed'; end if;
  if exists(select 1 from public.organization_members where organization_id=p_org and user_id=applicant and role<>'tenant') then raise exception 'Applicant has a different workspace role'; end if;
  select id into tenant_key from public.tenants where organization_id=p_org and user_id=applicant and archived_at is null;
  if tenant_key is null then
    if exists(select 1 from public.tenants where organization_id=p_org and (lower(email)=verified_email or user_id=applicant)) then raise exception 'Existing tenant record requires landlord assistance'; end if;
    insert into public.tenants(organization_id,user_id,full_name,email) values(p_org,applicant,profile_name,verified_email) returning id into tenant_key;
  end if;
  if exists(select 1 from public.tenancy_agreements a where a.organization_id=p_org and a.tenant_id=tenant_key and a.status='active' and (a.ends_on is null or a.ends_on>=app.starts_on)) then raise exception 'Applicant already has an active rental'; end if;
  insert into public.organization_members(organization_id,user_id,role) values(p_org,applicant,'tenant') on conflict(organization_id,user_id) do nothing;
  insert into public.tenancy_agreements(organization_id,tenant_id,unit_id,starts_on,due_day,monthly_rent_centavos,deposit_centavos,advance_centavos)
    values(p_org,tenant_key,u.id,app.starts_on,app.due_day,app.monthly_rent_centavos,app.deposit_centavos,app.advance_centavos) returning id into lease_key;
  update public.rental_units set status='occupied' where id=u.id and organization_id=p_org;
  update public.rental_applications set status='approved',decision_note=trim(coalesce(p_note,'')),resolved_at=now(),lease_id=lease_key where id=app.id;
  insert into public.audit_logs(organization_id,actor_id,action,target_id) values(p_org,auth.uid(),'marketplace.application_approved',lease_key);
end $$;

create function public.browse_marketplace(p_id uuid default null,p_search text default '',p_kind text default '',p_min bigint default null,p_max bigint default null,p_amenity text default '',p_saved boolean default false,p_offset integer default 0,p_limit integer default 25) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.browse_marketplace(p_id,p_search,p_kind,p_min,p_max,p_amenity,p_saved,p_offset,p_limit); $$;
create function public.save_marketplace_listing(p_org uuid,p_unit uuid,p_title text,p_location text,p_description text,p_deposit bigint,p_advance bigint,p_due_day smallint) returns uuid
language sql security invoker set search_path='' as $$ select private.save_marketplace_listing(p_org,p_unit,p_title,p_location,p_description,p_deposit,p_advance,p_due_day); $$;
create function public.publish_marketplace_listing(p_org uuid,p_listing uuid,p_publish boolean) returns void
language sql security invoker set search_path='' as $$ select private.publish_marketplace_listing(p_org,p_listing,p_publish); $$;
create function public.change_marketplace_photo(p_org uuid,p_listing uuid,p_path text,p_add boolean) returns void
language sql security invoker set search_path='' as $$ select private.change_marketplace_photo(p_org,p_listing,p_path,p_add); $$;
create function public.apply_marketplace_listing(p_listing uuid,p_start date,p_note text,p_rent bigint,p_deposit bigint,p_advance bigint,p_due_day smallint) returns uuid
language sql security invoker set search_path='' as $$ select private.apply_marketplace_listing(p_listing,p_start,p_note,p_rent,p_deposit,p_advance,p_due_day); $$;
create function public.withdraw_marketplace_application(p_application uuid) returns void
language sql security invoker set search_path='' as $$ select private.withdraw_marketplace_application(p_application); $$;
create function public.resolve_marketplace_application(p_org uuid,p_application uuid,p_decision text,p_note text) returns void
language sql security invoker set search_path='' as $$ select private.resolve_marketplace_application(p_org,p_application,p_decision,p_note); $$;

-- Explicitly limit every function. Public wrappers are invoker functions;
-- definer helpers are private and check ownership before elevated operations.
revoke all on function private.marketplace_slots(uuid,uuid),private.marketplace_listing_visible(uuid),private.marketplace_photo_owner(text),private.marketplace_photo_read(text),private.marketplace_photo_upload(text),
 private.browse_marketplace(uuid,text,text,bigint,bigint,text,boolean,integer,integer),public.browse_marketplace(uuid,text,text,bigint,bigint,text,boolean,integer,integer),
 private.save_marketplace_listing(uuid,uuid,text,text,text,bigint,bigint,smallint),public.save_marketplace_listing(uuid,uuid,text,text,text,bigint,bigint,smallint),
 private.publish_marketplace_listing(uuid,uuid,boolean),public.publish_marketplace_listing(uuid,uuid,boolean),
 private.change_marketplace_photo(uuid,uuid,text,boolean),public.change_marketplace_photo(uuid,uuid,text,boolean),
 private.apply_marketplace_listing(uuid,date,text,bigint,bigint,bigint,smallint),public.apply_marketplace_listing(uuid,date,text,bigint,bigint,bigint,smallint),
 private.withdraw_marketplace_application(uuid),public.withdraw_marketplace_application(uuid),
 private.resolve_marketplace_application(uuid,uuid,text,text),public.resolve_marketplace_application(uuid,uuid,text,text) from public,anon,authenticated;
-- Invoker wrapper needs USAGE on private, and anonymous photo policy helper is
-- limited to public objects; no private tables are granted.
grant usage on schema private to anon;
grant execute on function private.browse_marketplace(uuid,text,text,bigint,bigint,text,boolean,integer,integer),public.browse_marketplace(uuid,text,text,bigint,bigint,text,boolean,integer,integer),private.marketplace_photo_read(text) to anon,authenticated;
grant execute on function private.marketplace_photo_owner(text),private.marketplace_photo_upload(text),private.marketplace_listing_visible(uuid),
 private.save_marketplace_listing(uuid,uuid,text,text,text,bigint,bigint,smallint),public.save_marketplace_listing(uuid,uuid,text,text,text,bigint,bigint,smallint),
 private.publish_marketplace_listing(uuid,uuid,boolean),public.publish_marketplace_listing(uuid,uuid,boolean),
 private.change_marketplace_photo(uuid,uuid,text,boolean),public.change_marketplace_photo(uuid,uuid,text,boolean),
 private.apply_marketplace_listing(uuid,date,text,bigint,bigint,bigint,smallint),public.apply_marketplace_listing(uuid,date,text,bigint,bigint,bigint,smallint),
 private.withdraw_marketplace_application(uuid),public.withdraw_marketplace_application(uuid),
 private.resolve_marketplace_application(uuid,uuid,text,text),public.resolve_marketplace_application(uuid,uuid,text,text) to authenticated;
commit;
