begin;
-- Synthetic Storage metadata only: no real files uploaded, and all rows roll back.
do $test$
declare
  owner_id uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
  org uuid; prop uuid; unit uuid; listing uuid; path text; new_path text;
  result jsonb;
begin
  if has_function_privilege('anon','public.reserve_marketplace_video(uuid,uuid)','execute') then raise exception 'Anonymous upload granted'; end if;
  if not exists(select 1 from storage.buckets where id='rental-listing-videos' and not public and file_size_limit=20971520 and allowed_mime_types=array['video/mp4']) then raise exception 'Video bucket configuration invalid'; end if;
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data) values
    (owner_id,'rp-video-owner-'||owner_id||'@example.invalid',now(),'{"full_name":"Fixture Owner"}','{"provider":"email"}'),
    (outsider,'rp-video-outsider-'||outsider||'@example.invalid',now(),'{"full_name":"Fixture Stranger"}','{"provider":"email"}');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  org:=public.create_workspace('Fixture Owner','Fixture Realty','Fixture Property','apartment','PRIVATE FIXTURE ADDRESS','');
  select id into prop from public.properties where organization_id=org;
  insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos,capacity) values(org,prop,'Room 1',500000,1) returning id into unit;
  listing:=public.save_marketplace_listing(org,unit,'Fixture video rental','Test City','A fictional rental with a video.',100000,500000,5::smallint);
  path:=public.reserve_marketplace_video(org,listing);
  if path is null or path<>public.reserve_marketplace_video(org,listing) then raise exception 'Pending reservation not reused'; end if;
  if not private.marketplace_video_upload(path) or private.marketplace_video_upload(listing::text||'/'||gen_random_uuid()::text||'.mp4') then raise exception 'Upload authorization not path scoped'; end if;
  perform public.clear_marketplace_video(org,listing,path);
  new_path:=public.reserve_marketplace_video(org,listing);
  if new_path=path or private.marketplace_video_upload(path) then raise exception 'Old upload path reused';end if;
  path:=new_path;
  begin perform public.finish_marketplace_video(org,listing,path);raise exception 'Missing media accepted';
  exception when raise_exception then if sqlerrm<>'Uploaded MP4 unavailable' then raise;end if;end;
  -- Exercise actual INSERT RLS with a synthetic storage row.
  insert into storage.objects(bucket_id,name,metadata) values('rental-listing-videos',path,'{"size":1000,"mimetype":"video/mp4"}');
  perform public.publish_marketplace_listing(org,listing,true);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  execute 'set local role anon';
  result:=public.browse_marketplace(p_id=>listing);
  if jsonb_array_length(result)<>1 or result->0->>'video_path' is not null or private.marketplace_video_read(path)
    or exists(select 1 from storage.objects where bucket_id='rental-listing-videos' and name=path) then raise exception 'Unfinished video exposed';end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',outsider,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  if private.marketplace_video_upload(path) or private.marketplace_video_read(path) then raise exception 'Outsider reached pending video'; end if;
  begin perform public.reserve_marketplace_video(org,listing);raise exception 'Outsider reserved upload';
  exception when raise_exception then if sqlerrm<>'Video not authorized' then raise;end if;end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  perform public.finish_marketplace_video(org,listing,path);
  if private.marketplace_video_upload(path) then raise exception 'Ready video can be overwritten'; end if;
  begin perform public.reserve_marketplace_video(org,listing);raise exception 'Second video reserved';
  exception when raise_exception then if sqlerrm<>'Remove the existing video first' then raise;end if;end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  execute 'set local role anon';
  result:=public.browse_marketplace(p_id=>listing);
  if result->0->>'video_path' is distinct from path or not private.marketplace_video_read(path)
    or not exists(select 1 from storage.objects where bucket_id='rental-listing-videos' and name=path) then raise exception 'Published video not readable'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  perform public.publish_marketplace_listing(org,listing,false);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  execute 'set local role anon';
  if private.marketplace_video_read(path) or jsonb_array_length(public.browse_marketplace(p_id=>listing))<>0 then raise exception 'Unpublished video visible'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  begin perform public.clear_marketplace_video(org,listing,path);raise exception 'Stored object detached';
  exception when raise_exception then if sqlerrm<>'Remove the stored video first' then raise;end if;end;
  -- The synthetic object row is rolled back; actual file deletion must use the Storage API.
  execute 'reset role';
end
$test$;
rollback;
