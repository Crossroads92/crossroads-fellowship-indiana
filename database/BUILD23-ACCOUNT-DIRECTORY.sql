BEGIN;
CREATE FUNCTION cf7_private.account_directory(search_text text DEFAULT '',church_role text DEFAULT '',approval text DEFAULT 'all',sort_order text DEFAULT 'name_asc',page_number integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE q text:=lower(btrim(coalesce(search_text,''))); chosen_role text:=coalesce(church_role,'');
 total_count integer; page_value integer; found_rows jsonb; available_roles jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 IF char_length(q)>200 OR char_length(chosen_role)>200 OR approval IS NULL OR approval NOT IN ('all','approved','pending')
  OR sort_order IS NULL OR sort_order NOT IN ('name_asc','name_desc','church_role','church') OR page_number IS NULL OR page_number<1 THEN
  RAISE EXCEPTION 'Invalid account search options' USING ERRCODE='22023';
 END IF;
 SELECT count(*) INTO total_count FROM public.profiles p JOIN auth.users u ON u.id=p.id
 WHERE (q='' OR strpos(lower(concat_ws(' ',p.full_name,p.church_name,u.email)),q)>0)
  AND (chosen_role='' OR p.ministry_role=chosen_role)
  AND (approval='all' OR p.approved=(approval='approved'));
 page_value:=least(page_number,greatest(1,(total_count+24)/25));
 SELECT coalesce(jsonb_agg(to_jsonb(account)),'[]'::jsonb) INTO found_rows FROM (
  SELECT p.id,p.full_name,p.church_name,p.ministry_role,p.phone,u.email,p.role,p.approved,p.connect_group_access,p.sweet_savvy_access
  FROM public.profiles p JOIN auth.users u ON u.id=p.id
  WHERE (q='' OR strpos(lower(concat_ws(' ',p.full_name,p.church_name,u.email)),q)>0)
   AND (chosen_role='' OR p.ministry_role=chosen_role)
   AND (approval='all' OR p.approved=(approval='approved'))
  ORDER BY CASE WHEN sort_order='name_desc' THEN lower(p.full_name) END DESC,
   CASE WHEN sort_order='church_role' THEN lower(p.ministry_role) END,
   CASE WHEN sort_order='church' THEN lower(p.church_name) END,lower(p.full_name),p.id
  LIMIT 25 OFFSET ((page_value-1)*25)
 ) account;
 SELECT coalesce(jsonb_agg(ministry_role ORDER BY ministry_role),'[]'::jsonb) INTO available_roles
  FROM (SELECT DISTINCT ministry_role FROM public.profiles WHERE nullif(ministry_role,'') IS NOT NULL) roles;
 RETURN jsonb_build_object('accounts',found_rows,'total',total_count,'page',page_value,'page_size',25,'church_roles',available_roles);
END $$;
REVOKE ALL ON FUNCTION cf7_private.account_directory(text,text,text,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cf7_private.account_directory(text,text,text,text,integer) TO authenticated;
CREATE FUNCTION public.cf23_admin_accounts(search_text text DEFAULT '',church_role text DEFAULT '',approval text DEFAULT 'all',sort_order text DEFAULT 'name_asc',page_number integer DEFAULT 1)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT cf7_private.account_directory(search_text,church_role,approval,sort_order,page_number)
$$;
REVOKE ALL ON FUNCTION public.cf23_admin_accounts(text,text,text,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cf23_admin_accounts(text,text,text,text,integer) TO authenticated;
COMMIT;
