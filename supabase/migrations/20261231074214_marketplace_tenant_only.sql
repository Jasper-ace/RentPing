begin;
-- The existing application RPCs serialize by applicant and run inside a single
-- transaction. This table-level guard also protects future write paths.
create function private.enforce_tenant_marketplace_application() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.status in ('pending','approved') and exists (
    select 1 from public.organization_members m
    where m.user_id=new.applicant_id and m.role in ('owner','manager')
  ) then
    raise exception 'Landlord accounts cannot apply for rentals';
  end if;
  return new;
end $$;
revoke all on function private.enforce_tenant_marketplace_application() from public,anon,authenticated;

create trigger rental_applications_tenant_only before insert or update of status,applicant_id on public.rental_applications
for each row execute function private.enforce_tenant_marketplace_application();

-- Existing favorite_insert still controls ownership and published availability.
create policy favorite_tenant_only on public.rental_favorites
as restrictive for insert to authenticated with check (
  not exists (
    select 1 from public.organization_members m
    where m.user_id=(select auth.uid()) and m.role in ('owner','manager')
  )
);
commit;
