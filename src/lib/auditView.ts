import type { AuditResult, OfferRejection, OfferSimulation, OfferWarning } from './refinanceEngine';

/**
 * Offer as sent to the browser. While the report is locked, every field that could identify the
 * bank is stripped on the server, so the paywall cannot be bypassed through DevTools.
 */
export type OfferView = Omit<OfferSimulation, 'bankName' | 'offerName' | 'notesForUser'> & {
    bankName: string | null;
    offerName: string | null;
    notesForUser: string | null;
};

export type AuditView = Omit<AuditResult, 'bestOffer' | 'rankedOffers' | 'rejections'> & {
    isUnlocked: boolean;
    bestOffer: OfferView | null;
    rankedOffers: OfferView[];
    rejections: OfferRejection[];
    rejectedCount: number;
};

/** Warnings that do not reveal which bank the offer belongs to. */
const ANONYMOUS_WARNING_CODES: ReadonlySet<OfferWarning['code']> = new Set(['TERM_SHORTENED_FOR_AGE']);

function redactOffer(offer: OfferSimulation, rank: number): OfferView {
    return {
        ...offer,
        offerId: `offer-${rank + 1}`,
        bankName: null,
        offerName: null,
        notesForUser: null,
        warnings: offer.warnings.filter((w) => ANONYMOUS_WARNING_CODES.has(w.code)),
    };
}

export function toAuditView(result: AuditResult, isUnlocked: boolean): AuditView {
    const rankedOffers = isUnlocked
        ? result.rankedOffers
        : result.rankedOffers.map((offer, idx) => redactOffer(offer, idx));

    return {
        ...result,
        isUnlocked,
        rankedOffers,
        bestOffer: rankedOffers[0] ?? null,
        rejections: isUnlocked ? result.rejections : [],
        rejectedCount: result.rejections.length,
    };
}
