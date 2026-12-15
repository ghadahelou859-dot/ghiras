-- GHIRAS: live schema reference, retrieved 2026-12-15 from the PostgreSQL catalog.
-- Schema only; no user rows, passwords, keys, or seed data. Reference, not a migration.
-- Scope: public.ghiras_* tables, constraints, indexes, RLS policies and grants.
-- Do NOT execute against the existing project; it already has these objects.
-- Current event and target writes are service-role only. Implement and test a trusted
-- authenticated backend before enabling client event submission. Never expose service-role credentials.
-- Auth users table is Supabase-managed and not exported. Other schemas and platform settings excluded.

CREATE TABLE public.ghiras_admin_members (
  user_id uuid NOT NULL
);

CREATE TABLE public.ghiras_campaigns (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  title text NOT NULL,
  description text,
  starts_at timestamp with time zone NOT NULL,
  ends_at timestamp with time zone NOT NULL,
  goal bigint NOT NULL,
  published boolean DEFAULT false NOT NULL
);

CREATE TABLE public.ghiras_community_snapshot (
  id boolean DEFAULT true NOT NULL,
  total_count bigint DEFAULT 0 NOT NULL,
  participants bigint DEFAULT 0 NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.ghiras_daily_targets (
  user_id uuid NOT NULL,
  plan_id uuid NOT NULL,
  local_day date NOT NULL,
  target integer NOT NULL
);

CREATE TABLE public.ghiras_events (
  id uuid NOT NULL,
  user_id uuid NOT NULL,
  plan_id uuid NOT NULL,
  local_day date NOT NULL,
  source text NOT NULL,
  count_delta integer NOT NULL,
  community_eligible boolean DEFAULT false NOT NULL,
  analytics_eligible boolean DEFAULT false NOT NULL,
  received_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.ghiras_library (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  arabic_text text NOT NULL,
  meaning text,
  source_reference text,
  prescribed_count integer,
  published boolean DEFAULT false NOT NULL
);

CREATE TABLE public.ghiras_plans (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  library_id uuid,
  arabic_text text NOT NULL,
  plant text DEFAULT 'olive'::text NOT NULL,
  start_count integer NOT NULL,
  current_target integer NOT NULL,
  step_days integer NOT NULL,
  step_count integer NOT NULL,
  final_target integer NOT NULL,
  mode text NOT NULL,
  start_date date NOT NULL,
  next_review date,
  paused boolean DEFAULT false NOT NULL,
  archived boolean DEFAULT false NOT NULL
);

CREATE TABLE public.ghiras_preferences (
  user_id uuid NOT NULL,
  community_opt_in boolean DEFAULT false NOT NULL,
  analytics_opt_in boolean DEFAULT false NOT NULL,
  timezone text DEFAULT 'Asia/Hebron'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.ghiras_themes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  configuration jsonb DEFAULT '{}'::jsonb NOT NULL,
  starts_at timestamp with time zone,
  ends_at timestamp with time zone,
  priority integer DEFAULT 0 NOT NULL,
  published boolean DEFAULT false NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.ghiras_admin_members ADD CONSTRAINT ghiras_admin_members_pkey PRIMARY KEY (user_id);

ALTER TABLE public.ghiras_campaigns ADD CONSTRAINT ghiras_campaigns_check CHECK ((ends_at > starts_at));

ALTER TABLE public.ghiras_campaigns ADD CONSTRAINT ghiras_campaigns_goal_check CHECK ((goal > 0));

ALTER TABLE public.ghiras_campaigns ADD CONSTRAINT ghiras_campaigns_pkey PRIMARY KEY (id);

ALTER TABLE public.ghiras_community_snapshot ADD CONSTRAINT ghiras_community_snapshot_id_check CHECK (id);

ALTER TABLE public.ghiras_community_snapshot ADD CONSTRAINT ghiras_community_snapshot_participants_check CHECK ((participants >= 0));

ALTER TABLE public.ghiras_community_snapshot ADD CONSTRAINT ghiras_community_snapshot_pkey PRIMARY KEY (id);

ALTER TABLE public.ghiras_community_snapshot ADD CONSTRAINT ghiras_community_snapshot_total_count_check CHECK ((total_count >= 0));

ALTER TABLE public.ghiras_daily_targets ADD CONSTRAINT ghiras_daily_targets_pkey PRIMARY KEY (plan_id, local_day);

ALTER TABLE public.ghiras_daily_targets ADD CONSTRAINT ghiras_daily_targets_target_check CHECK (((target >= 1) AND (target <= 1000000)));

ALTER TABLE public.ghiras_events ADD CONSTRAINT ghiras_events_check CHECK (((NOT community_eligible) OR (source = 'counter'::text)));

ALTER TABLE public.ghiras_events ADD CONSTRAINT ghiras_events_count_delta_check CHECK ((((count_delta >= '-100000'::integer) AND (count_delta <= 100000)) AND (count_delta <> 0)));

ALTER TABLE public.ghiras_events ADD CONSTRAINT ghiras_events_pkey PRIMARY KEY (id);

ALTER TABLE public.ghiras_events ADD CONSTRAINT ghiras_events_source_check CHECK ((source = ANY (ARRAY['counter'::text, 'manual'::text])));

ALTER TABLE public.ghiras_library ADD CONSTRAINT ghiras_library_arabic_text_check CHECK (((char_length(arabic_text) >= 1) AND (char_length(arabic_text) <= 2000)));

ALTER TABLE public.ghiras_library ADD CONSTRAINT ghiras_library_pkey PRIMARY KEY (id);

ALTER TABLE public.ghiras_library ADD CONSTRAINT ghiras_library_prescribed_count_check CHECK ((prescribed_count > 0));

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_arabic_text_check CHECK (((char_length(arabic_text) >= 1) AND (char_length(arabic_text) <= 2000)));

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_check CHECK (((start_count <= final_target) AND (current_target <= final_target)));

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_current_target_check CHECK (((current_target >= 1) AND (current_target <= 1000000)));

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_final_target_check CHECK (((final_target >= 1) AND (final_target <= 1000000)));

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_id_user_id_key UNIQUE (id, user_id);

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_mode_check CHECK ((mode = ANY (ARRAY['calendar'::text, 'adaptive'::text, 'fixed'::text])));

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_pkey PRIMARY KEY (id);

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_plant_check CHECK ((plant = ANY (ARRAY['olive'::text, 'palm'::text, 'rose'::text, 'flower'::text])));

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_start_count_check CHECK (((start_count >= 1) AND (start_count <= 1000000)));

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_step_count_check CHECK (((step_count >= 1) AND (step_count <= 1000000)));

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_step_days_check CHECK (((step_days >= 1) AND (step_days <= 365)));

ALTER TABLE public.ghiras_preferences ADD CONSTRAINT ghiras_preferences_pkey PRIMARY KEY (user_id);

ALTER TABLE public.ghiras_themes ADD CONSTRAINT ghiras_themes_check CHECK (((starts_at IS NULL) OR (ends_at IS NULL) OR (ends_at > starts_at)));

ALTER TABLE public.ghiras_themes ADD CONSTRAINT ghiras_themes_configuration_check CHECK ((jsonb_typeof(configuration) = 'object'::text));

ALTER TABLE public.ghiras_themes ADD CONSTRAINT ghiras_themes_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 100)));

ALTER TABLE public.ghiras_themes ADD CONSTRAINT ghiras_themes_pkey PRIMARY KEY (id);

ALTER TABLE public.ghiras_admin_members ADD CONSTRAINT ghiras_admin_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.ghiras_daily_targets ADD CONSTRAINT ghiras_daily_targets_plan_id_user_id_fkey FOREIGN KEY (plan_id, user_id) REFERENCES ghiras_plans(id, user_id) ON DELETE CASCADE;

ALTER TABLE public.ghiras_daily_targets ADD CONSTRAINT ghiras_daily_targets_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.ghiras_events ADD CONSTRAINT ghiras_events_plan_id_user_id_fkey FOREIGN KEY (plan_id, user_id) REFERENCES ghiras_plans(id, user_id) ON DELETE CASCADE;

ALTER TABLE public.ghiras_events ADD CONSTRAINT ghiras_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_library_id_fkey FOREIGN KEY (library_id) REFERENCES ghiras_library(id);

ALTER TABLE public.ghiras_plans ADD CONSTRAINT ghiras_plans_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.ghiras_preferences ADD CONSTRAINT ghiras_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX ghiras_events_plan_day ON public.ghiras_events USING btree (plan_id, local_day);

CREATE INDEX ghiras_events_user_day ON public.ghiras_events USING btree (user_id, local_day);

ALTER TABLE public.ghiras_admin_members ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ghiras_campaigns ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ghiras_community_snapshot ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ghiras_daily_targets ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ghiras_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ghiras_library ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ghiras_plans ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ghiras_preferences ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ghiras_themes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ghiras_admin_members FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON TABLE public.ghiras_campaigns FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON TABLE public.ghiras_community_snapshot FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON TABLE public.ghiras_daily_targets FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON TABLE public.ghiras_events FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON TABLE public.ghiras_library FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON TABLE public.ghiras_plans FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON TABLE public.ghiras_preferences FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON TABLE public.ghiras_themes FROM PUBLIC, anon, authenticated, service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.ghiras_admin_members TO service_role;

GRANT SELECT ON TABLE public.ghiras_campaigns TO anon;

GRANT SELECT ON TABLE public.ghiras_campaigns TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.ghiras_campaigns TO service_role;

GRANT SELECT ON TABLE public.ghiras_community_snapshot TO anon;

GRANT SELECT ON TABLE public.ghiras_community_snapshot TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.ghiras_community_snapshot TO service_role;

GRANT SELECT ON TABLE public.ghiras_daily_targets TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.ghiras_daily_targets TO service_role;

GRANT SELECT ON TABLE public.ghiras_events TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.ghiras_events TO service_role;

GRANT SELECT ON TABLE public.ghiras_library TO anon;

GRANT SELECT ON TABLE public.ghiras_library TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.ghiras_library TO service_role;

GRANT INSERT, SELECT, UPDATE ON TABLE public.ghiras_plans TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.ghiras_plans TO service_role;

GRANT INSERT, SELECT, UPDATE ON TABLE public.ghiras_preferences TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.ghiras_preferences TO service_role;

GRANT SELECT ON TABLE public.ghiras_themes TO anon;

GRANT SELECT ON TABLE public.ghiras_themes TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.ghiras_themes TO service_role;

CREATE POLICY published_campaigns ON public.ghiras_campaigns AS PERMISSIVE FOR SELECT TO anon, authenticated USING (published);

CREATE POLICY public_community_totals ON public.ghiras_community_snapshot AS PERMISSIVE FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY own_daily_targets_select ON public.ghiras_daily_targets AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY own_events_select ON public.ghiras_events AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY published_library ON public.ghiras_library AS PERMISSIVE FOR SELECT TO anon, authenticated USING (published);

CREATE POLICY own_plans_insert ON public.ghiras_plans AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY own_plans_select ON public.ghiras_plans AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY own_plans_update ON public.ghiras_plans AS PERMISSIVE FOR UPDATE TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY own_preferences_insert ON public.ghiras_preferences AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY own_preferences_select ON public.ghiras_preferences AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY own_preferences_update ON public.ghiras_preferences AS PERMISSIVE FOR UPDATE TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY read_current_themes ON public.ghiras_themes AS PERMISSIVE FOR SELECT TO anon, authenticated USING ((published AND ((starts_at IS NULL) OR (starts_at <= now())) AND ((ends_at IS NULL) OR (ends_at > now()))));
