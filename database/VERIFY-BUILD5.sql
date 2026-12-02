-- Read-only verification for the already-installed Build 5 feature.
SELECT jsonb_build_object(
 'row_security',(SELECT relrowsecurity FROM pg_class WHERE oid='public.resource_submissions'::regclass),
 'private_bucket',(SELECT NOT public FROM storage.buckets WHERE id='submitted-manuscripts'),
 'five_mb_limit',(SELECT file_size_limit=5242880 FROM storage.buckets WHERE id='submitted-manuscripts'),
 'author_insert',has_column_privilege('authenticated','public.resource_submissions','title','INSERT'),
 'no_forged_insert_status',NOT has_column_privilege('authenticated','public.resource_submissions','status','INSERT'),
 'no_content_updates',NOT has_column_privilege('authenticated','public.resource_submissions','manuscript_path','UPDATE'),
 'private_guard',(SELECT NOT prosecdef AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE') FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='cf5_private' AND proname='submission_guard'),
 'guard_installed',EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.resource_submissions'::regclass AND tgname='cf5_submission_guard'),
 'submission_count',(SELECT count(*) FROM public.resource_submissions)
);
