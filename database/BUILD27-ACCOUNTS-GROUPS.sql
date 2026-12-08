BEGIN;
CREATE SCHEMA cf27_private;
REVOKE ALL ON SCHEMA cf27_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA cf27_private TO authenticated;
ALTER TABLE public.profiles ADD COLUMN ministry_roles text[] NOT NULL DEFAULT '{}', ADD COLUMN account_suspended boolean NOT NULL DEFAULT false;
GRANT UPDATE(ministry_roles) ON public.profiles TO authenticated;
CREATE FUNCTION cf27_private.roles(values_in text[],legacy boolean DEFAULT false) RETURNS text[] LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE result text[]:='{}';v text;
BEGIN
 IF values_in IS NULL OR cardinality(values_in) NOT BETWEEN 1 AND 15 OR array_ndims(values_in)<>1 THEN RAISE EXCEPTION 'Choose at least one ministry role' USING ERRCODE='22023'; END IF;
 FOREACH v IN ARRAY values_in LOOP
 v:=CASE btrim(v) WHEN 'Lead / Senior Pastor' THEN 'Lead/Senior Pastor' WHEN 'Senior Pastor' THEN 'Lead/Senior Pastor' WHEN 'Associate / Assistant Pastor' THEN 'Associate/Assistant Pastor' WHEN 'Youth / Next Generation Pastor' THEN 'Youth/Student Pastor' WHEN 'Youth Pastor' THEN 'Youth/Student Pastor' WHEN 'Ministry Leader' THEN 'Other Ministry Leader' WHEN 'Other' THEN 'Other Ministry Leader' ELSE btrim(v) END;
 IF v='Pastor' AND NOT legacy THEN RAISE EXCEPTION 'Choose a specific pastoral role' USING ERRCODE='22023'; END IF;
 IF v IS NULL OR NOT (v=ANY(ARRAY['Lead/Senior Pastor','Associate/Assistant Pastor','Youth/Student Pastor','Worship Pastor','Executive Pastor','Interim/Transitional Pastor','Retired Pastor','Other Pastor','Elder','Pastor''s Wife','Deacon','Missionary','Church Staff','Other Ministry Leader','Church Member']::text[]) OR (legacy AND v='Pastor')) THEN RAISE EXCEPTION 'Choose a valid ministry role' USING ERRCODE='22023'; END IF;
 IF NOT v=ANY(result) THEN result:=array_append(result,v); END IF;
 END LOOP;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION cf27_private.roles(text[],boolean) FROM PUBLIC,anon,authenticated;
UPDATE public.profiles SET ministry_roles=CASE WHEN ministry_role IN ('Pastor','Lead / Senior Pastor','Senior Pastor','Associate / Assistant Pastor','Youth / Next Generation Pastor','Youth Pastor','Ministry Leader','Other') OR ministry_role=ANY(ARRAY['Lead/Senior Pastor','Associate/Assistant Pastor','Youth/Student Pastor','Worship Pastor','Executive Pastor','Interim/Transitional Pastor','Retired Pastor','Other Pastor','Elder','Pastor''s Wife','Deacon','Missionary','Church Staff','Other Ministry Leader','Church Member']::text[]) THEN cf27_private.roles(ARRAY[ministry_role],true) ELSE ARRAY['Other Ministry Leader'] END;
-- A pre-existing inactive account is treated conservatively as suspended. All current live accounts are active.
UPDATE public.profiles SET account_suspended=true WHERE NOT approved AND EXISTS(SELECT 1 FROM auth.users u WHERE u.id=profiles.id AND u.email_confirmed_at IS NOT NULL);
CREATE FUNCTION cf27_private.profile_access() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF cardinality(NEW.ministry_roles)=0 THEN NEW.ministry_roles:=cf27_private.roles(ARRAY[coalesce(nullif(NEW.ministry_role,''),'Church Member')]); ELSE NEW.ministry_roles:=cf27_private.roles(NEW.ministry_roles); END IF;
 ELSIF NEW.ministry_roles IS DISTINCT FROM OLD.ministry_roles THEN
  NEW.ministry_roles:=cf27_private.roles(NEW.ministry_roles,NEW.ministry_roles @> ARRAY['Pastor'] AND OLD.ministry_roles @> ARRAY['Pastor']);
 ELSIF NEW.ministry_role IS DISTINCT FROM OLD.ministry_role THEN NEW.ministry_roles:=cf27_private.roles(ARRAY[NEW.ministry_role]);
 END IF;
 NEW.ministry_role:=NEW.ministry_roles[1];
 NEW.approved:=NOT NEW.account_suspended AND EXISTS(SELECT 1 FROM auth.users WHERE id=NEW.id AND email_confirmed_at IS NOT NULL);
 NEW.connect_group_access:=NEW.ministry_roles && ARRAY['Lead/Senior Pastor','Associate/Assistant Pastor','Youth/Student Pastor','Worship Pastor','Executive Pastor','Interim/Transitional Pastor','Retired Pastor','Other Pastor','Elder','Pastor']::text[];
 NEW.sweet_savvy_access:='Pastor''s Wife'=ANY(NEW.ministry_roles);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION cf27_private.profile_access() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cf27_profile_access BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION cf27_private.profile_access();
UPDATE public.profiles SET ministry_roles=ministry_roles;
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE info jsonb:=NEW.raw_user_meta_data->'cf_signup_profile';roles_value text[];
BEGIN
 IF jsonb_typeof(info->'ministry_roles')='array' THEN SELECT array_agg(value) INTO roles_value FROM jsonb_array_elements_text(info->'ministry_roles');
 ELSE roles_value:=ARRAY[CASE WHEN info->>'ministry_role'='Pastor' THEN 'Other Pastor' ELSE coalesce(nullif(info->>'ministry_role',''),'Church Member') END]; END IF;
 INSERT INTO public.profiles(id,full_name,church_name,phone,ministry_roles)
 VALUES(NEW.id,left(coalesce(info->>'full_name',''),200),left(coalesce(info->>'church_name',''),200),left(coalesce(info->>'phone',''),40),cf27_private.roles(roles_value)) ON CONFLICT(id) DO NOTHING;
 RETURN NEW;
END $$;
CREATE FUNCTION cf27_private.email_verified() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN UPDATE public.profiles SET approved=approved WHERE id=NEW.id; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION cf27_private.email_verified() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cf27_email_verified AFTER UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW WHEN(OLD.email_confirmed_at IS DISTINCT FROM NEW.email_confirmed_at) EXECUTE FUNCTION cf27_private.email_verified();
CREATE OR REPLACE FUNCTION public.admin_set_access(target_user uuid,new_role text,new_approved boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(27001);
 IF NOT public.is_admin() OR target_user=auth.uid() THEN RAISE EXCEPTION 'Another administrator must change this access' USING ERRCODE='42501'; END IF;
 IF new_role IS NULL OR new_role NOT IN ('member','facilitator','admin') OR new_approved IS NULL THEN RAISE EXCEPTION 'Choose account access' USING ERRCODE='22023'; END IF;
 UPDATE public.profiles SET role=new_role,account_suspended=NOT new_approved WHERE id=target_user;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
END $$;
CREATE OR REPLACE FUNCTION cf7_private.can_join_connect_groups() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=(SELECT auth.uid()) AND approved AND (connect_group_access OR role='admin')) $$;
CREATE OR REPLACE FUNCTION cf26_private.eligible() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=(SELECT auth.uid()) AND approved AND (connect_group_access OR role='admin')) $$;
CREATE FUNCTION cf27_private.set_roles(target_user uuid,new_roles text[],expected_roles text[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=target_user FOR UPDATE;
 IF p.id IS NULL OR p.ministry_roles IS DISTINCT FROM expected_roles THEN RAISE EXCEPTION 'This profile changed. Refresh before saving.' USING ERRCODE='40001'; END IF;
 UPDATE public.profiles SET ministry_roles=cf27_private.roles(new_roles,'Pastor'=ANY(p.ministry_roles) AND 'Pastor'=ANY(new_roles)) WHERE id=target_user;
 RETURN jsonb_build_object('ok',true);
END $$;
CREATE FUNCTION public.cf27_set_roles(target_user uuid,new_roles text[],expected_roles text[]) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf27_private.set_roles(target_user,new_roles,expected_roles) $$;
CREATE TABLE cf27_private.sweet_leaders(group_id uuid NOT NULL REFERENCES public.sweet_savvy_groups(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,PRIMARY KEY(group_id,user_id));
CREATE INDEX sweet_leaders_user_idx ON cf27_private.sweet_leaders(user_id,group_id);
ALTER TABLE cf27_private.sweet_leaders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cf27_private.sweet_leaders FROM PUBLIC,anon,authenticated;
CREATE FUNCTION cf27_private.leads(kind text,gid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.approved AND (p.role='admin' OR
 (kind='connect' AND p.connect_group_access AND EXISTS(SELECT 1 FROM public.group_facilitators WHERE user_id=p.id AND group_id=gid)) OR
 (kind='sweet' AND p.sweet_savvy_access AND EXISTS(SELECT 1 FROM cf27_private.sweet_leaders WHERE user_id=p.id AND group_id=gid))))
$$;
REVOKE ALL ON FUNCTION cf27_private.leads(text,uuid) FROM PUBLIC,anon,authenticated;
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
 IF action='approve_account' THEN RAISE EXCEPTION 'Email verification automatically activates accounts' USING ERRCODE='42501'; END IF;
 IF action='review_membership' THEN
  IF NOT cf27_private.leads('connect',gid) THEN RAISE EXCEPTION 'Assigned group leader required' USING ERRCODE='42501'; END IF;
 ELSIF actor.role NOT IN ('admin','facilitator') THEN RAISE EXCEPTION 'Facilitator access required' USING ERRCODE='42501'; END IF;
 IF actor.role<>'admin' AND action<>'review_membership' THEN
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
   PERFORM 1 FROM public.profiles WHERE id=tid AND approved AND (connect_group_access OR role='admin') FOR SHARE;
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
CREATE OR REPLACE FUNCTION cf8_private.sweet_savvy_action(action text,payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles; target public.profiles; gid uuid; uid uuid; previous public.sweet_savvy_memberships;
 decision text; note text;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() FOR SHARE;
 IF actor.id IS NULL OR NOT actor.approved THEN RAISE EXCEPTION 'Approved account required' USING ERRCODE='42501'; END IF;
 IF action IN ('request_membership','leave_group') THEN
  IF NOT actor.sweet_savvy_access THEN RAISE EXCEPTION 'Sweet & Savvy membership is reserved for verified pastors'' wives' USING ERRCODE='42501'; END IF;
 ELSIF action='review_membership' THEN
  NULL; -- Assignment is checked after the group ID is validated.
 ELSE RAISE EXCEPTION 'Unknown Sweet & Savvy action' USING ERRCODE='22023'; END IF;
 IF payload IS NULL OR jsonb_typeof(payload)<>'object' THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 gid=nullif(payload->>'group_id','')::uuid;
 IF gid IS NULL THEN RAISE EXCEPTION 'Choose a regional group' USING ERRCODE='22023'; END IF;
 IF action='review_membership' AND NOT cf27_private.leads('sweet',gid) THEN RAISE EXCEPTION 'Assigned group leader required' USING ERRCODE='42501'; END IF;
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
CREATE OR REPLACE FUNCTION cf7_private.account_directory(search_text text DEFAULT '',church_role text DEFAULT '',approval text DEFAULT 'all',sort_order text DEFAULT 'name_asc',page_number integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE q text:=lower(btrim(coalesce(search_text,''))); chosen_role text:=coalesce(church_role,'');
 total_count integer; page_value integer; found_rows jsonb; available_roles jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 IF char_length(q)>200 OR char_length(chosen_role)>200 OR approval IS NULL OR approval NOT IN ('all','approved','pending')
  OR sort_order IS NULL OR sort_order NOT IN ('name_asc','name_desc','church_role','church') OR page_number IS NULL OR page_number<1 THEN
  RAISE EXCEPTION 'Invalid account search options' USING ERRCODE='22023';
 END IF;
 SELECT count(*) INTO total_count FROM public.profiles p JOIN auth.users u ON u.id=p.id
 WHERE (q='' OR strpos(lower(concat_ws(' ',p.full_name,p.church_name,u.email)),q)>0)
  AND (chosen_role='' OR chosen_role=ANY(p.ministry_roles))
  AND (approval='all' OR p.approved=(approval='approved'));
 page_value:=least(page_number,greatest(1,(total_count+24)/25));
 SELECT coalesce(jsonb_agg(to_jsonb(account)),'[]'::jsonb) INTO found_rows FROM (
  SELECT p.id,p.full_name,p.church_name,p.ministry_role,p.phone,p.ministry_roles,p.account_suspended,u.email,p.role,p.approved,p.connect_group_access,p.sweet_savvy_access
  FROM public.profiles p JOIN auth.users u ON u.id=p.id
  WHERE (q='' OR strpos(lower(concat_ws(' ',p.full_name,p.church_name,u.email)),q)>0)
   AND (chosen_role='' OR chosen_role=ANY(p.ministry_roles))
   AND (approval='all' OR p.approved=(approval='approved'))
  ORDER BY CASE WHEN sort_order='name_desc' THEN lower(p.full_name) END DESC,
   CASE WHEN sort_order='church_role' THEN lower(p.ministry_role) END,
   CASE WHEN sort_order='church' THEN lower(p.church_name) END,lower(p.full_name),p.id
  LIMIT 25 OFFSET ((page_value-1)*25)
 ) account;
 SELECT coalesce(jsonb_agg(ministry_role ORDER BY ministry_role),'[]'::jsonb) INTO available_roles
  FROM (SELECT DISTINCT unnest(ministry_roles) AS ministry_role FROM public.profiles WHERE nullif(ministry_role,'') IS NOT NULL) roles;
 RETURN jsonb_build_object('accounts',found_rows,'total',total_count,'page',page_value,'page_size',25,'church_roles',available_roles);
END $$;
CREATE OR REPLACE FUNCTION cf25_private.pending_items() RETURNS TABLE(kind text,id uuid,group_id uuid,label text,person text,church text,detail text,requested_at timestamptz,token text,blocked text,extra jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT 'connect',s.user_id,s.group_id,'Connect Group membership',p.full_name,p.church_name,g.name,s.subscribed_at,md5(to_jsonb(s)::text),
 CASE WHEN NOT p.approved THEN 'Email verification and an active account are required.' WHEN NOT (p.connect_group_access OR p.role='admin') THEN 'A pastoral role or Elder role is required.' WHEN g.status<>'active' THEN 'This group is inactive.' ELSE '' END,'{}'::jsonb
 FROM public.group_subscriptions s JOIN public.profiles p ON p.id=s.user_id JOIN public.connect_groups g ON g.id=s.group_id WHERE s.membership_status='pending'
 UNION ALL
 SELECT 'sweet',s.user_id,s.group_id,'Sweet & Savvy membership',p.full_name,p.church_name,g.name,s.requested_at,md5(to_jsonb(s)::text),
 CASE WHEN NOT p.approved THEN 'Email verification and an active account are required.' WHEN NOT p.sweet_savvy_access THEN 'A Pastor’s Wife ministry role is required.' WHEN NOT g.active THEN 'This group is inactive.' ELSE '' END,jsonb_build_object('revision',s.revision)
 FROM public.sweet_savvy_memberships s JOIN public.profiles p ON p.id=s.user_id JOIN public.sweet_savvy_groups g ON g.id=s.group_id WHERE s.status='pending'
 UNION ALL
 SELECT 'article',s.id,NULL::uuid,'Article review',s.author_name,s.author_church,s.title,s.submitted_at,md5(to_jsonb(s)::text),'',jsonb_build_object('description',s.description,'benefit',s.ministry_benefit,'feedback',s.editorial_feedback,'revision',s.revision)
 FROM public.resource_submissions s WHERE s.upload_completed AND s.status IN ('submitted','under_review')
 UNION ALL
 SELECT 'prayer',r.id,NULL::uuid,'Fellowship-wide prayer request',p.full_name,p.church_name,r.title,r.created_at,md5(to_jsonb(r)::text),
 CASE WHEN NOT p.approved THEN 'The author’s account must be approved first.' ELSE '' END,jsonb_build_object('body',r.body,'revision',r.revision)
 FROM cf24_private.requests r JOIN public.profiles p ON p.id=r.author_id WHERE r.audience='fellowship' AND r.review_status='pending' AND r.state<>'withdrawn'
$$;
ALTER TABLE public.group_subscriptions ADD COLUMN request_version uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.sweet_savvy_memberships ADD COLUMN request_version uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE cf9_private.messages ADD COLUMN message_kind text NOT NULL DEFAULT 'administrator' CHECK(message_kind IN ('administrator','membership_request'));
CREATE TABLE cf27_private.request_notifications(kind text NOT NULL,group_id uuid NOT NULL,requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,request_version uuid NOT NULL,leader_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,message_id uuid NOT NULL REFERENCES cf9_private.messages(id) ON DELETE CASCADE,PRIMARY KEY(kind,group_id,requester_id,request_version,leader_id));
CREATE INDEX request_notifications_message_idx ON cf27_private.request_notifications(message_id);
CREATE INDEX request_notifications_requester_idx ON cf27_private.request_notifications(requester_id);
CREATE INDEX request_notifications_leader_idx ON cf27_private.request_notifications(leader_id);
ALTER TABLE cf27_private.request_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cf27_private.request_notifications FROM PUBLIC,anon,authenticated;
CREATE FUNCTION cf27_private.request_version() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_TABLE_NAME='group_subscriptions' THEN
  IF NEW.membership_status='pending' AND OLD.membership_status<>'pending' THEN NEW.request_version:=gen_random_uuid(); END IF;
 ELSE
  IF NEW.status='pending' AND OLD.status<>'pending' THEN NEW.request_version:=gen_random_uuid(); END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION cf27_private.request_version() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cf27_request_version BEFORE UPDATE ON public.group_subscriptions FOR EACH ROW EXECUTE FUNCTION cf27_private.request_version();
CREATE TRIGGER cf27_request_version BEFORE UPDATE ON public.sweet_savvy_memberships FOR EACH ROW EXECUTE FUNCTION cf27_private.request_version();
CREATE FUNCTION cf27_private.notify_request() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE k text;group_name text;leader uuid;mid uuid;requester public.profiles;
BEGIN
 k:=CASE WHEN TG_TABLE_NAME='group_subscriptions' THEN 'connect' ELSE 'sweet' END;
 IF coalesce(to_jsonb(NEW)->>'membership_status',to_jsonb(NEW)->>'status')<>'pending' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.request_version=OLD.request_version THEN RETURN NEW; END IF;
 SELECT * INTO requester FROM public.profiles WHERE id=NEW.user_id AND approved;
 IF requester.id IS NULL OR (k='connect' AND NOT requester.connect_group_access) OR (k='sweet' AND NOT requester.sweet_savvy_access) THEN RETURN NEW; END IF;
 IF k='connect' THEN SELECT name INTO group_name FROM public.connect_groups WHERE id=NEW.group_id AND status='active';
 ELSE SELECT name INTO group_name FROM public.sweet_savvy_groups WHERE id=NEW.group_id AND active; END IF;
 IF group_name IS NULL THEN RETURN NEW; END IF;
 FOR leader IN
  SELECT p.id FROM public.profiles p WHERE p.approved AND
   ((k='connect' AND (p.connect_group_access OR p.role='admin') AND EXISTS(SELECT 1 FROM public.group_facilitators f WHERE f.group_id=NEW.group_id AND f.user_id=p.id)) OR
    (k='sweet' AND (p.sweet_savvy_access OR p.role='admin') AND EXISTS(SELECT 1 FROM cf27_private.sweet_leaders f WHERE f.group_id=NEW.group_id AND f.user_id=p.id))) AND p.id<>NEW.user_id
 LOOP
  IF EXISTS(SELECT 1 FROM cf27_private.request_notifications n WHERE n.kind=k AND n.group_id=NEW.group_id AND n.requester_id=NEW.user_id AND n.request_version=NEW.request_version AND n.leader_id=leader) THEN CONTINUE; END IF;
  INSERT INTO cf9_private.messages(id,sender_id,audience,group_id,audience_label,title,body,recipient_count,message_kind)
   VALUES(gen_random_uuid(),NEW.user_id,'registered_user',leader,'Group membership request','New group membership request',
    left(coalesce(nullif(requester.full_name,''),'A registered participant')||' requested membership in '||group_name||'. Open My Account → Group membership approvals to review the request.',5000),1,'membership_request') RETURNING id INTO mid;
  INSERT INTO cf27_private.request_notifications VALUES(k,NEW.group_id,NEW.user_id,NEW.request_version,leader,mid);
  INSERT INTO cf9_private.receipts(message_id,user_id) VALUES(mid,leader);
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION cf27_private.notify_request() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cf27_notify_request AFTER INSERT OR UPDATE ON public.group_subscriptions FOR EACH ROW EXECUTE FUNCTION cf27_private.notify_request();
CREATE TRIGGER cf27_notify_request AFTER INSERT OR UPDATE ON public.sweet_savvy_memberships FOR EACH ROW EXECUTE FUNCTION cf27_private.notify_request();
CREATE OR REPLACE FUNCTION cf10_private.queue_email() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM cf9_private.messages WHERE id=NEW.message_id AND message_kind='membership_request') THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM cf10_private.configuration WHERE email_api_secret IS NOT NULL AND email_from IS NOT NULL)
 AND EXISTS(SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=NEW.user_id AND p.message_email_opt_in AND u.email_confirmed_at IS NOT NULL) THEN
  INSERT INTO cf10_private.email_preferences(user_id) VALUES(NEW.user_id) ON CONFLICT DO NOTHING;
  INSERT INTO cf10_private.email_deliveries(message_id,user_id) VALUES(NEW.message_id,NEW.user_id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE FUNCTION cf27_private.group_data() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.is_approved() THEN RAISE EXCEPTION 'Active account required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object(
 'groups',coalesce((SELECT jsonb_agg(to_jsonb(g) ORDER BY kind,name) FROM (
  SELECT 'connect' AS kind,id,name FROM public.connect_groups WHERE status='active' AND cf27_private.leads('connect',id)
  UNION ALL SELECT 'sweet',id,name FROM public.sweet_savvy_groups WHERE active AND cf27_private.leads('sweet',id)
 ) g),'[]'::jsonb),
 'requests',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY requested_at) FROM (
  SELECT 'connect' AS kind,s.group_id,s.user_id,p.full_name,p.church_name,p.ministry_roles,s.subscribed_at AS requested_at,0::bigint AS revision,s.request_version
  FROM public.group_subscriptions s JOIN public.profiles p ON p.id=s.user_id JOIN public.connect_groups g ON g.id=s.group_id
  WHERE s.membership_status='pending' AND g.status='active' AND cf27_private.leads('connect',s.group_id)
  UNION ALL SELECT 'sweet',s.group_id,s.user_id,p.full_name,p.church_name,p.ministry_roles,s.requested_at,s.revision,s.request_version
  FROM public.sweet_savvy_memberships s JOIN public.profiles p ON p.id=s.user_id JOIN public.sweet_savvy_groups g ON g.id=s.group_id
  WHERE s.status='pending' AND g.active AND cf27_private.leads('sweet',s.group_id)
 ) r),'[]'::jsonb),
 'leaders',CASE WHEN public.is_admin() THEN coalesce((SELECT jsonb_agg(to_jsonb(l)) FROM (
  SELECT 'connect' AS kind,f.group_id,f.user_id,p.full_name FROM public.group_facilitators f JOIN public.profiles p ON p.id=f.user_id
  UNION ALL SELECT 'sweet',f.group_id,f.user_id,p.full_name FROM cf27_private.sweet_leaders f JOIN public.profiles p ON p.id=f.user_id) l),'[]'::jsonb) ELSE '[]'::jsonb END,
 'people',CASE WHEN public.is_admin() THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',full_name,'connect',connect_group_access OR role='admin','sweet',sweet_savvy_access OR role='admin') ORDER BY full_name) FROM public.profiles WHERE approved),'[]'::jsonb) ELSE '[]'::jsonb END);
END $$;
CREATE FUNCTION cf27_private.assign_leader(kind text,gid uuid,uid uuid,remove boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 IF kind NOT IN ('connect','sweet') OR kind IS NULL OR remove IS NULL THEN RAISE EXCEPTION 'Choose a group type'; END IF;
 IF NOT remove AND NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=uid AND p.approved AND (p.role='admin' OR (kind='connect' AND p.connect_group_access) OR (kind='sweet' AND p.sweet_savvy_access))) THEN RAISE EXCEPTION 'Choose an active, eligible group leader'; END IF;
 IF kind='connect' THEN
  PERFORM 1 FROM public.connect_groups WHERE id=gid AND status='active' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Group unavailable'; END IF;
  IF remove THEN DELETE FROM public.group_facilitators WHERE group_id=gid AND user_id=uid;
  ELSE INSERT INTO public.group_facilitators(group_id,user_id) VALUES(gid,uid) ON CONFLICT DO NOTHING; END IF;
 ELSE
  PERFORM 1 FROM public.sweet_savvy_groups WHERE id=gid AND active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Group unavailable'; END IF;
  IF remove THEN DELETE FROM cf27_private.sweet_leaders WHERE group_id=gid AND user_id=uid;
  ELSE INSERT INTO cf27_private.sweet_leaders(group_id,user_id) VALUES(gid,uid) ON CONFLICT DO NOTHING; END IF;
 END IF;
END $$;
CREATE FUNCTION public.cf27_group_data() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT cf27_private.group_data() $$;
CREATE FUNCTION public.cf27_assign_leader(kind text,gid uuid,uid uuid,remove boolean DEFAULT false) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf27_private.assign_leader(kind,gid,uid,remove) $$;
REVOKE ALL ON FUNCTION cf27_private.group_data(),cf27_private.assign_leader(text,uuid,uuid,boolean),cf27_private.set_roles(uuid,text[],text[]),public.cf27_group_data(),public.cf27_assign_leader(text,uuid,uuid,boolean),public.cf27_set_roles(uuid,text[],text[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf27_private.group_data(),cf27_private.assign_leader(text,uuid,uuid,boolean),cf27_private.set_roles(uuid,text[],text[]),public.cf27_group_data(),public.cf27_assign_leader(text,uuid,uuid,boolean),public.cf27_set_roles(uuid,text[],text[]) TO authenticated;
CREATE FUNCTION cf27_private.review_request(kind text,gid uuid,uid uuid,request_version uuid,decision text,feedback text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v uuid;r bigint;
BEGIN
 IF NOT cf27_private.leads(kind,gid) OR uid=auth.uid() THEN RAISE EXCEPTION 'Assigned leader or administrator must review another member' USING ERRCODE='42501'; END IF;
 IF kind='connect' THEN
  SELECT s.request_version INTO v FROM public.group_subscriptions s WHERE group_id=gid AND user_id=uid AND membership_status='pending' FOR UPDATE;
 ELSE
  SELECT s.request_version,s.revision INTO v,r FROM public.sweet_savvy_memberships s WHERE group_id=gid AND user_id=uid AND status='pending' FOR UPDATE;
 END IF;
 IF v IS NULL OR v IS DISTINCT FROM request_version THEN RAISE EXCEPTION 'This request changed. Refresh before reviewing.' USING ERRCODE='40001'; END IF;
 IF kind='connect' THEN RETURN cf3_private.cf3_action('review_membership',jsonb_build_object('group_id',gid,'user_id',uid,'expected_status','pending','membership_status',decision));
 ELSE RETURN cf8_private.sweet_savvy_action('review_membership',jsonb_build_object('group_id',gid,'user_id',uid,'expected_revision',r,'status',decision,'feedback',feedback)); END IF;
END $$;
CREATE FUNCTION public.cf27_review_request(kind text,gid uuid,uid uuid,request_version uuid,decision text,feedback text DEFAULT '') RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf27_private.review_request(kind,gid,uid,request_version,decision,feedback) $$;
REVOKE ALL ON FUNCTION cf27_private.review_request(text,uuid,uuid,uuid,text,text),public.cf27_review_request(text,uuid,uuid,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf27_private.review_request(text,uuid,uuid,uuid,text,text),public.cf27_review_request(text,uuid,uuid,uuid,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION cf9_private.audience_users(audience text,target_group uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT p.id FROM public.profiles p WHERE p.approved AND (
 audience='all_registered' OR (audience='registered_user' AND p.id=target_group) OR
 (p.approved AND audience IN ('connect_group','all_connect') AND (p.connect_group_access OR p.role IN ('admin','facilitator')) AND
  (EXISTS(SELECT 1 FROM public.group_subscriptions s JOIN public.connect_groups g ON g.id=s.group_id
   WHERE s.user_id=p.id AND s.membership_status='approved' AND g.status='active' AND (audience='all_connect' OR s.group_id=target_group))
   OR EXISTS(SELECT 1 FROM public.group_facilitators f JOIN public.connect_groups g ON g.id=f.group_id
   WHERE f.user_id=p.id AND p.role IN ('admin','facilitator') AND g.status='active' AND (audience='all_connect' OR f.group_id=target_group)))) OR
 (p.approved AND p.sweet_savvy_access AND audience IN ('sweet_group','all_sweet') AND EXISTS(
  SELECT 1 FROM public.sweet_savvy_memberships s JOIN public.sweet_savvy_groups g ON g.id=s.group_id
  WHERE s.user_id=p.id AND s.status='approved' AND g.active AND (audience='all_sweet' OR s.group_id=target_group))));
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION cf27_private.message_allowed(mid uuid,uid uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM cf9_private.messages m JOIN public.profiles p ON p.id=uid AND p.approved WHERE m.id=mid AND
 (m.message_kind='administrator' OR EXISTS(SELECT 1 FROM cf27_private.request_notifications n WHERE n.message_id=m.id AND n.leader_id=p.id AND
 ((n.kind='connect' AND (p.connect_group_access OR p.role='admin') AND EXISTS(SELECT 1 FROM public.group_facilitators WHERE group_id=n.group_id AND user_id=p.id)) OR
 (n.kind='sweet' AND (p.sweet_savvy_access OR p.role='admin') AND EXISTS(SELECT 1 FROM cf27_private.sweet_leaders WHERE group_id=n.group_id AND user_id=p.id))))))
$$;
REVOKE ALL ON FUNCTION cf27_private.message_allowed(uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION cf10_private.claim_jobs() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 UPDATE cf10_private.deliveries d SET state='cancelled' FROM cf10_private.subscriptions s,cf9_private.messages m
 WHERE d.subscription_id=s.id AND d.message_id=m.id AND d.state IN ('pending','processing') AND
 (NOT cf27_private.message_allowed(m.id,d.user_id) OR NOT s.active OR s.user_id<>d.user_id OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=d.user_id AND message_push_opt_in) OR NOT EXISTS(SELECT 1 FROM auth.sessions a WHERE a.id=s.session_id AND a.user_id=s.user_id) OR NOT EXISTS(SELECT 1 FROM cf9_private.audience_users(m.audience,m.group_id) u WHERE u=d.user_id));
 UPDATE cf10_private.deliveries SET state='failed' WHERE state='processing' AND attempts>=5 AND available_at<=now();
 WITH picked AS (SELECT id FROM cf10_private.deliveries WHERE state IN ('pending','processing') AND available_at<=now() AND attempts<5 ORDER BY available_at,id FOR UPDATE SKIP LOCKED LIMIT 25),
 updated AS (UPDATE cf10_private.deliveries d SET state='processing',attempts=attempts+1,lease_token=gen_random_uuid(),available_at=now()+interval '2 minutes' FROM picked WHERE d.id=picked.id RETURNING d.*)
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'lease_token',d.lease_token,'message_id',d.message_id,'endpoint',s.endpoint,'keys',jsonb_build_object('p256dh',s.p256dh,'auth',s.auth_key))),'[]'::jsonb) INTO result
 FROM updated d JOIN cf10_private.subscriptions s ON s.id=d.subscription_id;
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION cf9_private.inbox(before_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid=(SELECT auth.uid());cutoff cf9_private.messages;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor) THEN RAISE EXCEPTION 'Registered account required' USING ERRCODE='42501'; END IF;
 IF before_id IS NOT NULL THEN SELECT m.* INTO cutoff FROM cf9_private.messages m JOIN cf9_private.receipts r ON r.message_id=m.id WHERE m.id=before_id AND r.user_id=actor; END IF;
 IF before_id IS NOT NULL AND cutoff.id IS NULL THEN RAISE EXCEPTION 'Invalid message page' USING ERRCODE='22023'; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id DESC) FROM (
 SELECT m.id,m.title,m.body,m.message_kind,m.audience_label,m.created_at FROM cf9_private.receipts r JOIN cf9_private.messages m ON m.id=r.message_id
 WHERE r.user_id=actor AND cf27_private.message_allowed(m.id,actor) AND actor IN (SELECT cf9_private.audience_users(m.audience,m.group_id)) AND (before_id IS NULL OR (m.created_at,m.id)<(cutoff.created_at,cutoff.id)) ORDER BY m.created_at DESC,m.id DESC LIMIT 50) x),'[]'::jsonb);
END $$;
COMMIT;
