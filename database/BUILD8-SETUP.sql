-- Sweet & Savvy: private groups for verified pastors' wives, with membership approval.
BEGIN;
ALTER TABLE public.profiles ADD COLUMN sweet_savvy_access boolean NOT NULL DEFAULT false;
CREATE SCHEMA cf8_private;
REVOKE ALL ON SCHEMA cf8_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA cf8_private TO authenticated;
CREATE FUNCTION cf8_private.can_access_sweet_savvy() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=(SELECT auth.uid()) AND approved
  AND (sweet_savvy_access OR role='admin'));
$$;
REVOKE ALL ON FUNCTION cf8_private.can_access_sweet_savvy() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf8_private.can_access_sweet_savvy() TO authenticated;
CREATE FUNCTION public.can_access_sweet_savvy() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT cf8_private.can_access_sweet_savvy() $$;
REVOKE ALL ON FUNCTION public.can_access_sweet_savvy() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_access_sweet_savvy() TO authenticated;

CREATE TABLE public.sweet_savvy_groups(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL UNIQUE CHECK(char_length(name) BETWEEN 1 AND 150),
 region text NOT NULL DEFAULT '',
 description text NOT NULL DEFAULT 'Connections for pastors'' wives: friendship, prayer, and encouragement.',
 sort_order integer NOT NULL DEFAULT 0,
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.sweet_savvy_gatherings(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 group_id uuid NOT NULL REFERENCES public.sweet_savvy_groups(id) ON DELETE CASCADE,
 meeting_date date NOT NULL,
 meeting_time text NOT NULL DEFAULT '' CHECK(char_length(meeting_time)<=100),
 location text NOT NULL DEFAULT '' CHECK(char_length(location)<=300),
 UNIQUE(group_id,meeting_date)
);
CREATE TABLE public.sweet_savvy_memberships(
 group_id uuid NOT NULL REFERENCES public.sweet_savvy_groups(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined','cancelled')),
 requested_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 reviewed_by uuid REFERENCES public.profiles(id),
 reviewed_at timestamptz,
 feedback text NOT NULL DEFAULT '' CHECK(char_length(feedback)<=2000),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(group_id,user_id)
);
CREATE INDEX sweet_savvy_memberships_user_idx ON public.sweet_savvy_memberships(user_id,status);
CREATE INDEX sweet_savvy_memberships_reviewer_idx ON public.sweet_savvy_memberships(reviewed_by) WHERE reviewed_by IS NOT NULL;
CREATE INDEX sweet_savvy_pending_idx ON public.sweet_savvy_memberships(requested_at) WHERE status='pending';
ALTER TABLE public.sweet_savvy_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sweet_savvy_gatherings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sweet_savvy_memberships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sweet_savvy_groups,public.sweet_savvy_gatherings,public.sweet_savvy_memberships FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.sweet_savvy_groups,public.sweet_savvy_gatherings,public.sweet_savvy_memberships TO authenticated;
CREATE POLICY sweet_savvy_group_read ON public.sweet_savvy_groups FOR SELECT TO authenticated
 USING((SELECT public.can_access_sweet_savvy()) AND (active OR (SELECT public.is_admin())));
CREATE POLICY sweet_savvy_gathering_read ON public.sweet_savvy_gatherings FOR SELECT TO authenticated
 USING((SELECT public.can_access_sweet_savvy()) AND EXISTS(SELECT 1 FROM public.sweet_savvy_groups g WHERE g.id=group_id));
CREATE POLICY sweet_savvy_membership_read ON public.sweet_savvy_memberships FOR SELECT TO authenticated
 USING((SELECT public.is_admin()) OR ((SELECT public.can_access_sweet_savvy()) AND user_id=(SELECT auth.uid())));

CREATE FUNCTION cf8_private.sweet_savvy_action(action text,payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles; target public.profiles; gid uuid; uid uuid; previous public.sweet_savvy_memberships;
 decision text; note text;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() FOR SHARE;
 IF actor.id IS NULL OR NOT actor.approved THEN RAISE EXCEPTION 'Approved account required' USING ERRCODE='42501'; END IF;
 IF action IN ('request_membership','leave_group') THEN
  IF NOT actor.sweet_savvy_access THEN RAISE EXCEPTION 'Sweet & Savvy membership is reserved for verified pastors'' wives' USING ERRCODE='42501'; END IF;
 ELSIF action='review_membership' THEN
  IF actor.role<>'admin' THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 ELSE RAISE EXCEPTION 'Unknown Sweet & Savvy action' USING ERRCODE='22023'; END IF;
 IF payload IS NULL OR jsonb_typeof(payload)<>'object' THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 gid=nullif(payload->>'group_id','')::uuid;
 IF gid IS NULL THEN RAISE EXCEPTION 'Choose a regional group' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.sweet_savvy_groups WHERE id=gid AND active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This group is unavailable' USING ERRCODE='22023'; END IF;
 IF action='request_membership' THEN
  INSERT INTO public.sweet_savvy_memberships(group_id,user_id) VALUES(gid,actor.id)
  ON CONFLICT(group_id,user_id) DO UPDATE SET status='pending',requested_at=clock_timestamp(),updated_at=clock_timestamp(),
   reviewed_by=NULL,reviewed_at=NULL,feedback='',revision=public.sweet_savvy_memberships.revision+1
  WHERE public.sweet_savvy_memberships.status IN ('declined','cancelled');
 ELSIF action='leave_group' THEN
  UPDATE public.sweet_savvy_memberships SET status='cancelled',updated_at=clock_timestamp(),revision=revision+1
   WHERE group_id=gid AND user_id=actor.id AND status IN ('pending','approved');
  IF NOT FOUND THEN RAISE EXCEPTION 'No active membership request to cancel' USING ERRCODE='22023'; END IF;
 ELSE
  uid=nullif(payload->>'user_id','')::uuid;
  IF uid IS NULL OR uid=actor.id THEN RAISE EXCEPTION 'Review another member''s request' USING ERRCODE='42501'; END IF;
  SELECT * INTO previous FROM public.sweet_savvy_memberships WHERE group_id=gid AND user_id=uid FOR UPDATE;
  IF NOT FOUND OR previous.status<>'pending' OR previous.revision IS DISTINCT FROM (payload->>'expected_revision')::bigint THEN
   RAISE EXCEPTION 'This request changed. Refresh before reviewing it.' USING ERRCODE='22023'; END IF;
  decision=payload->>'status';note=coalesce(btrim(payload->>'feedback'),'');
  IF decision IS NULL OR decision NOT IN ('approved','declined') OR char_length(note)>2000 THEN RAISE EXCEPTION 'Choose a valid decision and a note up to 2000 characters' USING ERRCODE='22023'; END IF;
  IF decision='approved' THEN
   SELECT * INTO target FROM public.profiles WHERE id=uid FOR SHARE;
   IF target.id IS NULL OR NOT target.approved OR NOT target.sweet_savvy_access THEN
    RAISE EXCEPTION 'Confirm the member''s pastor''s wife account eligibility first' USING ERRCODE='42501'; END IF;
  END IF;
  UPDATE public.sweet_savvy_memberships SET status=decision,feedback=note,reviewed_by=actor.id,reviewed_at=clock_timestamp(),
   updated_at=clock_timestamp(),revision=revision+1 WHERE group_id=gid AND user_id=uid;
 END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION cf8_private.sweet_savvy_action(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf8_private.sweet_savvy_action(text,jsonb) TO authenticated;
CREATE FUNCTION public.cf8_sweet_savvy_action(action text,payload jsonb) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf8_private.sweet_savvy_action(action,payload) $$;
REVOKE ALL ON FUNCTION public.cf8_sweet_savvy_action(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf8_sweet_savvy_action(text,jsonb) TO authenticated;

CREATE FUNCTION cf8_private.set_account_access(target_user uuid,new_role text,new_approved boolean,new_connect_access boolean,new_sweet_savvy_access boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 IF new_sweet_savvy_access IS NULL THEN RAISE EXCEPTION 'Choose Sweet & Savvy eligibility' USING ERRCODE='22023'; END IF;
 PERFORM cf7_private.set_account_access(target_user,new_role,new_approved,new_connect_access);
 UPDATE public.profiles SET sweet_savvy_access=new_sweet_savvy_access WHERE id=target_user;
END $$;
REVOKE ALL ON FUNCTION cf8_private.set_account_access(uuid,text,boolean,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf8_private.set_account_access(uuid,text,boolean,boolean,boolean) TO authenticated;
CREATE FUNCTION public.cf8_set_account_access(target_user uuid,new_role text,new_approved boolean,new_connect_access boolean,new_sweet_savvy_access boolean)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT cf8_private.set_account_access(target_user,new_role,new_approved,new_connect_access,new_sweet_savvy_access)
$$;
REVOKE ALL ON FUNCTION public.cf8_set_account_access(uuid,text,boolean,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf8_set_account_access(uuid,text,boolean,boolean,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION cf7_private.admin_accounts() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM (
  SELECT p.id,p.full_name,p.church_name,p.ministry_role,p.phone,u.email,p.role,p.approved,p.connect_group_access,p.sweet_savvy_access
  FROM public.profiles p JOIN auth.users u ON u.id=p.id ORDER BY p.created_at DESC,p.id LIMIT 200
 ) p),'[]'::jsonb);
END $$;
CREATE FUNCTION cf8_private.audit_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE before_data jsonb;after_data jsonb;gid uuid;target uuid;
BEGIN
 IF TG_TABLE_NAME='profiles' THEN
  before_data=jsonb_build_object('sweet_savvy_access',OLD.sweet_savvy_access);
  after_data=jsonb_build_object('sweet_savvy_access',NEW.sweet_savvy_access);target=NEW.id;
 ELSE
  IF TG_OP='UPDATE' THEN before_data=to_jsonb(OLD)-'feedback'; END IF;
  after_data=to_jsonb(NEW)-'feedback';gid=NEW.group_id;target=NEW.user_id;
 END IF;
 INSERT INTO cf3_private.cf3_audit(actor_id,actor_name,kind,group_id,target_id,before_value,after_value)
 VALUES(auth.uid(),coalesce((SELECT nullif(full_name,'') FROM public.profiles WHERE id=auth.uid()),'Database administrator'),
 CASE WHEN TG_TABLE_NAME='profiles' THEN 'profiles:sweet_savvy_access' ELSE 'sweet_savvy_membership:'||lower(TG_OP) END,
 gid,target,before_data,after_data);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION cf8_private.audit_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sweet_savvy_access_audit AFTER UPDATE OF sweet_savvy_access ON public.profiles
 FOR EACH ROW WHEN(OLD.sweet_savvy_access IS DISTINCT FROM NEW.sweet_savvy_access) EXECUTE FUNCTION cf8_private.audit_change();
CREATE TRIGGER sweet_savvy_membership_audit AFTER INSERT OR UPDATE ON public.sweet_savvy_memberships
 FOR EACH ROW EXECUTE FUNCTION cf8_private.audit_change();

-- Regional schedule data is loaded privately after this schema migration.
COMMIT;
