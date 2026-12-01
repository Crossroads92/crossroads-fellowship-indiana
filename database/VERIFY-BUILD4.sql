-- Read-only verification. Run after applying BUILD4-SETUP.sql.
SELECT n.nspname,c.relname,c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='cf4_events';
SELECT policyname,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename='cf4_events' ORDER BY policyname;
SELECT grantee,privilege_type FROM information_schema.role_table_grants WHERE table_schema='public' AND table_name='cf4_events' ORDER BY grantee,privilege_type;
SELECT grantee,column_name,privilege_type FROM information_schema.column_privileges WHERE table_schema='public' AND table_name='cf4_events' AND privilege_type IN ('INSERT','UPDATE') ORDER BY grantee,privilege_type,column_name;
SELECT pg_get_functiondef('cf4_private.event_revision()'::regprocedure);
SELECT count(*) AS listing_count FROM public.cf4_events;
BEGIN TRANSACTION READ ONLY;
SET LOCAL ROLE anon;
SELECT id,title,status,starts_at FROM public.cf4_events ORDER BY starts_at;
ROLLBACK;
