-- Device-opt-in Web Push; notification content never contains private message text.
BEGIN;
ALTER TABLE public.profiles ADD COLUMN message_email_opt_in boolean NOT NULL DEFAULT false,
 ADD COLUMN message_push_opt_in boolean NOT NULL DEFAULT false,ADD COLUMN message_preferences_updated_at timestamptz;
CREATE SCHEMA cf10_private;
REVOKE ALL ON SCHEMA cf10_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA cf10_private TO authenticated,service_role;
CREATE TABLE cf10_private.configuration(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),public_key text NOT NULL,
 private_secret uuid NOT NULL,dispatch_secret uuid NOT NULL,email_api_secret uuid,email_from text
);
CREATE TABLE cf10_private.subscriptions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 endpoint text NOT NULL UNIQUE CHECK(char_length(endpoint)<=2048),p256dh text NOT NULL,auth_key text NOT NULL,
 device_token uuid NOT NULL,session_id uuid NOT NULL,active boolean NOT NULL DEFAULT true,last_test_at timestamptz,updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cf10_subscriptions_user_idx ON cf10_private.subscriptions(user_id) WHERE active;
CREATE TABLE cf10_private.deliveries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),message_id uuid NOT NULL REFERENCES cf9_private.messages(id) ON DELETE CASCADE,
 subscription_id uuid NOT NULL REFERENCES cf10_private.subscriptions(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','processing','sent','cancelled','failed')),
 attempts integer NOT NULL DEFAULT 0,available_at timestamptz NOT NULL DEFAULT now(),lease_token uuid,last_status integer,
 UNIQUE(message_id,subscription_id)
);
CREATE INDEX cf10_delivery_due_idx ON cf10_private.deliveries(available_at,id) WHERE state IN ('pending','processing');
ALTER TABLE cf10_private.configuration ENABLE ROW LEVEL SECURITY;
ALTER TABLE cf10_private.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cf10_private.deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cf10_private.configuration,cf10_private.subscriptions,cf10_private.deliveries FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION cf10_private.config() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('ready',EXISTS(SELECT 1 FROM cf10_private.configuration),'email_ready',EXISTS(SELECT 1 FROM cf10_private.configuration WHERE email_api_secret IS NOT NULL AND email_from IS NOT NULL),'public_key',(SELECT public_key FROM cf10_private.configuration));
END $$;
CREATE FUNCTION cf10_private.register(endpoint_url text,key_p256dh text,key_auth text,device_token uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid=(SELECT auth.uid());sid uuid=nullif(auth.jwt()->>'session_id','')::uuid;existing cf10_private.subscriptions;item uuid;
BEGIN
 IF actor IS NULL OR sid IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor) THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND message_push_opt_in) THEN RAISE EXCEPTION 'Choose Push or Both in your notification preferences first' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM cf10_private.configuration) THEN RAISE EXCEPTION 'Push notifications are not configured yet' USING ERRCODE='22023'; END IF;
 IF endpoint_url IS NULL OR endpoint_url !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^[:space:]]+$'
 OR char_length(endpoint_url)>2048 OR key_p256dh IS NULL OR key_p256dh !~ '^[A-Za-z0-9_-]{87}={0,2}$' OR key_auth IS NULL OR key_auth !~ '^[A-Za-z0-9_-]{22}={0,2}$' OR device_token IS NULL THEN
 RAISE EXCEPTION 'Invalid browser push subscription' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(endpoint_url,0));
 SELECT * INTO existing FROM cf10_private.subscriptions WHERE endpoint=endpoint_url FOR UPDATE;
 IF FOUND AND existing.device_token IS DISTINCT FROM device_token THEN RAISE EXCEPTION 'Reset notifications on this device before enabling them again' USING ERRCODE='42501'; END IF;
 INSERT INTO cf10_private.subscriptions(user_id,endpoint,p256dh,auth_key,device_token,session_id)
 VALUES(actor,endpoint_url,key_p256dh,key_auth,device_token,sid)
 ON CONFLICT(endpoint) DO UPDATE SET user_id=actor,p256dh=key_p256dh,auth_key=key_auth,session_id=sid,active=true,updated_at=now() RETURNING id INTO item;
 RETURN item;
END $$;
CREATE FUNCTION cf10_private.disable(device_token uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE='42501'; END IF;
 UPDATE cf10_private.subscriptions s SET active=false,updated_at=now() WHERE s.device_token=disable.device_token AND user_id=(SELECT auth.uid());
 UPDATE cf10_private.deliveries d SET state='cancelled' FROM cf10_private.subscriptions s WHERE s.id=d.subscription_id AND s.device_token=disable.device_token AND s.user_id=(SELECT auth.uid()) AND d.state IN ('pending','processing');
END $$;
CREATE FUNCTION cf10_private.state(device_token uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('enabled',EXISTS(SELECT 1 FROM cf10_private.subscriptions s WHERE s.device_token=state.device_token AND user_id=(SELECT auth.uid()) AND active AND session_id=nullif(auth.jwt()->>'session_id','')::uuid));
END $$;
CREATE FUNCTION cf10_private.queue_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO cf10_private.deliveries(message_id,subscription_id,user_id)
 SELECT NEW.message_id,s.id,NEW.user_id FROM cf10_private.subscriptions s
 WHERE s.user_id=NEW.user_id AND s.active AND EXISTS(SELECT 1 FROM public.profiles WHERE id=s.user_id AND message_push_opt_in) AND EXISTS(SELECT 1 FROM auth.sessions a WHERE a.id=s.session_id AND a.user_id=s.user_id);
 RETURN NEW;
END $$;
CREATE TRIGGER cf10_message_push AFTER INSERT ON cf9_private.receipts FOR EACH ROW EXECUTE FUNCTION cf10_private.queue_message();
REVOKE ALL ON FUNCTION cf10_private.queue_message() FROM PUBLIC,anon,authenticated,service_role;

-- Only the Edge Function's built-in service credentials can access transport keys/jobs.
CREATE FUNCTION cf10_private.service_config(candidate jsonb DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
 RETURN jsonb_build_object('public_key',cfg.public_key,'private_key',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id=cfg.private_secret),'dispatch_token',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id=cfg.dispatch_secret),'email_from',cfg.email_from,'email_api_key',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id=cfg.email_api_secret));
END $$;
CREATE FUNCTION cf10_private.claim_jobs() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 UPDATE cf10_private.deliveries d SET state='cancelled' FROM cf10_private.subscriptions s,cf9_private.messages m
 WHERE d.subscription_id=s.id AND d.message_id=m.id AND d.state IN ('pending','processing') AND
 (NOT s.active OR s.user_id<>d.user_id OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=d.user_id AND message_push_opt_in) OR NOT EXISTS(SELECT 1 FROM auth.sessions a WHERE a.id=s.session_id AND a.user_id=s.user_id) OR NOT EXISTS(SELECT 1 FROM cf9_private.audience_users(m.audience,m.group_id) u WHERE u=d.user_id));
 UPDATE cf10_private.deliveries SET state='failed' WHERE state='processing' AND attempts>=5 AND available_at<=now();
 WITH picked AS (SELECT id FROM cf10_private.deliveries WHERE state IN ('pending','processing') AND available_at<=now() AND attempts<5 ORDER BY available_at,id FOR UPDATE SKIP LOCKED LIMIT 25),
 updated AS (UPDATE cf10_private.deliveries d SET state='processing',attempts=attempts+1,lease_token=gen_random_uuid(),available_at=now()+interval '2 minutes' FROM picked WHERE d.id=picked.id RETURNING d.*)
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'lease_token',d.lease_token,'message_id',d.message_id,'endpoint',s.endpoint,'keys',jsonb_build_object('p256dh',s.p256dh,'auth',s.auth_key))),'[]'::jsonb) INTO result
 FROM updated d JOIN cf10_private.subscriptions s ON s.id=d.subscription_id;
 RETURN result;
END $$;
CREATE FUNCTION cf10_private.finish_job(job_id uuid,job_lease uuid,http_status integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d cf10_private.deliveries;
BEGIN
 SELECT * INTO d FROM cf10_private.deliveries WHERE id=job_id AND lease_token=job_lease AND state='processing' FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 UPDATE cf10_private.deliveries SET last_status=http_status,state=CASE WHEN http_status BETWEEN 200 AND 299 THEN 'sent' WHEN (http_status=0 OR http_status=429 OR http_status>=500) AND attempts<5 THEN 'pending' ELSE 'failed' END,
 available_at=now()+make_interval(secs=>least(900,30*(2^attempts)::integer)),lease_token=NULL WHERE id=job_id;
 IF http_status IN (404,410) THEN UPDATE cf10_private.subscriptions SET active=false WHERE id=d.subscription_id; END IF;
END $$;
CREATE FUNCTION cf10_private.test_target(target_user uuid,device_token uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target cf10_private.subscriptions;
BEGIN
 UPDATE cf10_private.subscriptions s SET last_test_at=now() WHERE s.user_id=target_user AND s.device_token=test_target.device_token AND s.active
 AND (s.last_test_at IS NULL OR s.last_test_at<now()-interval '1 minute')
 AND EXISTS(SELECT 1 FROM auth.sessions a WHERE a.id=s.session_id AND a.user_id=s.user_id) RETURNING s.* INTO target;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('endpoint',target.endpoint,'keys',jsonb_build_object('p256dh',target.p256dh,'auth',target.auth_key));
END $$;
REVOKE ALL ON FUNCTION cf10_private.service_config(jsonb),cf10_private.claim_jobs(),cf10_private.finish_job(uuid,uuid,integer),cf10_private.test_target(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION cf10_private.service_config(jsonb),cf10_private.claim_jobs(),cf10_private.finish_job(uuid,uuid,integer),cf10_private.test_target(uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION cf10_private.config(),cf10_private.register(text,text,text,uuid),cf10_private.disable(uuid),cf10_private.state(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf10_private.config(),cf10_private.register(text,text,text,uuid),cf10_private.disable(uuid),cf10_private.state(uuid) TO authenticated;
CREATE FUNCTION public.cf10_push_config() RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.config() $$;
CREATE FUNCTION public.cf10_push_register(endpoint_url text,key_p256dh text,key_auth text,device_token uuid) RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.register(endpoint_url,key_p256dh,key_auth,device_token) $$;
CREATE FUNCTION public.cf10_push_disable(device_token uuid) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.disable(device_token) $$;
CREATE FUNCTION public.cf10_push_state(device_token uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.state(device_token) $$;
REVOKE ALL ON FUNCTION public.cf10_push_config(),public.cf10_push_register(text,text,text,uuid),public.cf10_push_disable(uuid),public.cf10_push_state(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf10_push_config(),public.cf10_push_register(text,text,text,uuid),public.cf10_push_disable(uuid),public.cf10_push_state(uuid) TO authenticated;
CREATE FUNCTION public.cf10_push_service_config(candidate jsonb DEFAULT NULL) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.service_config(candidate) $$;
CREATE FUNCTION public.cf10_push_claim_jobs() RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.claim_jobs() $$;
CREATE FUNCTION public.cf10_push_finish_job(job_id uuid,job_lease uuid,http_status integer) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.finish_job(job_id,job_lease,http_status) $$;
CREATE FUNCTION public.cf10_push_test_target(target_user uuid,device_token uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.test_target(target_user,device_token) $$;
REVOKE ALL ON FUNCTION public.cf10_push_service_config(jsonb),public.cf10_push_claim_jobs(),public.cf10_push_finish_job(uuid,uuid,integer),public.cf10_push_test_target(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cf10_push_service_config(jsonb),public.cf10_push_claim_jobs(),public.cf10_push_finish_job(uuid,uuid,integer),public.cf10_push_test_target(uuid,uuid) TO service_role;

-- Remove read tracking from the public API and inbox output.
REVOKE ALL ON FUNCTION public.cf9_message_mark_read(uuid),public.cf9_message_unread(),cf9_private.mark_read(uuid),cf9_private.unread() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION cf9_private.inbox(before_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid=(SELECT auth.uid());cutoff cf9_private.messages;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor) THEN RAISE EXCEPTION 'Registered account required' USING ERRCODE='42501'; END IF;
 IF before_id IS NOT NULL THEN SELECT m.* INTO cutoff FROM cf9_private.messages m JOIN cf9_private.receipts r ON r.message_id=m.id WHERE m.id=before_id AND r.user_id=actor; END IF;
 IF before_id IS NOT NULL AND cutoff.id IS NULL THEN RAISE EXCEPTION 'Invalid message page' USING ERRCODE='22023'; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id DESC) FROM (
 SELECT m.id,m.title,m.body,m.audience_label,m.created_at FROM cf9_private.receipts r JOIN cf9_private.messages m ON m.id=r.message_id
 WHERE r.user_id=actor AND actor IN (SELECT cf9_private.audience_users(m.audience,m.group_id)) AND (before_id IS NULL OR (m.created_at,m.id)<(cutoff.created_at,cutoff.id)) ORDER BY m.created_at DESC,m.id DESC LIMIT 50) x),'[]'::jsonb);
END $$;
COMMIT;
