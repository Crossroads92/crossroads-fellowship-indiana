-- Build 3 setup for the inspected Build 2 schema. REVIEW; NOT APPLIED TO LIVE SUPABASE.
-- Run once as database owner in a staging copy first. The transaction is atomic.
BEGIN;
DO $$ BEGIN
 IF to_regnamespace('cf3_private') IS NOT NULL THEN
  RAISE EXCEPTION 'Build 3 is already installed; do not rerun this setup';
 END IF;
END $$;
CREATE SCHEMA cf3_private;
REVOKE ALL ON SCHEMA cf3_private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA cf3_private TO authenticated;

-- Existing subscriptions retain access. New requests require explicit approval.
ALTER TABLE public.group_subscriptions ADD COLUMN membership_status text NOT NULL DEFAULT 'approved'
 CHECK (membership_status IN ('pending','approved','declined'));
ALTER TABLE public.group_subscriptions ALTER COLUMN membership_status SET DEFAULT 'pending';
ALTER TABLE public.group_meetings ADD COLUMN revision bigint NOT NULL DEFAULT 1;
ALTER TABLE public.group_announcements ADD COLUMN revision bigint NOT NULL DEFAULT 1;
CREATE INDEX cf3_subscriptions_user_idx ON public.group_subscriptions(user_id, membership_status);
CREATE INDEX cf3_facilitators_user_idx ON public.group_facilitators(user_id, group_id);
CREATE INDEX cf3_meetings_group_time_idx ON public.group_meetings(group_id, starts_at);
CREATE INDEX cf3_announcements_group_time_idx ON public.group_announcements(group_id, created_at DESC);
CREATE INDEX cf3_pending_accounts_idx ON public.profiles(created_at) WHERE NOT approved AND role='member';

-- Users may request membership and edit their notification flag, never approve themselves.
REVOKE INSERT, UPDATE ON public.group_subscriptions FROM authenticated;
REVOKE INSERT (group_id,user_id,notifications_enabled,subscribed_at,membership_status),
 UPDATE (group_id,user_id,notifications_enabled,subscribed_at,membership_status)
 ON public.group_subscriptions FROM authenticated;
GRANT INSERT (group_id,user_id,notifications_enabled), UPDATE (notifications_enabled)
 ON public.group_subscriptions TO authenticated;
CREATE OR REPLACE FUNCTION public.is_group_subscriber(target_group uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.is_approved() AND EXISTS (
  SELECT 1 FROM public.group_subscriptions WHERE group_id=target_group
   AND user_id=auth.uid() AND membership_status='approved');
$$;
REVOKE ALL ON FUNCTION public.is_group_subscriber(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_group_subscriber(uuid) TO authenticated;

CREATE TABLE cf3_private.cf3_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 occurred_at timestamptz NOT NULL DEFAULT now(),
 actor_id uuid,
 actor_name text NOT NULL,
 kind text NOT NULL,
 group_id uuid,
 target_id uuid,
 before_value jsonb,
 after_value jsonb
);
ALTER TABLE cf3_private.cf3_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cf3_private.cf3_audit FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE cf3_private.cf3_audit_id_seq FROM PUBLIC, anon, authenticated;
CREATE INDEX cf3_audit_group_time_idx ON cf3_private.cf3_audit(group_id,occurred_at DESC,id DESC);
CREATE INDEX cf3_audit_actor_time_idx ON cf3_private.cf3_audit(actor_id,occurred_at DESC,id DESC);

CREATE FUNCTION cf3_private.cf3_audit_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b jsonb; a jsonb; gid uuid; target uuid; actor text;
BEGIN
 IF TG_OP<>'INSERT' THEN b=to_jsonb(OLD); END IF;
 IF TG_OP<>'DELETE' THEN a=to_jsonb(NEW); END IF;
 IF TG_TABLE_NAME='profiles' THEN
  IF OLD.role IS NOT DISTINCT FROM NEW.role AND OLD.approved IS NOT DISTINCT FROM NEW.approved THEN RETURN NEW; END IF;
  target=NEW.id;
  b=jsonb_build_object('role',OLD.role,'approved',OLD.approved,'name',OLD.full_name);
  a=jsonb_build_object('role',NEW.role,'approved',NEW.approved,'name',NEW.full_name);
 ELSE
  gid=coalesce((a->>'group_id')::uuid,(b->>'group_id')::uuid);
  target=coalesce((a->>'user_id')::uuid,(b->>'user_id')::uuid,(a->>'id')::uuid,(b->>'id')::uuid);
  -- Audit descriptive metadata, without duplicating announcement bodies.
  b=b-'body'-'description'; a=a-'body'-'description';
 END IF;
 SELECT nullif(full_name,'') INTO actor FROM public.profiles WHERE id=auth.uid();
 INSERT INTO cf3_private.cf3_audit(actor_id,actor_name,kind,group_id,target_id,before_value,after_value)
 VALUES(auth.uid(),coalesce(actor,CASE WHEN auth.uid() IS NULL THEN 'Database administrator' ELSE 'Account' END),
  TG_TABLE_NAME||':'||lower(TG_OP),gid,target,b,a);
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
REVOKE ALL ON FUNCTION cf3_private.cf3_audit_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cf3_profile_audit AFTER UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION cf3_private.cf3_audit_change();
CREATE TRIGGER cf3_assignment_audit AFTER INSERT OR UPDATE OR DELETE ON public.group_facilitators FOR EACH ROW EXECUTE FUNCTION cf3_private.cf3_audit_change();
CREATE TRIGGER cf3_membership_audit AFTER INSERT OR UPDATE OR DELETE ON public.group_subscriptions FOR EACH ROW EXECUTE FUNCTION cf3_private.cf3_audit_change();
CREATE TRIGGER cf3_meeting_audit AFTER INSERT OR UPDATE OR DELETE ON public.group_meetings FOR EACH ROW EXECUTE FUNCTION cf3_private.cf3_audit_change();
CREATE TRIGGER cf3_announcement_audit AFTER INSERT OR UPDATE OR DELETE ON public.group_announcements FOR EACH ROW EXECUTE FUNCTION cf3_private.cf3_audit_change();
CREATE FUNCTION cf3_private.cf3_revision() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
 BEGIN NEW.revision=OLD.revision+1; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION cf3_private.cf3_revision() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cf3_meeting_revision BEFORE UPDATE ON public.group_meetings FOR EACH ROW EXECUTE FUNCTION cf3_private.cf3_revision();
CREATE TRIGGER cf3_announcement_revision BEFORE UPDATE ON public.group_announcements FOR EACH ROW EXECUTE FUNCTION cf3_private.cf3_revision();

-- Privileged implementations stay in a non-exposed schema. Public RPCs are invokers.
CREATE FUNCTION cf3_private.cf3_dashboard() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles; gids uuid[]; administrator boolean;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid();
 IF actor.id IS NULL OR NOT actor.approved OR actor.role NOT IN ('admin','facilitator') THEN
  RAISE EXCEPTION 'Facilitator access required' USING ERRCODE='42501'; END IF;
 administrator=actor.role='admin';
 SELECT coalesce(array_agg(g.id),'{}') INTO gids FROM public.connect_groups g
 WHERE administrator OR EXISTS(SELECT 1 FROM public.group_facilitators f WHERE f.group_id=g.id AND f.user_id=actor.id);
 RETURN jsonb_build_object('version',3,'is_admin',administrator,'actor_id',actor.id,
  'groups',coalesce((SELECT jsonb_agg(to_jsonb(g) ORDER BY g.name) FROM public.connect_groups g WHERE g.id=ANY(gids)),'[]'::jsonb),
  'assignments',coalesce((SELECT jsonb_agg(to_jsonb(f)) FROM (SELECT gf.group_id,gf.user_id,p.full_name FROM public.group_facilitators gf JOIN public.profiles p ON p.id=gf.user_id WHERE gf.group_id=ANY(gids)) f),'[]'::jsonb),
  'memberships',coalesce((SELECT jsonb_agg(to_jsonb(m)) FROM (
   SELECT s.*,p.full_name,p.church_name,p.ministry_role,p.approved AS account_approved
   FROM public.group_subscriptions s JOIN public.profiles p ON p.id=s.user_id
   WHERE s.group_id=ANY(gids) ORDER BY s.subscribed_at DESC LIMIT 1000) m),'[]'::jsonb),
  'pending_accounts',coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM (
   SELECT id,full_name,church_name,ministry_role FROM public.profiles
   WHERE NOT approved AND role='member' AND (administrator OR cardinality(gids)>0)
   ORDER BY created_at LIMIT 200) p),'[]'::jsonb),
  'people',CASE WHEN administrator THEN coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM (
   SELECT id,full_name,church_name,ministry_role,approved,role FROM public.profiles ORDER BY created_at DESC LIMIT 1000) p),'[]'::jsonb) ELSE '[]'::jsonb END,
  'meetings',coalesce((SELECT jsonb_agg(to_jsonb(m)) FROM (
   SELECT * FROM public.group_meetings WHERE group_id=ANY(gids) ORDER BY starts_at DESC LIMIT 300) m),'[]'::jsonb),
  'announcements',coalesce((SELECT jsonb_agg(to_jsonb(a)) FROM (
   SELECT * FROM public.group_announcements WHERE group_id=ANY(gids) ORDER BY created_at DESC LIMIT 300) a),'[]'::jsonb),
  'history',coalesce((SELECT jsonb_agg(to_jsonb(h)) FROM (
   SELECT * FROM cf3_private.cf3_audit WHERE administrator OR group_id=ANY(gids) OR actor_id=actor.id
   ORDER BY occurred_at DESC,id DESC LIMIT 200) h),'[]'::jsonb));
END $$;
CREATE FUNCTION cf3_private.cf3_member_snapshot() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE gids uuid[];
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_approved() THEN RAISE EXCEPTION 'Approved account required' USING ERRCODE='42501'; END IF;
 SELECT coalesce(array_agg(group_id),'{}') INTO gids FROM public.group_subscriptions
 WHERE user_id=auth.uid() AND membership_status='approved';
 RETURN jsonb_build_object('version',3,'memberships',coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM public.group_subscriptions s WHERE s.user_id=auth.uid()),'[]'::jsonb),
 'meetings',coalesce((SELECT jsonb_agg(to_jsonb(m)) FROM (SELECT id,group_id,title,starts_at,location,description,status FROM public.group_meetings
  WHERE group_id=ANY(gids) AND status IN ('confirmed','cancelled','completed') ORDER BY starts_at DESC LIMIT 100) m),'[]'::jsonb),
 'announcements',coalesce((SELECT jsonb_agg(to_jsonb(a)) FROM (SELECT id,group_id,title,body,created_at FROM public.group_announcements
  WHERE group_id=ANY(gids) ORDER BY created_at DESC LIMIT 100) a),'[]'::jsonb));
END $$;

CREATE FUNCTION cf3_private.cf3_action(action text,payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles; target public.profiles; gid uuid; tid uuid; item uuid; oldstatus text;
 title_value text; body_value text; status_value text; start_value timestamptz;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() FOR SHARE;
 IF actor.id IS NULL OR NOT actor.approved THEN RAISE EXCEPTION 'Approved account required' USING ERRCODE='42501'; END IF;
 IF payload IS NULL OR jsonb_typeof(payload)<>'object' THEN RAISE EXCEPTION 'Invalid request'; END IF;
 gid=nullif(payload->>'group_id','')::uuid; tid=nullif(payload->>'user_id','')::uuid; item=nullif(payload->>'id','')::uuid;
 IF action IN ('request_membership','leave_group') THEN
  IF gid IS NULL THEN RAISE EXCEPTION 'Choose a group'; END IF;
  IF action='leave_group' THEN
   DELETE FROM public.group_subscriptions WHERE group_id=gid AND user_id=actor.id;
  ELSE
   PERFORM 1 FROM public.connect_groups WHERE id=gid AND status='active' FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'This group is not accepting membership requests'; END IF;
   INSERT INTO public.group_subscriptions(group_id,user_id,membership_status) VALUES(gid,actor.id,'pending')
   ON CONFLICT(group_id,user_id) DO UPDATE SET membership_status='pending',subscribed_at=now()
   WHERE public.group_subscriptions.membership_status='declined';
  END IF;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF actor.role NOT IN ('admin','facilitator') THEN RAISE EXCEPTION 'Facilitator access required' USING ERRCODE='42501'; END IF;
 IF actor.role<>'admin' THEN
  -- Keep the assignment locked until the action commits, including general account approvals.
  PERFORM 1 FROM public.group_facilitators WHERE user_id=actor.id AND (gid IS NULL OR group_id=gid) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'You are not assigned to this group' USING ERRCODE='42501'; END IF;
 END IF;
 IF action='approve_account' THEN
  IF tid=actor.id THEN RAISE EXCEPTION 'You cannot approve your own account'; END IF;
  SELECT * INTO target FROM public.profiles WHERE id=tid FOR UPDATE;
  IF target.id IS NULL OR target.role<>'member' OR target.approved THEN RAISE EXCEPTION 'This account is no longer awaiting member approval'; END IF;
  UPDATE public.profiles SET approved=true WHERE id=tid;
 ELSIF action IN ('assign_facilitator','remove_facilitator') THEN
  IF actor.role<>'admin' THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
  IF gid IS NULL OR tid IS NULL THEN RAISE EXCEPTION 'Choose a group and account'; END IF;
  IF action='assign_facilitator' THEN
   SELECT * INTO target FROM public.profiles WHERE id=tid FOR SHARE;
   IF target.id IS NULL OR NOT target.approved OR target.role NOT IN ('admin','facilitator') THEN RAISE EXCEPTION 'Choose an approved facilitator or administrator'; END IF;
   INSERT INTO public.group_facilitators(group_id,user_id) VALUES(gid,tid) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM public.group_facilitators WHERE group_id=gid AND user_id=tid; END IF;
 ELSIF action='review_membership' THEN
  SELECT membership_status INTO oldstatus FROM public.group_subscriptions WHERE group_id=gid AND user_id=tid FOR UPDATE;
  IF NOT FOUND OR oldstatus IS DISTINCT FROM payload->>'expected_status' THEN RAISE EXCEPTION 'Membership changed. Refresh before reviewing it.'; END IF;
  IF tid=actor.id THEN RAISE EXCEPTION 'You cannot review your own membership'; END IF;
  status_value=payload->>'membership_status';
  IF status_value IS NULL OR status_value NOT IN ('approved','declined') THEN RAISE EXCEPTION 'Invalid membership decision'; END IF;
  IF status_value='approved' THEN
   PERFORM 1 FROM public.profiles WHERE id=tid AND approved FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Approve the Crossroads account first'; END IF;
  END IF;
  UPDATE public.group_subscriptions SET membership_status=status_value WHERE group_id=gid AND user_id=tid;
 ELSIF action IN ('save_meeting','remove_meeting','save_announcement','remove_announcement') THEN
  IF gid IS NULL OR NOT EXISTS(SELECT 1 FROM public.connect_groups WHERE id=gid) THEN RAISE EXCEPTION 'Group unavailable'; END IF;
  IF action LIKE 'save_%' THEN
   title_value=btrim(payload->>'title');
   IF title_value IS NULL OR char_length(title_value) NOT BETWEEN 1 AND 140 THEN RAISE EXCEPTION 'Title must contain 1–140 characters'; END IF;
  END IF;
  IF action='save_meeting' THEN
   start_value=(payload->>'starts_at')::timestamptz;status_value=payload->>'status';
   IF start_value IS NULL OR status_value IS NULL OR status_value NOT IN ('scheduled','confirmed','cancelled','completed') THEN RAISE EXCEPTION 'Provide a valid time and meeting status'; END IF;
   IF coalesce(char_length(payload->>'location'),0)>300 OR coalesce(char_length(payload->>'description'),0)>5000 THEN RAISE EXCEPTION 'Meeting details are too long'; END IF;
   IF item IS NULL THEN
    INSERT INTO public.group_meetings(group_id,title,starts_at,location,description,status)
    VALUES(gid,title_value,start_value,payload->>'location',payload->>'description',status_value) RETURNING id INTO item;
   ELSE
    UPDATE public.group_meetings SET title=title_value,starts_at=start_value,location=payload->>'location',description=payload->>'description',status=status_value
    WHERE id=item AND group_id=gid AND revision=(payload->>'expected_revision')::bigint;
    IF NOT FOUND THEN RAISE EXCEPTION 'Meeting changed or is unavailable. Refresh before saving.'; END IF;
   END IF;
  ELSIF action='remove_meeting' THEN
   DELETE FROM public.group_meetings WHERE id=item AND group_id=gid AND revision=(payload->>'expected_revision')::bigint;
   IF NOT FOUND THEN RAISE EXCEPTION 'Meeting changed or is unavailable. Refresh before deleting.'; END IF;
  ELSIF action='save_announcement' THEN
   body_value=btrim(payload->>'body');
   IF body_value IS NULL OR char_length(body_value) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Announcement must contain 1–5000 characters'; END IF;
   IF item IS NULL THEN
    INSERT INTO public.group_announcements(group_id,author_id,title,body) VALUES(gid,actor.id,title_value,body_value) RETURNING id INTO item;
   ELSE
    UPDATE public.group_announcements SET title=title_value,body=body_value WHERE id=item AND group_id=gid AND revision=(payload->>'expected_revision')::bigint;
    IF NOT FOUND THEN RAISE EXCEPTION 'Announcement changed or is unavailable. Refresh before saving.'; END IF;
   END IF;
  ELSE
   DELETE FROM public.group_announcements WHERE id=item AND group_id=gid AND revision=(payload->>'expected_revision')::bigint;
   IF NOT FOUND THEN RAISE EXCEPTION 'Announcement changed or is unavailable. Refresh before deleting.'; END IF;
  END IF;
 ELSE RAISE EXCEPTION 'Unknown dashboard action'; END IF;
 RETURN jsonb_build_object('ok',true,'id',item);
END $$;
REVOKE ALL ON FUNCTION cf3_private.cf3_dashboard(),cf3_private.cf3_member_snapshot(),cf3_private.cf3_action(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf3_private.cf3_dashboard(),cf3_private.cf3_member_snapshot(),cf3_private.cf3_action(text,jsonb) TO authenticated;
CREATE FUNCTION public.cf3_dashboard() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT cf3_private.cf3_dashboard() $$;
CREATE FUNCTION public.cf3_member_snapshot() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT cf3_private.cf3_member_snapshot() $$;
CREATE FUNCTION public.cf3_action(action text,payload jsonb) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$ SELECT cf3_private.cf3_action(action,payload) $$;
REVOKE ALL ON FUNCTION public.cf3_dashboard(),public.cf3_member_snapshot(),public.cf3_action(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf3_dashboard(),public.cf3_member_snapshot(),public.cf3_action(text,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
