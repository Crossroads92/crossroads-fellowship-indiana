-- Read-only verification. Build 6 is already installed; do not reapply its setup.
SELECT jsonb_build_object(
 'private_bucket',(SELECT NOT public FROM storage.buckets WHERE id='submitted-manuscripts'),
 'public_document_policy',EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='storage' AND policyname='cf6_published_manuscript_read'),
 'review_records_not_anonymous',NOT has_table_privilege('anon','public.resource_submissions','SELECT'),
 'permission_timestamp',EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='resource_submissions' AND column_name='publication_permission_at'),
 'private_publication_guard',(SELECT NOT prosecdef AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE') FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='cf6_private' AND proname='publication_guard'),
 'managed_records',(SELECT count(*) FROM public.resources WHERE source_submission_id IS NOT NULL),
 'published_managed_records',(SELECT count(*) FROM public.resources WHERE source_submission_id IS NOT NULL AND status='published')
);
