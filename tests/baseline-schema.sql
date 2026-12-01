-- Isolated schema fixture matching the relevant inspected Build 2 tables.
-- Test harness only. Never run this file against a real Supabase project.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth, public TO anon,authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users(id),full_name text NOT NULL DEFAULT '',church_name text NOT NULL DEFAULT '',ministry_role text NOT NULL DEFAULT '',role text NOT NULL DEFAULT 'member' CHECK(role IN ('member','facilitator','admin')),approved boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.connect_groups(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL UNIQUE,region text,description text,facilitator_name text,meeting_schedule text,meeting_location text,status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','coming_soon','inactive')),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.group_facilitators(group_id uuid REFERENCES public.connect_groups(id) ON DELETE CASCADE,user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,PRIMARY KEY(group_id,user_id));
CREATE TABLE public.group_subscriptions(group_id uuid REFERENCES public.connect_groups(id) ON DELETE CASCADE,user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,notifications_enabled boolean NOT NULL DEFAULT false,subscribed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(group_id,user_id));
CREATE TABLE public.group_meetings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),group_id uuid NOT NULL REFERENCES public.connect_groups(id) ON DELETE CASCADE,title text NOT NULL DEFAULT 'Connect Group Meeting',starts_at timestamptz NOT NULL,location text,description text,status text NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','confirmed','cancelled','completed')),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.group_announcements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),group_id uuid NOT NULL REFERENCES public.connect_groups(id) ON DELETE CASCADE,author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),title text NOT NULL,body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_facilitators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_announcements ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE(full_name,church_name,ministry_role) ON public.profiles TO authenticated;
GRANT SELECT ON public.connect_groups,public.group_meetings TO anon;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.connect_groups,public.group_facilitators,public.group_meetings TO authenticated;
GRANT SELECT,INSERT,DELETE ON public.group_subscriptions TO authenticated;
GRANT UPDATE(notifications_enabled) ON public.group_subscriptions TO authenticated;
GRANT SELECT,DELETE ON public.group_announcements TO authenticated;
GRANT INSERT(group_id,author_id,title,body) ON public.group_announcements TO authenticated;
