begin;
create or replace function private.enforce_tenant_marketplace_application() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.status in ('pending','approved') and (exists(select 1 from public.organization_members m where m.user_id=new.applicant_id and m.role in ('owner','manager')) or exists(select 1 from public.profiles p where p.id=new.applicant_id and p.account_portal in ('landlord','admin'))) then
    raise exception 'This account cannot apply for rentals';
  end if;
  return new;
end $$;
alter policy favorite_registered_tenant_only on public.rental_favorites with check(not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_portal in ('landlord','admin')));
create or replace function private.admin_verification_document(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare reviewer uuid:=private.require_platform_admin(); v public.landlord_verifications%rowtype;
begin
  select * into v from public.landlord_verifications where id=p_id;
  if not found or v.status<>'pending' or v.applicant_id=reviewer or v.evidence_deleted_at is not null or exists(select 1 from public.organization_members m where m.organization_id=v.organization_id and m.user_id=reviewer) then raise exception 'Document unavailable' using errcode='42501'; end if;
  insert into public.platform_review_events(request_id,actor_id,action) values(p_id,reviewer,'document_access');
  return v.document_path;
end $$;
commit;
