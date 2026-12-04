-- Administrator messages to one registered account, using the existing receipt and delivery queues.
BEGIN;
ALTER TABLE cf9_private.messages DROP CONSTRAINT messages_audience_check;
ALTER TABLE cf9_private.messages ADD CONSTRAINT messages_audience_check CHECK(audience IN ('connect_group','all_connect','sweet_group','all_sweet','all_registered','registered_user'));
ALTER TABLE cf9_private.messages DROP CONSTRAINT messages_check;
ALTER TABLE cf9_private.messages ADD CONSTRAINT messages_check CHECK((audience IN ('connect_group','sweet_group','registered_user'))=(group_id IS NOT NULL));
COMMENT ON COLUMN cf9_private.messages.group_id IS 'Target UUID: Connect/Sweet & Savvy group, or registered profile when audience is registered_user. Existing RPC parameter name target_group is retained for compatibility.';
CREATE OR REPLACE FUNCTION cf9_private.audience_users(audience text,target_group uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT p.id FROM public.profiles p WHERE
 audience='all_registered' OR (audience='registered_user' AND p.id=target_group) OR
 (p.approved AND audience IN ('connect_group','all_connect') AND (p.connect_group_access OR p.role IN ('admin','facilitator')) AND
  (EXISTS(SELECT 1 FROM public.group_subscriptions s JOIN public.connect_groups g ON g.id=s.group_id
   WHERE s.user_id=p.id AND s.membership_status='approved' AND g.status='active' AND (audience='all_connect' OR s.group_id=target_group))
   OR EXISTS(SELECT 1 FROM public.group_facilitators f JOIN public.connect_groups g ON g.id=f.group_id
   WHERE f.user_id=p.id AND p.role IN ('admin','facilitator') AND g.status='active' AND (audience='all_connect' OR f.group_id=target_group)))) OR
 (p.approved AND p.sweet_savvy_access AND audience IN ('sweet_group','all_sweet') AND EXISTS(
  SELECT 1 FROM public.sweet_savvy_memberships s JOIN public.sweet_savvy_groups g ON g.id=s.group_id
  WHERE s.user_id=p.id AND s.status='approved' AND g.active AND (audience='all_sweet' OR s.group_id=target_group)));
$$;
CREATE OR REPLACE FUNCTION cf9_private.audience_label(audience text,target_group uuid) RETURNS text
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE label text;
BEGIN
 IF audience IS NULL OR audience NOT IN ('connect_group','all_connect','sweet_group','all_sweet','all_registered','registered_user')
 OR ((audience IN ('connect_group','sweet_group','registered_user')) IS DISTINCT FROM (target_group IS NOT NULL)) THEN
  RAISE EXCEPTION 'Choose a valid message audience' USING ERRCODE='22023'; END IF;
 IF audience='connect_group' THEN SELECT name INTO label FROM public.connect_groups WHERE id=target_group AND status='active';
 ELSIF audience='sweet_group' THEN SELECT name INTO label FROM public.sweet_savvy_groups WHERE id=target_group AND active;
 ELSIF audience='registered_user' THEN SELECT 'Registered user — '||coalesce(nullif(p.full_name,''),u.email) INTO label FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=target_group;
 ELSE label=CASE audience WHEN 'all_connect' THEN 'All Connect Groups' WHEN 'all_sweet' THEN 'All Sweet & Savvy groups' ELSE 'All registered users' END; END IF;
 IF label IS NULL THEN RAISE EXCEPTION 'This group is unavailable' USING ERRCODE='22023'; END IF;
 RETURN label;
END $$;
CREATE OR REPLACE FUNCTION cf9_private.admin_data() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT coalesce(public.is_admin(),false) THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('registered_users',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(nullif(p.full_name,''),'Registered user')||' ('||u.email||')') ORDER BY p.full_name,u.email) FROM public.profiles p JOIN auth.users u ON u.id=p.id),'[]'::jsonb),'connect_groups',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY name) FROM public.connect_groups WHERE status='active'),'[]'::jsonb),
 'sweet_groups',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY sort_order,name) FROM public.sweet_savvy_groups WHERE active),'[]'::jsonb),
 'sent',coalesce((SELECT jsonb_agg(to_jsonb(m)) FROM (SELECT id,title,body,audience_label,recipient_count,created_at FROM cf9_private.messages ORDER BY created_at DESC,id DESC LIMIT 30) m),'[]'::jsonb));
END $$;

COMMIT;
