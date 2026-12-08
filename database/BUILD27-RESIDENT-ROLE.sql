-- Pastoral residents and interns share pastoral Connect Group eligibility.
BEGIN;
CREATE OR REPLACE FUNCTION cf27_private.roles(values_in text[],legacy boolean DEFAULT false) RETURNS text[] LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE result text[]:='{}';v text;
BEGIN
 IF values_in IS NULL OR cardinality(values_in) NOT BETWEEN 1 AND 15 OR array_ndims(values_in)<>1 THEN RAISE EXCEPTION 'Choose at least one ministry role' USING ERRCODE='22023'; END IF;
 FOREACH v IN ARRAY values_in LOOP
 v:=CASE btrim(v) WHEN 'Lead / Senior Pastor' THEN 'Lead/Senior Pastor' WHEN 'Senior Pastor' THEN 'Lead/Senior Pastor' WHEN 'Associate / Assistant Pastor' THEN 'Associate/Assistant Pastor' WHEN 'Youth / Next Generation Pastor' THEN 'Youth/Student Pastor' WHEN 'Youth Pastor' THEN 'Youth/Student Pastor' WHEN 'Ministry Leader' THEN 'Other Ministry Leader' WHEN 'Other' THEN 'Other Ministry Leader' ELSE btrim(v) END;
 IF v='Pastor' AND NOT legacy THEN RAISE EXCEPTION 'Choose a specific pastoral role' USING ERRCODE='22023'; END IF;
 IF v IS NULL OR NOT (v=ANY(ARRAY['Lead/Senior Pastor','Associate/Assistant Pastor','Youth/Student Pastor','Worship Pastor','Executive Pastor','Interim/Transitional Pastor','Retired Pastor','Other Pastor','Pastoral Resident or Intern','Elder','Pastor''s Wife','Deacon','Missionary','Church Staff','Other Ministry Leader','Church Member']::text[]) OR (legacy AND v='Pastor')) THEN RAISE EXCEPTION 'Choose a valid ministry role' USING ERRCODE='22023'; END IF;
 IF NOT v=ANY(result) THEN result:=array_append(result,v); END IF;
 END LOOP;
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION cf27_private.profile_access() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF cardinality(NEW.ministry_roles)=0 THEN NEW.ministry_roles:=cf27_private.roles(ARRAY[coalesce(nullif(NEW.ministry_role,''),'Church Member')]); ELSE NEW.ministry_roles:=cf27_private.roles(NEW.ministry_roles); END IF;
 ELSIF NEW.ministry_roles IS DISTINCT FROM OLD.ministry_roles THEN
  NEW.ministry_roles:=cf27_private.roles(NEW.ministry_roles,NEW.ministry_roles @> ARRAY['Pastor'] AND OLD.ministry_roles @> ARRAY['Pastor']);
 ELSIF NEW.ministry_role IS DISTINCT FROM OLD.ministry_role THEN NEW.ministry_roles:=cf27_private.roles(ARRAY[NEW.ministry_role]);
 END IF;
 NEW.ministry_role:=NEW.ministry_roles[1];
 NEW.approved:=NOT NEW.account_suspended AND EXISTS(SELECT 1 FROM auth.users WHERE id=NEW.id AND email_confirmed_at IS NOT NULL);
 NEW.connect_group_access:=NEW.ministry_roles && ARRAY['Lead/Senior Pastor','Associate/Assistant Pastor','Youth/Student Pastor','Worship Pastor','Executive Pastor','Interim/Transitional Pastor','Retired Pastor','Other Pastor','Pastoral Resident or Intern','Elder','Pastor']::text[];
 NEW.sweet_savvy_access:='Pastor''s Wife'=ANY(NEW.ministry_roles);
 RETURN NEW;
END $$;
COMMIT;
