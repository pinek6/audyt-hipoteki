import { describe, it, expect } from 'vitest';
import { runRefinanceAudit, BankOffer, UserLoanInput } from '../refinanceEngine';
import { toAuditView } from '../auditView';
import { parseScreenshotExtraction, partnerLeadSchema, rateMonitorSchema, userLoanInputSchema } from '../validation';
import { validateOffers } from '../offers';

const MOCK_OFFERS: BankOffer[] = [
    {
        id: 'ing-fixed-5y',
        bank_name: 'ING Bank Śląski',
        offer_name: 'Przeprowadź swój kredyt do ING (Stała 5 lat)',
        is_active: true,
        rate_type: 'FIXED_5Y',
        nominal_rate: 0.0557,
        reference_index_after: 'POLSTR_1M',
        margin_after_fixed: 0.0184,
        commission_pct: 0,
        cashback_bonus_pln: 1200,
        min_ltv: 0,
        max_ltv: 0.8,
        min_loan_amount: 100000,
        max_loan_amount: 3000000,
        valuation_fee_flat: 560,
        valuation_fee_house: 920,
        life_ins_first_year_pct: 0,
        life_ins_monthly_pct: 0.00035,
        life_ins_required_months: 36,
        property_ins_monthly_pct: 0.00008,
        account_monthly_fee: 0,
        requirements: { min_monthly_inflow: 2000 },
        notes_for_user: 'Premia 1 200 zł za przeniesienie kredytu.',
    },
    {
        id: 'pko-special-upfront',
        bank_name: 'PKO BP',
        offer_name: 'Oferta Specjalna (0.42% 1. rok z góry)',
        is_active: true,
        rate_type: 'FIXED_5Y',
        nominal_rate: 0.0559,
        reference_index_after: 'POLSTR_1M',
        margin_after_fixed: 0.015,
        commission_pct: 0,
        cashback_bonus_pln: 0,
        min_ltv: 0,
        max_ltv: 0.8,
        min_loan_amount: 100000,
        max_loan_amount: 3000000,
        valuation_fee_flat: 400,
        valuation_fee_house: 700,
        life_ins_first_year_pct: 0.0042,
        life_ins_monthly_pct: 0.00035,
        life_ins_required_months: 60,
        property_ins_monthly_pct: 0.00008,
        account_monthly_fee: 0,
        requirements: { requires_existing_ror_months: 6 },
        notes_for_user: null,
    },
    {
        id: 'pko-variable',
        bank_name: 'PKO BP',
        offer_name: 'Zmienna POLSTR 1M',
        is_active: true,
        rate_type: 'VARIABLE',
        nominal_rate: 0.0499,
        reference_index_after: 'POLSTR_1M',
        margin_after_fixed: 0.015,
        commission_pct: 0,
        cashback_bonus_pln: 0,
        min_ltv: 0,
        max_ltv: 0.8,
        min_loan_amount: 100000,
        max_loan_amount: 3000000,
        valuation_fee_flat: 400,
        valuation_fee_house: 700,
        life_ins_first_year_pct: 0,
        life_ins_monthly_pct: 0.00014,
        life_ins_required_months: 60,
        property_ins_monthly_pct: 0.00008,
        account_monthly_fee: 0,
        requirements: {},
        notes_for_user: null,
    },
];

// The borrower banks somewhere without a mock offer, so no offer is excluded as "same bank".
const BASE_INPUT: UserLoanInput = {
    currentBank: 'Bank Millennium',
    remainingPrincipal: 426101,
    remainingMonths: 278,
    currentInterestRate: 0.0803,
    currentRateType: 'FIXED',
    installmentType: 'EQUAL',
    currentEarlyRepaymentFeePct: 0,
    currentMonthlyInsurance: 0,
    propertyValue: 650000,
    propertyType: 'APARTMENT',
    isEcoHome: false,
    incomeSource: 'UOP',
    monthlyNetIncome: 8000,
};

describe('refinanceEngine - real cases from Facebook groups and domain rules', () => {
    it('case #1: PKO BP 8.03% (426k) -> strongly recommended, profitable from day one, no variable offer (KNF)', () => {
        const res = runRefinanceAudit(BASE_INPUT, MOCK_OFFERS);
        expect(res.verdict).toBe('STRONGLY_RECOMMENDED');
        expect(res.bestOffer?.bankName).toBe('ING Bank Śląski');
        // Costs: 560 + 319 - 1200 = -321 PLN (negative switching cost)
        expect(res.bestOffer?.switchingCostTotal).toBe(-321);
        expect(res.bestOffer?.breakEvenMonths).toBe(0);
        expect(res.bestOffer?.netSavings5Y).toBeGreaterThan(44000);
        // KNF rule: current fixed -> variable offer rejected
        expect(res.rankedOffers.some((o) => o.rateType === 'VARIABLE')).toBe(false);
        expect(res.rejections.map((r) => r.reason.code)).toContain('FIXED_TO_VARIABLE_NOT_ALLOWED');
    });

    it('case #2: PKO BP 6.20% on low principal (68,203 PLN) -> not worth it', () => {
        const res = runRefinanceAudit(
            {
                ...BASE_INPUT,
                remainingPrincipal: 68203,
                remainingMonths: 109,
                currentInterestRate: 0.062,
                propertyValue: 400000,
            },
            MOCK_OFFERS
        );
        expect(res.verdict).toBe('NOT_WORTH_IT');
        expect(res.bestOffer).toBeNull(); // min_loan_amount = 100,000 PLN
    });

    it('case #3: Millennium 6.28% + 173.16 PLN insurance -> worth it thanks to dropping expensive insurance', () => {
        const res = runRefinanceAudit(
            {
                ...BASE_INPUT,
                currentBank: 'Bank Millennium',
                remainingPrincipal: 495502,
                remainingMonths: 349,
                currentInterestRate: 0.0628,
                currentMonthlyInsurance: 173.16,
                propertyValue: 750000,
            },
            MOCK_OFFERS
        );
        expect(res.verdict).toBe('STRONGLY_RECOMMENDED');
        expect(res.bestOffer?.netSavings5Y).toBeGreaterThan(19500);
    });

    it('case #4: government-subsidised loan (Bezpieczny Kredyt 2%) -> blocked immediately', () => {
        const res = runRefinanceAudit({ ...BASE_INPUT, hasGovernmentSubsidies: true }, MOCK_OFFERS);
        expect(res.verdict).toBe('SUBSIDY_BLOCKED');
        expect(res.rankedOffers).toHaveLength(0);
    });

    it('case #5: no double life insurance in year 1 (0.42% upfront -> monthly premium from month 13)', () => {
        const res = runRefinanceAudit(
            { ...BASE_INPUT, remainingPrincipal: 327000, remainingMonths: 360, propertyValue: 500000 },
            [MOCK_OFFERS[1]]
        );
        const offer = res.bestOffer!;
        expect(offer.switchingCostBreakdown.firstYearLifeInsUpfront).toBeCloseTo(327000 * 0.0042, 2);
        // Month 1: no monthly life premium (paid upfront for year 1); property insurance is excluded on both sides.
        expect(offer.firstMonthInsuranceAndFees).toBe(0);
    });
});

describe('refinanceEngine - borrower age limit', () => {
    it('shortens the term instead of rejecting when the age limit would be exceeded', () => {
        const res = runRefinanceAudit({ ...BASE_INPUT, oldestBorrowerAge: 55 }, [MOCK_OFFERS[0]]);
        const offer = res.bestOffer!;
        expect(offer.termMonths).toBe((75 - 55) * 12);
        expect(offer.warnings).toContainEqual({ code: 'TERM_SHORTENED_FOR_AGE', termMonths: 240, maxAge: 75 });
        expect(res.rejections).toHaveLength(0);
    });

    it('keeps the full term when the borrower fits within the limit', () => {
        const res = runRefinanceAudit({ ...BASE_INPUT, oldestBorrowerAge: 38 }, [MOCK_OFFERS[0]]);
        expect(res.bestOffer?.termMonths).toBe(BASE_INPUT.remainingMonths);
        expect(res.bestOffer?.warnings).toHaveLength(0);
    });

    it('rejects the offer when fewer than 12 months would remain', () => {
        const res = runRefinanceAudit({ ...BASE_INPUT, oldestBorrowerAge: 75 }, [MOCK_OFFERS[0]]);
        expect(res.bestOffer).toBeNull();
        expect(res.rejections[0].reason).toEqual({ code: 'BORROWER_AGE_LIMIT', maxAge: 75 });
    });

    it('respects a bank-specific age limit', () => {
        const res = runRefinanceAudit({ ...BASE_INPUT, oldestBorrowerAge: 50 }, [
            { ...MOCK_OFFERS[0], max_borrower_age_at_end: 70 },
        ]);
        expect(res.bestOffer?.termMonths).toBe(240);
    });
});

describe('refinanceEngine - assumptions and market rate', () => {
    it('uses the configured post-fixed rate when the current fixed period ends within 5 years', () => {
        const input: UserLoanInput = {
            ...BASE_INPUT,
            currentInterestRate: 0.025,
            fixedRateEndDate: '2027-04-01',
            referenceDate: '2026-12-01',
        };
        const low = runRefinanceAudit(input, MOCK_OFFERS, { postFixedRate: 0.05 });
        const high = runRefinanceAudit(input, MOCK_OFFERS, { postFixedRate: 0.08 });
        expect(low.monthsUntilFixedEnds).toBe(4);
        expect(high.currentTotalInterestAndFees5Y).toBeGreaterThan(low.currentTotalInterestAndFees5Y);
        expect(low.assumptions).toContainEqual({
            code: 'CURRENT_RATE_RESETS',
            monthsUntilReset: 4,
            postFixedRate: 0.05,
            basis: 'MARKET_ESTIMATE',
        });
    });

    it('flags that a variable current rate is held constant', () => {
        const res = runRefinanceAudit({ ...BASE_INPUT, currentRateType: 'VARIABLE' }, MOCK_OFFERS);
        const codes = res.assumptions.map((a) => a.code);
        expect(codes).toContain('CURRENT_VARIABLE_RATE_HELD_CONSTANT');
        expect(codes).toContain('VARIABLE_OFFERS_HELD_CONSTANT');
    });

    it('flags an unknown fixed-rate end date', () => {
        const res = runRefinanceAudit(BASE_INPUT, MOCK_OFFERS);
        expect(res.assumptions.map((a) => a.code)).toContain('FIXED_END_DATE_UNKNOWN');
    });

    it('never scores a lower verdict above a higher one', () => {
        const res = runRefinanceAudit({ ...BASE_INPUT, currentInterestRate: 0.062 }, MOCK_OFFERS);
        if (res.verdict === 'WORTH_CONSIDERING') expect(res.auditScore).toBeLessThan(7.5);
        if (res.verdict === 'NOT_WORTH_IT') expect(res.auditScore).toBeLessThan(5.5);
    });
});

describe('auditView - paywall redaction', () => {
    const result = runRefinanceAudit(BASE_INPUT, MOCK_OFFERS);

    it('strips every bank-identifying field while locked', () => {
        const view = toAuditView(result, false);
        const serialized = JSON.stringify(view);
        expect(serialized).not.toContain('ING');
        expect(serialized).not.toContain('PKO');
        expect(serialized).not.toContain('ing-fixed-5y');
        expect(view.rejections).toHaveLength(0);
        expect(view.rejectedCount).toBe(result.rejections.length);
        expect(view.summary?.netSavings5Y).toBe(result.bestOffer?.netSavings5Y);
    });

    it('sends only the teaser while locked: no rates, margins, installments or details', () => {
        const view = toAuditView(result, false);
        const serialized = JSON.stringify(view);
        for (const field of ['nominalRate', 'marginAfterFixed', 'firstMonthInstallment', 'switchingCostBreakdown', 'netSavingsLifetime', 'goldenMiddle', 'notesForUser', 'sourceUrl']) {
            expect(serialized).not.toContain(field);
        }
        expect(view.bestOffer).toBeNull();
        expect(view.rankedOffers).toEqual([]);
        expect(view.offerTeasers.map((o) => o.rank)).toEqual(result.rankedOffers.map((_, i) => i + 1));
        expect(view.summary?.schedule).toHaveLength(61);
    });

    it('returns the full data once unlocked', () => {
        const view = toAuditView(result, true);
        expect(view.bestOffer?.bankName).toBe('ING Bank Śląski');
        expect(view.bestOffer?.notesForUser).toBe('Premia 1 200 zł za przeniesienie kredytu.');
    });
});

describe('validation - server input schema', () => {
    const valid = { ...BASE_INPUT, fixedRateEndDate: '2031-10-15', oldestBorrowerAge: 40 };

    it('accepts a valid form payload', () => {
        expect(userLoanInputSchema.safeParse(valid).success).toBe(true);
    });

    it.each([
        ['negative principal', { remainingPrincipal: -1 }],
        ['absurd rate', { currentInterestRate: 5 }],
        ['unknown enum', { currentRateType: 'FLOATING' }],
        ['bad date', { fixedRateEndDate: '15.10.2031' }],
        ['extra field', { referenceDate: '2020-01-01' }],
    ])('rejects %s', (_label, patch) => {
        expect(userLoanInputSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
    });
});

describe('validation - lenient screenshot extraction', () => {
    it('keeps valid fields and drops only the invalid ones', () => {
        const { data, droppedFields } = parseScreenshotExtraction({
            currentBank: 'PKO BP',
            remainingPrincipal: 426101.5,
            remainingMonths: 0,
            currentInterestRatePct: 8.03,
            currentRateType: 'FIXED',
            fixedRateEndDate: '15.10.2031',
            currentMonthlyInsurance: null,
            hasGovernmentSubsidies: false,
            confidenceNote: 'Odczytano kapitał i oprocentowanie.',
        });
        expect(data.remainingPrincipal).toBe(426101.5);
        expect(data.currentInterestRatePct).toBe(8.03);
        expect(data.hasGovernmentSubsidies).toBe(false);
        expect(data.remainingMonths).toBeUndefined();
        expect(data.fixedRateEndDate).toBeUndefined();
        expect(droppedFields).toHaveLength(2);
    });

    it('treats empty strings as missing, not invalid', () => {
        const { data, droppedFields } = parseScreenshotExtraction({ fixedRateEndDate: '', confidenceNote: 'x' });
        expect(data.fixedRateEndDate).toBeUndefined();
        expect(droppedFields).toHaveLength(0);
    });

    it('survives a non-object payload', () => {
        expect(parseScreenshotExtraction('oops').data).toEqual({});
    });
});

describe('refinanceEngine - comparison chart schedule', () => {
    const input: UserLoanInput = { ...BASE_INPUT, currentInterestRate: 0.062 };
    const res = runRefinanceAudit(input, MOCK_OFFERS);

    it('provides 61 points (month 0-60) for the current loan and every offer', () => {
        expect(res.currentSchedule).toHaveLength(61);
        for (const offer of res.rankedOffers) expect(offer.schedule).toHaveLength(61);
        expect(res.currentSchedule[0].cumulativeCost).toBe(0);
    });

    it('starts each offer at its switching cost and ends at a gap equal to net savings', () => {
        for (const offer of res.rankedOffers) {
            expect(offer.schedule[0].cumulativeCost).toBeCloseTo(offer.switchingCostTotal, 1);
            const gap = res.currentSchedule[60].cumulativeCost - offer.schedule[60].cumulativeCost;
            expect(gap).toBeCloseTo(offer.netSavings5Y, 0);
        }
    });

    it('puts the break-even month where the cost lines cross', () => {
        for (const offer of res.rankedOffers) {
            const be = offer.breakEvenMonths;
            if (be === null || be === 0) continue;
            expect(offer.schedule[be].cumulativeCost).toBeLessThanOrEqual(res.currentSchedule[be].cumulativeCost + 0.05);
            expect(offer.schedule[be - 1].cumulativeCost).toBeGreaterThan(res.currentSchedule[be - 1].cumulativeCost);
        }
    });
});

describe('validation - rate monitor sign-up', () => {
    const valid = {
        auditId: '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e',
        accessToken: 'x'.repeat(43),
        email: '  Jan.Kowalski@Example.com ',
        minNetSavings5y: 10000,
        consentGiven: true,
    };

    it('accepts a valid sign-up and normalises the e-mail', () => {
        const parsed = rateMonitorSchema.safeParse(valid);
        expect(parsed.success).toBe(true);
        expect(parsed.data?.email).toBe('jan.kowalski@example.com');
    });

    it.each([
        ['missing consent', { consentGiven: false }],
        ['invalid e-mail', { email: 'not-an-email' }],
        ['threshold outside the offered list', { minNetSavings5y: 1 }],
    ])('rejects %s', (_label, patch) => {
        expect(rateMonitorSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
    });
});

describe('refinanceEngine - data quality rules', () => {
    it('excludes offers whose promotion has expired', () => {
        const res = runRefinanceAudit({ ...BASE_INPUT, referenceDate: '2026-12-21' }, [
            { ...MOCK_OFFERS[0], valid_until: '2026-12-20' },
        ]);
        expect(res.bestOffer).toBeNull();
        expect(res.rejections[0].reason).toEqual({ code: 'OFFER_EXPIRED', validUntil: '2026-12-20' });
    });

    it('keeps an offer on its last valid day', () => {
        const res = runRefinanceAudit({ ...BASE_INPUT, referenceDate: '2026-12-20' }, [
            { ...MOCK_OFFERS[0], valid_until: '2026-12-20' },
        ]);
        expect(res.bestOffer).not.toBeNull();
    });

    it("excludes refinancing offers from the borrower's own bank", () => {
        const res = runRefinanceAudit({ ...BASE_INPUT, currentBank: 'PKO BP' }, MOCK_OFFERS);
        expect(res.rankedOffers.every((o) => o.bankName !== 'PKO BP')).toBe(true);
        expect(res.rejections.filter((r) => r.reason.code === 'SAME_BANK_NOT_ELIGIBLE')).toHaveLength(2);
    });

    it('scales a per-100k bonus and respects its cap', () => {
        const offer = { ...MOCK_OFFERS[0], cashback_bonus_pln: 0, cashback_per_100k_pln: 500, cashback_cap_pln: 1500 };
        const small = runRefinanceAudit({ ...BASE_INPUT, remainingPrincipal: 260000, propertyValue: 650000 }, [offer]);
        const big = runRefinanceAudit(BASE_INPUT, [offer]);
        expect(small.bestOffer?.switchingCostBreakdown.cashbackBonus).toBe(1000);
        expect(big.bestOffer?.switchingCostBreakdown.cashbackBonus).toBe(1500);
    });

    it('rejects offers that do not accept business income for JDG borrowers', () => {
        const offer = { ...MOCK_OFFERS[0], requirements: { accepts_jdg: false } };
        const res = runRefinanceAudit({ ...BASE_INPUT, incomeSource: 'JDG' }, [offer]);
        expect(res.rejections[0].reason.code).toBe('JDG_NOT_ACCEPTED');
    });

    it('charges the monthly life premium only for the required months', () => {
        const none = runRefinanceAudit(BASE_INPUT, [{ ...MOCK_OFFERS[0], life_ins_required_months: 0 }]);
        expect(none.bestOffer?.firstMonthInsuranceAndFees).toBe(0);
    });
});

describe('refinanceEngine - contract margin and whole-term view', () => {
    const resetSoon: UserLoanInput = {
        ...BASE_INPUT,
        currentInterestRate: 0.035,
        fixedRateEndDate: '2027-06-01',
        referenceDate: '2026-12-01',
    };

    it('uses the contract margin + index after the current fixed period when provided', () => {
        const res = runRefinanceAudit(
            { ...resetSoon, currentMargin: 0.012, currentReferenceIndex: 'WIBOR_6M' },
            MOCK_OFFERS,
            { referenceRates: { WIBOR_6M: 0.04 } }
        );
        const reset = res.assumptions.find((x) => x.code === 'CURRENT_RATE_RESETS');
        expect(reset).toMatchObject({ monthsUntilReset: 6, basis: 'CONTRACT_MARGIN' });
        expect(reset && 'postFixedRate' in reset ? reset.postFixedRate : 0).toBeCloseTo(0.052, 6);
    });

    it('makes a low-margin contract look less worth leaving than the market estimate', () => {
        const estimate = runRefinanceAudit(resetSoon, MOCK_OFFERS, { postFixedRate: 0.0588 });
        const lowMargin = runRefinanceAudit({ ...resetSoon, currentMargin: 0.01, currentReferenceIndex: 'WIBOR_6M' }, MOCK_OFFERS, {
            referenceRates: { WIBOR_6M: 0.0397 },
        });
        expect(lowMargin.currentTotalInterestAndFees5Y).toBeLessThan(estimate.currentTotalInterestAndFees5Y);
    });

    it('computes whole-term savings using the offer margin after the fixed period', () => {
        const cheapAfter = { ...MOCK_OFFERS[0], id: 'cheap', bank_name: 'A', margin_after_fixed: 0.012 };
        const dearAfter = { ...MOCK_OFFERS[0], id: 'dear', bank_name: 'B', margin_after_fixed: 0.025 };
        const res = runRefinanceAudit(BASE_INPUT, [dearAfter, cheapAfter]);
        const a = res.rankedOffers.find((o) => o.offerId === 'cheap')!;
        const b = res.rankedOffers.find((o) => o.offerId === 'dear')!;
        // Same first 5 years, so the tie-break puts the cheaper long-term offer first.
        expect(a.netSavings5Y).toBeCloseTo(b.netSavings5Y, 2);
        expect(a.netSavingsLifetime).toBeGreaterThan(b.netSavingsLifetime + 10000);
        expect(res.bestOffer?.offerId).toBe('cheap');
    });

    it('points out a clearly cheaper long-term alternative to the 5-year winner', () => {
        const fiveYearWinner = { ...MOCK_OFFERS[0], id: 'short', bank_name: 'A', nominal_rate: 0.053, margin_after_fixed: 0.028 };
        const longTerm = { ...MOCK_OFFERS[0], id: 'long', bank_name: 'B', nominal_rate: 0.0557, margin_after_fixed: 0.013 };
        const res = runRefinanceAudit(BASE_INPUT, [fiveYearWinner, longTerm]);
        expect(res.bestOffer?.offerId).toBe('short');
        expect(res.longTermAlternative?.offerId).toBe('long');
        expect(res.longTermAlternative!.extraLifetimeSavings).toBeGreaterThan(5000);
    });
});

describe('offers - data-quality validation', () => {
    const row = (patch: Record<string, unknown>) => ({
        ...MOCK_OFFERS[0],
        nominal_rate: '0.0557',
        valid_until: '2026-12-20',
        verified_at: '2026-12-01',
        source_url: 'https://example.com',
        ...patch,
    });
    const today = new Date('2026-12-10T12:00:00Z');

    it('skips a row with a percentage typed instead of a fraction', () => {
        const { valid, issues } = validateOffers([row({ nominal_rate: '5.57' })], today);
        expect(valid).toHaveLength(0);
        expect(issues[0].severity).toBe('error');
    });

    it('accepts a clean row and parses numeric strings', () => {
        const { valid, issues } = validateOffers([row({})], today);
        expect(valid[0].nominal_rate).toBe(0.0557);
        expect(issues).toEqual([]);
    });

    it('warns about expired, stale and unsourced offers without dropping them', () => {
        const { valid, issues } = validateOffers(
            [row({ valid_until: '2026-12-05', verified_at: '2026-11-01', source_url: null })],
            today
        );
        expect(valid).toHaveLength(1);
        expect(issues.map((i) => i.severity)).toEqual(['warning', 'warning', 'warning']);
    });
});

describe('refinanceEngine - whole-term insurance window', () => {
    it('does not count the current insurance for the whole remaining term', () => {
        const withIns = runRefinanceAudit({ ...BASE_INPUT, currentMonthlyInsurance: 322 }, [MOCK_OFFERS[0]]);
        const without = runRefinanceAudit(BASE_INPUT, [MOCK_OFFERS[0]]);
        const extra = withIns.currentTotalInterestAndFeesLifetime - without.currentTotalInterestAndFeesLifetime;
        // 322 zł for the first 60 months only, not for all 278.
        expect(extra).toBeCloseTo(322 * 60, 0);
    });

    it('explains tier-based LTV rejections', () => {
        const tier = { ...MOCK_OFFERS[0], min_ltv: 0.8, max_ltv: 0.9 };
        const res = runRefinanceAudit(BASE_INPUT, [tier]);
        expect(res.rejections[0].reason).toMatchObject({ code: 'LTV_OUT_OF_RANGE', minLtv: 0.8, maxLtv: 0.9 });
    });
});

describe('validation - partner lead consents', () => {
    const lead = {
        auditId: '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e',
        accessToken: 'x'.repeat(43),
        userName: 'Jan',
        userPhone: '500 600 700',
        consentGiven: true,
        phoneConsentGiven: true,
    };

    it('requires both the data-transfer and the phone-contact consent', () => {
        expect(partnerLeadSchema.safeParse(lead).success).toBe(true);
        expect(partnerLeadSchema.safeParse({ ...lead, phoneConsentGiven: false }).success).toBe(false);
        expect(partnerLeadSchema.safeParse({ ...lead, consentGiven: false }).success).toBe(false);
    });
});

describe('insurance-driven savings', () => {
    // Rate slightly above the ING offer, but an expensive current insurance premium.
    const loan: UserLoanInput = {
        currentBank: 'BNP Paribas', remainingPrincipal: 205000, remainingMonths: 318, currentInterestRate: 0.054,
        currentRateType: 'FIXED', installmentType: 'EQUAL', currentEarlyRepaymentFeePct: 0, currentMonthlyInsurance: 400,
        propertyValue: 1500000, propertyType: 'APARTMENT', isEcoHome: false, incomeSource: 'UOP', monthlyNetIncome: 12000,
    };

    it('splits the 5-year gain into interest and insurance parts', () => {
        const best = runRefinanceAudit(loan, MOCK_OFFERS).bestOffer!;
        expect(best.interestSavings5Y + best.insuranceSavings5Y - best.switchingCostTotal).toBeCloseTo(best.netSavings5Y, 6);
    });

    it('flags a gain that comes mostly from insurance and never gives it the top verdict', () => {
        const result = runRefinanceAudit(loan, MOCK_OFFERS);
        const best = result.bestOffer!;
        expect(best.insuranceSavings5Y).toBeGreaterThan(best.netSavings5Y * 0.5);
        expect(best.warnings.map((w) => w.code)).toContain('SAVINGS_MAINLY_FROM_INSURANCE');
        expect(best.netSavings5Y).toBeGreaterThan(15000);
        expect(result.verdict).not.toBe('STRONGLY_RECOMMENDED');
    });

    it('does not flag a gain driven by a lower rate', () => {
        const best = runRefinanceAudit({ ...loan, currentInterestRate: 0.0803, currentMonthlyInsurance: 0 }, MOCK_OFFERS).bestOffer!;
        expect(best.warnings.map((w) => w.code)).not.toContain('SAVINGS_MAINLY_FROM_INSURANCE');
    });
});

describe('current insurance as % of the balance', () => {
    const loan: UserLoanInput = {
        currentBank: 'BNP Paribas', remainingPrincipal: 205000, remainingMonths: 318, currentInterestRate: 0.052,
        currentRateType: 'FIXED', fixedRateEndDate: '2027-04-20', currentMargin: 0.0285, currentReferenceIndex: 'WIBOR_3M',
        installmentType: 'EQUAL', currentEarlyRepaymentFeePct: 0, currentMonthlyInsurance: 239.31,
        propertyValue: 1500000, propertyType: 'HOUSE', isEcoHome: false, incomeSource: 'UOP', monthlyNetIncome: 12000,
        referenceDate: '2026-12-02',
    };
    const fixed = runRefinanceAudit(loan, MOCK_OFFERS);
    const yearly = runRefinanceAudit({ ...loan, currentInsurancePctMonthly: 0.000725, currentInsuranceRecalcMonth: 4 }, MOCK_OFFERS);
    const monthly = runRefinanceAudit({ ...loan, currentInsurancePctMonthly: 0.000725 }, MOCK_OFFERS);

    it('keeps the current premium until the yearly recalculation, then follows the balance', () => {
        const payments = yearly.currentSchedule.map((p) => p.payment); // index = month (0 = start)
        // December -> April: months 1-3 at the stated premium, month 4 recalculated from a ~204k balance.
        expect(payments[3] - payments[4]).toBeGreaterThan(80);
        expect(payments[1]).toBeCloseTo(payments[3], 0); // month 5 changes anyway: the fixed rate ends in April
        expect(yearly.currentTotalInterestAndFees5Y).toBeLessThan(fixed.currentTotalInterestAndFees5Y - 5000);
    });

    it('recalculates every month when no month is given', () => {
        expect(monthly.currentFirstMonthTotalOutflow - monthly.currentFirstMonthInstallment).toBeCloseTo(205000 * 0.000725, 2);
        expect(monthly.currentTotalInterestAndFees5Y).toBeLessThan(yearly.currentTotalInterestAndFees5Y);
    });

    it('records the assumption and accepts the new fields in validation', () => {
        expect(yearly.assumptions).toContainEqual({ code: 'CURRENT_INSURANCE_BALANCE_BASED', monthlyPct: 0.000725, recalcMonth: 4 });
        const { referenceDate: _ignored, ...rest } = loan;
        void _ignored;
        expect(userLoanInputSchema.safeParse({ ...rest, currentInsurancePctMonthly: 0.000725, currentInsuranceRecalcMonth: 4 }).success).toBe(true);
        expect(userLoanInputSchema.safeParse({ ...rest, currentInsurancePctMonthly: 0.0725 }).success).toBe(false);
    });
});

describe('planned monthly overpayment', () => {
    const loan: UserLoanInput = {
        currentBank: 'BNP Paribas', remainingPrincipal: 204453, remainingMonths: 318, currentInterestRate: 0.052,
        currentRateType: 'FIXED', fixedRateEndDate: '2027-04-20', currentMargin: 0.0285, currentReferenceIndex: 'WIBOR_3M',
        installmentType: 'EQUAL', currentEarlyRepaymentFeePct: 0, currentMonthlyInsurance: 239.31,
        currentInsurancePctMonthly: 0.000725, currentInsuranceRecalcMonth: 4,
        propertyValue: 1500000, propertyType: 'HOUSE', isEcoHome: false, incomeSource: 'UOP', monthlyNetIncome: 12000,
        referenceDate: '2026-12-02',
    };
    const without = runRefinanceAudit(loan, MOCK_OFFERS);
    const withPlan = runRefinanceAudit({ ...loan, monthlyOverpayment: 10134 }, MOCK_OFFERS);

    it('repays the loan early and stops costs (insurance included) after payoff', () => {
        const a = withPlan.assumptions.find((x) => x.code === 'MONTHLY_OVERPAYMENT');
        expect(a && a.code === 'MONTHLY_OVERPAYMENT' && a.payoffMonths).toBeGreaterThanOrEqual(18);
        expect(a && a.code === 'MONTHLY_OVERPAYMENT' && a.payoffMonths).toBeLessThanOrEqual(21);
        const last = withPlan.currentSchedule[withPlan.currentSchedule.length - 1];
        const at30 = withPlan.currentSchedule[30];
        expect(last.cumulativeCost).toBeCloseTo(at30.cumulativeCost, 2);
        expect(last.payment).toBe(0);
        expect(withPlan.currentTotalInterestAndFees5Y).toBeLessThan(without.currentTotalInterestAndFees5Y / 3);
    });

    it('shrinks the gain from switching and warns about fees on fixed-rate offers', () => {
        expect(withPlan.bestOffer!.netSavings5Y).toBeLessThan(without.bestOffer!.netSavings5Y / 3);
        expect(withPlan.rankedOffers.every((o) => o.warnings.some((w) => w.code === 'OVERPAYMENT_FEE_RISK'))).toBe(true);
        expect(without.rankedOffers.some((o) => o.warnings.some((w) => w.code === 'OVERPAYMENT_FEE_RISK'))).toBe(false);
    });

    it('defaults to no overpayment', () => {
        expect(without.assumptions.some((x) => x.code === 'MONTHLY_OVERPAYMENT')).toBe(false);
        const { referenceDate: _date, ...rest } = loan;
        void _date;
        expect(userLoanInputSchema.safeParse({ ...rest, monthlyOverpayment: 10134 }).success).toBe(true);
    });
});

describe('lifetime loss', () => {
    // Night audit: high fixed rate for 5 more years, then a low contract margin (1.5% + POLSTR).
    const loan: UserLoanInput = {
        currentBank: 'PKO BP', remainingPrincipal: 996800, remainingMonths: 420, currentInterestRate: 0.061,
        currentRateType: 'FIXED', fixedRateEndDate: '2031-12-02', currentMargin: 0.012, currentReferenceIndex: 'POLSTR_1M',
        installmentType: 'EQUAL', currentEarlyRepaymentFeePct: 0, currentMonthlyInsurance: 0,
        propertyValue: 1265000, propertyType: 'APARTMENT', isEcoHome: false, incomeSource: 'UOP', monthlyNetIncome: 30000,
        referenceDate: '2026-12-02',
    };

    it('flags a 5-year gain that is a loss over the whole term and caps the verdict', () => {
        const result = runRefinanceAudit(loan, MOCK_OFFERS.filter((o) => o.id === 'ing-fixed-5y'));
        const best = result.bestOffer!;
        expect(best.netSavings5Y).toBeGreaterThan(0);
        expect(best.netSavingsLifetime).toBeLessThan(-5000);
        expect(best.warnings).toContainEqual({ code: 'LIFETIME_LOSS', lifetimeLoss: -best.netSavingsLifetime });
        expect(result.verdict).not.toBe('STRONGLY_RECOMMENDED');
    });

    it('does not flag an offer that also wins over the whole term', () => {
        const best = runRefinanceAudit({ ...loan, currentMargin: 0.03 }, MOCK_OFFERS.filter((o) => o.id === 'ing-fixed-5y')).bestOffer!;
        expect(best.warnings.map((w) => w.code)).not.toContain('LIFETIME_LOSS');
    });
});
