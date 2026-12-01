-- ============================================================================
-- V1.4: offer data quality — provenance columns, refreshed offers (verified 2026-12-01),
-- reference index values, contract margin on audits, user-reported offers.
-- Run once in Supabase → SQL Editor. Safe to re-run.
-- ============================================================================

-- 1. Provenance and eligibility columns on bank_offers.
ALTER TABLE public.bank_offers
    ADD COLUMN IF NOT EXISTS source_name TEXT,
    ADD COLUMN IF NOT EXISTS source_url TEXT,
    ADD COLUMN IF NOT EXISTS verified_at DATE,
    ADD COLUMN IF NOT EXISTS data_confidence TEXT NOT NULL DEFAULT 'estimate',
    ADD COLUMN IF NOT EXISTS data_notes TEXT,
    ADD COLUMN IF NOT EXISTS new_clients_only BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS cashback_per_100k_pln NUMERIC(8, 2),
    ADD COLUMN IF NOT EXISTS cashback_cap_pln NUMERIC(10, 2);

ALTER TABLE public.bank_offers DROP CONSTRAINT IF EXISTS bank_offers_data_confidence_check;
ALTER TABLE public.bank_offers
    ADD CONSTRAINT bank_offers_data_confidence_check CHECK (data_confidence IN ('official', 'aggregator', 'estimate'));

COMMENT ON COLUMN public.bank_offers.life_ins_required_months IS 'Months the monthly life premium is charged; 0 = no monthly premium.';
COMMENT ON COLUMN public.bank_offers.property_ins_monthly_pct IS 'Reference only: property insurance is excluded on both sides of the comparison.';
COMMENT ON COLUMN public.bank_offers.valid_until IS 'Last day the offer may be used in audits (promotion end or review deadline).';

-- 2. Contract margin of the audited loan (used after its fixed period ends).
ALTER TABLE public.refinance_audits
    ADD COLUMN IF NOT EXISTS current_margin NUMERIC(6, 4),
    ADD COLUMN IF NOT EXISTS current_reference_index TEXT;

-- 3. Offers users actually received ("Dostałeś już ofertę z banku?"), to calibrate bank_offers.
CREATE TABLE IF NOT EXISTS public.offer_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id UUID NOT NULL REFERENCES public.refinance_audits(id) ON DELETE CASCADE,
    bank_name TEXT NOT NULL,
    offered_rate NUMERIC(6, 4) NOT NULL,
    fixed_period_years INT NOT NULL,
    margin NUMERIC(6, 4),
    commission_pct NUMERIC(5, 4),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.offer_feedback ENABLE ROW LEVEL SECURITY;
GRANT ALL PRIVILEGES ON public.offer_feedback TO service_role;

-- 4. Reference index values (late November 2026). Update after every RPP decision.
INSERT INTO public.market_assumptions (key, value, description, updated_at) VALUES
    ('polstr_1m', 0.03480, 'POLSTR 1M Stopa Składana, 24.11.2026 (finwire.pl/polstr)', NOW()),
    ('wibor_1m',  0.03820, 'WIBOR 1M, 10.11.2026 (polstr.info)', NOW()),
    ('wibor_3m',  0.03900, 'WIBOR 3M — ESTIMATE between 1M and 6M; no fresh fixing found on 1.12.2026', NOW()),
    ('wibor_6m',  0.03970, 'WIBOR 6M, 27.11.2026 (finwire.pl/stopy-procentowe/wibor-6m)', NOW()),
    ('post_fixed_rate', 0.05870, 'Fallback when the contract margin is unknown: WIBOR 6M 3.97% + average margin ~1.90%', NOW())
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, description = EXCLUDED.description, updated_at = EXCLUDED.updated_at;

-- 5. Refresh offers: retire everything, then upsert the verified set (old rows stay for history).
UPDATE public.bank_offers SET is_active = FALSE;

INSERT INTO public.bank_offers (
    bank_name, offer_name, is_active, rate_type, nominal_rate, reference_index_after, margin_after_fixed,
    commission_pct, cashback_bonus_pln, cashback_per_100k_pln, cashback_cap_pln,
    min_ltv, max_ltv, min_loan_amount, max_loan_amount, valuation_fee_flat, valuation_fee_house,
    life_ins_first_year_pct, life_ins_monthly_pct, life_ins_required_months, property_ins_monthly_pct, account_monthly_fee,
    new_clients_only, requirements, notes_for_user, valid_until,
    source_name, source_url, verified_at, data_confidence, data_notes
) VALUES
-- ING: official table "oferty i oprocentowanie stałe", RRSO examples calculated 30.11.2026.
('ING Bank Śląski', 'Przeprowadź swój kredyt do ING — stała 5 lat', TRUE, 'FIXED_5Y', 0.0557, 'POLSTR_1M', 0.0184,
 0.0000, 1200.00, NULL, NULL,
 0.00, 0.80, 100000, 3000000, 560.00, 870.00,
 0.00000, 0.00030, 36, 0.00000, 0.00,
 TRUE, '{"requires_salary_transfer": true}'::jsonb,
 'Premia 1 200 zł za przeniesienie kredytu (wypłata do 60 dni od uruchomienia). Wymagane konto z regularnymi wpływami i ubezpieczenie na życie.',
 '2026-12-20',
 'ING — oferty i oprocentowanie stałe (kalkulacja 30.11.2026)', 'https://www.ing.pl/indywidualni/kredyty-i-pozyczki/kredyt-hipoteczny/oferty-i-oprocentowanie-stale',
 '2026-12-01', 'official',
 'Official: rate, margin, commission, valuation 560/870 zł, bonus, validity. ESTIMATE: life insurance 0.03%/month for 36 months (example shows a 3-year policy; amount basis not stated); LTV 80% not stated on the page.'),

-- mBank: official refinancing page, promo table valid 24.11–2.12.2026 (refreshed weekly), promo until 27.01.2027.
('mBank', 'Przenoszę kredyt — stała 5 lat (mKonto Active, LTV ≤ 80%)', TRUE, 'FIXED_5Y', 0.0625, 'POLSTR_1M', 0.0206,
 0.0000, 0.00, NULL, NULL,
 0.00, 0.80, 100000, 3000000, 0.00, 0.00,
 0.00000, 0.00000, 0, 0.00000, 0.00,
 TRUE, '{"requires_salary_transfer": true}'::jsonb,
 'Bez wymogu ubezpieczenia na życie i bez opłaty za ocenę nieruchomości w promocji. Uwaga: 2% prowizji za całkowitą spłatę w pierwszych 3 latach. Dla mKonto Intensive stawka niższa o 0,10 p.p.',
 '2027-01-27',
 'mBank — przenoszę kredyt online (tabela 24.11–2.12.2026)', 'https://www.mbank.pl/indywidualny/kredyty/kredyty-hipoteczne/przenosze-kredyt-online/',
 '2026-12-01', 'official',
 'Official. Promo rate table changes weekly — re-check every week. Margin after fixed period assumed equal to the promo variable margin.'),
('mBank', 'Przenoszę kredyt — stała 5 lat (mKonto Active, LTV 80–90%)', TRUE, 'FIXED_5Y', 0.0661, 'POLSTR_1M', 0.0251,
 0.0000, 0.00, NULL, NULL,
 0.80, 0.90, 100000, 3000000, 0.00, 0.00,
 0.00000, 0.00000, 0, 0.00000, 0.00,
 TRUE, '{"requires_salary_transfer": true}'::jsonb,
 'Wariant dla LTV powyżej 80%. Bez wymogu ubezpieczenia na życie. 2% prowizji za całkowitą spłatę w pierwszych 3 latach.',
 '2027-01-27',
 'mBank — przenoszę kredyt online (tabela 24.11–2.12.2026)', 'https://www.mbank.pl/indywidualny/kredyty/kredyty-hipoteczne/przenosze-kredyt-online/',
 '2026-12-01', 'official',
 'Official. Promo rate table changes weekly — re-check every week.'),

-- Bank Pekao: Bankier.pl November ranking (bank submissions 3–10.11.2026, LTV 80%, with cross-sell).
('Bank Pekao SA', 'Kredyt hipoteczny — stała 5 lat (z kontem i wpływami)', TRUE, 'FIXED_5Y', 0.0592, 'WIBOR_1M', 0.0163,
 0.0000, 0.00, NULL, NULL,
 0.00, 0.80, 100000, 3000000, 500.00, 800.00,
 0.00000, 0.00036, 48, 0.00000, 5.00,
 TRUE, '{"requires_salary_transfer": true, "min_monthly_inflow": 3000}'::jsonb,
 'Wymagane konto w Pekao z wpływami min. 3 000 zł/mies. W przykładzie banku ubezpieczenie na życie przez pierwsze 4 lata.',
 '2026-12-31',
 'Bankier.pl — ranking kredytów hipotecznych, listopad 2026 (dane banków 3–10.11)', 'https://www.bankier.pl/wiadomosc/Ranking-kredytow-hipotecznych-listopad-2026-9226720.html',
 '2026-12-01', 'aggregator',
 'Rate/margin from Bankier ranking. Official pekao.com.pl: inflows 3 000 zł, life insurance 4 years (~0.036%/month in the representative example), card fee 5 zł/month, index WIBOR 1M. ESTIMATE: valuation 500/800 zł, commission 0%.'),

-- PKO BP: Bankier ranking (standard client). Official: 0% commission; fixed rate 1 p.p. lower for forms 3.10–7.12.2026.
('PKO BP', 'Własny Kąt Hipoteczny — stała 5 lat', TRUE, 'FIXED_5Y', 0.0621, 'POLSTR_1M', 0.0185,
 0.0000, 0.00, NULL, NULL,
 0.00, 0.80, 100000, 3000000, 500.00, 800.00,
 0.00000, 0.00030, 60, 0.00000, 0.00,
 TRUE, '{}'::jsonb,
 'Promocja: oprocentowanie stałe niższe o 1 p.p. dla formularzy wygenerowanych do 7.12.2026 — po tej dacie stawka może wzrosnąć. Prowizja 0%. Certyfikat energetyczny obniża marżę o 0,1 p.p.',
 '2026-12-07',
 'Bankier.pl — ranking listopad 2026 (klient standardowy) + pkobp.pl', 'https://www.bankier.pl/wiadomosc/Ranking-kredytow-hipotecznych-listopad-2026-9226720.html',
 '2026-12-01', 'aggregator',
 'Rate/margin from Bankier ranking (standard client). Official pkobp.pl: commission 0%, promo until 7.12.2026 (valid_until set to it). ESTIMATE: life insurance 0.03%/month for 60 months, valuation 500/800 zł.'),

-- Erste Bank Polska (formerly Santander Bank Polska, renamed 24.04.2026): Bankier ranking.
('Erste Bank Polska', 'Kredyt hipoteczny — stała 5 lat', TRUE, 'FIXED_5Y', 0.0595, 'WIBOR_3M', 0.0190,
 0.0000, 0.00, NULL, NULL,
 0.00, 0.80, 100000, 3000000, 500.00, 800.00,
 0.00000, 0.00030, 60, 0.00000, 0.00,
 TRUE, '{"requires_salary_transfer": true}'::jsonb,
 'Dawniej Santander Bank Polska. Najlepsza marża przy koncie, karcie i ubezpieczeniu w banku.',
 '2026-12-31',
 'Bankier.pl — ranking listopad 2026 (dane banków 3–10.11)', 'https://www.bankier.pl/wiadomosc/Ranking-kredytow-hipotecznych-listopad-2026-9226720.html',
 '2026-12-01', 'aggregator',
 'Rate/margin from Bankier ranking (with cross-sell). Index WIBOR 3M from earlier Santander examples. ESTIMATE: commission 0% (conditional on insurance), life insurance, valuation.'),

-- Bank Millennium: Bankier ranking; refinancing bonus 500 zł per full 100 000 zł (max 5 000 zł) until 31.01.2027.
('Bank Millennium', 'Kredyt hipoteczny — stała 5 lat + premia za przeniesienie', TRUE, 'FIXED_5Y', 0.0608, 'WIBOR_3M', 0.0210,
 0.0000, 0.00, 500.00, 5000.00,
 0.00, 0.80, 100000, 3000000, 500.00, 800.00,
 0.00000, 0.00030, 60, 0.00000, 0.00,
 TRUE, '{"requires_salary_transfer": true}'::jsonb,
 'Premia 500 zł za każde pełne 100 000 zł refinansowanego kredytu (max 5 000 zł), wypłacana na eKartę goodie — promocja do 31.01.2027.',
 '2026-12-31',
 'Bankier.pl — ranking listopad 2026 + regulamin promocji Millennium', 'https://www.bankier.pl/smart/przenies-kredyt-hipoteczny-do-banku-millennium-i-zgarnij-nawet-5000-zl',
 '2026-12-01', 'aggregator',
 'Rate/margin from Bankier ranking; bonus from Bankier Smart (promo 9.11.2026–31.01.2027, paid as goodie card, not cash). ESTIMATE: index WIBOR 3M, life insurance, valuation, commission 0%.'),

-- BNP Paribas: bnpparibas.pl state 25.11.2026 as reported by aggregators (not in Bankier ranking).
('BNP Paribas', 'Kredyt hipoteczny — stała 5 lat', TRUE, 'FIXED_5Y', 0.0590, 'POLSTR_1M', 0.0170,
 0.0000, 0.00, NULL, NULL,
 0.00, 0.80, 100000, 3000000, 500.00, 800.00,
 0.00000, 0.00030, 60, 0.00000, 0.00,
 TRUE, '{"requires_salary_transfer": true}'::jsonb,
 'Najniższa marża po okresie stałym wśród dużych banków (1,70%) — warunkowa (konto, produkty dodatkowe). Wymagany wkład min. 20%.',
 '2026-12-31',
 'kredytpolska.pl / promptowy.com (stan bnpparibas.pl 25.11.2026)', 'https://kredytpolska.pl/porownanie-bankow/bnp-paribas/',
 '2026-12-01', 'aggregator',
 'Rate 5.90% and margin 1.70% reported by two aggregators citing bnpparibas.pl (9.11 and 25.11.2026). ESTIMATE: life insurance, valuation, commission 0%.'),

-- VeloBank: Bankier ranking.
('VeloBank', 'VeloDom — stała 5 lat', TRUE, 'FIXED_5Y', 0.0583, 'POLSTR_1M', 0.0169,
 0.0000, 0.00, NULL, NULL,
 0.00, 0.80, 100000, 3000000, 500.00, 800.00,
 0.00000, 0.00030, 36, 0.00000, 0.00,
 TRUE, '{"requires_salary_transfer": true}'::jsonb,
 'Proces w pełni zdalny. Najniższe stałe oprocentowanie w listopadowym rankingu Bankier.pl.',
 '2026-12-31',
 'Bankier.pl — ranking listopad 2026 (dane banków 3–10.11)', 'https://www.bankier.pl/wiadomosc/Ranking-kredytow-hipotecznych-listopad-2026-9226720.html',
 '2026-12-01', 'aggregator',
 'Rate/margin from Bankier ranking. ESTIMATE: index POLSTR 1M, life insurance, valuation, commission 0%.'),

-- Alior Bank: Bankier ranking rate; refinancing margin 1.70% (kredytpolska.pl, 1.12.2026).
('Alior Bank', 'Kredyt hipoteczny — stała 5 lat (przeniesienie kredytu)', TRUE, 'FIXED_5Y', 0.0663, 'POLSTR_1M', 0.0170,
 0.0000, 0.00, NULL, NULL,
 0.00, 0.80, 100000, 3000000, 500.00, 800.00,
 0.00000, 0.00030, 60, 0.00000, 0.00,
 TRUE, '{"requires_salary_transfer": true}'::jsonb,
 'Obniżona marża 1,70% przy przeniesieniu kredytu z innego banku.',
 '2026-12-31',
 'Bankier.pl — ranking listopad 2026 + kredytpolska.pl (marże 1.12.2026)', 'https://kredytpolska.pl/marze-kredytow-hipotecznych/',
 '2026-12-01', 'aggregator',
 'Fixed rate 6.63% from Bankier (purchase loan); refinancing margin 1.70% from kredytpolska.pl. ESTIMATE: index, life insurance, valuation, commission 0%.'),

-- Credit Agricole: 7-year fixed period (Bankier ranking).
('Credit Agricole', 'Kredyt hipoteczny — stała 7 lat', TRUE, 'FIXED_7Y', 0.0645, 'POLSTR_1M', 0.0165,
 0.0000, 0.00, NULL, NULL,
 0.00, 0.80, 100000, 3000000, 500.00, 800.00,
 0.00000, 0.00030, 60, 0.00000, 0.00,
 TRUE, '{"requires_salary_transfer": true}'::jsonb,
 'Stała stopa przez 7 lat — dłuższa ochrona przed wzrostem stóp niż typowe 5 lat.',
 '2026-12-31',
 'Bankier.pl — ranking listopad 2026 (dane banków 3–10.11)', 'https://www.bankier.pl/wiadomosc/Ranking-kredytow-hipotecznych-listopad-2026-9226720.html',
 '2026-12-01', 'aggregator',
 'Rate/margin from Bankier ranking. ESTIMATE: index POLSTR 1M, life insurance, valuation, commission 0%.')
ON CONFLICT (bank_name, offer_name) DO UPDATE SET
    is_active = EXCLUDED.is_active, rate_type = EXCLUDED.rate_type, nominal_rate = EXCLUDED.nominal_rate,
    reference_index_after = EXCLUDED.reference_index_after, margin_after_fixed = EXCLUDED.margin_after_fixed,
    commission_pct = EXCLUDED.commission_pct, cashback_bonus_pln = EXCLUDED.cashback_bonus_pln,
    cashback_per_100k_pln = EXCLUDED.cashback_per_100k_pln, cashback_cap_pln = EXCLUDED.cashback_cap_pln,
    min_ltv = EXCLUDED.min_ltv, max_ltv = EXCLUDED.max_ltv, min_loan_amount = EXCLUDED.min_loan_amount,
    max_loan_amount = EXCLUDED.max_loan_amount, valuation_fee_flat = EXCLUDED.valuation_fee_flat,
    valuation_fee_house = EXCLUDED.valuation_fee_house, life_ins_first_year_pct = EXCLUDED.life_ins_first_year_pct,
    life_ins_monthly_pct = EXCLUDED.life_ins_monthly_pct, life_ins_required_months = EXCLUDED.life_ins_required_months,
    property_ins_monthly_pct = EXCLUDED.property_ins_monthly_pct, account_monthly_fee = EXCLUDED.account_monthly_fee,
    new_clients_only = EXCLUDED.new_clients_only, requirements = EXCLUDED.requirements,
    notes_for_user = EXCLUDED.notes_for_user, valid_until = EXCLUDED.valid_until,
    source_name = EXCLUDED.source_name, source_url = EXCLUDED.source_url, verified_at = EXCLUDED.verified_at,
    data_confidence = EXCLUDED.data_confidence, data_notes = EXCLUDED.data_notes, updated_at = NOW();
