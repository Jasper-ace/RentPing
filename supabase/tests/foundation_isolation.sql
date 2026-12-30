begin;
do $test$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  org_a uuid;
  org_b uuid;
  property_a uuid;
  property_b uuid;
  n integer;
begin
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
  values (user_a,'rentping-check-a-'||user_a||'@example.invalid','{"full_name":"Test Owner A"}','{"provider":"email","providers":["email"]}'),
         (user_b,'rentping-check-b-'||user_b||'@example.invalid','{"full_name":"Test Owner B"}','{"provider":"email","providers":["email"]}');

  perform set_config('request.jwt.claim.sub',user_a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',user_a,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  org_a := public.create_workspace('Test Owner A','Isolated Workspace A','Property A','apartment','Test Address A','');
  if org_a is null then raise exception 'Onboarding returned no workspace'; end if;
  if public.create_workspace('Test Owner A','Repeated Workspace') <> org_a then raise exception 'Onboarding is not idempotent'; end if;
  select id into strict property_a from public.properties where organization_id=org_a;
  insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos,capacity)
  select org_a,property_a,'Unit '||i,150000,1 from generate_series(1,3) i;
  select count(*) into n from public.rental_units where organization_id=org_a;
  if n<>3 then raise exception 'Expected three units'; end if;
  begin
    insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos) values(org_a,property_a,'Over quota',150000);
    raise exception 'Expected unit quota rejection';
  exception when raise_exception then
    if sqlerrm <> 'Subscription limit reached' then raise; end if;
  end;
  begin
    insert into public.properties(organization_id,name,kind,address) values(org_a,'Over quota','apartment','Test Address');
    raise exception 'Expected property quota rejection';
  exception when raise_exception then
    if sqlerrm <> 'Subscription limit reached' then raise; end if;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub',user_b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',user_b,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  org_b := public.create_workspace('Test Owner B','Isolated Workspace B','Property B','apartment','Test Address B','');
  if org_b=org_a then raise exception 'Unexpected same organization'; end if;
  select id into strict property_b from public.properties where organization_id=org_b;
  if exists(select 1 from public.properties where organization_id=org_a) then raise exception 'Cross-org property read allowed'; end if;
  if exists(select 1 from public.rental_units where organization_id=org_a) then raise exception 'Cross-org unit read allowed'; end if;
  if exists(select 1 from public.organization_members where organization_id=org_a) then raise exception 'Cross-org member read allowed'; end if;
  begin
    insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos) values(org_b,property_a,'Invalid Link',150000);
    raise exception 'Cross-org foreign key permitted';
  exception when foreign_key_violation then null;
  end;
  insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos) values(org_b,property_b,'Unit B',150000);
  execute 'reset role';

  if has_table_privilege('anon','public.properties','SELECT') then raise exception 'Anon can select properties'; end if;
  if has_function_privilege('anon','public.create_workspace(text,text,text,public.property_kind,text,text)','EXECUTE') then raise exception 'Anon can execute onboarding'; end if;
  if has_table_privilege('authenticated','public.payments','INSERT') then raise exception 'Users can insert unverified payments'; end if;
end
$test$;
rollback;
select 'PASS: onboarding, idempotency, unit and property quota, own data, cross-org isolation, composite FK, and anonymous/financial write restrictions. Test data rolled back.' as result;
