-- Administrator-only editing of existing Sweet & Savvy meeting details.
BEGIN;
ALTER TABLE public.sweet_savvy_gatherings ADD COLUMN details_revision bigint NOT NULL DEFAULT 1 CHECK(details_revision>0);
CREATE FUNCTION cf8_private.update_sweet_savvy_meeting(gathering_id uuid,expected_revision bigint,new_meeting_time text,new_location text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles; previous public.sweet_savvy_gatherings; clean_time text; clean_location text;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=(SELECT auth.uid()) FOR SHARE;
 IF actor.id IS NULL OR NOT actor.approved OR actor.role<>'admin' THEN
  RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501';
 END IF;
 IF new_meeting_time IS NULL OR new_location IS NULL OR char_length(new_meeting_time)>100 OR char_length(new_location)>300 THEN
  RAISE EXCEPTION 'Use up to 100 characters for the time and 300 for the location. Leave unknown details blank.' USING ERRCODE='22023';
 END IF;
 clean_time=btrim(new_meeting_time);clean_location=btrim(new_location);
 SELECT * INTO previous FROM public.sweet_savvy_gatherings WHERE id=gathering_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This meeting is unavailable. Refresh the groups.' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.sweet_savvy_groups WHERE id=previous.group_id AND active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This regional group is unavailable.' USING ERRCODE='22023'; END IF;
 IF previous.details_revision IS DISTINCT FROM expected_revision THEN
  RAISE EXCEPTION 'Another administrator changed these details. Refresh groups and discard your changes before editing again.' USING ERRCODE='40001';
 END IF;
 UPDATE public.sweet_savvy_gatherings SET meeting_time=clean_time,location=clean_location,details_revision=details_revision+1 WHERE id=gathering_id;
 INSERT INTO cf3_private.cf3_audit(actor_id,actor_name,kind,group_id,target_id,before_value,after_value)
 VALUES(actor.id,actor.full_name,'sweet_savvy_meeting:update',previous.group_id,gathering_id,
  jsonb_build_object('details_revision',previous.details_revision),jsonb_build_object('details_revision',previous.details_revision+1));
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION cf8_private.update_sweet_savvy_meeting(uuid,bigint,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf8_private.update_sweet_savvy_meeting(uuid,bigint,text,text) TO authenticated;
CREATE FUNCTION public.cf8_update_sweet_savvy_meeting(gathering_id uuid,expected_revision bigint,new_meeting_time text,new_location text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT cf8_private.update_sweet_savvy_meeting(gathering_id,expected_revision,new_meeting_time,new_location)
$$;
REVOKE ALL ON FUNCTION public.cf8_update_sweet_savvy_meeting(uuid,bigint,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf8_update_sweet_savvy_meeting(uuid,bigint,text,text) TO authenticated;
COMMIT;
