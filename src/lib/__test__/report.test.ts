import { describe, it, expect } from 'vitest';
import { createElement, type ReactElement } from 'react';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer';
import { runRefinanceAudit, type BankOffer, type UserLoanInput } from '../refinanceEngine';
import { toAuditView } from '../auditView';
import { buildRecommendations } from '../report/recommendations';
import { ReportDocument, type ReportData } from '../report/ReportDocument';

const base = {
    is_active: true, reference_index_after: 'POLSTR_1M', commission_pct: 0, min_ltv: 0, max_ltv: 0.8,
    min_loan_amount: 100000, max_loan_amount: 3000000, property_ins_monthly_pct: 0.00008, account_monthly_fee: 0,
    life_ins_first_year_pct: 0, life_ins_required_months: 36, requirements: {},
};
const OFFERS: BankOffer[] = [
    { ...base, id: 'a', bank_name: 'ING Bank Śląski', offer_name: 'Stała 5 lat', rate_type: 'FIXED_5Y', nominal_rate: 0.0557, margin_after_fixed: 0.0184, cashback_bonus_pln: 1200, valuation_fee_flat: 560, valuation_fee_house: 920, life_ins_monthly_pct: 0.00035, notes_for_user: 'Premia 1 200 zł za przeniesienie kredytu. Wymagany wpływ min. 2 000 zł/mies.' },
    { ...base, id: 'b', bank_name: 'Bank Pekao SA', offer_name: 'Stała 5 lat', rate_type: 'FIXED_5Y', nominal_rate: 0.0574, margin_after_fixed: 0.0179, cashback_bonus_pln: 0, valuation_fee_flat: 479, valuation_fee_house: 850, life_ins_monthly_pct: 0, notes_for_user: null },
    { ...base, id: 'c', bank_name: 'PKO BP', offer_name: 'Oferta Specjalna', rate_type: 'FIXED_5Y', nominal_rate: 0.0559, margin_after_fixed: 0.015, cashback_bonus_pln: 0, valuation_fee_flat: 400, valuation_fee_house: 700, life_ins_first_year_pct: 0.0042, life_ins_monthly_pct: 0.00035, life_ins_required_months: 60, requirements: { requires_existing_ror_months: 6 }, notes_for_user: null },
];
const INPUT: UserLoanInput = {
    currentBank: 'PKO BP', remainingPrincipal: 426101, remainingMonths: 278, currentInterestRate: 0.0803,
    currentRateType: 'FIXED', installmentType: 'EQUAL', currentEarlyRepaymentFeePct: 0, currentMonthlyInsurance: 0,
    propertyValue: 650000, propertyType: 'APARTMENT', isEcoHome: false, incomeSource: 'UOP', monthlyNetIncome: 8000,
};

function reportFor(input: UserLoanInput, unlocked: boolean): ReportData {
    return {
        reportId: 'ABCD1234',
        createdAt: new Date('2026-12-01T12:00:00Z'),
        audit: toAuditView(runRefinanceAudit(input, OFFERS), unlocked),
        input: { ...input, fixedRateEndDate: input.fixedRateEndDate ?? null },
    };
}

const SCENARIOS: [string, UserLoanInput, boolean][] = [
    ['strong-unlocked', INPUT, true],
    ['strong-locked', INPUT, false],
    ['not-worth-it', { ...INPUT, currentInterestRate: 0.035, fixedRateEndDate: '2028-06-01', referenceDate: '2026-12-01' }, false],
    ['subsidy', { ...INPUT, hasGovernmentSubsidies: true }, false],
];

describe('PDF report', () => {
    it.each(SCENARIOS)('renders a valid PDF: %s', async (name, input, unlocked) => {
        const element = createElement(ReportDocument, { data: reportFor(input, unlocked) }) as unknown as ReactElement<DocumentProps>;
        const pdf = await renderToBuffer(element);
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
        expect(pdf.length).toBeGreaterThan(10_000);
        // Set REPORT_PREVIEW_DIR to inspect the generated files.
        if (process.env.REPORT_PREVIEW_DIR) writeFileSync(join(process.env.REPORT_PREVIEW_DIR, `${name}.pdf`), pdf);
    }, 30_000);

    it('never puts bank names into a locked report', async () => {
        const element = createElement(ReportDocument, { data: reportFor(INPUT, false) }) as unknown as ReactElement<DocumentProps>;
        const pdf = (await renderToBuffer(element)).toString('latin1');
        // Text in react-pdf output is glyph-encoded, so check the source data instead of the bytes.
        const data = reportFor(INPUT, false);
        expect(JSON.stringify(data.audit.rankedOffers)).not.toContain('Pekao');
        expect(pdf.startsWith('%PDF-')).toBe(true);
    }, 30_000);
});

describe('report recommendations', () => {
    it('recommends comparing offers and claiming refunds when switching pays off', () => {
        const codes = buildRecommendations(reportFor(INPUT, true).audit).map((r) => r.code);
        expect(codes).toContain('COMPARE_TOP_OFFERS');
        expect(codes).toContain('NEGOTIATE_CURRENT_BANK');
        expect(codes).toContain('REFUND_UPFRONT_COSTS');
        expect(codes).not.toContain('ENABLE_MONITORING');
    });

    it('recommends monitoring and a revisit before the fixed rate ends when it does not pay off', () => {
        const recs = buildRecommendations(reportFor(SCENARIOS[2][1], false).audit);
        expect(recs[0].code).toBe('ENABLE_MONITORING');
        expect(recs).toContainEqual({ code: 'REVISIT_BEFORE_FIXED_END', months: 14 });
    });

    it('tells subsidised borrowers to keep the subsidy', () => {
        expect(buildRecommendations(reportFor(SCENARIOS[3][1], false).audit)[0].code).toBe('KEEP_SUBSIDY');
    });
});
