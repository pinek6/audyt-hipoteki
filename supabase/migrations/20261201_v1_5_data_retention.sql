-- ============================================================================
-- V1.5: data retention promised in the privacy policy.
--   audits (and their leads, feedback, monitors via ON DELETE CASCADE) — 24 months
--   partner leads — 12 months
--   rate-limit buckets — 2 days (already cleaned opportunistically; done here too)
-- Run once in Supabase → SQL Editor. Safe to re-run.
-- Requires the pg_cron extension (Database → Extensions → pg_cron) for the daily schedule.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.apply_data_retention()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    DELETE FROM public.partner_leads WHERE created_at < now() - INTERVAL '12 months';
    DELETE FROM public.refinance_audits WHERE created_at < now() - INTERVAL '24 months';
    DELETE FROM public.rate_limit_buckets WHERE window_start < now() - INTERVAL '2 days';
END;
$$;

REVOKE ALL ON FUNCTION public.apply_data_retention() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_data_retention() TO service_role;

-- Daily at 03:15 UTC (skipped with a notice if pg_cron is not enabled).
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'apply-data-retention';
        PERFORM cron.schedule('apply-data-retention', '15 3 * * *', 'SELECT public.apply_data_retention()');
    ELSE
        RAISE NOTICE 'pg_cron is not enabled — enable it and re-run this file to schedule apply_data_retention().';
    END IF;
END $$;
