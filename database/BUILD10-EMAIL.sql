-- Notification preferences and optional verified Crossroads email delivery.
BEGIN;
CREATE TABLE cf10_private.email_preferences(user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,unsubscribe_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid());
CREATE TABLE cf10_private.email_deliveries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),message_id uuid NOT NULL REFERENCES cf9_private.messages(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','processing','sent','cancelled','failed')),attempts integer NOT NULL DEFAULT 0,
 available_at timestamptz NOT NULL DEFAULT now(),lease_token uuid,last_status integer,UNIQUE(message_id,user_id)
);
CREATE INDEX cf10_email_due_idx ON cf10_private.email_deliveries(available_at,id) WHERE state IN ('pending','processing');
ALTER TABLE cf10_private.email_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE cf10_private.email_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cf10_private.email_preferences,cf10_private.email_deliveries FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION cf10_private.preferences(email_opt_in boolean,push_opt_in boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid=(SELECT auth.uid());
BEGIN
 IF actor IS NULL OR email_opt_in IS NULL OR push_opt_in IS NULL THEN RAISE EXCEPTION 'Choose your notification preferences' USING ERRCODE='42501'; END IF;
 UPDATE public.profiles SET message_email_opt_in=email_opt_in,message_push_opt_in=push_opt_in,message_preferences_updated_at=clock_timestamp() WHERE id=actor;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account not found' USING ERRCODE='42501'; END IF;
 INSERT INTO cf10_private.email_preferences(user_id) VALUES(actor) ON CONFLICT DO NOTHING;
 IF NOT push_opt_in THEN
  UPDATE cf10_private.subscriptions SET active=false WHERE user_id=actor;
  UPDATE cf10_private.deliveries SET state='cancelled' WHERE user_id=actor AND state IN ('pending','processing');
 END IF;
 IF NOT email_opt_in THEN UPDATE cf10_private.email_deliveries SET state='cancelled' WHERE user_id=actor AND state IN ('pending','processing'); END IF;
 RETURN jsonb_build_object('email_opt_in',email_opt_in,'push_opt_in',push_opt_in);
END $$;
CREATE FUNCTION public.cf10_notification_preferences(email_opt_in boolean,push_opt_in boolean) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.preferences(email_opt_in,push_opt_in) $$;
REVOKE ALL ON FUNCTION cf10_private.preferences(boolean,boolean),public.cf10_notification_preferences(boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf10_private.preferences(boolean,boolean),public.cf10_notification_preferences(boolean,boolean) TO authenticated;
CREATE FUNCTION cf10_private.queue_email() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM cf10_private.configuration WHERE email_api_secret IS NOT NULL AND email_from IS NOT NULL)
 AND EXISTS(SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=NEW.user_id AND p.message_email_opt_in AND u.email_confirmed_at IS NOT NULL) THEN
  INSERT INTO cf10_private.email_preferences(user_id) VALUES(NEW.user_id) ON CONFLICT DO NOTHING;
  INSERT INTO cf10_private.email_deliveries(message_id,user_id) VALUES(NEW.message_id,NEW.user_id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cf10_message_email AFTER INSERT ON cf9_private.receipts FOR EACH ROW EXECUTE FUNCTION cf10_private.queue_email();
REVOKE ALL ON FUNCTION cf10_private.queue_email() FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION cf10_private.set_email_config(api_key text,from_address text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg cf10_private.configuration;secret_id uuid;
BEGIN
 IF api_key IS NULL OR api_key !~ '^re_[A-Za-z0-9_-]{12,200}$' OR from_address IS NULL OR from_address !~ '^[A-Za-z0-9._%+-]+@crossroadsfellowship\.us$' THEN
 RAISE EXCEPTION 'Use a Resend sending key and a verified crossroadsfellowship.us sender address' USING ERRCODE='22023'; END IF;
 SELECT * INTO cfg FROM cf10_private.configuration WHERE singleton FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Complete notification setup first'; END IF;
 IF cfg.email_api_secret IS NULL THEN SELECT vault.create_secret(api_key,'crossroads_message_email_api') INTO secret_id;
 ELSE secret_id=cfg.email_api_secret;PERFORM vault.update_secret(secret_id,api_key);END IF;
 UPDATE cf10_private.configuration SET email_api_secret=secret_id,email_from=lower(from_address) WHERE singleton;
END $$;
CREATE FUNCTION cf10_private.claim_emails() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM cf10_private.configuration WHERE email_api_secret IS NOT NULL) THEN RETURN '[]'::jsonb; END IF;
 UPDATE cf10_private.email_deliveries d SET state='cancelled' FROM cf9_private.messages m WHERE m.id=d.message_id AND d.state IN ('pending','processing') AND
 (NOT EXISTS(SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=d.user_id AND p.message_email_opt_in AND u.email_confirmed_at IS NOT NULL)
 OR NOT EXISTS(SELECT 1 FROM cf9_private.audience_users(m.audience,m.group_id) u WHERE u=d.user_id));
 UPDATE cf10_private.email_deliveries SET state='failed' WHERE state='processing' AND attempts>=5 AND available_at<=now();
 WITH picked AS (SELECT id FROM cf10_private.email_deliveries WHERE state IN ('pending','processing') AND available_at<=now() AND attempts<5 ORDER BY available_at,id FOR UPDATE SKIP LOCKED LIMIT 25),
 updated AS (UPDATE cf10_private.email_deliveries d SET state='processing',attempts=attempts+1,lease_token=gen_random_uuid(),available_at=now()+interval '2 minutes' FROM picked WHERE d.id=picked.id RETURNING d.*)
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'lease_token',d.lease_token,'to',u.email,'reply_to',sender.email,'sender_name',p.full_name,'title',m.title,'body',m.body,'unsubscribe_token',e.unsubscribe_token)),'[]'::jsonb) INTO result
 FROM updated d JOIN auth.users u ON u.id=d.user_id JOIN cf9_private.messages m ON m.id=d.message_id JOIN auth.users sender ON sender.id=m.sender_id JOIN public.profiles p ON p.id=m.sender_id JOIN cf10_private.email_preferences e ON e.user_id=d.user_id;
 RETURN result;
END $$;
CREATE FUNCTION cf10_private.finish_email(job_id uuid,job_lease uuid,http_status integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE cf10_private.email_deliveries SET last_status=http_status,state=CASE WHEN http_status BETWEEN 200 AND 299 THEN 'sent' WHEN (http_status=0 OR http_status=429 OR http_status>=500) AND attempts<5 THEN 'pending' ELSE 'failed' END,
 available_at=now()+make_interval(secs=>least(900,30*(2^attempts)::integer)),lease_token=NULL WHERE id=job_id AND lease_token=job_lease AND state='processing';
END $$;
CREATE FUNCTION cf10_private.unsubscribe(email_token uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid;
BEGIN
 SELECT user_id INTO actor FROM cf10_private.email_preferences WHERE unsubscribe_token=email_token;
 IF actor IS NULL THEN RETURN; END IF;
 UPDATE public.profiles SET message_email_opt_in=false,message_preferences_updated_at=clock_timestamp() WHERE id=actor;
 UPDATE cf10_private.email_deliveries SET state='cancelled' WHERE user_id=actor AND state IN ('pending','processing');
END $$;
CREATE FUNCTION public.cf10_email_set_config(api_key text,from_address text) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.set_email_config(api_key,from_address) $$;
CREATE FUNCTION public.cf10_email_claim_jobs() RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.claim_emails() $$;
CREATE FUNCTION public.cf10_email_finish_job(job_id uuid,job_lease uuid,http_status integer) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.finish_email(job_id,job_lease,http_status) $$;
CREATE FUNCTION public.cf10_email_unsubscribe(email_token uuid) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.unsubscribe(email_token) $$;
REVOKE ALL ON FUNCTION cf10_private.set_email_config(text,text),cf10_private.claim_emails(),cf10_private.finish_email(uuid,uuid,integer),cf10_private.unsubscribe(uuid),public.cf10_email_set_config(text,text),public.cf10_email_claim_jobs(),public.cf10_email_finish_job(uuid,uuid,integer),public.cf10_email_unsubscribe(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION cf10_private.set_email_config(text,text),cf10_private.claim_emails(),cf10_private.finish_email(uuid,uuid,integer),cf10_private.unsubscribe(uuid),public.cf10_email_set_config(text,text),public.cf10_email_claim_jobs(),public.cf10_email_finish_job(uuid,uuid,integer),public.cf10_email_unsubscribe(uuid) TO service_role;
COMMIT;
