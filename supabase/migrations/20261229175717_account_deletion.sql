-- Self-service account deletion. Every change is atomic; never accept a user ID
-- from the caller and never remove a workspace with other users or tenant data.
begin;
create function private.delete_own_account(confirmation text) returns void
language plpgsql security definer set search_path='' as $$
declare
  member uuid := auth.uid();
  session_id uuid := (auth.jwt()->>'session_id')::uuid;
  org uuid;
begin
  if member is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
    raise exception 'Authentication required';
  end if;
  if confirmation is distinct from 'DELETE' then
    raise exception 'Confirmation required';
  end if;
  -- Require an existing, newly authenticated session, not just a refreshed JWT.
  if not exists (
    select 1 from auth.sessions s
    where s.id=session_id and s.user_id=member
      and s.created_at >= now() - interval '5 minutes'
      and (s.not_after is null or s.not_after > now())
  ) then raise exception 'Fresh sign-in required'; end if;

  -- Serialize against a concurrent create_workspace call and lock the user's
  -- profile plus their organizations before testing dependent records.
  perform pg_advisory_xact_lock(hashtextextended(member::text,0));
  perform 1 from public.profiles where id=member for update;
  if not found then raise exception 'Account unavailable'; end if;
  perform 1 from public.organizations o
    where exists (select 1 from public.organization_members m
                  where m.organization_id=o.id and m.user_id=member)
    order by o.id for update;
  for org in
    select m.organization_id from public.organization_members m
    where m.user_id=member and m.role='owner'
      and not exists (select 1 from public.organization_members other
                      where other.organization_id=m.organization_id
                        and other.user_id<>member and other.role='owner')
  loop
    if exists (select 1 from public.organization_members m where m.organization_id=org and m.user_id<>member)
       or exists (select 1 from public.tenants t where t.organization_id=org)
    then raise exception 'Shared workspace must be resolved first'; end if;

    -- These workspaces contain only the departing user's setup data. The
    -- explicit RESTRICT foreign keys deliberately make any new dependencies
    -- fail safely rather than cascade into records we didn't inspect.
    delete from public.audit_logs where organization_id=org;
    delete from public.rental_units where organization_id=org;
    delete from public.properties where organization_id=org;
    delete from public.subscriptions where organization_id=org;
    delete from public.organization_settings where organization_id=org;
    delete from public.organization_members where organization_id=org and user_id=member;
    delete from public.organizations where id=org;
  end loop;

  -- Leave shared data in place. Tenant links are set null by their FK.
  update public.audit_logs set actor_id=null where actor_id=member;
  delete from public.organization_members where user_id=member;
  delete from auth.users where id=member;
  if not found then raise exception 'Account unavailable'; end if;
end
$$;
revoke all on function private.delete_own_account(text) from public, anon, authenticated;
grant execute on function private.delete_own_account(text) to authenticated;

create function public.delete_own_account(confirmation text) returns void
language sql security invoker set search_path='' as $$
  select private.delete_own_account(confirmation);
$$;
revoke all on function public.delete_own_account(text) from public, anon, authenticated;
grant execute on function public.delete_own_account(text) to authenticated;
commit;
