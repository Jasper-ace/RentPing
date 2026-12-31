begin;
-- Synthetic Storage metadata, rolled back without creating actual files.
do $test$
declare
 owner_id uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid();
 org uuid; prop uuid; unit uuid; listing uuid; good text; large text; wrong text;
begin
 if not exists(select 1 from storage.buckets where id='rental-listing-photos' and not public and file_size_limit=5242880 and allowed_mime_types=array['image/jpeg','image/png','image/webp']) then raise exception 'Photo limit or visibility incorrect'; end if;
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data) values
 (owner_id,'rp-photo-limit-'||owner_id||'@example.invalid',now(),'{"full_name":"Fixture Owner"}','{"provider":"email"}'),
 (stranger,'rp-photo-other-'||stranger||'@example.invalid',now(),'{"full_name":"Fixture Stranger"}','{"provider":"email"}');
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 org:=public.create_workspace('Fixture Owner','Fixture Realty','Fixture Property','apartment','PRIVATE FIXTURE ADDRESS','');
 select id into prop from public.properties where organization_id=org;
 insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos,capacity) values(org,prop,'Room 1',500000,1) returning id into unit;
 listing:=public.save_marketplace_listing(org,unit,'Photo upload fixture','Test City','Fictional rental photo size test.',100000,500000,5::smallint);
 good:=listing::text||'/'||gen_random_uuid()::text||'.jpg';
 large:=listing::text||'/'||gen_random_uuid()::text||'.png';
 wrong:=listing::text||'/'||gen_random_uuid()::text||'.webp';
 if not private.marketplace_photo_upload(good) then raise exception 'Owner upload denied'; end if;
 insert into storage.objects(bucket_id,name,metadata) values
 ('rental-listing-photos',good,'{"size":5242880,"mimetype":"image/jpeg"}'),
 ('rental-listing-photos',large,'{"size":5242881,"mimetype":"image/png"}'),
 ('rental-listing-photos',wrong,'{"size":5242880,"mimetype":"image/png"}');
 perform public.change_marketplace_photo(org,listing,good,true);
 perform public.change_marketplace_photo(org,listing,good,true);
 if (select cardinality(photo_paths) from public.rental_listings where id=listing)<>1 then raise exception 'Duplicate attachment or exact 5 MiB rejected';end if;
 begin perform public.change_marketplace_photo(org,listing,large,true);raise exception 'Oversized photo attached';
 exception when raise_exception then if sqlerrm<>'Photo unavailable or limit reached' then raise;end if;end;
 begin perform public.change_marketplace_photo(org,listing,wrong,true);raise exception 'Mismatched MIME attached';
 exception when raise_exception then if sqlerrm<>'Photo unavailable or limit reached' then raise;end if;end;
 execute 'reset role';
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',stranger,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 if private.marketplace_photo_upload(good) then raise exception 'Outsider photo upload granted';end if;
 begin perform public.change_marketplace_photo(org,listing,good,true);raise exception 'Outsider attached photo';
 exception when raise_exception then if sqlerrm<>'Photo not authorized' then raise;end if;end;
 execute 'reset role';
end
$test$;
rollback;