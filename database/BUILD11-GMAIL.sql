-- Send app messages from the explicitly selected Gmail account, without domain DNS changes.
BEGIN;
ALTER TABLE cf10_private.configuration ADD COLUMN email_provider text NOT NULL DEFAULT 'resend' CHECK(email_provider IN ('resend','gmail'));
CREATE FUNCTION cf10_private.set_gmail_config(gmail_address text,app_password text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg cf10_private.configuration;secret_id uuid;clean_password text=regexp_replace(coalesce(app_password,''),'\s','','g');
BEGIN
 IF lower(coalesce(gmail_address,''))<>'indianapastors@gmail.com' OR clean_password !~ '^[A-Za-z0-9]{16}$' THEN
  RAISE EXCEPTION 'Use indianapastors@gmail.com and its 16-character Google app password' USING ERRCODE='22023'; END IF;
 SELECT * INTO cfg FROM cf10_private.configuration WHERE singleton FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Complete notification setup first'; END IF;
 IF cfg.email_api_secret IS NULL THEN SELECT vault.create_secret(clean_password,'crossroads_message_email_api') INTO secret_id;
 ELSE secret_id=cfg.email_api_secret;PERFORM vault.update_secret(secret_id,clean_password);END IF;
 UPDATE cf10_private.configuration SET email_api_secret=secret_id,email_from='indianapastors@gmail.com',email_provider='gmail' WHERE singleton;
END $$;
CREATE FUNCTION public.cf11_gmail_set_config(gmail_address text,app_password text) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.set_gmail_config(gmail_address,app_password) $$;
REVOKE ALL ON FUNCTION cf10_private.set_gmail_config(text,text),public.cf11_gmail_set_config(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION cf10_private.set_gmail_config(text,text),public.cf11_gmail_set_config(text,text) TO service_role;
CREATE OR REPLACE FUNCTION cf10_private.config() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('ready',EXISTS(SELECT 1 FROM cf10_private.configuration),'email_ready',EXISTS(SELECT 1 FROM cf10_private.configuration WHERE email_api_secret IS NOT NULL AND email_from IS NOT NULL),
 'email_sender',(SELECT email_from FROM cf10_private.configuration),'email_provider',(SELECT email_provider FROM cf10_private.configuration),'public_key',(SELECT public_key FROM cf10_private.configuration));
END $$;
CREATE OR REPLACE FUNCTION cf10_private.service_config(candidate jsonb DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg cf10_private.configuration;private_id uuid;dispatch_id uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(1091010);
 SELECT * INTO cfg FROM cf10_private.configuration;
 IF NOT FOUND AND candidate IS NOT NULL THEN
  IF coalesce(candidate->>'public_key','') !~ '^[A-Za-z0-9_-]{87}$' OR coalesce(candidate->>'private_key','') !~ '^[A-Za-z0-9_-]{43}$' OR char_length(coalesce(candidate->>'dispatch_token',''))<40 THEN RAISE EXCEPTION 'Invalid push configuration'; END IF;
  SELECT vault.create_secret(candidate->>'private_key','crossroads_push_vapid_private') INTO private_id;
  SELECT vault.create_secret(candidate->>'dispatch_token','crossroads_push_dispatch') INTO dispatch_id;
  INSERT INTO cf10_private.configuration(public_key,private_secret,dispatch_secret) VALUES(candidate->>'public_key',private_id,dispatch_id) RETURNING * INTO cfg;
 END IF;
 IF cfg.singleton IS NULL THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('public_key',cfg.public_key,'private_key',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id=cfg.private_secret),'dispatch_token',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id=cfg.dispatch_secret),
 'email_provider',cfg.email_provider,'email_from',cfg.email_from,'email_api_key',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id=cfg.email_api_secret));
END $$;
-- Preserve a deliberate return to Resend if an owner connects a verified domain later.
CREATE OR REPLACE FUNCTION cf10_private.set_email_config(api_key text,from_address text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg cf10_private.configuration;secret_id uuid;
BEGIN
 IF api_key IS NULL OR api_key !~ '^re_[A-Za-z0-9_-]{12,200}$' OR from_address IS NULL OR from_address !~ '^[A-Za-z0-9._%+-]+@crossroadsfellowship\.us$' THEN
 RAISE EXCEPTION 'Use a Resend sending key and a verified crossroadsfellowship.us sender address' USING ERRCODE='22023'; END IF;
 SELECT * INTO cfg FROM cf10_private.configuration WHERE singleton FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Complete notification setup first'; END IF;
 IF cfg.email_api_secret IS NULL THEN SELECT vault.create_secret(api_key,'crossroads_message_email_api') INTO secret_id;
 ELSE secret_id=cfg.email_api_secret;PERFORM vault.update_secret(secret_id,api_key);END IF;
 UPDATE cf10_private.configuration SET email_api_secret=secret_id,email_from=lower(from_address),email_provider='resend' WHERE singleton;
END $$;
COMMIT;
