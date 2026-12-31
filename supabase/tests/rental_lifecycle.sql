begin;
do $test$
declare
  owner_id uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid();
  tenant_a uuid:=gen_random_uuid(); tenant_b uuid:=gen_random_uuid();
  email_a text:='rp-leave-'||tenant_a||'@example.invalid';
  email_b text:='rp-leave-'||tenant_b||'@example.invalid';
  workspace uuid; prop uuid; unit uuid; new_unit uuid; lease_a uuid; lease_b uuid;
  token_a text; token_b text; pending_token text; invoice uuid;
  today date:=(now() at time zone 'Asia/Manila')::date;
begin
  if has_function_privilege('anon','public.request_rental_leave(uuid)','execute')
    or has_function_privilege('anon','public.resolve_rental_leave(uuid,uuid,text)','execute')
    or has_function_privilege('anon','public.delete_rental_unit(uuid,uuid)','execute')
    or has_column_privilege('authenticated','public.tenancy_agreements','leave_status','update')
    or has_column_privilege('authenticated','public.rental_units','archived_at','update')
  then raise exception 'Unexpected rental privilege'; end if;
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data) values
    (owner_id,'rp-leave-owner-'||owner_id||'@example.invalid',now(),'{"full_name":"Fixture Owner"}','{"provider":"email"}'),
    (stranger,'rp-leave-other-'||stranger||'@example.invalid',now(),'{"full_name":"Fixture Stranger"}','{"provider":"email"}'),
    (tenant_a,email_a,now(),'{"full_name":"Fixture Tenant A"}','{"provider":"email"}'),
    (tenant_b,email_b,now(),'{"full_name":"Fixture Tenant B"}','{"provider":"email"}');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  workspace:=public.create_workspace('Fixture Owner','Fixture Rentals','Fixture Apartment','apartment','Fixture address','');
  select id into prop from public.properties where organization_id=workspace;
  insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos,capacity,amenities)
    values(workspace,prop,'Room A',500000,2,array['wifi','tv']) returning id into unit;
  if (select amenities from public.rental_units where id=unit)<>array['wifi','tv'] then raise exception 'Inclusions failed'; end if;
  begin
    insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos,amenities) values(workspace,prop,'Invalid',500000,array['unknown']);
    raise exception 'Unknown amenity accepted';
  exception when check_violation then null; end;
  token_a:=public.invite_tenant(workspace,unit,email_a,today,1::smallint);
  token_b:=public.invite_tenant(workspace,unit,email_b,today,1::smallint);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',tenant_a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_a,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  lease_a:=public.accept_tenant_invitation(token_a);
  perform public.request_rental_leave(lease_a);
  if (select status from public.tenancy_agreements where id=lease_a)<>'active' then raise exception 'Request ended agreement prematurely'; end if;
  begin
    perform public.request_rental_leave(lease_a); raise exception 'Duplicate request accepted';
  exception when raise_exception then if sqlerrm<>'Leave request already pending' then raise; end if; end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',tenant_b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_b,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  lease_b:=public.accept_tenant_invitation(token_b);
  begin
    perform public.request_rental_leave(lease_a); raise exception 'Cross-tenant request accepted';
  exception when raise_exception then if sqlerrm<>'Leave request not authorized' then raise; end if; end;
  begin
    perform public.resolve_rental_leave(workspace,lease_a,'approved'); raise exception 'Tenant approved leave';
  exception when raise_exception then if sqlerrm<>'Leave decision not authorized' then raise; end if; end;
  execute 'reset role';
  insert into public.invoices(organization_id,tenancy_id,reference,period_start,due_on,total_centavos,status)
    values(workspace,lease_a,'FIXTURE-BILL',date_trunc('month',today)::date,today,500000,'unpaid') returning id into invoice;
  perform set_config('request.jwt.claim.sub',stranger::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',stranger,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  begin
    perform public.delete_rental_unit(workspace,unit); raise exception 'Unauthorized deletion accepted';
  exception when raise_exception then if sqlerrm<>'Unit deletion not authorized' then raise; end if; end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  begin
    perform public.delete_rental_unit(workspace,unit); raise exception 'Occupied unit deleted';
  exception when raise_exception then if sqlerrm<>'Rental unit has active agreements' then raise; end if; end;
  perform public.resolve_rental_leave(workspace,lease_a,'rejected');
  if (select leave_status from public.tenancy_agreements where id=lease_a)<>'rejected' then raise exception 'Decline failed'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',tenant_a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_a,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  perform public.request_rental_leave(lease_a);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  perform public.resolve_rental_leave(workspace,lease_a,'approved');
  if (select status from public.tenancy_agreements where id=lease_a)<>'ended' then raise exception 'Approval did not end rental'; end if;
  if (select status from public.rental_units where id=unit)<>'occupied' then raise exception 'Still occupied unit marked empty'; end if;
  pending_token:=public.invite_tenant(workspace,unit,'fixture-pending-'||owner_id||'@example.invalid',today,1::smallint);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',tenant_b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_b,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  perform public.request_rental_leave(lease_b);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  perform public.resolve_rental_leave(workspace,lease_b,'approved');
  if (select status from public.rental_units where id=unit)<>'available' then raise exception 'Last move-out did not release unit'; end if;
  perform public.delete_rental_unit(workspace,unit);
  if (select archived_at from public.rental_units where id=unit) is null then raise exception 'Unit not archived'; end if;
  if exists(select 1 from public.tenant_invitations where unit_id=unit and accepted_at is null and revoked_at is null) then raise exception 'Pending invite survived deletion'; end if;
  if not exists(select 1 from public.invoices where id=invoice) then raise exception 'Historic invoice lost'; end if;
  insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos) values(workspace,prop,'Room A',500000) returning id into new_unit;
  if new_unit=unit then raise exception 'Historical unit overwritten'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',tenant_a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_a,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  if not exists(select 1 from public.invoices where id=invoice) then raise exception 'Former tenant lost invoice access'; end if;
  if not exists(select 1 from public.rental_units where id=unit) then raise exception 'Former tenant lost unit history'; end if;
  execute 'reset role';
end
$test$;
rollback;
