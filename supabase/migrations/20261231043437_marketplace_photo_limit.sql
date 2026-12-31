begin;
-- 5 MiB per photo; preserve the private bucket and its MIME allowlist.
update storage.buckets set file_size_limit=5242880 where id='rental-listing-photos';

-- Direct signed uploads must satisfy metadata, path and quota checks before
-- attachment. Preserve the original RPC signature for existing deployments.
create or replace function private.change_marketplace_photo(p_org uuid,p_listing uuid,p_path text,p_add boolean) returns void
language plpgsql security definer set search_path='' as $$
declare l public.rental_listings%rowtype;
begin
  if auth.uid() is null or not private.is_owner(p_org) or p_path is null
    or split_part(p_path,'/',1)<>p_listing::text or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
    then raise exception 'Photo not authorized'; end if;
  select * into l from public.rental_listings where id=p_listing and organization_id=p_org for update;
  if not found then raise exception 'Listing unavailable'; end if;
  if p_add then
    if p_path=any(l.photo_paths) then return; end if;
    if cardinality(l.photo_paths)>=5 or not exists(
      select 1 from storage.objects s where s.bucket_id='rental-listing-photos' and s.name=p_path
        and (s.metadata->>'size')::bigint between 12 and 5242880
        and s.metadata->>'mimetype'=case split_part(p_path,'.',2)
          when 'jpg' then 'image/jpeg' when 'png' then 'image/png' when 'webp' then 'image/webp' end
    ) then raise exception 'Photo unavailable or limit reached'; end if;
    update public.rental_listings set photo_paths=array_append(photo_paths,p_path) where id=p_listing;
  else
    update public.rental_listings set photo_paths=array_remove(photo_paths,p_path) where id=p_listing;
  end if;
end $$;
commit;
