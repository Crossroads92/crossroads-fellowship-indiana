-- Read-only checks to run after an authorized installation.
SELECT to_regprocedure('public.cf3_dashboard()') AS dashboard,
       to_regprocedure('public.cf3_member_snapshot()') AS member_snapshot,
       to_regprocedure('public.cf3_action(text,jsonb)') AS checked_actions;
SELECT table_name,column_name,column_default,is_nullable FROM information_schema.columns
 WHERE table_schema='public' AND (table_name='group_subscriptions' AND column_name='membership_status'
 OR table_name IN ('group_meetings','group_announcements') AND column_name='revision');
SELECT n.nspname,p.proname,p.prosecdef,p.proconfig
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE (n.nspname='cf3_private' AND p.proname LIKE 'cf3_%') OR (n.nspname='public' AND p.proname LIKE 'cf3_%')
 ORDER BY n.nspname,p.proname;
SELECT has_function_privilege('anon','public.cf3_dashboard()','EXECUTE') AS anon_dashboard,
       has_function_privilege('anon','public.cf3_action(text,jsonb)','EXECUTE') AS anon_actions,
       has_table_privilege('authenticated','cf3_private.cf3_audit','DELETE') AS client_can_delete_history;
SELECT membership_status,count(*) FROM public.group_subscriptions GROUP BY membership_status;
SELECT count(*) AS facilitator_assignments FROM public.group_facilitators;
