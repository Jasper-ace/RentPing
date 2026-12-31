-- Persist the account's chosen portal independently of rental memberships.
begin;
alter table public.profiles add column account_portal text check (account_portal in ('tenant','landlord'));
update public.profiles p set account_portal=case
  when exists(select 1 from public.organization_members m where m.user_id=p.id and m.role in ('owner','manager')) then 'landlord'
  when exists(select 1 from public.organization_members m where m.user_id=p.id and m.role='tenant')
    or exists(select 1 from public.tenants t where t.user_id=p.id)
    or exists(select 1 from public.rental_applications a where a.applicant_id=p.id)
    or exists(select 1 from public.rental_favorites f where f.user_id=p.id) then 'tenant'
end;
-- Existing RLS allows a user to read only their own profile. The only client
-- UPDATE grant remains full_name; account_portal cannot be edited directly.
create or replace function private.new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,full_name,account_portal) values(new.id,left(coalesce(new.raw_user_meta_data->>'full_name',''),100),
    case when new.raw_user_meta_data->>'account_portal' in ('tenant','landlord') then new.raw_user_meta_data->>'account_portal' end)
  on conflict do nothing;
  return new;
end $$;

-- OAuth and legacy accounts without a recorded choice can choose once. The
-- role does not confer any access to existing organizations or records.
create function private.claim_account_portal(p_portal text) returns text
language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); chosen text;
begin
  if caller is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Registered account required'; end if;
  if p_portal is null or p_portal not in ('tenant','landlord') then raise exception 'Invalid account portal'; end if;
  select account_portal into chosen from public.profiles where id=caller for update;
  if not found then raise exception 'Profile unavailable'; end if;
  if exists(select 1 from public.organization_members where user_id=caller and role in ('owner','manager')) then return 'landlord'; end if;
  if exists(select 1 from public.organization_members where user_id=caller and role='tenant') then return 'tenant'; end if;
  if chosen is null then
    if exists(select 1 from public.tenants where user_id=caller) or exists(select 1 from public.rental_applications where applicant_id=caller) or exists(select 1 from public.rental_favorites where user_id=caller) then chosen:='tenant'; else chosen:=p_portal; end if;
    update public.profiles set account_portal=chosen where id=caller;
  end if;
  return chosen;
end $$;
revoke all on function private.claim_account_portal(text) from public,anon,authenticated;
grant execute on function private.claim_account_portal(text) to authenticated;
create function public.claim_account_portal(p_portal text) returns text language sql security invoker set search_path='' as $$ select private.claim_account_portal(p_portal); $$;
revoke all on function public.claim_account_portal(text) from public,anon,authenticated;
grant execute on function public.claim_account_portal(text) to authenticated;

-- Guard every privileged RPC inserting a membership, not just the UI. A
-- mismatch rolls back the entire workspace/invitation/application transaction.
create function private.enforce_account_portal_membership() returns trigger
language plpgsql security invoker set search_path='' as $$
declare chosen text; desired text:=case when new.role='tenant' then 'tenant' else 'landlord' end;
begin
  if tg_op='UPDATE' and old.user_id=new.user_id and old.role=new.role then return new; end if;
  select account_portal into chosen from public.profiles where id=new.user_id for update;
  if not found then raise exception 'Profile unavailable'; end if;
  if chosen is not null and chosen<>desired then raise exception 'Account portal does not match membership role'; end if;
  if chosen is null then update public.profiles set account_portal=desired where id=new.user_id; end if;
  return new;
end $$;
revoke all on function private.enforce_account_portal_membership() from public,anon,authenticated;
create trigger enforce_account_portal_membership before insert or update of role,user_id on public.organization_members for each row execute function private.enforce_account_portal_membership();

-- Also prevent a registered landlord who has not created a workspace yet
-- from submitting tenant marketplace applications or saving listings.
create or replace function private.enforce_tenant_marketplace_application() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.status in ('pending','approved') and (exists(select 1 from public.organization_members m where m.user_id=new.applicant_id and m.role in ('owner','manager')) or exists(select 1 from public.profiles p where p.id=new.applicant_id and p.account_portal='landlord')) then
    raise exception 'Landlord accounts cannot apply for rentals';
  end if;
  return new;
end $$;
create policy favorite_registered_tenant_only on public.rental_favorites as restrictive for insert to authenticated with check (not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_portal='landlord'));
commit;
