-- Church member registration and separately verified pastor Connect Group eligibility.
BEGIN;
ALTER TABLE public.profiles ADD COLUMN phone text NOT NULL DEFAULT '' CHECK (char_length(phone)<=40);
ALTER TABLE public.profiles ADD COLUMN connect_group_access boolean NOT NULL DEFAULT false;
GRANT UPDATE(phone) ON public.profiles TO authenticated;
-- Preserve existing participants, including previously requested memberships. New accounts default to no Connect access.
UPDATE public.profiles p SET connect_group_access=true WHERE p.approved AND
 (p.role IN ('admin','facilitator') OR EXISTS(SELECT 1 FROM public.group_subscriptions s WHERE s.user_id=p.id));
CREATE SCHEMA cf7_private;
REVOKE ALL ON SCHEMA cf7_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA cf7_private TO authenticated;
CREATE FUNCTION cf7_private.can_join_connect_groups() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=(SELECT auth.uid()) AND approved
  AND (connect_group_access OR role IN ('admin','facilitator')));
$$;
REVOKE ALL ON FUNCTION cf7_private.can_join_connect_groups() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf7_private.can_join_connect_groups() TO authenticated;
CREATE FUNCTION public.can_join_connect_groups() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT cf7_private.can_join_connect_groups() $$;
REVOKE ALL ON FUNCTION public.can_join_connect_groups() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_join_connect_groups() TO authenticated;
ALTER POLICY subscriptions_insert ON public.group_subscriptions WITH CHECK
 (user_id=(SELECT auth.uid()) AND (SELECT public.can_join_connect_groups()) AND EXISTS
  (SELECT 1 FROM public.connect_groups g WHERE g.id=group_subscriptions.group_id AND g.status='active'));
ALTER POLICY subscriptions_update ON public.group_subscriptions USING
 (user_id=(SELECT auth.uid()) AND (SELECT public.can_join_connect_groups())) WITH CHECK
 (user_id=(SELECT auth.uid()) AND (SELECT public.can_join_connect_groups()));
ALTER POLICY contacts_approved_read ON public.facilitator_contacts USING ((SELECT public.can_join_connect_groups()));
CREATE OR REPLACE FUNCTION public.is_group_subscriber(target_group uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT cf7_private.can_join_connect_groups() AND EXISTS (
  SELECT 1 FROM public.group_subscriptions WHERE group_id=target_group
   AND user_id=auth.uid() AND membership_status='approved');
$function$
;
CREATE OR REPLACE FUNCTION cf3_private.cf3_member_snapshot()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE gids uuid[];
BEGIN
 IF auth.uid() IS NULL OR NOT cf7_private.can_join_connect_groups() THEN RAISE EXCEPTION 'Approved pastor Connect Group access required' USING ERRCODE='42501'; END IF;
 SELECT coalesce(array_agg(group_id),'{}') INTO gids FROM public.group_subscriptions
 WHERE user_id=auth.uid() AND membership_status='approved';
 RETURN jsonb_build_object('version',3,'memberships',coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM public.group_subscriptions s WHERE s.user_id=auth.uid()),'[]'::jsonb),
 'meetings',coalesce((SELECT jsonb_agg(to_jsonb(m)) FROM (SELECT id,group_id,title,starts_at,location,description,status FROM public.group_meetings
  WHERE group_id=ANY(gids) AND status IN ('confirmed','cancelled','completed') ORDER BY starts_at DESC LIMIT 100) m),'[]'::jsonb),
 'announcements',coalesce((SELECT jsonb_agg(to_jsonb(a)) FROM (SELECT id,group_id,title,body,created_at FROM public.group_announcements
  WHERE group_id=ANY(gids) ORDER BY created_at DESC LIMIT 100) a),'[]'::jsonb));
END $function$
;
CREATE OR REPLACE FUNCTION cf3_private.cf3_action(action text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor public.profiles; target public.profiles; gid uuid; tid uuid; item uuid; oldstatus text;
 title_value text; body_value text; status_value text; start_value timestamptz;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() FOR SHARE;
 IF actor.id IS NULL OR NOT actor.approved THEN RAISE EXCEPTION 'Approved account required' USING ERRCODE='42501'; END IF;
 IF payload IS NULL OR jsonb_typeof(payload)<>'object' THEN RAISE EXCEPTION 'Invalid request'; END IF;
 gid=nullif(payload->>'group_id','')::uuid; tid=nullif(payload->>'user_id','')::uuid; item=nullif(payload->>'id','')::uuid;
 IF action='request_membership' AND NOT cf7_private.can_join_connect_groups() THEN RAISE EXCEPTION 'Connect Groups are reserved for approved pastors' USING ERRCODE='42501'; END IF;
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
   PERFORM 1 FROM public.profiles WHERE id=tid AND approved AND (connect_group_access OR role IN ('admin','facilitator')) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Approve pastor Connect Group eligibility first'; END IF;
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
END $function$
;

CREATE FUNCTION cf7_private.set_account_access(target_user uuid,new_role text,new_approved boolean,new_connect_access boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() FOR SHARE;
 IF actor.id IS NULL OR NOT actor.approved OR actor.role<>'admin' THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 IF new_approved IS NULL OR new_connect_access IS NULL THEN RAISE EXCEPTION 'Choose approval and Connect Group access'; END IF;
 PERFORM public.admin_set_access(target_user,new_role,new_approved);
 UPDATE public.profiles SET connect_group_access=new_connect_access WHERE id=target_user;
END $$;
REVOKE ALL ON FUNCTION cf7_private.set_account_access(uuid,text,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf7_private.set_account_access(uuid,text,boolean,boolean) TO authenticated;
CREATE FUNCTION public.cf7_set_account_access(target_user uuid,new_role text,new_approved boolean,new_connect_access boolean)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT cf7_private.set_account_access(target_user,new_role,new_approved,new_connect_access)
$$;
REVOKE ALL ON FUNCTION public.cf7_set_account_access(uuid,text,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf7_set_account_access(uuid,text,boolean,boolean) TO authenticated;
CREATE FUNCTION cf7_private.admin_accounts() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM (
  SELECT p.id,p.full_name,p.church_name,p.ministry_role,p.phone,u.email,p.role,p.approved,p.connect_group_access
  FROM public.profiles p JOIN auth.users u ON u.id=p.id ORDER BY p.created_at DESC,p.id LIMIT 200
 ) p),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION cf7_private.admin_accounts() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf7_private.admin_accounts() TO authenticated;
CREATE FUNCTION public.cf7_admin_accounts() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT cf7_private.admin_accounts() $$;
REVOKE ALL ON FUNCTION public.cf7_admin_accounts() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf7_admin_accounts() TO authenticated;
CREATE FUNCTION cf7_private.audit_connect_access() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO cf3_private.cf3_audit(actor_id,actor_name,kind,target_id,before_value,after_value)
 VALUES(auth.uid(),coalesce((SELECT nullif(full_name,'') FROM public.profiles WHERE id=auth.uid()),'Database administrator'),
 'profiles:connect_access',NEW.id,jsonb_build_object('connect_group_access',OLD.connect_group_access),jsonb_build_object('connect_group_access',NEW.connect_group_access));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION cf7_private.audit_connect_access() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cf7_connect_access_audit AFTER UPDATE OF connect_group_access ON public.profiles
 FOR EACH ROW WHEN (OLD.connect_group_access IS DISTINCT FROM NEW.connect_group_access)
 EXECUTE FUNCTION cf7_private.audit_connect_access();
COMMIT;
