import type { AuditResult, MonthlyPoint, OfferRateType, OfferSimulation } from './refinanceEngine';

/** Headline figures of the best offer — the free teaser shown before unlocking. */
export interface BestOfferSummary {
    rateType: OfferRateType;
    netSavings5Y: number;
    monthlySavingFirstMonth: number;
    switchingCostTotal: number;
    breakEvenMonths: number | null;
    /** Month 0-60 schedule, for the free "Zysk ze zmiany" chart. */
    schedule: MonthlyPoint[];
}

/** What a locked report shows per offer: its rank, rate type and 5-year net savings — nothing else. */
export interface OfferTeaser {
    rank: number;
    rateType: OfferRateType;
    netSavings5Y: number;
}

export type OfferView = OfferSimulation;

/**
 * Audit as sent to the browser. While the report is locked the server sends only the teaser
 * (verdict, headline figures, ranking without details), so nothing paid can be read in DevTools.
 */
export type AuditView = Omit<AuditResult, 'bestOffer' | 'rankedOffers' | 'rejections' | 'longTermAlternative'> & {
    isUnlocked: boolean;
    summary: BestOfferSummary | null;
    offerTeasers: OfferTeaser[];
    /** Full details — only when unlocked. */
    bestOffer: OfferView | null;
    rankedOffers: OfferView[];
    longTermAlternative: AuditResult['longTermAlternative'];
    rejections: AuditResult['rejections'];
    rejectedCount: number;
};

function toSummary(best: OfferSimulation | null | undefined): BestOfferSummary | null {
    if (!best) return null;
    return {
        rateType: best.rateType,
        netSavings5Y: best.netSavings5Y,
        monthlySavingFirstMonth: best.monthlySavingFirstMonth,
        switchingCostTotal: best.switchingCostTotal,
        breakEvenMonths: best.breakEvenMonths,
        schedule: best.schedule,
    };
}

export function toAuditView(result: AuditResult, isUnlocked: boolean): AuditView {
    const ranked = result.rankedOffers ?? [];
    const base = {
        ...result,
        isUnlocked,
        summary: toSummary(result.bestOffer),
        offerTeasers: ranked.map((o, idx) => ({ rank: idx + 1, rateType: o.rateType, netSavings5Y: o.netSavings5Y })),
        rejectedCount: (result.rejections ?? []).length,
    };

    if (isUnlocked) {
        return {
            ...base,
            bestOffer: result.bestOffer ?? null,
            rankedOffers: ranked,
            longTermAlternative: result.longTermAlternative ?? null,
            rejections: result.rejections ?? [],
        };
    }

    return {
        ...base,
        bestOffer: null,
        rankedOffers: [],
        longTermAlternative: null,
        rejections: [],
    };
}
