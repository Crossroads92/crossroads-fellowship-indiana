-- Correct registered participants' ministry positions through an administrator-only RPC.
-- Account access roles and approvals are not changed. Group access is never auto-granted.
BEGIN;
CREATE FUNCTION cf7_private.set_church_role(target_user uuid,new_ministry_role text,expected_ministry_role text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles; target public.profiles; value text:=btrim(new_ministry_role);
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() FOR SHARE;
 IF actor.id IS NULL OR NOT actor.approved OR actor.role<>'admin' THEN
  RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501';
 END IF;
 IF value IS NULL OR (value NOT IN ('Pastor','Lead / Senior Pastor','Associate / Assistant Pastor',
  'Youth / Next Generation Pastor','Other Pastor','Deacon','Elder','Ministry Leader','Church Staff',
  'Church Member','Pastor''s Wife','Other') AND value IS DISTINCT FROM expected_ministry_role) THEN
  RAISE EXCEPTION 'Choose a valid church role' USING ERRCODE='22023';
 END IF;
 SELECT * INTO target FROM public.profiles WHERE id=target_user FOR UPDATE;
 IF target.id IS NULL THEN RAISE EXCEPTION 'Account not found' USING ERRCODE='22023'; END IF;
 IF target.ministry_role IS DISTINCT FROM expected_ministry_role THEN
  RAISE EXCEPTION 'This church role changed. Load accounts again before saving.' USING ERRCODE='40001';
 END IF;
 IF target.ministry_role IS NOT DISTINCT FROM value THEN RETURN jsonb_build_object('ok',true); END IF;
 UPDATE public.profiles SET ministry_role=value,
  connect_group_access=connect_group_access AND value IN ('Pastor','Lead / Senior Pastor',
   'Associate / Assistant Pastor','Youth / Next Generation Pastor','Other Pastor'),
  sweet_savvy_access=sweet_savvy_access AND value='Pastor''s Wife'
 WHERE id=target_user;
 INSERT INTO cf3_private.cf3_audit(actor_id,actor_name,kind,target_id,before_value,after_value)
 VALUES(actor.id,coalesce(nullif(actor.full_name,''),'Administrator'),'profiles:church_role_update',target_user,
  jsonb_build_object('ministry_role',target.ministry_role),jsonb_build_object('ministry_role',value));
 RETURN jsonb_build_object('ok',true,'ministry_role',value);
END $$;
REVOKE ALL ON FUNCTION cf7_private.set_church_role(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf7_private.set_church_role(uuid,text,text) TO authenticated;
CREATE FUNCTION public.cf7_set_church_role(target_user uuid,new_ministry_role text,expected_ministry_role text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT cf7_private.set_church_role(target_user,new_ministry_role,expected_ministry_role)
$$;
REVOKE ALL ON FUNCTION public.cf7_set_church_role(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf7_set_church_role(uuid,text,text) TO authenticated;
COMMIT;
