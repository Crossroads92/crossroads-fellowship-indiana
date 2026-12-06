-- Verified live RLS on cf4_events is enabled. The only INSERT/UPDATE policies require
-- is_admin(), which checks auth.uid() against an approved administrator profile.
-- Existing event columns use the same authenticated column grants plus those policies.
-- These two fields retain that existing administrator-only write boundary.
do $$ begin
 if not (select relrowsecurity from pg_class where oid='public.cf4_events'::regclass)
 or not exists(select 1 from pg_policies where schemaname='public' and tablename='cf4_events' and policyname='cf4_admin_insert' and with_check like '%is_admin%')
 or not exists(select 1 from pg_policies where schemaname='public' and tablename='cf4_events' and policyname='cf4_admin_update' and qual like '%is_admin%' and with_check like '%is_admin%')
 then raise exception 'Administrator event policies must be present'; end if;
end $$;
alter table public.cf4_events add column time_tba boolean not null default false,
 add column event_url text not null default '' check (event_url='' or (length(event_url)<=2000 and event_url ~ '^https://[^[:space:]<>"\\]+$' and event_url !~ '^https://[^/]*@'));
grant insert(time_tba,event_url), update(time_tba,event_url) on public.cf4_events to authenticated;
