-- Regression test: synthetic users only, all operations rolled back.
begin;
do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  d uuid := gen_random_uuid();
  sa uuid := gen_random_uuid();
  sb uuid := gen_random_uuid();
  sc uuid := gen_random_uuid();
  sd uuid := gen_random_uuid();
  oa uuid;
  ob uuid;
  pa uuid;
begin
  if has_function_privilege('anon','public.delete_own_account(text)','execute') then
    raise exception 'Anonymous deletion is exposed';
  end if;
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
  select id,'rentping-delete-test-'||id||'@example.invalid','{"full_name":"Test user"}'::jsonb,'{"provider":"email"}'::jsonb
  from unnest(array[a,b,c,d]) id;
  insert into auth.sessions(id,user_id,created_at,updated_at) values
    (sa,a,now(),now()),(sb,b,now(),now()),(sc,c,now(),now()),(sd,d,now()-interval '20 minutes',now());

  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated','session_id',sa)::text,true);
  execute 'set local role authenticated';
  oa:=public.create_workspace('Test Owner A','Deletion test A','Test property','apartment','Test address','');
  select id into strict pa from public.properties where organization_id=oa;
  insert into public.rental_units(organization_id,property_id,name,monthly_rent_centavos) values(oa,pa,'Unit A',1000);
  begin
    perform public.delete_own_account('no');
    raise exception 'Expected confirmation rejection';
  exception when raise_exception then
    if sqlerrm<>'Confirmation required' then raise; end if;
  end;
  perform public.delete_own_account('DELETE');
  execute 'reset role';
  if exists(select 1 from auth.users where id=a)
     or exists(select 1 from auth.sessions where user_id=a)
     or exists(select 1 from public.profiles where id=a)
     or exists(select 1 from public.organizations where id=oa)
     or exists(select 1 from public.rental_units where organization_id=oa)
  then raise exception 'Personal workspace deletion incomplete'; end if;

  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated','session_id',sb)::text,true);
  execute 'set local role authenticated';
  ob:=public.create_workspace('Test Owner B','Deletion test B');
  execute 'reset role';
  insert into public.organization_members(organization_id,user_id,role) values(ob,c,'tenant');
  insert into public.tenants(organization_id,user_id,full_name) values(ob,c,'Test tenant');
  execute 'set local role authenticated';
  begin
    perform public.delete_own_account('DELETE');
    raise exception 'Expected shared workspace rejection';
  exception when raise_exception then
    if sqlerrm<>'Shared workspace must be resolved first' then raise; end if;
  end;
  execute 'reset role';
  if not exists(select 1 from auth.users where id=b) or not exists(select 1 from public.organizations where id=ob) then
    raise exception 'Shared workspace was improperly removed';
  end if;

  perform set_config('request.jwt.claim.sub',c::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated','session_id',sc)::text,true);
  execute 'set local role authenticated';
  perform public.delete_own_account('DELETE');
  execute 'reset role';
  if exists(select 1 from auth.users where id=c) or exists(select 1 from public.organization_members where user_id=c)
     or not exists(select 1 from public.tenants where organization_id=ob and user_id is null)
     or not exists(select 1 from auth.users where id=b)
  then raise exception 'Shared tenant deletion did not isolate accounts'; end if;

  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated','session_id',sb)::text,true);
  execute 'set local role authenticated';
  begin
    perform public.delete_own_account('DELETE');
    raise exception 'Expected tenant-record protection';
  exception when raise_exception then
    if sqlerrm<>'Shared workspace must be resolved first' then raise; end if;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub',d::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',d,'role','authenticated','session_id',sd)::text,true);
  execute 'set local role authenticated';
  begin
    perform public.delete_own_account('DELETE');
    raise exception 'Expected stale session rejection';
  exception when raise_exception then
    if sqlerrm<>'Fresh sign-in required' then raise; end if;
  end;
  execute 'reset role';
  if not exists(select 1 from auth.users where id=d) then raise exception 'Stale session deleted account'; end if;
end;
$test$;
rollback;
