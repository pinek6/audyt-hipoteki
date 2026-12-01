-- ============================================================================
-- V1.3: "Strażnik Stóp" sign-up (rate monitor) for audits where refinancing does not pay off yet.
-- Run once in Supabase → SQL Editor. Safe to re-run.
-- ============================================================================

-- Consent evidence for monitoring e-mails (exact wording + version shown to the user).
ALTER TABLE public.rate_monitors
    ADD COLUMN IF NOT EXISTS consent_text TEXT,
    ADD COLUMN IF NOT EXISTS consent_version TEXT,
    ADD COLUMN IF NOT EXISTS consent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- One subscription per audit and e-mail; re-submitting updates the threshold instead of duplicating.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rate_monitors_audit_email_unique') THEN
        ALTER TABLE public.rate_monitors
            ADD CONSTRAINT rate_monitors_audit_email_unique UNIQUE (audit_id, email);
    END IF;
END $$;

ALTER TABLE public.rate_monitors ENABLE ROW LEVEL SECURITY;
GRANT ALL PRIVILEGES ON public.rate_monitors TO service_role;
