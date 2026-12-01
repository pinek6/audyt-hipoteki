import type { AuditResult, OfferRejection, OfferSimulation, OfferWarning } from './refinanceEngine';

/**
 * Offer as sent to the browser. While the report is locked, every field that could identify the
 * bank is stripped on the server, so the paywall cannot be bypassed through DevTools.
 */
export type OfferView = Omit<OfferSimulation, 'bankName' | 'offerName' | 'notesForUser' | 'sourceName' | 'sourceUrl'> & {
    bankName: string | null;
    offerName: string | null;
    notesForUser: string | null;
    sourceName: string | null;
    sourceUrl: string | null;
};

export type AuditView = Omit<AuditResult, 'bestOffer' | 'rankedOffers' | 'rejections'> & {
    isUnlocked: boolean;
    bestOffer: OfferView | null;
    rankedOffers: OfferView[];
    rejections: OfferRejection[];
    rejectedCount: number;
};

/** Warnings that do not reveal which bank the offer belongs to. */
const ANONYMOUS_WARNING_CODES: ReadonlySet<OfferWarning['code']> = new Set([
    'TERM_SHORTENED_FOR_AGE',
    'JDG_MIN_MONTHS',
    'PARTLY_ESTIMATED_DATA',
]);

function redactedId(rank: number): string {
    return `offer-${rank + 1}`;
}

function redactOffer(offer: OfferSimulation, rank: number): OfferView {
    return {
        ...offer,
        offerId: redactedId(rank),
        bankName: null,
        offerName: null,
        notesForUser: null,
        sourceName: null,
        sourceUrl: null,
        warnings: offer.warnings.filter((w) => ANONYMOUS_WARNING_CODES.has(w.code)),
    };
}

export function toAuditView(result: AuditResult, isUnlocked: boolean): AuditView {
    const rankedOffers = isUnlocked
        ? result.rankedOffers
        : result.rankedOffers.map((offer, idx) => redactOffer(offer, idx));

    let longTermAlternative = result.longTermAlternative ?? null;
    if (longTermAlternative && !isUnlocked) {
        const rank = result.rankedOffers.findIndex((o) => o.offerId === longTermAlternative!.offerId);
        longTermAlternative = rank >= 0 ? { ...longTermAlternative, offerId: redactedId(rank) } : null;
    }

    return {
        ...result,
        isUnlocked,
        rankedOffers,
        bestOffer: rankedOffers[0] ?? null,
        longTermAlternative,
        rejections: isUnlocked ? (result.rejections ?? []) : [],
        rejectedCount: (result.rejections ?? []).length,
    };
}
