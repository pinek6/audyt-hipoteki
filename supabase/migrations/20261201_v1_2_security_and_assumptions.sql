-- ============================================================================
-- V1.2: security hardening, consent evidence, market assumptions, rate limiting
-- Run once in Supabase → SQL Editor. Safe to re-run.
-- ============================================================================

-- 1. Allow the SUBSIDY_BLOCKED verdict (the original CHECK rejected it, so subsidy audits failed to save).
ALTER TABLE public.refinance_audits DROP CONSTRAINT IF EXISTS refinance_audits_verdict_check;
ALTER TABLE public.refinance_audits
    ADD CONSTRAINT refinance_audits_verdict_check
    CHECK (verdict IN ('STRONGLY_RECOMMENDED', 'WORTH_CONSIDERING', 'NOT_WORTH_IT', 'SUBSIDY_BLOCKED'));

-- 2. Audit ownership: only the browser holding the token can unlock the audit or attach a lead to it.
ALTER TABLE public.refinance_audits
    ADD COLUMN IF NOT EXISTS access_token_hash TEXT,
    ADD COLUMN IF NOT EXISTS unlocked_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS monthly_net_income NUMERIC(12, 2);

-- 3. Consent evidence for partner leads (exact wording + version shown to the user).
ALTER TABLE public.partner_leads
    ADD COLUMN IF NOT EXISTS consent_text TEXT,
    ADD COLUMN IF NOT EXISTS consent_version TEXT;

-- 4. Optional per-offer borrower age limit (engine defaults to 75 when NULL).
ALTER TABLE public.bank_offers
    ADD COLUMN IF NOT EXISTS max_borrower_age_at_end INT;

-- 5. Market assumptions editable without a deploy.
CREATE TABLE IF NOT EXISTS public.market_assumptions (
    key TEXT PRIMARY KEY,
    value NUMERIC(8, 5) NOT NULL,
    description TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.market_assumptions ENABLE ROW LEVEL SECURITY;

INSERT INTO public.market_assumptions (key, value, description)
VALUES ('post_fixed_rate', 0.05880, 'Rate assumed for the current loan after its fixed period ends (WIBOR 6M ~3.98% + avg margin ~1.90%)')
ON CONFLICT (key) DO NOTHING;

-- 6. Rate limiting (fixed window, keyed by action + hashed client IP).
CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
    bucket_key TEXT NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    hits INT NOT NULL DEFAULT 0,
    PRIMARY KEY (bucket_key, window_start)
);
ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.consume_rate_limit(p_key TEXT, p_max INT, p_window_seconds INT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_window TIMESTAMPTZ := to_timestamp(floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds);
    v_hits INT;
BEGIN
    INSERT INTO public.rate_limit_buckets AS b (bucket_key, window_start, hits)
    VALUES (p_key, v_window, 1)
    ON CONFLICT (bucket_key, window_start) DO UPDATE SET hits = b.hits + 1
    RETURNING b.hits INTO v_hits;

    -- Occasional cleanup of old windows.
    IF random() < 0.01 THEN
        DELETE FROM public.rate_limit_buckets WHERE window_start < now() - INTERVAL '2 days';
    END IF;

    RETURN v_hits <= p_max;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(TEXT, INT, INT) TO service_role;

-- 7. The project was created with "auto-grant API access" disabled, so grant the backend role explicitly.
GRANT ALL PRIVILEGES ON public.market_assumptions, public.rate_limit_buckets TO service_role;
