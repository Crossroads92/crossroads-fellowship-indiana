CREATE OR REPLACE FUNCTION public.admin_set_access(target_user uuid, new_role text, new_approved boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Administrator access required';
    END IF;

    IF new_role IS NULL OR new_role NOT IN
        ('member', 'facilitator', 'admin') THEN
        RAISE EXCEPTION 'Invalid role';
    END IF;

    IF target_user = auth.uid() THEN
        RAISE EXCEPTION 'Cannot change your own access';
    END IF;

    UPDATE public.profiles
    SET role = new_role,
        approved = new_approved
    WHERE id = target_user;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
          AND approved = TRUE
    );
$function$
;
CREATE OR REPLACE FUNCTION public.is_approved()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND approved = TRUE
    );
$function$
;
CREATE OR REPLACE FUNCTION public.is_group_facilitator(target_group uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.group_facilitators gf
        JOIN public.profiles p ON p.id = gf.user_id
        WHERE gf.group_id = target_group
          AND gf.user_id = auth.uid()
          AND p.approved = TRUE
          AND p.role IN ('facilitator', 'admin')
    );
$function$
;
CREATE OR REPLACE FUNCTION public.is_group_subscriber(target_group uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    SELECT public.is_approved()
    AND EXISTS (
        SELECT 1
        FROM public.group_subscriptions
        WHERE group_id = target_group
          AND user_id = auth.uid()
    );
$function$
;
CREATE POLICY "groups_admin_manage" ON public.connect_groups FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "groups_facilitator_update" ON public.connect_groups FOR UPDATE TO authenticated USING (is_group_facilitator(id)) WITH CHECK (is_group_facilitator(id));
CREATE POLICY "groups_public_read" ON public.connect_groups FOR SELECT TO anon,authenticated USING ((status = ANY (ARRAY['active'::text, 'coming_soon'::text])));
CREATE POLICY "announcements_delete" ON public.group_announcements FOR DELETE TO authenticated USING ((is_admin() OR is_group_facilitator(group_id)));
CREATE POLICY "announcements_insert" ON public.group_announcements FOR INSERT TO authenticated WITH CHECK (((author_id = auth.uid()) AND (is_admin() OR is_group_facilitator(group_id))));
CREATE POLICY "announcements_read" ON public.group_announcements FOR SELECT TO authenticated USING ((is_admin() OR is_group_facilitator(group_id) OR is_group_subscriber(group_id)));
CREATE POLICY "facilitators_admin_manage" ON public.group_facilitators FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "facilitators_read" ON public.group_facilitators FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR is_admin()));
CREATE POLICY "meetings_manage" ON public.group_meetings FOR ALL TO authenticated USING ((is_admin() OR is_group_facilitator(group_id))) WITH CHECK ((is_admin() OR is_group_facilitator(group_id)));
CREATE POLICY "meetings_public_read" ON public.group_meetings FOR SELECT TO anon,authenticated USING (((status = ANY (ARRAY['confirmed'::text, 'cancelled'::text])) AND (EXISTS ( SELECT 1
   FROM connect_groups g
  WHERE ((g.id = group_meetings.group_id) AND (g.status = 'active'::text))))));
CREATE POLICY "subscriptions_delete" ON public.group_subscriptions FOR DELETE TO authenticated USING (((user_id = auth.uid()) OR is_admin()));
CREATE POLICY "subscriptions_insert" ON public.group_subscriptions FOR INSERT TO authenticated WITH CHECK (((user_id = auth.uid()) AND is_approved() AND (EXISTS ( SELECT 1
   FROM connect_groups g
  WHERE ((g.id = group_subscriptions.group_id) AND (g.status = 'active'::text))))));
CREATE POLICY "subscriptions_read" ON public.group_subscriptions FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR is_admin() OR is_group_facilitator(group_id)));
CREATE POLICY "subscriptions_update" ON public.group_subscriptions FOR UPDATE TO authenticated USING (((user_id = auth.uid()) AND is_approved())) WITH CHECK (((user_id = auth.uid()) AND is_approved()));
CREATE POLICY "profiles_read" ON public.profiles FOR SELECT TO authenticated USING (((id = auth.uid()) OR is_admin()));
CREATE POLICY "profiles_update" ON public.profiles FOR UPDATE TO authenticated USING ((id = auth.uid())) WITH CHECK ((id = auth.uid()));
