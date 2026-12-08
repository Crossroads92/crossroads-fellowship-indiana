-- The six-item reflection remains intact for older clients and for the owner’s earlier plan.
BEGIN;
CREATE SCHEMA cf28_private;
REVOKE ALL ON SCHEMA cf28_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA cf28_private TO authenticated;
CREATE TABLE cf28_private.assessments(
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 question_set text NOT NULL DEFAULT 'cf28-30-v1' CHECK(question_set='cf28-30-v1'),
 answers jsonb NOT NULL,priorities jsonb NOT NULL DEFAULT '[]',
 church_name text NOT NULL DEFAULT '',observation text NOT NULL DEFAULT '',
 action text NOT NULL DEFAULT '',action_owner text NOT NULL DEFAULT '',partner text NOT NULL DEFAULT '',
 review_date date,completed boolean NOT NULL DEFAULT false,
 revision bigint NOT NULL DEFAULT 1,updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE cf28_private.assessments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cf28_private.assessments FROM PUBLIC,anon,authenticated;
CREATE FUNCTION cf28_private.load() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT cf26_private.eligible() THEN RAISE EXCEPTION 'An approved pastor, elder, or administrator account is required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('assessment',(SELECT to_jsonb(r)-'user_id' FROM cf28_private.assessments r WHERE user_id=auth.uid()),'previous_assessment',(SELECT to_jsonb(r)-'user_id' FROM cf26_private.assessments r WHERE user_id=auth.uid()));
END $$;
CREATE FUNCTION cf28_private.save(payload jsonb,expected_revision bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old cf28_private.assessments; item jsonb; a jsonb; f jsonb; church text; notes text; step text; responsible text; companion text; review date; done boolean; value text;
BEGIN
 PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR SHARE;
 IF NOT cf26_private.eligible() THEN RAISE EXCEPTION 'An approved pastor, elder, or administrator account is required' USING ERRCODE='42501'; END IF;
 IF payload IS NULL OR jsonb_typeof(payload)<>'object' OR expected_revision IS NULL OR expected_revision<0 THEN RAISE EXCEPTION 'Invalid assessment' USING ERRCODE='22023'; END IF;
 IF payload->>'question_set' IS DISTINCT FROM 'cf28-30-v1' THEN RAISE EXCEPTION 'This question set changed. Reload the assessment.' USING ERRCODE='22023'; END IF;
 a:=payload->'answers';f:=payload->'priorities';
 IF a IS NULL OR jsonb_typeof(a)<>'array' OR jsonb_array_length(a)<>30 THEN RAISE EXCEPTION 'Provide thirty answers' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT v FROM jsonb_array_elements(a) v LOOP
  IF item<>'null'::jsonb AND (jsonb_typeof(item)<>'number' OR item::text NOT IN ('1','2','3','4','5')) THEN RAISE EXCEPTION 'Answers must be 1–5 or unanswered' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF f IS NULL OR jsonb_typeof(f)<>'array' OR jsonb_array_length(f)>2 THEN RAISE EXCEPTION 'Choose up to two priorities' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT v FROM jsonb_array_elements(f) v LOOP
  IF jsonb_typeof(item)<>'number' OR item::text NOT IN ('0','1','2','3','4','5') THEN RAISE EXCEPTION 'Invalid priority' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF (SELECT count(DISTINCT v) FROM jsonb_array_elements(f) v)<>jsonb_array_length(f) THEN RAISE EXCEPTION 'Choose different priorities' USING ERRCODE='22023'; END IF;
 IF a @> '[null]'::jsonb AND jsonb_array_length(f)>0 THEN RAISE EXCEPTION 'Answer all thirty statements before choosing priorities' USING ERRCODE='22023'; END IF;
 FOREACH value IN ARRAY ARRAY['church_name','observation','action','action_owner','partner'] LOOP
  IF payload ? value AND jsonb_typeof(payload->value)<>'string' THEN RAISE EXCEPTION 'Assessment text must be plain text' USING ERRCODE='22023'; END IF;
 END LOOP;
 church:=btrim(coalesce(payload->>'church_name',''));notes:=btrim(coalesce(payload->>'observation',''));step:=btrim(coalesce(payload->>'action',''));responsible:=btrim(coalesce(payload->>'action_owner',''));companion:=btrim(coalesce(payload->>'partner',''));
 IF char_length(church)>200 OR char_length(notes)>3000 OR char_length(step)>2000 OR char_length(responsible)>200 OR char_length(companion)>200 THEN RAISE EXCEPTION 'Assessment text is too long' USING ERRCODE='22023'; END IF;
 review:=nullif(payload->>'review_date','')::date;
 IF payload ? 'completed' AND jsonb_typeof(payload->'completed')<>'boolean' THEN RAISE EXCEPTION 'Invalid completion value' USING ERRCODE='22023'; END IF;
 done:=coalesce((payload->>'completed')::boolean,false);
 IF done AND (step='' OR jsonb_array_length(f)=0 OR a @> '[null]'::jsonb) THEN RAISE EXCEPTION 'Choose a focus and action before marking it completed' USING ERRCODE='22023'; END IF;
 SELECT * INTO old FROM cf28_private.assessments WHERE user_id=auth.uid() FOR UPDATE;
 IF old.user_id IS NULL THEN
  IF expected_revision<>0 THEN RAISE EXCEPTION 'Assessment changed. Reload saved progress before saving.' USING ERRCODE='40001'; END IF;
  INSERT INTO cf28_private.assessments(user_id,answers,priorities,church_name,observation,action,action_owner,partner,review_date,completed)
  VALUES(auth.uid(),a,f,church,notes,step,responsible,companion,review,done) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'Assessment changed. Reload saved progress before saving.' USING ERRCODE='40001'; END IF;
 ELSE
  IF old.revision<>expected_revision THEN RAISE EXCEPTION 'Assessment changed in another window. Copy your notes, then reload saved progress before saving.' USING ERRCODE='40001'; END IF;
  UPDATE cf28_private.assessments SET answers=a,priorities=f,church_name=church,observation=notes,action=step,action_owner=responsible,partner=companion,review_date=review,completed=done,revision=revision+1,updated_at=clock_timestamp() WHERE user_id=auth.uid();
 END IF;
 RETURN cf28_private.load();
END $$;
REVOKE ALL ON FUNCTION cf28_private.load(),cf28_private.save(jsonb,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf28_private.load(),cf28_private.save(jsonb,bigint) TO authenticated;
CREATE FUNCTION public.cf28_health_load() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT cf28_private.load() $$;
CREATE FUNCTION public.cf28_health_save(payload jsonb,expected_revision bigint) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf28_private.save(payload,expected_revision) $$;
REVOKE ALL ON FUNCTION public.cf28_health_load(),public.cf28_health_save(jsonb,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf28_health_load(),public.cf28_health_save(jsonb,bigint) TO authenticated;
COMMIT;
