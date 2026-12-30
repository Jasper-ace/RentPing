begin;
-- Keep Supabase's automatic RLS event trigger enabled, but prevent API roles
-- from executing its privileged function directly.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
-- Index foreign-key columns used to validate references and delete/update keys.
create index audit_logs_actor_idx on public.audit_logs(actor_id);
create index invoices_tenancy_idx on public.invoices(organization_id,tenancy_id);
create index payment_allocations_payment_idx on public.payment_allocations(organization_id,payment_id);
create index rental_units_property_idx on public.rental_units(organization_id,property_id);
create index subscriptions_plan_idx on public.subscriptions(plan_id);
create index tenants_user_idx on public.tenants(user_id);
commit;
