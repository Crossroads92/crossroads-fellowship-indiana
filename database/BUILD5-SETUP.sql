-- Build 5: private manuscript intake and editorial review. Apply once after inspection.
BEGIN;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='resource_submissions' AND column_name='upload_completed') THEN RAISE EXCEPTION 'Build 5 already installed; inspect instead of reapplying'; END IF;
 IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='submitted-manuscripts' AND public=false) THEN RAISE EXCEPTION 'Expected private submitted-manuscripts bucket'; END IF;
 IF EXISTS (SELECT 1 FROM public.resource_submissions) OR EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='submitted-manuscripts') THEN RAISE EXCEPTION 'Expected empty intake; review existing manuscripts before installing'; END IF;
END $$;
CREATE SCHEMA cf5_private;
REVOKE ALL ON SCHEMA cf5_private FROM PUBLIC,anon,authenticated;
ALTER TABLE public.resource_submissions
 ADD COLUMN file_name text,
 ADD COLUMN file_size bigint,
 ADD COLUMN file_mime text,
 ADD COLUMN upload_completed boolean NOT NULL DEFAULT false,
 ADD COLUMN revision bigint NOT NULL DEFAULT 1 CHECK (revision>0),
 ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN reviewed_at timestamptz,
 ADD COLUMN reviewed_by uuid REFERENCES public.profiles(id);
CREATE INDEX submissions_owner_created_idx ON public.resource_submissions(submitted_by,submitted_at DESC,id);
CREATE INDEX submissions_review_queue_idx ON public.resource_submissions(submitted_at DESC,id) WHERE upload_completed;
CREATE UNIQUE INDEX submissions_manuscript_path_idx ON public.resource_submissions(manuscript_path) WHERE manuscript_path IS NOT NULL;
CREATE INDEX submissions_reviewed_by_idx ON public.resource_submissions(reviewed_by) WHERE reviewed_by IS NOT NULL;
CREATE FUNCTION cf5_private.submission_guard() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); expected_path text; obj jsonb; is_reviewer boolean;
BEGIN
 IF actor IS NULL OR NOT public.is_approved() THEN RAISE EXCEPTION 'An approved account is required' USING ERRCODE='42501'; END IF;
 is_reviewer:=public.is_admin();
 IF TG_OP='INSERT' THEN
  IF NEW.submitted_by<>actor OR NEW.status<>'submitted' OR NEW.upload_completed OR NEW.editorial_feedback IS NOT NULL OR NEW.published_resource_id IS NOT NULL OR NEW.publication_permission OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL THEN RAISE EXCEPTION 'Invalid submission fields' USING ERRCODE='42501'; END IF;
  IF NEW.title IS NULL OR length(btrim(NEW.title)) NOT BETWEEN 1 AND 200 OR NEW.author_name IS NULL OR length(btrim(NEW.author_name)) NOT BETWEEN 1 AND 200 OR length(coalesce(NEW.author_church,''))>200 OR NEW.category_id IS NULL OR NEW.resource_type IS DISTINCT FROM 'Article' OR length(btrim(coalesce(NEW.description,''))) NOT BETWEEN 1 AND 4000 OR length(btrim(coalesce(NEW.ministry_benefit,''))) NOT BETWEEN 1 AND 4000 OR NEW.ownership_confirmed IS DISTINCT FROM true OR NEW.review_agreed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Complete the title, author, category, description, ministry benefit and confirmations' USING ERRCODE='22023'; END IF;
  IF NEW.file_name IS NULL OR length(NEW.file_name) NOT BETWEEN 1 AND 255 OR NEW.file_name ~ '[/\\]' OR NEW.file_size IS NULL OR NEW.file_size NOT BETWEEN 1 AND 5242880 OR NEW.file_mime IS NULL OR NEW.file_mime NOT IN ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document') THEN RAISE EXCEPTION 'Use a PDF or DOCX file up to 5 MB' USING ERRCODE='22023'; END IF;
  IF (NEW.file_mime='application/pdf' AND lower(NEW.file_name) NOT LIKE '%.pdf') OR (NEW.file_mime<>'application/pdf' AND lower(NEW.file_name) NOT LIKE '%.docx') THEN RAISE EXCEPTION 'File extension does not match its type' USING ERRCODE='22023'; END IF;
  expected_path:=actor::text||'/'||NEW.id::text||'/manuscript.'||CASE WHEN NEW.file_mime='application/pdf' THEN 'pdf' ELSE 'docx' END;
  IF NEW.manuscript_path IS DISTINCT FROM expected_path THEN RAISE EXCEPTION 'Invalid manuscript path' USING ERRCODE='42501'; END IF;
  NEW.title:=btrim(NEW.title);NEW.author_name:=btrim(NEW.author_name);NEW.revision:=1;NEW.submitted_at:=clock_timestamp();NEW.updated_at:=NEW.submitted_at;
  RETURN NEW;
 END IF;
 IF NEW.upload_completed IS DISTINCT FROM OLD.upload_completed OR (NOT is_reviewer AND NEW.submitted_by=actor) THEN
  IF OLD.submitted_by<>actor OR (to_jsonb(NEW)-ARRAY['upload_completed','revision','updated_at','reviewed_at','reviewed_by']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['upload_completed','revision','updated_at','reviewed_at','reviewed_by']) OR NEW.upload_completed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Authors may only finish their own reserved upload' USING ERRCODE='42501'; END IF;
  IF OLD.upload_completed THEN RETURN OLD; END IF;
  SELECT o.metadata INTO obj FROM storage.objects o WHERE o.bucket_id='submitted-manuscripts' AND o.name=OLD.manuscript_path;
  IF obj IS NULL OR (obj->>'size') IS NULL OR (obj->>'size')::bigint<>OLD.file_size OR obj->>'mimetype' IS DISTINCT FROM OLD.file_mime THEN RAISE EXCEPTION 'The complete matching manuscript has not been uploaded yet' USING ERRCODE='22023'; END IF;
 ELSE
  IF NOT is_reviewer OR NOT OLD.upload_completed THEN RAISE EXCEPTION 'Only administrators can review completed submissions' USING ERRCODE='42501'; END IF;
  IF (to_jsonb(NEW)-ARRAY['status','editorial_feedback','revision','updated_at','reviewed_at','reviewed_by']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','editorial_feedback','revision','updated_at','reviewed_at','reviewed_by']) THEN RAISE EXCEPTION 'Submission content is immutable during review' USING ERRCODE='42501'; END IF;
  IF NEW.status NOT IN ('submitted','under_review','revision_requested','approved','declined') OR length(coalesce(NEW.editorial_feedback,''))>10000 THEN RAISE EXCEPTION 'Invalid review status or feedback' USING ERRCODE='22023'; END IF;
  IF NEW.status IN ('revision_requested','declined') AND length(btrim(coalesce(NEW.editorial_feedback,'')))=0 THEN RAISE EXCEPTION 'Add feedback for a revision request or decline' USING ERRCODE='22023'; END IF;
  NEW.reviewed_by:=actor;NEW.reviewed_at:=clock_timestamp();
 END IF;
 NEW.revision:=OLD.revision+1;NEW.updated_at:=clock_timestamp();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION cf5_private.submission_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cf5_submission_guard BEFORE INSERT OR UPDATE ON public.resource_submissions FOR EACH ROW EXECUTE FUNCTION cf5_private.submission_guard();
ALTER TABLE public.resource_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY submissions_read ON public.resource_submissions;
DROP POLICY submissions_insert ON public.resource_submissions;
DROP POLICY submissions_admin_update ON public.resource_submissions;
CREATE POLICY submissions_read ON public.resource_submissions FOR SELECT TO authenticated USING ((SELECT public.is_admin()) OR ((SELECT public.is_approved()) AND submitted_by=(SELECT auth.uid())));
CREATE POLICY submissions_insert ON public.resource_submissions FOR INSERT TO authenticated WITH CHECK (submitted_by=(SELECT auth.uid()) AND (SELECT public.is_approved()) AND status='submitted' AND NOT upload_completed AND editorial_feedback IS NULL AND published_resource_id IS NULL AND NOT publication_permission);
CREATE POLICY submissions_update ON public.resource_submissions FOR UPDATE TO authenticated USING ((SELECT public.is_admin()) OR ((SELECT public.is_approved()) AND submitted_by=(SELECT auth.uid()))) WITH CHECK ((SELECT public.is_admin()) OR ((SELECT public.is_approved()) AND submitted_by=(SELECT auth.uid())));
REVOKE ALL ON public.resource_submissions FROM anon;
REVOKE INSERT,UPDATE,DELETE ON public.resource_submissions FROM authenticated;
GRANT SELECT ON public.resource_submissions TO authenticated;
GRANT INSERT(id,submitted_by,category_id,title,author_name,author_church,resource_type,description,ministry_benefit,manuscript_path,ownership_confirmed,review_agreed,file_name,file_size,file_mime) ON public.resource_submissions TO authenticated;
GRANT UPDATE(upload_completed,status,editorial_feedback) ON public.resource_submissions TO authenticated;
DROP POLICY crossroads_manuscripts_insert ON storage.objects;
CREATE POLICY crossroads_manuscripts_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='submitted-manuscripts' AND (SELECT public.is_approved()) AND (storage.foldername(name))[1]=(SELECT auth.uid())::text AND EXISTS (SELECT 1 FROM public.resource_submissions s WHERE s.submitted_by=(SELECT auth.uid()) AND s.manuscript_path=name AND NOT s.upload_completed));
-- Existing owner/admin read policy is already private and checks current approval.
UPDATE storage.buckets SET file_size_limit=5242880,allowed_mime_types=ARRAY['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'] WHERE id='submitted-manuscripts' AND public=false;
COMMIT;
