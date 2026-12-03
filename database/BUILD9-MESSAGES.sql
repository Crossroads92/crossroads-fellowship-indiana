-- Private in-app administrator messages. No email or push delivery.
BEGIN;
CREATE SCHEMA cf9_private;
REVOKE ALL ON SCHEMA cf9_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA cf9_private TO authenticated;
CREATE TABLE cf9_private.messages(
 id uuid PRIMARY KEY,
 sender_id uuid NOT NULL REFERENCES public.profiles(id),
 audience text NOT NULL CHECK(audience IN ('connect_group','all_connect','sweet_group','all_sweet','all_registered')),
 group_id uuid,
 audience_label text NOT NULL,
 title text NOT NULL CHECK(char_length(title) BETWEEN 1 AND 140),
 body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 5000),
 recipient_count integer NOT NULL CHECK(recipient_count>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((audience IN ('connect_group','sweet_group'))=(group_id IS NOT NULL))
);
CREATE TABLE cf9_private.receipts(
 message_id uuid NOT NULL REFERENCES cf9_private.messages(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 read_at timestamptz,
 PRIMARY KEY(message_id,user_id)
);
CREATE INDEX cf9_receipts_user_idx ON cf9_private.receipts(user_id,message_id);
CREATE INDEX cf9_messages_time_idx ON cf9_private.messages(created_at DESC,id DESC);
ALTER TABLE cf9_private.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE cf9_private.receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cf9_private.messages,cf9_private.receipts FROM PUBLIC,anon,authenticated;

CREATE FUNCTION cf9_private.audience_users(audience text,target_group uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT p.id FROM public.profiles p WHERE
 audience='all_registered' OR
 (p.approved AND audience IN ('connect_group','all_connect') AND (p.connect_group_access OR p.role IN ('admin','facilitator')) AND
  (EXISTS(SELECT 1 FROM public.group_subscriptions s JOIN public.connect_groups g ON g.id=s.group_id
   WHERE s.user_id=p.id AND s.membership_status='approved' AND g.status='active' AND (audience='all_connect' OR s.group_id=target_group))
   OR EXISTS(SELECT 1 FROM public.group_facilitators f JOIN public.connect_groups g ON g.id=f.group_id
   WHERE f.user_id=p.id AND p.role IN ('admin','facilitator') AND g.status='active' AND (audience='all_connect' OR f.group_id=target_group)))) OR
 (p.approved AND p.sweet_savvy_access AND audience IN ('sweet_group','all_sweet') AND EXISTS(
  SELECT 1 FROM public.sweet_savvy_memberships s JOIN public.sweet_savvy_groups g ON g.id=s.group_id
  WHERE s.user_id=p.id AND s.status='approved' AND g.active AND (audience='all_sweet' OR s.group_id=target_group)));
$$;
REVOKE ALL ON FUNCTION cf9_private.audience_users(text,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION cf9_private.audience_label(audience text,target_group uuid) RETURNS text
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE label text;
BEGIN
 IF audience IS NULL OR audience NOT IN ('connect_group','all_connect','sweet_group','all_sweet','all_registered')
 OR ((audience IN ('connect_group','sweet_group')) IS DISTINCT FROM (target_group IS NOT NULL)) THEN
  RAISE EXCEPTION 'Choose a valid message audience' USING ERRCODE='22023'; END IF;
 IF audience='connect_group' THEN SELECT name INTO label FROM public.connect_groups WHERE id=target_group AND status='active';
 ELSIF audience='sweet_group' THEN SELECT name INTO label FROM public.sweet_savvy_groups WHERE id=target_group AND active;
 ELSE label=CASE audience WHEN 'all_connect' THEN 'All Connect Groups' WHEN 'all_sweet' THEN 'All Sweet & Savvy groups' ELSE 'All registered users' END; END IF;
 IF label IS NULL THEN RAISE EXCEPTION 'This group is unavailable' USING ERRCODE='22023'; END IF;
 RETURN label;
END $$;
REVOKE ALL ON FUNCTION cf9_private.audience_label(text,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION cf9_private.admin_data() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT coalesce(public.is_admin(),false) THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('connect_groups',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY name) FROM public.connect_groups WHERE status='active'),'[]'::jsonb),
 'sweet_groups',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY sort_order,name) FROM public.sweet_savvy_groups WHERE active),'[]'::jsonb),
 'sent',coalesce((SELECT jsonb_agg(to_jsonb(m)) FROM (SELECT id,title,body,audience_label,recipient_count,created_at FROM cf9_private.messages ORDER BY created_at DESC,id DESC LIMIT 30) m),'[]'::jsonb));
END $$;
CREATE FUNCTION cf9_private.preview(audience text,target_group uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE label text;total integer;
BEGIN
 IF NOT coalesce(public.is_admin(),false) THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 label=cf9_private.audience_label(audience,target_group);
 SELECT count(*) INTO total FROM cf9_private.audience_users(audience,target_group);
 RETURN jsonb_build_object('audience_label',label,'recipient_count',total);
END $$;
CREATE FUNCTION cf9_private.send(message_id uuid,audience text,target_group uuid,title text,body text,expected_recipient_count integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles;label text;users uuid[];total integer;previous cf9_private.messages;clean_title text;clean_body text;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=(SELECT auth.uid()) FOR SHARE;
 IF actor.id IS NULL OR NOT actor.approved OR actor.role<>'admin' THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 IF message_id IS NULL OR title IS NULL OR body IS NULL OR char_length(title)>140 OR char_length(body)>5000 OR btrim(title)='' OR btrim(body)='' THEN
  RAISE EXCEPTION 'Add a title up to 140 characters and a message up to 5000 characters' USING ERRCODE='22023'; END IF;
 clean_title=btrim(title);clean_body=btrim(body);label=cf9_private.audience_label(audience,target_group);
 -- Same request ID cannot deliver twice, even after a timeout or concurrent retry.
 PERFORM pg_advisory_xact_lock(hashtextextended(message_id::text,0));
 SELECT * INTO previous FROM cf9_private.messages WHERE id=message_id;
 IF FOUND THEN
  IF previous.sender_id<>actor.id OR previous.audience<>audience OR previous.group_id IS DISTINCT FROM target_group OR previous.title<>clean_title OR previous.body<>clean_body THEN
   RAISE EXCEPTION 'This message request already exists. Start a new message.' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('ok',true,'recipient_count',previous.recipient_count);
 END IF;
 SELECT array_agg(u) INTO users FROM cf9_private.audience_users(audience,target_group) u;
 total=coalesce(cardinality(users),0);
 IF total=0 THEN RAISE EXCEPTION 'No eligible recipients in this audience' USING ERRCODE='22023'; END IF;
 IF total IS DISTINCT FROM expected_recipient_count THEN RAISE EXCEPTION 'The audience changed. Preview the message again before sending.' USING ERRCODE='40001'; END IF;
 INSERT INTO cf9_private.messages(id,sender_id,audience,group_id,audience_label,title,body,recipient_count)
 VALUES(message_id,actor.id,audience,target_group,label,clean_title,clean_body,total);
 INSERT INTO cf9_private.receipts(message_id,user_id) SELECT message_id,unnest(users);
 INSERT INTO cf3_private.cf3_audit(actor_id,actor_name,kind,target_id,after_value)
 VALUES(actor.id,actor.full_name,'administrator_message:send',message_id,jsonb_build_object('audience',audience,'group_id',target_group,'recipient_count',total));
 RETURN jsonb_build_object('ok',true,'recipient_count',total);
END $$;

CREATE FUNCTION cf9_private.inbox(before_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid=(SELECT auth.uid());cutoff cf9_private.messages;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor) THEN RAISE EXCEPTION 'Registered account required' USING ERRCODE='42501'; END IF;
 IF before_id IS NOT NULL THEN SELECT m.* INTO cutoff FROM cf9_private.messages m JOIN cf9_private.receipts r ON r.message_id=m.id WHERE m.id=before_id AND r.user_id=actor; END IF;
 IF before_id IS NOT NULL AND cutoff.id IS NULL THEN RAISE EXCEPTION 'Invalid message page' USING ERRCODE='22023'; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id DESC) FROM (
  SELECT m.id,m.title,m.body,m.audience_label,m.created_at,r.read_at FROM cf9_private.receipts r JOIN cf9_private.messages m ON m.id=r.message_id
  WHERE r.user_id=actor AND actor IN (SELECT cf9_private.audience_users(m.audience,m.group_id))
   AND (before_id IS NULL OR (m.created_at,m.id)<(cutoff.created_at,cutoff.id))
  ORDER BY m.created_at DESC,m.id DESC LIMIT 50) x),'[]'::jsonb);
END $$;
CREATE FUNCTION cf9_private.unread() RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid=(SELECT auth.uid());total integer;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor) THEN RAISE EXCEPTION 'Registered account required' USING ERRCODE='42501'; END IF;
 SELECT count(*) INTO total FROM cf9_private.receipts r JOIN cf9_private.messages m ON m.id=r.message_id
 WHERE r.user_id=actor AND r.read_at IS NULL AND actor IN (SELECT cf9_private.audience_users(m.audience,m.group_id));
 RETURN total;
END $$;
CREATE FUNCTION cf9_private.mark_read(target_message uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid=(SELECT auth.uid());
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'Registered account required' USING ERRCODE='42501'; END IF;
 UPDATE cf9_private.receipts r SET read_at=coalesce(r.read_at,clock_timestamp()) FROM cf9_private.messages m
 WHERE r.message_id=target_message AND r.user_id=actor AND m.id=r.message_id AND actor IN (SELECT cf9_private.audience_users(m.audience,m.group_id));
 IF NOT FOUND THEN RAISE EXCEPTION 'This message is unavailable' USING ERRCODE='42501'; END IF;
END $$;

REVOKE ALL ON FUNCTION cf9_private.admin_data(),cf9_private.preview(text,uuid),cf9_private.send(uuid,text,uuid,text,text,integer),cf9_private.inbox(uuid),cf9_private.unread(),cf9_private.mark_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf9_private.admin_data(),cf9_private.preview(text,uuid),cf9_private.send(uuid,text,uuid,text,text,integer),cf9_private.inbox(uuid),cf9_private.unread(),cf9_private.mark_read(uuid) TO authenticated;
CREATE FUNCTION public.cf9_message_admin_data() RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf9_private.admin_data() $$;
CREATE FUNCTION public.cf9_message_preview(audience text,target_group uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf9_private.preview(audience,target_group) $$;
CREATE FUNCTION public.cf9_message_send(message_id uuid,audience text,target_group uuid,title text,body text,expected_recipient_count integer) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf9_private.send(message_id,audience,target_group,title,body,expected_recipient_count) $$;
CREATE FUNCTION public.cf9_message_inbox(before_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf9_private.inbox(before_id) $$;
CREATE FUNCTION public.cf9_message_unread() RETURNS integer LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf9_private.unread() $$;
CREATE FUNCTION public.cf9_message_mark_read(target_message uuid) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf9_private.mark_read(target_message) $$;
REVOKE ALL ON FUNCTION public.cf9_message_admin_data(),public.cf9_message_preview(text,uuid),public.cf9_message_send(uuid,text,uuid,text,text,integer),public.cf9_message_inbox(uuid),public.cf9_message_unread(),public.cf9_message_mark_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf9_message_admin_data(),public.cf9_message_preview(text,uuid),public.cf9_message_send(uuid,text,uuid,text,text,integer),public.cf9_message_inbox(uuid),public.cf9_message_unread(),public.cf9_message_mark_read(uuid) TO authenticated;
COMMIT;
