-- Let the worker check a verified Auth user's stored role without opening profile-table access.
BEGIN;
CREATE FUNCTION cf10_private.worker_actor(target_user uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('exists',EXISTS(SELECT 1 FROM public.profiles WHERE id=target_user),
 'admin',EXISTS(SELECT 1 FROM public.profiles WHERE id=target_user AND approved AND role='admin'));
$$;
CREATE FUNCTION public.cf10_push_service_actor(target_user uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf10_private.worker_actor(target_user) $$;
REVOKE ALL ON FUNCTION cf10_private.worker_actor(uuid),public.cf10_push_service_actor(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION cf10_private.worker_actor(uuid),public.cf10_push_service_actor(uuid) TO service_role;
COMMIT;
