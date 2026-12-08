begin;
create schema cf_constitution_private;
revoke all on schema cf_constitution_private from public;
grant usage on schema cf_constitution_private to anon,authenticated;
create table cf_constitution_private.lead_pastors (user_id uuid primary key references public.profiles(id) on delete cascade);
create table cf_constitution_private.protected_documents (path text primary key);
insert into cf_constitution_private.protected_documents(path)
select document_path from public.resources where title='Crossroads Constitution Changes 2027' and document_path is not null;
do $$begin if (select count(*) from cf_constitution_private.protected_documents) <> 1 then raise exception 'Expected one constitution document'; end if; end$$;
create function cf_constitution_private.can_read() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from cf_constitution_private.lead_pastors lp join public.profiles p on p.id=lp.user_id where lp.user_id=(select auth.uid()) and p.approved and p.ministry_role='Lead / Senior Pastor');
$$;
create function cf_constitution_private.is_protected(path text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from cf_constitution_private.protected_documents d where d.path=$1);
$$;
revoke all on function cf_constitution_private.can_read(),cf_constitution_private.is_protected(text) from public;
grant execute on function cf_constitution_private.can_read(),cf_constitution_private.is_protected(text) to anon,authenticated;
create policy cf_constitution_lead_pastors_only on public.resources as restrictive for select to anon,authenticated using
  ((title is distinct from 'Crossroads Constitution Changes 2027' and not cf_constitution_private.is_protected(document_path)) or (select cf_constitution_private.can_read()));
create policy cf_constitution_download_lead_pastors_only on storage.objects as restrictive for select to anon,authenticated using
  (bucket_id <> 'submitted-manuscripts' or not cf_constitution_private.is_protected(name) or (select cf_constitution_private.can_read()));
commit;
