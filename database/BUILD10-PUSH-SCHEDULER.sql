-- Run after BUILD10-PUSH.sql. Credentials are read from Vault only inside the worker.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron;
REVOKE USAGE ON SCHEMA net FROM PUBLIC,anon,authenticated;
CREATE FUNCTION cf10_private.dispatch() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE token text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM cf10_private.deliveries WHERE state IN ('pending','processing') AND available_at<=now() AND attempts<5) AND NOT EXISTS(SELECT 1 FROM cf10_private.email_deliveries WHERE state IN ('pending','processing') AND available_at<=now() AND attempts<5) THEN RETURN; END IF;
 SELECT v.decrypted_secret INTO token FROM cf10_private.configuration c JOIN vault.decrypted_secrets v ON v.id=c.dispatch_secret;
 IF token IS NULL THEN RETURN; END IF;
 PERFORM net.http_post(url:='https://cwpwvintxemnquiemnqw.supabase.co/functions/v1/administrator-push',body:='{"action":"dispatch"}'::jsonb,
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token),timeout_milliseconds:=30000);
END $$;
REVOKE ALL ON FUNCTION cf10_private.dispatch() FROM PUBLIC,anon,authenticated,service_role;
SELECT cron.schedule('crossroads-administrator-push','* * * * *','select cf10_private.dispatch();');
COMMIT;
