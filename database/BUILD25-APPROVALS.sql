BEGIN;
CREATE SCHEMA cf25_private;
REVOKE ALL ON SCHEMA cf25_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA cf25_private TO authenticated;
CREATE FUNCTION cf25_private.pending_items() RETURNS TABLE(kind text,id uuid,group_id uuid,label text,person text,church text,detail text,requested_at timestamptz,token text,blocked text,extra jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT 'account',p.id,NULL::uuid,'Account approval',p.full_name,p.church_name,p.ministry_role,p.created_at,md5(to_jsonb(p)::text),'',jsonb_build_object('email',u.email,'ministry_role',p.ministry_role)
 FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE NOT p.approved
 UNION ALL
 SELECT 'connect',s.user_id,s.group_id,'Connect Group membership',p.full_name,p.church_name,g.name,s.subscribed_at,md5(to_jsonb(s)::text),
 CASE WHEN NOT p.approved THEN 'Approve the account first.' WHEN NOT (p.connect_group_access OR p.role IN ('admin','facilitator')) THEN 'Confirm pastor Connect Group eligibility in Manage accounts first.' WHEN g.status<>'active' THEN 'This group is inactive.' ELSE '' END,'{}'::jsonb
 FROM public.group_subscriptions s JOIN public.profiles p ON p.id=s.user_id JOIN public.connect_groups g ON g.id=s.group_id WHERE s.membership_status='pending'
 UNION ALL
 SELECT 'sweet',s.user_id,s.group_id,'Sweet & Savvy membership',p.full_name,p.church_name,g.name,s.requested_at,md5(to_jsonb(s)::text),
 CASE WHEN NOT p.approved THEN 'Approve the account first.' WHEN NOT p.sweet_savvy_access THEN 'Confirm pastor’s wife eligibility in Manage accounts first.' WHEN NOT g.active THEN 'This group is inactive.' ELSE '' END,jsonb_build_object('revision',s.revision)
 FROM public.sweet_savvy_memberships s JOIN public.profiles p ON p.id=s.user_id JOIN public.sweet_savvy_groups g ON g.id=s.group_id WHERE s.status='pending'
 UNION ALL
 SELECT 'article',s.id,NULL::uuid,'Article review',s.author_name,s.author_church,s.title,s.submitted_at,md5(to_jsonb(s)::text),'',jsonb_build_object('description',s.description,'benefit',s.ministry_benefit,'feedback',s.editorial_feedback,'revision',s.revision)
 FROM public.resource_submissions s WHERE s.upload_completed AND s.status IN ('submitted','under_review')
 UNION ALL
 SELECT 'prayer',r.id,NULL::uuid,'Fellowship-wide prayer request',p.full_name,p.church_name,r.title,r.created_at,md5(to_jsonb(r)::text),
 CASE WHEN NOT p.approved THEN 'The author’s account must be approved first.' ELSE '' END,jsonb_build_object('body',r.body,'revision',r.revision)
 FROM cf24_private.requests r JOIN public.profiles p ON p.id=r.author_id WHERE r.audience='fellowship' AND r.review_status='pending' AND r.state<>'withdrawn'
$$;
REVOKE ALL ON FUNCTION cf25_private.pending_items() FROM PUBLIC,anon,authenticated;
CREATE FUNCTION cf25_private.queue() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY CASE WHEN kind='account' THEN 0 ELSE 1 END,requested_at,id) FROM cf25_private.pending_items() q),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION cf25_private.queue() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf25_private.queue() TO authenticated;
CREATE FUNCTION cf25_private.approve(items jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles; item jsonb; k text; rid uuid; gid uuid; current_token text; current_block text; result jsonb:='[]'::jsonb; note text; n integer:=0;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() FOR SHARE;
 IF actor.id IS NULL OR NOT actor.approved OR actor.role<>'admin' THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 IF items IS NULL OR jsonb_typeof(items)<>'array' THEN RAISE EXCEPTION 'Choose approval items' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(items) NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Approve 1–50 items per batch' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(items) LOOP
  BEGIN
   k:=item->>'kind';rid:=(item->>'id')::uuid;gid:=nullif(item->>'group_id','')::uuid;note:=btrim(coalesce(item->>'feedback',''));
   IF char_length(note)>2000 THEN RAISE EXCEPTION 'Feedback must be 2000 characters or fewer'; END IF;
   CASE k
    WHEN 'account' THEN PERFORM 1 FROM public.profiles WHERE id=rid FOR UPDATE;
    WHEN 'connect' THEN PERFORM 1 FROM public.group_subscriptions WHERE group_id=gid AND user_id=rid FOR UPDATE;
    WHEN 'sweet' THEN PERFORM 1 FROM public.sweet_savvy_memberships WHERE group_id=gid AND user_id=rid FOR UPDATE;
    WHEN 'article' THEN PERFORM 1 FROM public.resource_submissions WHERE id=rid FOR UPDATE;
    WHEN 'prayer' THEN PERFORM 1 FROM cf24_private.requests WHERE id=rid FOR UPDATE;
    ELSE RAISE EXCEPTION 'Unknown approval type';
   END CASE;
   SELECT q.token,q.blocked INTO current_token,current_block FROM cf25_private.pending_items() q WHERE q.kind=k AND q.id=rid AND q.group_id IS NOT DISTINCT FROM gid;
   IF current_token IS NULL OR current_token IS DISTINCT FROM item->>'token' THEN RAISE EXCEPTION 'This item changed or was already reviewed. Refresh before approving.' USING ERRCODE='40001'; END IF;
   IF current_block<>'' THEN RAISE EXCEPTION '%',current_block; END IF;
   CASE k
    WHEN 'account' THEN
     IF rid=actor.id THEN RAISE EXCEPTION 'You cannot approve your own account'; END IF;
     -- Preserve access role and separately verified group eligibility.
     UPDATE public.profiles SET approved=true WHERE id=rid;
    WHEN 'connect' THEN
     PERFORM 1 FROM public.connect_groups WHERE id=gid AND status='active' FOR SHARE;
     IF NOT FOUND THEN RAISE EXCEPTION 'This group is inactive'; END IF;
     PERFORM cf3_private.cf3_action('review_membership',jsonb_build_object('group_id',gid,'user_id',rid,'expected_status','pending','membership_status','approved'));
    WHEN 'sweet' THEN PERFORM cf8_private.sweet_savvy_action('review_membership',jsonb_build_object('group_id',gid,'user_id',rid,'expected_revision',item->'extra'->'revision','status','approved','feedback',note));
    WHEN 'article' THEN UPDATE public.resource_submissions SET status='approved',editorial_feedback=coalesce(nullif(note,''),editorial_feedback) WHERE id=rid;
    WHEN 'prayer' THEN PERFORM cf24_private.request_action('review',jsonb_build_object('id',rid,'expected_revision',item->'extra'->'revision','decision','approve','feedback',note));
   END CASE;
   n:=n+1;
   result:=result||jsonb_build_array(jsonb_build_object('kind',k,'id',rid,'group_id',gid,'ok',true));
  EXCEPTION WHEN OTHERS THEN
   result:=result||jsonb_build_array(jsonb_build_object('kind',item->>'kind','id',item->>'id','group_id',item->>'group_id','ok',false,'error',SQLERRM));
  END;
 END LOOP;
 RETURN jsonb_build_object('approved',n,'results',result);
END $$;
REVOKE ALL ON FUNCTION cf25_private.approve(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf25_private.approve(jsonb) TO authenticated;
CREATE FUNCTION public.cf25_approval_queue() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT cf25_private.queue() $$;
CREATE FUNCTION public.cf25_approve(items jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT cf25_private.approve(items) $$;
REVOKE ALL ON FUNCTION public.cf25_approval_queue(),public.cf25_approve(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf25_approval_queue(),public.cf25_approve(jsonb) TO authenticated;
COMMIT;
