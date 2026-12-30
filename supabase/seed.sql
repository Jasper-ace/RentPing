-- Safe reference seed. Development demo is isolated in src/components/demo-data.ts.
-- Run on a local Supabase database only. No authenticatable demo accounts or
-- private information are inserted; register your own development account.
insert into public.subscription_plans (id,name,monthly_centavos,property_limit,unit_limit,manager_limit,advanced_reports)
values ('free','Free',0,1,3,0,false),('starter','Starter',19900,2,15,1,false),('pro','Pro',49900,10,50,3,true),('business','Business',99900,30,200,10,true)
on conflict (id) do nothing;
