begin;
-- Beta 1 supports multiple ministry roles; verified allowlist remains mandatory.
create or replace function cf_constitution_private.can_read() returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from cf_constitution_private.lead_pastors lp
    join public.profiles p on p.id=lp.user_id
    where lp.user_id=(select auth.uid()) and p.approved and not coalesce(p.account_suspended,false)
      and ('Lead/Senior Pastor'=any(coalesce(p.ministry_roles,array[]::text[]))
        or 'Lead / Senior Pastor'=any(coalesce(p.ministry_roles,array[]::text[]))
        or (coalesce(cardinality(p.ministry_roles),0)=0
          and p.ministry_role in ('Lead/Senior Pastor','Lead / Senior Pastor')))
  );
$$;
commit;
