-- Lock down direct PostgREST access. All data flows through the server-side API.
-- The service_role key is used only inside the Edge Function and is never exposed to browsers.

DO $$
DECLARE table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users','volunteer_profiles','skills','interests','volunteer_skills','volunteer_interests',
    'programs','campaigns','donations','payments','activities','applications','attendance',
    'updates','documentations','impact_reports','articles','themes','theme_settings','page_settings','audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', table_name);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', table_name);
  END LOOP;
END $$;

ALTER VIEW public.campaign_donation_metrics SET (security_invoker = true);
ALTER VIEW public.activity_volunteer_metrics SET (security_invoker = true);
ALTER VIEW public.program_impact_metrics SET (security_invoker = true);

REVOKE ALL ON public.campaign_donation_metrics FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.activity_volunteer_metrics FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.program_impact_metrics FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.campaign_donation_metrics TO service_role;
GRANT SELECT ON public.activity_volunteer_metrics TO service_role;
GRANT SELECT ON public.program_impact_metrics TO service_role;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
