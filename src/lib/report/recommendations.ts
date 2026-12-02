import type { AuditView } from '../auditView';
import { FIXED_RATE_ENDING_SOON_MONTHS } from '../refinanceEngine';

export type Recommendation =
    | { code: 'COMPARE_TOP_OFFERS'; count: number }
    | { code: 'NEGOTIATE_CURRENT_BANK' }
    | { code: 'FIXED_ENDING_SOON'; months: number }
    | { code: 'CHECK_EXIT_FEE'; amount: number }
    | { code: 'REVIEW_INSURANCE' }
    | { code: 'CUT_CURRENT_INSURANCE'; insuranceSavings: number; interestSavings: number }
    | { code: 'MARGIN_AFTER_FIXED'; index: string; margin: number }
    | { code: 'REFUND_UPFRONT_COSTS' }
    | { code: 'GOLDEN_MIDDLE'; monthsSaved: number; interestSaved: number }
    | { code: 'ENABLE_MONITORING' }
    | { code: 'REVISIT_BEFORE_FIXED_END'; months: number }
    | { code: 'CONSIDER_OVERPAYMENT' }
    | { code: 'KEEP_SUBSIDY' }
    | { code: 'LONG_TERM_ALTERNATIVE'; rank: number; extra: number }
    | { code: 'PROVIDE_CONTRACT_MARGIN' }
    | { code: 'LIFETIME_GAIN_DESPITE_5Y'; lifetime: number };

const GOLDEN_MIDDLE_MIN_MONTHS = 6;
/** Remind the user to re-check this many months before the fixed rate ends. */
const REVISIT_LEAD_MONTHS = 4;
/** Whole-term gain worth mentioning when switching does not pay off within 5 years. */
const LIFETIME_GAIN_MIN_PLN = 10000;

/** Ordered, personalised next steps for the PDF report. */
export function buildRecommendations(audit: AuditView): Recommendation[] {
    const recs: Recommendation[] = [];
    const best = audit.bestOffer;
    const fixedEnds = audit.monthsUntilFixedEnds;

    if (audit.verdict === 'SUBSIDY_BLOCKED') {
        return [{ code: 'KEEP_SUBSIDY' }, { code: 'CONSIDER_OVERPAYMENT' }];
    }

    if (audit.verdict === 'NOT_WORTH_IT' || !best) {
        recs.push({ code: 'ENABLE_MONITORING' });
        if (best && best.netSavingsLifetime >= LIFETIME_GAIN_MIN_PLN) {
            recs.push({ code: 'LIFETIME_GAIN_DESPITE_5Y', lifetime: best.netSavingsLifetime });
        }
        if (audit.assumptions.some((a) => a.code === 'CURRENT_RATE_RESETS' && a.basis === 'MARKET_ESTIMATE')) {
            recs.push({ code: 'PROVIDE_CONTRACT_MARGIN' });
        }
        if (fixedEnds !== null && fixedEnds > REVISIT_LEAD_MONTHS) {
            recs.push({ code: 'REVISIT_BEFORE_FIXED_END', months: fixedEnds - REVISIT_LEAD_MONTHS });
        }
        recs.push({ code: 'NEGOTIATE_CURRENT_BANK' }, { code: 'CONSIDER_OVERPAYMENT' });
        return recs;
    }

    if (fixedEnds !== null && fixedEnds <= FIXED_RATE_ENDING_SOON_MONTHS) {
        recs.push({ code: 'FIXED_ENDING_SOON', months: fixedEnds });
    }
    if (audit.assumptions.some((a) => a.code === 'CURRENT_RATE_RESETS' && a.basis === 'MARKET_ESTIMATE')) {
        recs.push({ code: 'PROVIDE_CONTRACT_MARGIN' });
    }
    const insuranceDriven = best.warnings.find((w) => w.code === 'SAVINGS_MAINLY_FROM_INSURANCE');
    if (insuranceDriven) {
        // First check the cheaper fix: lower or drop the current insurance without switching banks.
        recs.push({ code: 'CUT_CURRENT_INSURANCE', insuranceSavings: insuranceDriven.insuranceSavings, interestSavings: insuranceDriven.interestSavings });
    }
    recs.push({ code: 'COMPARE_TOP_OFFERS', count: Math.min(3, audit.rankedOffers.length) });
    recs.push({ code: 'NEGOTIATE_CURRENT_BANK' });
    if (best.switchingCostBreakdown.oldBankExitFee > 0) {
        recs.push({ code: 'CHECK_EXIT_FEE', amount: best.switchingCostBreakdown.oldBankExitFee });
    }
    if (best.switchingCostBreakdown.firstYearLifeInsUpfront > 0 || best.firstMonthInsuranceAndFees > 0) {
        recs.push({ code: 'REVIEW_INSURANCE' });
    }
    if (best.marginAfterFixed !== null && best.rateType !== 'VARIABLE') {
        recs.push({ code: 'MARGIN_AFTER_FIXED', index: best.referenceIndexAfter, margin: best.marginAfterFixed });
    }
    const alt = audit.longTermAlternative;
    const altRank = alt ? audit.rankedOffers.findIndex((o) => o.offerId === alt.offerId) : -1;
    if (alt && altRank >= 0) {
        recs.push({ code: 'LONG_TERM_ALTERNATIVE', rank: altRank + 1, extra: alt.extraLifetimeSavings });
    }
    recs.push({ code: 'REFUND_UPFRONT_COSTS' });
    // Golden middle is an overpayment strategy; skip it when the user already overpays.
    const overpays = audit.assumptions.some((x) => x.code === 'MONTHLY_OVERPAYMENT');
    if (!overpays && best.goldenMiddleMonthsSaved > GOLDEN_MIDDLE_MIN_MONTHS) {
        recs.push({
            code: 'GOLDEN_MIDDLE',
            monthsSaved: best.goldenMiddleMonthsSaved,
            interestSaved: best.goldenMiddleTotalInterestSaved,
        });
    }
    return recs;
}

/** Whether the report should include the document checklist (only when switching is recommended). */
export function shouldListDocuments(audit: AuditView): boolean {
    return audit.verdict === 'STRONGLY_RECOMMENDED' || audit.verdict === 'WORTH_CONSIDERING';
}
