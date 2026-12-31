begin;
-- Preserve existing photo listings. A per-listing reserved path is not public
-- until an uploaded object is confirmed by the database.
alter table public.rental_listings
  add column video_path text,
  add column video_ready boolean not null default false,
  add constraint listing_video_path_valid check(
    (video_path is null and not video_ready)
    or (video_path is not null and split_part(video_path,'/',1)=id::text
        and video_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.mp4$')
  );

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('rental-listing-videos','rental-listing-videos',false,20971520,array['video/mp4']);

create function private.marketplace_video_owner(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.rental_listings l
    where l.id::text=split_part(p_path,'/',1) and private.is_owner(l.organization_id));
$$;
create function private.marketplace_video_read(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.marketplace_video_owner(p_path) or exists(
    select 1 from public.rental_listings l where l.id::text=split_part(p_path,'/',1)
    and l.video_path=p_path and l.video_ready and private.marketplace_listing_visible(l.id));
$$;
create function private.marketplace_video_upload(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.rental_listings l
    join public.organizations o on o.id=l.organization_id and o.status='active'
    join public.rental_units u on u.id=l.unit_id and u.organization_id=l.organization_id and u.archived_at is null
    where l.id::text=split_part(p_path,'/',1) and l.video_path=p_path and not l.video_ready
    and private.is_owner(l.organization_id));
$$;
create policy marketplace_video_select on storage.objects for select to anon,authenticated
  using(bucket_id='rental-listing-videos' and private.marketplace_video_read(name));
create policy marketplace_video_insert on storage.objects for insert to authenticated
  with check(bucket_id='rental-listing-videos' and private.marketplace_video_upload(name));
create policy marketplace_video_delete on storage.objects for delete to authenticated
  using(bucket_id='rental-listing-videos' and private.marketplace_video_owner(name));

create function private.reserve_marketplace_video(p_org uuid,p_listing uuid) returns text
language plpgsql security definer set search_path='' as $$
declare l public.rental_listings%rowtype; result text;
begin
  if auth.uid() is null or not private.is_owner(p_org) then raise exception 'Video not authorized'; end if;
  select rl.* into l from public.rental_listings rl join public.organizations o on o.id=rl.organization_id and o.status='active'
    join public.rental_units u on u.id=rl.unit_id and u.organization_id=rl.organization_id and u.archived_at is null
    where rl.id=p_listing and rl.organization_id=p_org for update of rl;
  if not found then raise exception 'Listing unavailable'; end if;
  if l.video_ready then raise exception 'Remove the existing video first'; end if;
  if l.video_path is not null then return l.video_path; end if;
  result:=p_listing::text||'/'||gen_random_uuid()::text||'.mp4';
  update public.rental_listings set video_path=result where id=p_listing;
  return result;
end $$;

create function private.finish_marketplace_video(p_org uuid,p_listing uuid,p_path text) returns void
language plpgsql security definer set search_path='' as $$
declare l public.rental_listings%rowtype;
begin
  if auth.uid() is null or not private.is_owner(p_org) then raise exception 'Video not authorized'; end if;
  select * into l from public.rental_listings where id=p_listing and organization_id=p_org for update;
  if not found or l.video_path is null or l.video_path is distinct from p_path then raise exception 'Video reservation unavailable'; end if;
  if not exists(select 1 from storage.objects s where s.bucket_id='rental-listing-videos' and s.name=p_path
    and s.metadata->>'mimetype'='video/mp4' and (s.metadata->>'size')::bigint between 12 and 20971520)
    then raise exception 'Uploaded MP4 unavailable'; end if;
  update public.rental_listings set video_ready=true where id=p_listing;
end $$;

create function private.clear_marketplace_video(p_org uuid,p_listing uuid,p_path text) returns void
language plpgsql security definer set search_path='' as $$
declare l public.rental_listings%rowtype;
begin
  if auth.uid() is null or not private.is_owner(p_org) then raise exception 'Video not authorized'; end if;
  select * into l from public.rental_listings where id=p_listing and organization_id=p_org for update;
  if not found or l.video_path is distinct from p_path then raise exception 'Video reservation unavailable'; end if;
  if exists(select 1 from storage.objects s where s.bucket_id='rental-listing-videos' and s.name=p_path)
    then raise exception 'Remove the stored video first'; end if;
  update public.rental_listings set video_path=null,video_ready=false where id=p_listing;
end $$;
create function public.reserve_marketplace_video(p_org uuid,p_listing uuid) returns text
language sql security invoker set search_path='' as $$ select private.reserve_marketplace_video(p_org,p_listing); $$;
create function public.finish_marketplace_video(p_org uuid,p_listing uuid,p_path text) returns void
language sql security invoker set search_path='' as $$ select private.finish_marketplace_video(p_org,p_listing,p_path); $$;
create function public.clear_marketplace_video(p_org uuid,p_listing uuid,p_path text) returns void
language sql security invoker set search_path='' as $$ select private.clear_marketplace_video(p_org,p_listing,p_path); $$;

revoke all on function private.marketplace_video_owner(text),private.marketplace_video_read(text),private.marketplace_video_upload(text),
  private.reserve_marketplace_video(uuid,uuid),public.reserve_marketplace_video(uuid,uuid),
  private.finish_marketplace_video(uuid,uuid,text),public.finish_marketplace_video(uuid,uuid,text),
  private.clear_marketplace_video(uuid,uuid,text),public.clear_marketplace_video(uuid,uuid,text)
  from public,anon,authenticated;
grant execute on function private.marketplace_video_read(text) to anon,authenticated;
grant execute on function private.marketplace_video_owner(text),private.marketplace_video_upload(text),
  private.reserve_marketplace_video(uuid,uuid),public.reserve_marketplace_video(uuid,uuid),
  private.finish_marketplace_video(uuid,uuid,text),public.finish_marketplace_video(uuid,uuid,text),
  private.clear_marketplace_video(uuid,uuid,text),public.clear_marketplace_video(uuid,uuid,text) to authenticated;

create or replace function private.browse_marketplace(p_id uuid,p_search text,p_kind text,p_min bigint,p_max bigint,p_amenity text,p_saved boolean,p_offset integer,p_limit integer) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.published_at desc,q.id),'[]'::jsonb) from (
    select l.id,l.title,l.location,l.description,l.deposit_centavos,l.advance_centavos,l.due_day,l.photo_paths,case when l.video_ready then l.video_path else null end as video_path,l.published_at,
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
commit;
