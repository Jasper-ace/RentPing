begin;
-- Administrative membership is independent of tenant/landlord membership.
alter table public.profiles drop constraint profiles_account_portal_check;
alter table public.profiles add constraint profiles_account_portal_check check(account_portal in ('landlord','tenant','admin'));
create table private.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table private.platform_admins enable row level security;
revoke all on private.platform_admins from public,anon,authenticated;

create function private.platform_admin_access() returns text
language sql stable security definer set search_path='' as $$
  select case when auth.uid() is null or not exists (
    select 1 from private.platform_admins a join auth.users u on u.id=a.user_id
    where a.user_id=auth.uid() and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until<now())
      and exists(select 1 from auth.sessions s where s.user_id=a.user_id and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
  ) then 'none'
  when auth.jwt()->>'aal'='aal2' and exists(
    select 1 from auth.sessions s join auth.mfa_factors f on f.id=s.factor_id and f.user_id=s.user_id
    where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id' and s.aal='aal2'
      and f.status='verified' and f.factor_type='totp'
  ) then 'ready' else 'mfa_required' end
$$;
revoke all on function private.platform_admin_access() from public,anon,authenticated;
grant execute on function private.platform_admin_access() to authenticated;
create function public.platform_admin_access() returns text language sql stable security invoker set search_path='' as $$ select private.platform_admin_access(); $$;
revoke all on function public.platform_admin_access() from public,anon,authenticated;
grant execute on function public.platform_admin_access() to authenticated;

create function private.require_platform_admin() returns uuid language plpgsql stable security definer set search_path='' as $$
begin
  if private.platform_admin_access()<>'ready' then raise exception 'Access denied' using errcode='42501'; end if;
  return auth.uid();
end $$;
revoke all on function private.require_platform_admin() from public,anon,authenticated;

create table public.landlord_verifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  workspace_name text not null,
  legal_name text not null check(length(trim(legal_name)) between 2 and 100),
  id_type text not null check(id_type in ('passport','drivers_license','national_id','other_government_id')),
  document_path text not null unique,
  status text not null default 'draft' check(status in ('draft','pending','approved','rejected','withdrawn','revoked')),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  decision_note text not null default '' check(length(decision_note)<=1000),
  evidence_deleted_at timestamptz
);
create unique index landlord_verification_active_idx on public.landlord_verifications(organization_id) where status in ('draft','pending','approved');
create index landlord_verification_org_idx on public.landlord_verifications(organization_id,created_at desc);
create index landlord_verification_applicant_idx on public.landlord_verifications(applicant_id);
create index landlord_verification_reviewer_idx on public.landlord_verifications(reviewed_by);
create index landlord_verification_queue_idx on public.landlord_verifications(status,submitted_at desc);
alter table public.landlord_verifications enable row level security;
revoke all on public.landlord_verifications from anon,authenticated;
grant select on public.landlord_verifications to authenticated;
create policy landlord_verification_read on public.landlord_verifications for select to authenticated using(applicant_id=(select auth.uid()) or (select private.platform_admin_access())='ready');

create table public.platform_review_events (
  id bigint generated always as identity primary key,
  request_id uuid references public.landlord_verifications(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null check(action in ('submitted','document_access','approved','rejected','withdrawn','revoked','evidence_deleted')),
  created_at timestamptz not null default now()
);
create index platform_events_request_idx on public.platform_review_events(request_id,created_at desc);
create index platform_events_actor_idx on public.platform_review_events(actor_id,created_at desc);
alter table public.platform_review_events enable row level security;
revoke all on public.platform_review_events from anon,authenticated;
grant select on public.platform_review_events to authenticated;
create policy platform_events_admin_read on public.platform_review_events for select to authenticated using((select private.platform_admin_access())='ready');

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('landlord-verification','landlord-verification',false,2097152,array['image/jpeg','image/png']);

-- Access is tied to an exact object path recorded by an authorized request.
-- Admin reads of pending evidence require a recently logged access event.
create function private.verification_storage_access(p_path text,p_operation text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.landlord_verifications v where v.document_path=p_path and (
    (p_operation='insert' and v.status='draft' and v.applicant_id=auth.uid() and private.is_owner(v.organization_id))
    or (p_operation='select' and v.applicant_id=auth.uid())
    or (p_operation='select' and private.platform_admin_access()='ready' and (
      v.status in ('approved','rejected','revoked','withdrawn') or
      (v.status='pending' and exists(select 1 from public.platform_review_events e where e.request_id=v.id and e.actor_id=auth.uid() and e.action='document_access' and e.created_at>now()-interval '2 minutes'))
    ))
    or (p_operation='delete' and v.status in ('draft','approved','rejected','withdrawn','revoked') and
      (v.applicant_id=auth.uid() or private.platform_admin_access()='ready'))
  ))
$$;
revoke all on function private.verification_storage_access(text,text) from public,anon,authenticated;
grant execute on function private.verification_storage_access(text,text) to authenticated;
create policy verification_object_insert on storage.objects for insert to authenticated with check(bucket_id='landlord-verification' and private.verification_storage_access(name,'insert'));
create policy verification_object_read on storage.objects for select to authenticated using(bucket_id='landlord-verification' and private.verification_storage_access(name,'select'));
create policy verification_object_delete on storage.objects for delete to authenticated using(bucket_id='landlord-verification' and private.verification_storage_access(name,'delete'));

create function private.begin_landlord_verification(p_org uuid,p_legal_name text,p_id_type text,p_extension text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); rid uuid:=gen_random_uuid(); location text; org_name text;
begin
  if caller is null or not private.is_owner(p_org) or not exists(select 1 from auth.users u where u.id=caller and u.email_confirmed_at is not null) then raise exception 'Access denied' using errcode='42501'; end if;
  if p_legal_name is null or length(trim(p_legal_name)) not between 2 and 100 or p_id_type not in ('passport','drivers_license','national_id','other_government_id') or p_extension not in ('jpg','png') then raise exception 'Invalid details'; end if;
  select name into org_name from public.organizations where id=p_org for update;
  if exists(select 1 from public.landlord_verifications v where v.organization_id=p_org and (v.status in ('draft','pending','approved') or v.evidence_deleted_at is null)) then raise exception 'Resolve the existing request first'; end if;
  location:=caller::text||'/'||rid::text||'.'||p_extension;
  insert into public.landlord_verifications(id,organization_id,applicant_id,workspace_name,legal_name,id_type,document_path)
  values(rid,p_org,caller,org_name,trim(p_legal_name),p_id_type,location);
  return jsonb_build_object('id',rid,'path',location);
end $$;
create function private.submit_landlord_verification(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v public.landlord_verifications%rowtype;
begin
  select * into v from public.landlord_verifications where id=p_id for update;
  if not found or v.applicant_id is distinct from auth.uid() or not private.is_owner(v.organization_id) or v.status<>'draft' then raise exception 'Access denied' using errcode='42501'; end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='landlord-verification' and o.name=v.document_path) then raise exception 'Document required'; end if;
  update public.landlord_verifications set status='pending',submitted_at=now() where id=p_id;
  insert into public.platform_review_events(request_id,actor_id,action) values(p_id,auth.uid(),'submitted');
end $$;
create function private.withdraw_landlord_verification(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare v public.landlord_verifications%rowtype;
begin
  select * into v from public.landlord_verifications where id=p_id for update;
  if not found or v.applicant_id is distinct from auth.uid() or v.status not in ('draft','pending') then raise exception 'Access denied' using errcode='42501'; end if;
  update public.landlord_verifications set status='withdrawn',reviewed_at=now() where id=p_id;
  insert into public.platform_review_events(request_id,actor_id,action) values(p_id,auth.uid(),'withdrawn');
  return v.document_path;
end $$;
-- Log each document access before issuing a short-lived RLS permission.
create function private.admin_verification_document(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare reviewer uuid:=private.require_platform_admin(); v public.landlord_verifications%rowtype;
begin
  select * into v from public.landlord_verifications where id=p_id;
  if not found or v.status<>'pending' or v.applicant_id=reviewer or v.evidence_deleted_at is not null then raise exception 'Document unavailable' using errcode='42501'; end if;
  insert into public.platform_review_events(request_id,actor_id,action) values(p_id,reviewer,'document_access');
  return v.document_path;
end $$;
create function private.review_landlord_verification(p_id uuid,p_decision text,p_note text) returns text
language plpgsql security definer set search_path='' as $$
declare reviewer uuid:=private.require_platform_admin(); v public.landlord_verifications%rowtype;
begin
  select * into v from public.landlord_verifications where id=p_id for update;
  if not found or v.applicant_id=reviewer or exists(select 1 from public.organization_members m where m.organization_id=v.organization_id and m.user_id=reviewer) then raise exception 'Access denied' using errcode='42501'; end if;
  if p_decision is null or not ((v.status='pending' and p_decision in ('approved','rejected')) or (v.status='approved' and p_decision='revoked')) then raise exception 'Request is no longer reviewable'; end if;
  if length(coalesce(p_note,''))>1000 or (p_decision in ('rejected','revoked') and length(trim(coalesce(p_note,'')))<3) then raise exception 'Decision reason required'; end if;
  if p_decision='approved' and (not exists(select 1 from public.platform_review_events e where e.request_id=v.id and e.actor_id=reviewer and e.action='document_access') or not exists(select 1 from storage.objects o where o.bucket_id='landlord-verification' and o.name=v.document_path)) then raise exception 'Review evidence first'; end if;
  update public.landlord_verifications set status=p_decision,reviewed_at=now(),reviewed_by=reviewer,decision_note=trim(coalesce(p_note,'')) where id=p_id;
  insert into public.platform_review_events(request_id,actor_id,action) values(p_id,reviewer,p_decision);
  return v.document_path;
end $$;
create function private.mark_verification_evidence_deleted(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v public.landlord_verifications%rowtype;
begin
  select * into v from public.landlord_verifications where id=p_id for update;
  if not found or (v.applicant_id is distinct from auth.uid() and private.platform_admin_access()<>'ready') or v.status not in ('approved','rejected','withdrawn','revoked') then raise exception 'Access denied' using errcode='42501'; end if;
  if exists(select 1 from storage.objects o where o.bucket_id='landlord-verification' and o.name=v.document_path) then raise exception 'Document still present'; end if;
  if v.evidence_deleted_at is null then
    update public.landlord_verifications set evidence_deleted_at=now() where id=p_id;
    insert into public.platform_review_events(request_id,actor_id,action) values(p_id,auth.uid(),'evidence_deleted');
  end if;
end $$;
-- Privileged helpers live in a non-exposed schema. Expose only invoker wrappers.
create function public.begin_landlord_verification(p_org uuid,p_legal_name text,p_id_type text,p_extension text) returns jsonb language sql security invoker set search_path='' as $$select private.begin_landlord_verification(p_org,p_legal_name,p_id_type,p_extension)$$;
create function public.submit_landlord_verification(p_id uuid) returns void language sql security invoker set search_path='' as $$select private.submit_landlord_verification(p_id)$$;
create function public.withdraw_landlord_verification(p_id uuid) returns text language sql security invoker set search_path='' as $$select private.withdraw_landlord_verification(p_id)$$;
create function public.admin_verification_document(p_id uuid) returns text language sql security invoker set search_path='' as $$select private.admin_verification_document(p_id)$$;
create function public.review_landlord_verification(p_id uuid,p_decision text,p_note text) returns text language sql security invoker set search_path='' as $$select private.review_landlord_verification(p_id,p_decision,p_note)$$;
create function public.mark_verification_evidence_deleted(p_id uuid) returns void language sql security invoker set search_path='' as $$select private.mark_verification_evidence_deleted(p_id)$$;
do $$declare f text; s text; begin foreach f in array array['begin_landlord_verification(uuid,text,text,text)','submit_landlord_verification(uuid)','withdraw_landlord_verification(uuid)','admin_verification_document(uuid)','review_landlord_verification(uuid,text,text)','mark_verification_evidence_deleted(uuid)'] loop
  foreach s in array array['private','public'] loop
    execute format('revoke all on function %I.%s from public,anon,authenticated',s,f);
    execute format('grant execute on function %I.%s to authenticated',s,f);
  end loop;
end loop;end $$;

create function private.platform_admin_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.require_platform_admin();
  return jsonb_build_object(
    'accounts',(select count(*) from public.profiles where account_portal is distinct from 'admin'),
    'landlords',(select count(*) from public.profiles where account_portal='landlord'),
    'tenants',(select count(*) from public.profiles where account_portal='tenant'),
    'workspaces',(select count(*) from public.organizations where status='active'),
    'properties',(select count(*) from public.properties where archived_at is null),
    'units',(select count(*) from public.rental_units where archived_at is null),
    'listings',(select count(*) from public.rental_listings where published_at is not null),
    'pending',(select count(*) from public.landlord_verifications where status='pending'),
    'verified',(select count(*) from public.landlord_verifications v where v.status='approved' and exists(select 1 from public.organization_members m where m.organization_id=v.organization_id and m.user_id=v.applicant_id and m.role='owner'))
  );
end $$;
create function private.platform_admin_landlords(p_search text,p_offset int) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.require_platform_admin();
  return coalesce((select jsonb_agg(to_jsonb(items)) from (
    select o.id,o.name,o.status,o.created_at,p.full_name,u.email,
      coalesce((select v.status from public.landlord_verifications v where v.organization_id=o.id and v.applicant_id=m.user_id order by v.created_at desc limit 1),'unverified') as verification_status,
      (select count(*) from public.properties pr where pr.organization_id=o.id and pr.archived_at is null) as properties,
      (select count(*) from public.rental_units ru where ru.organization_id=o.id and ru.archived_at is null) as units
    from public.organizations o join public.organization_members m on m.organization_id=o.id and m.role='owner'
    join public.profiles p on p.id=m.user_id join auth.users u on u.id=m.user_id
    where strpos(lower(o.name||' '||p.full_name||' '||coalesce(u.email,'')),lower(left(coalesce(p_search,''),120)))>0
    order by o.created_at desc,o.id,m.user_id limit 26 offset greatest(0,coalesce(p_offset,0))
  ) items),'[]'::jsonb);
end $$;
create function public.platform_admin_overview() returns jsonb language sql stable security invoker set search_path='' as $$select private.platform_admin_overview()$$;
create function public.platform_admin_landlords(p_search text,p_offset int) returns jsonb language sql stable security invoker set search_path='' as $$select private.platform_admin_landlords(p_search,p_offset)$$;
do $$declare f text; s text; begin foreach f in array array['platform_admin_overview()','platform_admin_landlords(text,int)'] loop
  foreach s in array array['private','public'] loop
    execute format('revoke all on function %I.%s from public,anon,authenticated',s,f);
    execute format('grant execute on function %I.%s to authenticated',s,f);
  end loop;
end loop;end $$;

-- Public listings reveal only a badge, never applicant details or documents.
create function private.verified_marketplace_listing_ids(p_ids uuid[]) returns uuid[]
language sql stable security definer set search_path='' as $$
select coalesce(array_agg(l.id),'{}'::uuid[]) from public.rental_listings l
join public.organizations o on o.id=l.organization_id and o.status='active'
where l.id=any(p_ids[1:50]) and l.published_at is not null and exists(
  select 1 from public.landlord_verifications v join public.organization_members m on m.organization_id=v.organization_id and m.user_id=v.applicant_id and m.role='owner'
  where v.organization_id=l.organization_id and v.status='approved'
)$$;
create function public.verified_marketplace_listing_ids(p_ids uuid[]) returns uuid[] language sql stable security invoker set search_path='' as $$select private.verified_marketplace_listing_ids(p_ids)$$;
revoke all on function private.verified_marketplace_listing_ids(uuid[]), public.verified_marketplace_listing_ids(uuid[]) from public,anon,authenticated;
grant usage on schema private to anon;
grant execute on function private.verified_marketplace_listing_ids(uuid[]), public.verified_marketplace_listing_ids(uuid[]) to anon,authenticated;
commit;
