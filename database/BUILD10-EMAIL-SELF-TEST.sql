-- A registered user may test email only to their own verified address after opting in.
BEGIN;
ALTER TABLE cf10_private.email_preferences ADD COLUMN last_test_at timestamptz;
CREATE FUNCTION cf10_private.email_test_target(target_user uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE destination text;token uuid;last_test timestamptz;
BEGIN
 SELECT u.email INTO destination FROM auth.users u JOIN public.profiles p ON p.id=u.id
 WHERE p.id=target_user AND u.email_confirmed_at IS NOT NULL AND (p.message_email_opt_in OR (p.approved AND p.role='admin'));
 IF destination IS NULL THEN RETURN NULL; END IF;
 INSERT INTO cf10_private.email_preferences(user_id) VALUES(target_user) ON CONFLICT DO NOTHING;
 UPDATE cf10_private.email_preferences SET last_test_at=clock_timestamp() WHERE user_id=target_user
 AND (last_test_at IS NULL OR last_test_at<now()-interval '1 minute') RETURNING unsubscribe_token INTO token;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('email',destination,'unsubscribe_token',token);
END $$;
CREATE FUNCTION public.cf10_email_test_target(target_user uuid) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.email_test_target(target_user) $$;
REVOKE ALL ON FUNCTION cf10_private.email_test_target(uuid),public.cf10_email_test_target(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION cf10_private.email_test_target(uuid),public.cf10_email_test_target(uuid) TO service_role;
COMMIT;
