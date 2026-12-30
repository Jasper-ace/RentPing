begin;
do $test$
declare
  owner_a uuid:=gen_random_uuid(); owner_b uuid:=gen_random_uuid();
  tenant_a uuid:=gen_random_uuid(); tenant_b uuid:=gen_random_uuid(); tenant_c uuid:=gen_random_uuid();
  org_a uuid; org_b uuid; prop_a uuid; prop_b uuid; ua uuid; ub uuid; ua2 uuid;
  ea text:='rp-invite-a-'||tenant_a||'@example.invalid';
  eb text:='rp-invite-b-'||tenant_b||'@example.invalid';
  ec text:='rp-invite-c-'||tenant_c||'@example.invalid';
  ta text; tb text; tc text; tx text; te text; tf text;
  la uuid; lb uuid; lc uuid; ra uuid; rb uuid; rc uuid;
begin
  if has_function_privilege('anon','public.accept_tenant_invitation(text)','execute')
    or has_column_privilege('authenticated','public.tenant_invitations','token_hash','select')
    or has_table_privilege('authenticated','public.tenant_invitations','insert')
  then raise exception 'Unexpected invitation privilege'; end if;

  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data) values
    (owner_a,'rp-owner-'||owner_a||'@example.invalid',now(),'{"full_name":"Fixture owner A"}','{"provider":"email"}'),
    (owner_b,'rp-owner-'||owner_b||'@example.invalid',now(),'{"full_name":"Fixture owner B"}','{"provider":"email"}'),
    (tenant_a,ea,now(),'{"full_name":"Fixture tenant A"}','{"provider":"email"}'),
    (tenant_b,eb,now(),'{"full_name":"Fixture tenant B"}','{"provider":"email"}'),
    (tenant_c,ec,now(),'{"full_name":"Fixture tenant C"}','{"provider":"email"}');
  perform set_config('request.jwt.claim.sub',owner_a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_a,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  org_a:=public.create_workspace('Fixture owner A','Fixture A','Property A','apartment','Address A','');
  select id into prop_a from public.properties where organization_id=org_a;
  insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos,capacity) values(org_a,prop_a,'Room A',450000,1) returning id into ua;
  insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos,capacity) values(org_a,prop_a,'Room A2',600000,1) returning id into ua2;
  tx:=public.invite_tenant(org_a,ua,ea,current_date,1::smallint);
  perform public.revoke_tenant_invitation(org_a,(select id from public.tenant_invitations where organization_id=org_a and email=ea and revoked_at is null));
  te:=public.invite_tenant(org_a,ua,ea,current_date,1::smallint);
  execute 'reset role';
  update public.tenant_invitations set expires_at=now()-interval '1 hour' where token_hash=extensions.digest(te,'sha256');
  execute 'set local role authenticated';
  ta:=public.invite_tenant(org_a,ua,ea,current_date,1::smallint);
  tc:=public.invite_tenant(org_a,ua2,ec,current_date,10::smallint);
  tf:=public.invite_tenant(org_a,ua,eb,current_date,1::smallint);
  if length(ta)<>64 or ta=tc then raise exception 'Tokens not unique'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub',owner_b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_b,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  org_b:=public.create_workspace('Fixture owner B','Fixture B','Property B','apartment','Address B','');
  select id into prop_b from public.properties where organization_id=org_b;
  insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos) values(org_b,prop_b,'Room B',500000) returning id into ub;
  tb:=public.invite_tenant(org_b,ub,eb,current_date,2::smallint);
  if (select count(id) from public.tenant_invitations where organization_id=org_a)<>0 then raise exception 'Cross-owner invite leak'; end if;
  begin
    perform public.invite_tenant(org_b,ua,ea,current_date,1::smallint);
    raise exception 'Cross-organization unit accepted';
  exception when raise_exception then if sqlerrm<>'Rental unit unavailable' then raise; end if; end;
  begin
    perform public.invite_tenant(org_a,ua,ea,current_date,1::smallint);
    raise exception 'Cross-organization owner accepted';
  exception when raise_exception then if sqlerrm<>'Invitation not authorized' then raise; end if; end;
  execute 'reset role';

  -- Tenant B cannot preview or accept tenant A's invitation.
  perform set_config('request.jwt.claim.sub',tenant_b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_b,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  if public.preview_tenant_invitation(ta) is not null then raise exception 'Wrong-email preview leak'; end if;
  begin
    perform public.accept_tenant_invitation(ta);
    raise exception 'Wrong-email invitation accepted';
  exception when raise_exception then if sqlerrm<>'Invitation unavailable' then raise; end if; end;
  lb:=public.accept_tenant_invitation(tb);
  execute 'reset role';

  perform set_config('request.jwt.claim.sub',tenant_a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_a,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  if public.preview_tenant_invitation(ta)->>'unit'<>'Room A' then raise exception 'Preview lacks correct unit'; end if;
  if public.preview_tenant_invitation(tx) is not null or public.preview_tenant_invitation(te) is not null then raise exception 'Unavailable invitation exposed'; end if;
  begin
    perform public.accept_tenant_invitation(tx);
    raise exception 'Revoked invitation accepted';
  exception when raise_exception then if sqlerrm<>'Invitation unavailable' then raise; end if; end;
  begin
    perform public.accept_tenant_invitation(te);
    raise exception 'Expired invitation accepted';
  exception when raise_exception then if sqlerrm<>'Invitation unavailable' then raise; end if; end;
  la:=public.accept_tenant_invitation(ta);
  begin
    perform public.accept_tenant_invitation(ta);
    raise exception 'Reused invitation accepted';
  exception when raise_exception then if sqlerrm<>'Invitation unavailable' then raise; end if; end;
  begin
    perform public.invite_tenant(org_a,ua,ea,current_date,1::smallint);
    raise exception 'Tenant granted invitation privilege';
  exception when raise_exception then if sqlerrm<>'Invitation not authorized' then raise; end if; end;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub',tenant_b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_b,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  begin
    perform public.accept_tenant_invitation(tf);
    raise exception 'Over-capacity invitation accepted';
  exception when raise_exception then if sqlerrm<>'Rental unit is full' then raise; end if; end;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub',tenant_c::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_c,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  lc:=public.accept_tenant_invitation(tc);
  execute 'reset role';

  select tenant_id into ra from public.tenancy_agreements where id=la;
  select tenant_id into rb from public.tenancy_agreements where id=lb;
  select tenant_id into rc from public.tenancy_agreements where id=lc;
  insert into public.invoices(organization_id,tenancy_id,reference,period_start,due_on,total_centavos,status) values
    (org_a,la,'fixture-a',date_trunc('month',current_date)::date,current_date,450000,'unpaid'),
    (org_b,lb,'fixture-b',date_trunc('month',current_date)::date,current_date,500000,'unpaid'),
    (org_a,lc,'fixture-c',date_trunc('month',current_date)::date,current_date,600000,'unpaid');
  insert into public.payments(organization_id,tenant_id,amount_centavos,method,status) values(org_a,ra,10000,'cash','approved'),(org_b,rb,10000,'cash','approved'),(org_a,rc,10000,'cash','approved');

  perform set_config('request.jwt.claim.sub',tenant_a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',tenant_a,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  if (select count(*) from public.tenants where organization_id in (org_a,org_b))<>1
    or (select count(*) from public.tenancy_agreements where organization_id in (org_a,org_b))<>1
    or (select count(*) from public.rental_units where organization_id in (org_a,org_b))<>1
    or (select count(*) from public.properties where organization_id in (org_a,org_b))<>1
    or (select count(*) from public.invoices where organization_id in (org_a,org_b))<>1
    or (select count(*) from public.payments where organization_id in (org_a,org_b))<>1
  then raise exception 'Tenant isolation failed'; end if;
  if (select count(id) from public.tenant_invitations where organization_id=org_a)<>0 then raise exception 'Tenant sees invitations'; end if;
  if (select role from public.organization_members where organization_id=org_a and user_id=tenant_a)<>'tenant' then raise exception 'Tenant membership incorrect'; end if;
  execute 'reset role';
  if (select status from public.rental_units where id=ua)<>'occupied' then raise exception 'Occupancy not updated'; end if;

  perform set_config('request.jwt.claim.sub',owner_a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner_a,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  begin
    perform public.invite_tenant(org_a,ua,eb,current_date,1::smallint);
    raise exception 'Full unit invitation accepted';
  exception when raise_exception then if sqlerrm<>'Rental unit is full' then raise; end if; end;
  if (select count(*) from public.tenants where organization_id in (org_a,org_b))<>2 then raise exception 'Owner visibility incorrect'; end if;
  execute 'reset role';
end;
$test$;
rollback;
