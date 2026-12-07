BEGIN;
CREATE SCHEMA cf24_private;
REVOKE ALL ON SCHEMA cf24_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA cf24_private TO authenticated;
CREATE TABLE cf24_private.requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 title text NOT NULL CHECK(char_length(title) BETWEEN 1 AND 140),
 body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 5000),
 audience text NOT NULL CHECK(audience IN ('administrators','connect_group','sweet_group','fellowship')),
 connect_group_id uuid REFERENCES public.connect_groups(id) ON DELETE CASCADE,
 sweet_group_id uuid REFERENCES public.sweet_savvy_groups(id) ON DELETE CASCADE,
 review_status text NOT NULL CHECK(review_status IN ('shared','pending','declined')),
 state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','answered','withdrawn')),
 feedback text NOT NULL DEFAULT '' CHECK(char_length(feedback)<=2000),
 reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 CHECK((audience='connect_group' AND connect_group_id IS NOT NULL AND sweet_group_id IS NULL)
  OR (audience='sweet_group' AND sweet_group_id IS NOT NULL AND connect_group_id IS NULL)
  OR (audience IN ('administrators','fellowship') AND connect_group_id IS NULL AND sweet_group_id IS NULL)),
 CHECK(audience='fellowship' OR review_status='shared')
);
ALTER TABLE cf24_private.requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cf24_private.requests FROM PUBLIC,anon,authenticated;
CREATE INDEX prayer_author_time_idx ON cf24_private.requests(author_id,created_at DESC,id);
CREATE INDEX prayer_connect_idx ON cf24_private.requests(connect_group_id,created_at DESC) WHERE connect_group_id IS NOT NULL;
CREATE INDEX prayer_sweet_idx ON cf24_private.requests(sweet_group_id,created_at DESC) WHERE sweet_group_id IS NOT NULL;
CREATE INDEX prayer_review_idx ON cf24_private.requests(created_at,id) WHERE review_status='pending' AND state<>'withdrawn';
CREATE INDEX prayer_reviewer_idx ON cf24_private.requests(reviewed_by) WHERE reviewed_by IS NOT NULL;

CREATE FUNCTION cf24_private.group_access(kind text,gid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.is_approved() AND CASE kind
 WHEN 'connect_group' THEN EXISTS(SELECT 1 FROM public.connect_groups g WHERE g.id=gid AND g.status='active'
  AND (public.is_admin() OR (public.can_join_connect_groups() AND (public.is_group_subscriber(gid) OR public.is_group_facilitator(gid)))))
 WHEN 'sweet_group' THEN EXISTS(SELECT 1 FROM public.sweet_savvy_groups g WHERE g.id=gid AND g.active
  AND (public.is_admin() OR (public.can_access_sweet_savvy() AND EXISTS(SELECT 1 FROM public.sweet_savvy_memberships m WHERE m.group_id=gid AND m.user_id=auth.uid() AND m.status='approved'))))
 ELSE false END
$$;
REVOKE ALL ON FUNCTION cf24_private.group_access(text,uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION cf24_private.can_read(r cf24_private.requests) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.is_approved() AND (r.author_id=auth.uid() OR public.is_admin()
  OR (r.review_status='shared' AND r.state<>'withdrawn' AND
   (r.audience='fellowship' OR cf24_private.group_access(r.audience,coalesce(r.connect_group_id,r.sweet_group_id)))))
$$;
REVOKE ALL ON FUNCTION cf24_private.can_read(cf24_private.requests) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION cf24_private.list_requests(view_name text DEFAULT 'shared',page_number integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; groups jsonb; total_count integer; page_value integer; administrator boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_approved() THEN RAISE EXCEPTION 'Approved account required' USING ERRCODE='42501'; END IF;
 administrator:=public.is_admin();
 IF view_name IS NULL OR view_name NOT IN ('shared','mine','review') OR page_number IS NULL OR page_number<1 THEN RAISE EXCEPTION 'Invalid prayer request view' USING ERRCODE='22023'; END IF;
 IF view_name='review' AND NOT administrator THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 SELECT count(*) INTO total_count FROM cf24_private.requests r WHERE cf24_private.can_read(r) AND
  CASE view_name WHEN 'mine' THEN r.author_id=auth.uid()
   WHEN 'review' THEN r.audience='fellowship' AND r.review_status='pending' AND r.state<>'withdrawn'
   ELSE r.review_status='shared' AND r.state<>'withdrawn' END;
 page_value:=least(page_number,greatest(1,(total_count+24)/25));
 SELECT coalesce(jsonb_agg(to_jsonb(item)),'[]'::jsonb) INTO result FROM (
  SELECT r.id,r.author_id,p.full_name author_name,p.church_name author_church,r.title,r.body,r.audience,
   r.connect_group_id,r.sweet_group_id,r.review_status,r.state,r.revision,r.created_at,r.updated_at,
   CASE WHEN r.author_id=auth.uid() OR administrator THEN r.feedback ELSE NULL END feedback,
   CASE r.audience WHEN 'administrators' THEN 'Crossroads administrators only'
    WHEN 'fellowship' THEN 'All approved registered users'
    WHEN 'connect_group' THEN g.name||' and Crossroads administrators'
    WHEN 'sweet_group' THEN sg.name||' and Crossroads administrators' END audience_label
  FROM cf24_private.requests r JOIN public.profiles p ON p.id=r.author_id
  LEFT JOIN public.connect_groups g ON g.id=r.connect_group_id
  LEFT JOIN public.sweet_savvy_groups sg ON sg.id=r.sweet_group_id
  WHERE cf24_private.can_read(r) AND CASE view_name WHEN 'mine' THEN r.author_id=auth.uid()
   WHEN 'review' THEN r.audience='fellowship' AND r.review_status='pending' AND r.state<>'withdrawn'
   ELSE r.review_status='shared' AND r.state<>'withdrawn' END
  ORDER BY r.created_at DESC,r.id LIMIT 25 OFFSET (page_value-1)*25
 ) item;
 SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY g.name),'[]'::jsonb) INTO groups FROM (
  SELECT id,name,'connect_group'::text kind FROM public.connect_groups WHERE cf24_private.group_access('connect_group',id)
  UNION ALL SELECT id,name,'sweet_group'::text kind FROM public.sweet_savvy_groups WHERE cf24_private.group_access('sweet_group',id)
 ) g;
 RETURN jsonb_build_object('requests',result,'groups',groups,'total',total_count,'page',page_value,'page_size',25,'administrator',administrator);
END $$;
REVOKE ALL ON FUNCTION cf24_private.list_requests(text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf24_private.list_requests(text,integer) TO authenticated;
CREATE FUNCTION cf24_private.request_action(action text,payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles; old cf24_private.requests; rid uuid; title_value text; body_value text;
 audience_value text; gid uuid; review_value text; note text; decision text;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() FOR SHARE;
 IF actor.id IS NULL OR NOT actor.approved THEN RAISE EXCEPTION 'Approved account required' USING ERRCODE='42501'; END IF;
 IF payload IS NULL OR jsonb_typeof(payload)<>'object' THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 rid:=nullif(payload->>'id','')::uuid;
 IF rid IS NULL THEN RAISE EXCEPTION 'A request identifier is required' USING ERRCODE='22023'; END IF;
 SELECT * INTO old FROM cf24_private.requests WHERE id=rid FOR UPDATE;
 IF action='save' THEN
  IF old.id IS NOT NULL AND old.author_id<>actor.id THEN RAISE EXCEPTION 'Only the author may edit a prayer request' USING ERRCODE='42501'; END IF;
  title_value:=btrim(payload->>'title');body_value:=btrim(payload->>'body');audience_value:=payload->>'audience';gid:=nullif(payload->>'group_id','')::uuid;
  IF title_value IS NULL OR char_length(title_value) NOT BETWEEN 1 AND 140 OR body_value IS NULL OR char_length(body_value) NOT BETWEEN 1 AND 5000
   OR audience_value IS NULL OR audience_value NOT IN ('administrators','connect_group','sweet_group','fellowship') THEN RAISE EXCEPTION 'Provide a title, request, and sharing audience' USING ERRCODE='22023'; END IF;
  IF audience_value IN ('connect_group','sweet_group') THEN
   IF gid IS NULL OR NOT cf24_private.group_access(audience_value,gid) THEN RAISE EXCEPTION 'Choose one of your approved groups' USING ERRCODE='42501'; END IF;
  ELSIF gid IS NOT NULL THEN RAISE EXCEPTION 'This audience does not use a group' USING ERRCODE='22023'; END IF;
  review_value:=CASE WHEN audience_value='fellowship' THEN 'pending' ELSE 'shared' END;
  IF old.id IS NULL THEN
   IF payload->>'expected_revision' IS NOT NULL THEN RAISE EXCEPTION 'Request no longer exists' USING ERRCODE='40001'; END IF;
   INSERT INTO cf24_private.requests(id,author_id,title,body,audience,connect_group_id,sweet_group_id,review_status)
   VALUES(rid,actor.id,title_value,body_value,audience_value,CASE WHEN audience_value='connect_group' THEN gid END,CASE WHEN audience_value='sweet_group' THEN gid END,review_value);
  ELSE
   IF old.revision IS DISTINCT FROM (payload->>'expected_revision')::bigint THEN RAISE EXCEPTION 'Request changed. Refresh before saving.' USING ERRCODE='40001'; END IF;
   IF old.state='withdrawn' THEN RAISE EXCEPTION 'This request was withdrawn. Create a new request to share again.' USING ERRCODE='22023'; END IF;
   UPDATE cf24_private.requests SET title=title_value,body=body_value,audience=audience_value,
    connect_group_id=CASE WHEN audience_value='connect_group' THEN gid END,sweet_group_id=CASE WHEN audience_value='sweet_group' THEN gid END,
    review_status=review_value,feedback='',reviewed_by=NULL,reviewed_at=NULL,revision=revision+1,updated_at=clock_timestamp() WHERE id=rid;
  END IF;
 ELSE
  IF old.id IS NULL OR (old.author_id<>actor.id AND actor.role<>'admin') THEN RAISE EXCEPTION 'Request unavailable' USING ERRCODE='42501'; END IF;
  IF old.revision IS DISTINCT FROM (payload->>'expected_revision')::bigint THEN RAISE EXCEPTION 'Request changed. Refresh before saving.' USING ERRCODE='40001'; END IF;
  IF action='review' THEN
   IF actor.role<>'admin' THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
   decision:=payload->>'decision';note:=btrim(coalesce(payload->>'feedback',''));
   IF old.audience<>'fellowship' OR old.review_status<>'pending' OR old.state='withdrawn' OR decision IS NULL OR decision NOT IN ('approve','decline') OR char_length(note)>2000 OR (decision='decline' AND note='') THEN RAISE EXCEPTION 'Choose a pending request and decision; provide feedback when declining' USING ERRCODE='22023'; END IF;
   UPDATE cf24_private.requests SET review_status=CASE WHEN decision='approve' THEN 'shared' ELSE 'declined' END,
    feedback=note,reviewed_by=actor.id,reviewed_at=clock_timestamp(),revision=revision+1,updated_at=clock_timestamp() WHERE id=rid;
  ELSIF action='withdraw' THEN
   UPDATE cf24_private.requests SET state='withdrawn',revision=revision+1,updated_at=clock_timestamp() WHERE id=rid;
  ELSIF action='answered' THEN
   IF old.author_id<>actor.id THEN RAISE EXCEPTION 'Only the author may mark a request answered' USING ERRCODE='42501'; END IF;
   IF old.state<>'open' THEN RAISE EXCEPTION 'Request is not open' USING ERRCODE='22023'; END IF;
   UPDATE cf24_private.requests SET state='answered',revision=revision+1,updated_at=clock_timestamp() WHERE id=rid;
  ELSE RAISE EXCEPTION 'Unknown prayer request action' USING ERRCODE='22023'; END IF;
 END IF;
 -- Audit audience and decision metadata, without copying sensitive prayer text.
 INSERT INTO cf3_private.cf3_audit(actor_id,actor_name,kind,target_id,before_value,after_value)
 VALUES(actor.id,coalesce(nullif(actor.full_name,''),'Account'),'prayer:'||action,rid,
  CASE WHEN old.id IS NULL THEN NULL ELSE jsonb_build_object('audience',old.audience,'review_status',old.review_status,'state',old.state) END,
  (SELECT jsonb_build_object('audience',r.audience,'review_status',r.review_status,'state',r.state) FROM cf24_private.requests r WHERE r.id=rid));
 RETURN (SELECT jsonb_build_object('id',id,'review_status',review_status,'state',state,'revision',revision) FROM cf24_private.requests WHERE id=rid);
END $$;
REVOKE ALL ON FUNCTION cf24_private.request_action(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf24_private.request_action(text,jsonb) TO authenticated;
CREATE FUNCTION public.cf24_prayer_list(view_name text DEFAULT 'shared',page_number integer DEFAULT 1)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT cf24_private.list_requests(view_name,page_number) $$;
CREATE FUNCTION public.cf24_prayer_action(action text,payload jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf24_private.request_action(action,payload) $$;
REVOKE ALL ON FUNCTION public.cf24_prayer_list(text,integer),public.cf24_prayer_action(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf24_prayer_list(text,integer),public.cf24_prayer_action(text,jsonb) TO authenticated;
COMMIT;
