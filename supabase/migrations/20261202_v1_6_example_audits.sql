-- ============================================================================
-- V1.6: flag audits run on the pre-filled example loan (visitor clicked "Oblicz" without own data),
-- so statistics can tell them apart from real loans.
-- Run once in Supabase → SQL Editor BEFORE deploying the matching code. Safe to re-run.
-- ============================================================================

ALTER TABLE public.refinance_audits
    ADD COLUMN IF NOT EXISTS is_example BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill: earlier audits on the example loan (PKO BP, 426 101 zł, 278 months, 8.03%).
UPDATE public.refinance_audits
SET is_example = TRUE
WHERE current_bank = 'PKO BP'
  AND remaining_principal = 426101
  AND remaining_months = 278
  AND abs(current_interest_rate - 0.0803) < 0.0000001
  AND is_example = FALSE;
