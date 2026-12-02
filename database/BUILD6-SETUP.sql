-- Build 6: atomic publication of approved, permissioned manuscripts. Apply once.
BEGIN;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='resources' AND column_name='source_submission_id') OR to_regnamespace('cf6_private') IS NOT NULL THEN RAISE EXCEPTION 'Build 6 already installed; do not reapply'; END IF;
 IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='resource_submissions' AND column_name='upload_completed') THEN RAISE EXCEPTION 'Build 5 is required'; END IF;
END $$;
CREATE SCHEMA cf6_private;
REVOKE ALL ON SCHEMA cf6_private FROM PUBLIC,anon,authenticated;
ALTER TABLE public.resource_submissions ADD COLUMN publication_permission_at timestamptz;
ALTER TABLE public.resources
 ADD COLUMN source_submission_id uuid REFERENCES public.resource_submissions(id),
 ADD COLUMN document_path text,
 ADD COLUMN document_mime text,
 ADD COLUMN document_name text;
CREATE UNIQUE INDEX resources_source_submission_idx ON public.resources(source_submission_id) WHERE source_submission_id IS NOT NULL;
CREATE UNIQUE INDEX resources_document_path_idx ON public.resources(document_path) WHERE document_path IS NOT NULL;
CREATE INDEX resources_live_submissions_idx ON public.resources(published_at DESC,id) WHERE status='published' AND source_submission_id IS NOT NULL;
CREATE FUNCTION cf6_private.publication_guard() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE s public.resource_submissions%ROWTYPE; metadata jsonb;
BEGIN
 IF NEW.source_submission_id IS NULL AND NEW.document_path IS NULL THEN
  IF TG_OP='UPDATE' AND OLD.source_submission_id IS NOT NULL THEN RAISE EXCEPTION 'A managed publication cannot be detached from its source' USING ERRCODE='42501'; END IF;
  RETURN NEW;
 END IF;
 IF auth.uid() IS NULL OR NOT public.is_admin() OR pg_trigger_depth()<>2 THEN RAISE EXCEPTION 'Use the administrator publication action' USING ERRCODE='42501'; END IF;
 SELECT * INTO s FROM public.resource_submissions WHERE id=NEW.source_submission_id FOR UPDATE;
 IF NOT FOUND OR NOT s.upload_completed OR NEW.category_id IS DISTINCT FROM s.category_id OR NEW.title IS DISTINCT FROM s.title OR NEW.author_name IS DISTINCT FROM s.author_name OR NEW.author_church IS DISTINCT FROM s.author_church OR NEW.summary IS DISTINCT FROM s.description OR NEW.document_path IS DISTINCT FROM s.manuscript_path OR NEW.document_mime IS DISTINCT FROM s.file_mime OR NEW.document_name IS DISTINCT FROM s.file_name OR NEW.pdf_url IS NOT NULL THEN RAISE EXCEPTION 'Publish the exact approved manuscript and public description' USING ERRCODE='22023'; END IF;
 IF NEW.status='published' THEN
  IF s.status NOT IN ('approved','published') OR NOT s.publication_permission OR s.publication_permission_at IS NULL THEN RAISE EXCEPTION 'Author publication permission and approval are required' USING ERRCODE='22023'; END IF;
  SELECT o.metadata INTO metadata FROM storage.objects o WHERE o.bucket_id='submitted-manuscripts' AND o.name=s.manuscript_path;
  IF metadata IS NULL OR (metadata->>'size')::bigint IS DISTINCT FROM s.file_size OR metadata->>'mimetype' IS DISTINCT FROM s.file_mime THEN RAISE EXCEPTION 'The complete matching manuscript is unavailable' USING ERRCODE='22023'; END IF;
  IF NEW.published_at IS NULL OR NEW.published_at>clock_timestamp() THEN RAISE EXCEPTION 'A current publication date is required' USING ERRCODE='22023'; END IF;
 ELSIF NEW.status<>'archived' THEN RAISE EXCEPTION 'Managed publications must be published or archived' USING ERRCODE='22023'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION cf6_private.publication_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cf6_publication_guard BEFORE INSERT OR UPDATE ON public.resources FOR EACH ROW EXECUTE FUNCTION cf6_private.publication_guard();
CREATE OR REPLACE FUNCTION cf5_private.submission_guard() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); expected_path text; obj jsonb; is_reviewer boolean; publication_id uuid;
BEGIN
 IF actor IS NULL OR NOT public.is_approved() THEN RAISE EXCEPTION 'An approved account is required' USING ERRCODE='42501'; END IF;
 is_reviewer:=public.is_admin();
 IF TG_OP='INSERT' THEN
  IF NEW.submitted_by<>actor OR NEW.status<>'submitted' OR NEW.upload_completed OR NEW.editorial_feedback IS NOT NULL OR NEW.published_resource_id IS NOT NULL OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL THEN RAISE EXCEPTION 'Invalid submission fields' USING ERRCODE='42501'; END IF;
  IF NEW.title IS NULL OR length(btrim(NEW.title)) NOT BETWEEN 1 AND 200 OR NEW.author_name IS NULL OR length(btrim(NEW.author_name)) NOT BETWEEN 1 AND 200 OR length(coalesce(NEW.author_church,''))>200 OR NEW.category_id IS NULL OR NEW.resource_type IS DISTINCT FROM 'Article' OR length(btrim(coalesce(NEW.description,''))) NOT BETWEEN 1 AND 4000 OR length(btrim(coalesce(NEW.ministry_benefit,''))) NOT BETWEEN 1 AND 4000 OR NEW.ownership_confirmed IS DISTINCT FROM true OR NEW.review_agreed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Complete the title, author, category, description, ministry benefit and confirmations' USING ERRCODE='22023'; END IF;
  IF NEW.file_name IS NULL OR length(NEW.file_name) NOT BETWEEN 1 AND 255 OR NEW.file_name ~ '[/\\]' OR NEW.file_size IS NULL OR NEW.file_size NOT BETWEEN 1 AND 5242880 OR NEW.file_mime IS NULL OR NEW.file_mime NOT IN ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document') THEN RAISE EXCEPTION 'Use a PDF or DOCX file up to 5 MB' USING ERRCODE='22023'; END IF;
  IF (NEW.file_mime='application/pdf' AND lower(NEW.file_name) NOT LIKE '%.pdf') OR (NEW.file_mime<>'application/pdf' AND lower(NEW.file_name) NOT LIKE '%.docx') THEN RAISE EXCEPTION 'File extension does not match its type' USING ERRCODE='22023'; END IF;
  expected_path:=actor::text||'/'||NEW.id::text||'/manuscript.'||CASE WHEN NEW.file_mime='application/pdf' THEN 'pdf' ELSE 'docx' END;
  IF NEW.manuscript_path IS DISTINCT FROM expected_path THEN RAISE EXCEPTION 'Invalid manuscript path' USING ERRCODE='42501'; END IF;
  NEW.title:=btrim(NEW.title);NEW.author_name:=btrim(NEW.author_name);NEW.publication_permission_at:=CASE WHEN NEW.publication_permission THEN clock_timestamp() ELSE NULL END;NEW.revision:=1;NEW.submitted_at:=clock_timestamp();NEW.updated_at:=NEW.submitted_at;
  RETURN NEW;
 END IF;
 IF NEW.publication_permission IS DISTINCT FROM OLD.publication_permission THEN
  IF OLD.submitted_by<>actor OR NOT OLD.upload_completed OR OLD.status='published' OR (to_jsonb(NEW)-ARRAY['publication_permission','publication_permission_at','revision','updated_at']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['publication_permission','publication_permission_at','revision','updated_at']) THEN RAISE EXCEPTION 'Only the author may change publication permission before publication' USING ERRCODE='42501'; END IF;
  NEW.publication_permission_at:=CASE WHEN NEW.publication_permission THEN clock_timestamp() ELSE NULL END;NEW.revision:=OLD.revision+1;NEW.updated_at:=clock_timestamp();RETURN NEW;
 END IF;
 IF NEW.status='published' OR OLD.status='published' THEN
  IF NOT is_reviewer OR (to_jsonb(NEW)-ARRAY['status','revision','updated_at','reviewed_at','reviewed_by']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','revision','updated_at','reviewed_at','reviewed_by']) THEN RAISE EXCEPTION 'Only administrators can publish or unpublish the reviewed article' USING ERRCODE='42501'; END IF;
  IF OLD.status='published' AND NEW.status='published' THEN RETURN OLD; END IF;
  IF NEW.status='published' THEN
   IF OLD.status<>'approved' OR NOT OLD.upload_completed OR NOT OLD.publication_permission OR OLD.publication_permission_at IS NULL THEN RAISE EXCEPTION 'Approve the article and obtain author publication permission first' USING ERRCODE='22023'; END IF;
   IF OLD.published_resource_id IS NULL THEN
    INSERT INTO public.resources(category_id,title,author_name,author_church,resource_type,summary,status,published_at,source_submission_id,document_path,document_mime,document_name)
    VALUES(OLD.category_id,OLD.title,OLD.author_name,OLD.author_church,'Article',OLD.description,'published',clock_timestamp(),OLD.id,OLD.manuscript_path,OLD.file_mime,OLD.file_name) RETURNING id INTO publication_id;
    NEW.published_resource_id:=publication_id;
   ELSE
    UPDATE public.resources SET status='published',published_at=clock_timestamp() WHERE id=OLD.published_resource_id AND source_submission_id=OLD.id;
    IF NOT FOUND THEN RAISE EXCEPTION 'The linked library article is unavailable'; END IF;
   END IF;
  ELSIF OLD.status='published' AND NEW.status='approved' THEN
   UPDATE public.resources SET status='archived' WHERE id=OLD.published_resource_id AND source_submission_id=OLD.id;
   IF NOT FOUND THEN RAISE EXCEPTION 'The linked library article is unavailable'; END IF;
  ELSE RAISE EXCEPTION 'Unpublish an article before changing its review status' USING ERRCODE='22023'; END IF;
  NEW.reviewed_by:=actor;NEW.reviewed_at:=clock_timestamp();NEW.revision:=OLD.revision+1;NEW.updated_at:=clock_timestamp();RETURN NEW;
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
DROP POLICY submissions_insert ON public.resource_submissions;
CREATE POLICY submissions_insert ON public.resource_submissions FOR INSERT TO authenticated WITH CHECK(submitted_by=(SELECT auth.uid()) AND (SELECT public.is_approved()) AND status='submitted' AND NOT upload_completed AND editorial_feedback IS NULL AND published_resource_id IS NULL);
GRANT INSERT(publication_permission),UPDATE(publication_permission) ON public.resource_submissions TO authenticated;
-- The bucket stays private. Only currently published, permissioned, guarded document paths gain public GET access.
CREATE POLICY cf6_published_manuscript_read ON storage.objects FOR SELECT TO anon,authenticated USING(
 bucket_id='submitted-manuscripts'
 AND storage.allow_any_operation(ARRAY['object.get_authenticated','object.get_authenticated_info'])
 AND EXISTS(SELECT 1 FROM public.resources r WHERE r.document_path=storage.objects.name AND r.source_submission_id IS NOT NULL AND r.status='published' AND r.published_at<=now())
);
COMMIT;
