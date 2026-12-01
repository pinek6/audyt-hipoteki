import { pl } from '@/i18n/pl';
import type { AuditView } from './auditView';
import { FIXED_RATE_ENDING_SOON_MONTHS } from './refinanceEngine';

/** Verdict explanation shared by the web page and the PDF report, so both always say the same thing. */
export function verdictExplanation(audit: AuditView): string {
    const t = pl.verdict;
    // The summary exists for locked and unlocked reports alike.
    const best = audit.summary;
    if (audit.verdict === 'SUBSIDY_BLOCKED') return t.subsidyBlocked;
    if (!best || audit.verdict === 'NOT_WORTH_IT') return t.notWorthIt;

    const breakEven = t.breakEvenPhrase(best.breakEvenMonths);
    const base =
        audit.verdict === 'STRONGLY_RECOMMENDED'
            ? t.stronglyRecommended(breakEven, best.netSavings5Y)
            : t.worthConsidering(breakEven, best.netSavings5Y);
    const endingSoon =
        audit.monthsUntilFixedEnds !== null && audit.monthsUntilFixedEnds <= FIXED_RATE_ENDING_SOON_MONTHS
            ? t.fixedEndingSoon(audit.monthsUntilFixedEnds)
            : '';
    return base + endingSoon;
}
