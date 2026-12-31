begin;
do $test$
declare
  owner_id uuid:=gen_random_uuid(); tenant_a uuid:=gen_random_uuid(); tenant_b uuid:=gen_random_uuid(); other_owner uuid:=gen_random_uuid();
  org uuid; other_org uuid; prop uuid; unit uuid; listing uuid; application_a uuid; application_b uuid; lease uuid;
  today date:=(now() at time zone 'Asia/Manila')::date;
  email_a text:='rp-market-a-'||tenant_a||'@example.invalid';
  email_b text:='rp-market-b-'||tenant_b||'@example.invalid';
  tag text:='Marketplace fixture '||owner_id::text;
  result jsonb;
begin
  if has_table_privilege('anon','public.rental_listings','select') or has_table_privilege('anon','public.rental_applications','select') or has_table_privilege('authenticated','public.rental_applications','update') or has_function_privilege('anon','public.resolve_marketplace_application(uuid,uuid,text,text)','execute') then raise exception 'Marketplace privileges too broad'; end if;
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data) values
    (owner_id,'rp-market-owner-'||owner_id||'@example.invalid',now(),'{"full_name":"Fixture Owner"}','{"provider":"email"}'),
    (other_owner,'rp-market-other-'||other_owner||'@example.invalid',now(),'{"full_name":"Other Owner"}','{"provider":"email"}'),
    (tenant_a,email_a,now(),'{"full_name":"Fixture Applicant A"}','{"provider":"email"}'),
    (tenant_b,email_b,now(),'{"full_name":"Fixture Applicant B"}','{"provider":"email"}');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  org:=public.create_workspace('Fixture Owner','Fixture Realty','Fixture Property','apartment','PRIVATE FIXTURE ADDRESS','');
  select id into prop from public.properties where organization_id=org;
  insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos,capacity,amenities) values(org,prop,'Room 1',500000,1,array['wifi','tv']) returning id into unit;
  listing:=public.save_marketplace_listing(org,unit,tag,'Test City','A fictional room available for testing.',100000,500000,5::smallint);
  if jsonb_array_length(public.browse_marketplace(p_id=>listing))<>0 then raise exception 'Draft was public'; end if;
  if not private.marketplace_photo_upload(listing::text||'/'||gen_random_uuid()::text||'.jpg') then raise exception 'Owner photo upload denied'; end if;
  perform public.publish_marketplace_listing(org,listing,true);
  -- Published listings can be previewed by owners, but cannot be self-applied to.
  if not exists(select 1 from public.rental_listings where id=listing) then raise exception 'Owner could not identify own listing'; end if;
  if jsonb_array_length(public.browse_marketplace(p_id=>listing))<>1 then raise exception 'Owner preview unavailable'; end if;
  begin
    perform public.apply_marketplace_listing(listing,today,'Self application',500000,100000,500000,5::smallint);
    raise exception 'Owner applied to own listing';
  exception when raise_exception then if sqlerrm<>'Cannot apply to your own workspace' then raise;end if;end;
  if exists(select 1 from public.rental_applications where listing_id=listing and applicant_id=owner_id) then raise exception 'Self application created'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  execute 'set local role anon';
  result:=public.browse_marketplace(p_id=>listing,p_kind=>'apartment',p_search=>'Test City',p_min=>400000,p_max=>600000,p_amenity=>'wifi');
  if jsonb_array_length(result)<>1 or result->0->>'title'<>tag or result->0->>'available_slots'<>'1' then raise exception 'Public catalog/filter failed'; end if;
  if result::text like '%PRIVATE FIXTURE ADDRESS%' or (result->0)?'organization_id' or (result->0)?'applicant_email' then raise exception 'Public catalog leaked private data'; end if;
  if jsonb_array_length(public.browse_marketplace(p_id=>listing,p_max=>100000))<>0 then raise exception 'Price filter failed'; end if;
  if private.marketplace_photo_read(listing::text||'/nonexistent.jpg') then raise exception 'Unattached photo exposed'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',tenant_a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_a,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  if exists(select 1 from public.rental_listings where id=listing) then raise exception 'Applicant accessed owner listing table'; end if;
  insert into public.rental_favorites(user_id,listing_id) values(tenant_a,listing);
  if jsonb_array_length(public.browse_marketplace(p_id=>listing,p_saved=>true))<>1 then raise exception 'Saved list failed'; end if;
  application_a:=public.apply_marketplace_listing(listing,today,'Interested in this room.',500000,100000,500000,5::smallint);
  begin perform public.apply_marketplace_listing(listing,today,'Duplicate',500000,100000,500000,5::smallint);raise exception 'Duplicate accepted';
  exception when raise_exception then if sqlerrm<>'Application already pending' then raise;end if;end;
  perform public.withdraw_marketplace_application(application_a);
  application_a:=public.apply_marketplace_listing(listing,today,'Reapplying',500000,100000,500000,5::smallint);
  if private.marketplace_photo_upload(listing::text||'/'||gen_random_uuid()::text||'.jpg') then raise exception 'Applicant can upload listing photos'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',tenant_b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_b,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  if exists(select 1 from public.rental_applications where id=application_a) then raise exception 'Cross-applicant read leak'; end if;
  if jsonb_array_length(public.browse_marketplace(p_id=>listing,p_saved=>true))<>0 then raise exception 'Cross-user favorites leak'; end if;
  application_b:=public.apply_marketplace_listing(listing,today,'Another interested tenant',500000,100000,500000,5::smallint);
  begin perform public.resolve_marketplace_application(org,application_b,'approved','');raise exception 'Tenant approved own application';
  exception when raise_exception then if sqlerrm<>'Application not authorized' then raise;end if;end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',other_owner::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',other_owner,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  other_org:=public.create_workspace('Other Owner','Other Fixture Realty','Other Fixture Property','apartment','Private other address','');
  begin
    perform public.apply_marketplace_listing(listing,today,'Other landlord application',500000,100000,500000,5::smallint);
    raise exception 'Landlord applied to another workspace';
  exception when raise_exception then if sqlerrm<>'Landlord accounts cannot apply for rentals' then raise;end if;end;
  begin
    insert into public.rental_favorites(user_id,listing_id) values(other_owner,listing);
    raise exception 'Landlord saved another listing';
  exception when insufficient_privilege then null;end;
  begin perform public.publish_marketplace_listing(org,listing,false);raise exception 'Outsider changed listing';
  exception when raise_exception then if sqlerrm<>'Listing not authorized' then raise;end if;end;
  if exists(select 1 from public.rental_applications where id=application_a) then raise exception 'Cross-landlord read leak'; end if;
  execute 'reset role';
  insert into public.organization_members(organization_id,user_id,role) values(other_org,tenant_b,'manager');
  perform set_config('request.jwt.claim.sub',tenant_b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_b,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  begin
    insert into public.rental_favorites(user_id,listing_id) values(tenant_b,listing);
    raise exception 'Manager saved a listing';
  exception when insufficient_privilege then null;end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  begin
    perform public.resolve_marketplace_application(org,application_b,'approved','');
    raise exception 'Application from newly assigned manager approved';
  exception when raise_exception then if sqlerrm<>'Landlord accounts cannot apply for rentals' then raise;end if;end;
  if (select status from public.rental_applications where id=application_b)<>'pending' then raise exception 'Rejected approval changed application';end if;
  if jsonb_array_length(public.browse_marketplace(p_id=>listing))<>1 then raise exception 'Rejected approval consumed a slot';end if;
  execute 'reset role';
  delete from public.organization_members where organization_id=other_org and user_id=tenant_b;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  perform public.save_marketplace_listing(org,unit,tag,'Test City','Updated fictional description.',150000,500000,5::smallint);
  begin perform public.resolve_marketplace_application(org,application_a,'approved','');raise exception 'Changed terms approved';
  exception when raise_exception then if sqlerrm<>'Listing terms changed' then raise;end if;end;
  perform public.save_marketplace_listing(org,unit,tag,'Test City','A fictional room available for testing.',100000,500000,5::smallint);
  perform public.resolve_marketplace_application(org,application_a,'approved','Welcome!');
  select lease_id into lease from public.rental_applications where id=application_a and status='approved';
  if lease is null or not exists(select 1 from public.tenancy_agreements where id=lease and status='active' and deposit_centavos=100000 and advance_centavos=500000) then raise exception 'Approval failed to create correct rental'; end if;
  if jsonb_array_length(public.browse_marketplace(p_id=>listing))<>0 then raise exception 'Full unit remained visible'; end if;
  begin perform public.resolve_marketplace_application(org,application_b,'approved','');raise exception 'Unit overbooked';
  exception when raise_exception then if sqlerrm<>'Rental unit is full or unavailable' then raise;end if;end;
  perform public.resolve_marketplace_application(org,application_b,'declined','Room is occupied.');
  if (select status from public.rental_applications where id=application_b)<>'declined' then raise exception 'Decline failed'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',tenant_a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_a,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  if not exists(select 1 from public.organization_members where organization_id=org and user_id=tenant_a and role='tenant') then raise exception 'Tenant not connected'; end if;
  if not exists(select 1 from public.tenancy_agreements where id=lease) then raise exception 'Tenant cannot see approved agreement'; end if;
  perform public.request_rental_leave(lease);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  perform public.resolve_rental_leave(org,lease,'approved');
  if jsonb_array_length(public.browse_marketplace(p_id=>listing))<>1 then raise exception 'Listing did not reopen after leave'; end if;
  perform public.publish_marketplace_listing(org,listing,false);
  if jsonb_array_length(public.browse_marketplace(p_id=>listing))<>0 then raise exception 'Unpublished listing visible'; end if;
  execute 'reset role';
end
$test$;
rollback;
