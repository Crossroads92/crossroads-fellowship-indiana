-- Build 4: event listings only. No reservations or participant records are stored here.
-- Apply once after Build 3. This transaction refuses to replace existing objects.
BEGIN;
CREATE SCHEMA cf4_private;
REVOKE ALL ON SCHEMA cf4_private FROM PUBLIC, anon, authenticated;
CREATE TABLE public.cf4_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
 description text NOT NULL DEFAULT '' CHECK (length(description)<=5000),
 starts_at timestamptz,
 ends_at timestamptz,
 location text NOT NULL DEFAULT '' CHECK (length(location)<=300),
 reservation_url text NOT NULL DEFAULT 'https://www.zeffy.com/en-US/organizations/crossroads-fellowship-2'
   CHECK (length(reservation_url)<=2000 AND reservation_url ~ '^https://(www[.])?zeffy[.]com/' AND reservation_url !~ '[[:space:]<>"\\]'),
 status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','cancelled','archived')),
 revision bigint NOT NULL DEFAULT 1 CHECK (revision>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (ends_at IS NULL OR (starts_at IS NOT NULL AND ends_at>=starts_at)),
 CHECK (status NOT IN ('published','cancelled') OR starts_at IS NOT NULL)
);
ALTER TABLE public.cf4_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cf4_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.cf4_events TO anon, authenticated;
GRANT INSERT(id,title,description,starts_at,ends_at,location,reservation_url,status) ON public.cf4_events TO authenticated;
GRANT UPDATE(title,description,starts_at,ends_at,location,reservation_url,status) ON public.cf4_events TO authenticated;
CREATE POLICY cf4_public_events ON public.cf4_events FOR SELECT TO anon,authenticated USING (status IN ('published','cancelled'));
CREATE POLICY cf4_admin_read ON public.cf4_events FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY cf4_admin_insert ON public.cf4_events FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY cf4_admin_update ON public.cf4_events FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
CREATE INDEX cf4_events_public_dates ON public.cf4_events (starts_at,id) WHERE status IN ('published','cancelled');
CREATE FUNCTION cf4_private.event_revision() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 NEW.id:=OLD.id; NEW.created_at:=OLD.created_at;
 NEW.revision:=OLD.revision+1; NEW.updated_at:=clock_timestamp();
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION cf4_private.event_revision() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cf4_event_revision BEFORE UPDATE ON public.cf4_events FOR EACH ROW EXECUTE FUNCTION cf4_private.event_revision();
COMMIT;
