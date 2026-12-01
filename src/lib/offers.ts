import type { BankOffer, DataConfidence } from './refinanceEngine';
import { bankOfferRowSchema } from './validation';

/** Offers not re-verified within this many days are reported as stale by `npm run check:offers`. */
export const OFFER_STALE_AFTER_DAYS = 21;

function toNumberOrNull(value: unknown): number | null {
    return value === null || value === undefined ? null : Number(value);
}

/** Supabase returns NUMERIC columns as strings; normalise a `bank_offers` row for the engine. */
export function parseOfferRow(row: Record<string, unknown>): BankOffer {
    return {
        ...(row as unknown as BankOffer),
        nominal_rate: Number(row.nominal_rate),
        margin_after_fixed: toNumberOrNull(row.margin_after_fixed),
        commission_pct: Number(row.commission_pct),
        cashback_bonus_pln: Number(row.cashback_bonus_pln ?? 0),
        cashback_per_100k_pln: toNumberOrNull(row.cashback_per_100k_pln),
        cashback_cap_pln: toNumberOrNull(row.cashback_cap_pln),
        min_ltv: Number(row.min_ltv),
        max_ltv: Number(row.max_ltv),
        min_loan_amount: Number(row.min_loan_amount),
        max_loan_amount: Number(row.max_loan_amount),
        valuation_fee_flat: Number(row.valuation_fee_flat),
        valuation_fee_house: Number(row.valuation_fee_house),
        life_ins_first_year_pct: Number(row.life_ins_first_year_pct),
        life_ins_monthly_pct: Number(row.life_ins_monthly_pct),
        life_ins_required_months: Number(row.life_ins_required_months),
        property_ins_monthly_pct: Number(row.property_ins_monthly_pct ?? 0),
        account_monthly_fee: Number(row.account_monthly_fee ?? 0),
        max_borrower_age_at_end: toNumberOrNull(row.max_borrower_age_at_end),
        new_clients_only: row.new_clients_only === undefined ? null : (row.new_clients_only as boolean | null),
        valid_until: (row.valid_until as string | null) ?? null,
        verified_at: (row.verified_at as string | null) ?? null,
        source_name: (row.source_name as string | null) ?? null,
        source_url: (row.source_url as string | null) ?? null,
        data_confidence: (row.data_confidence as DataConfidence | null) ?? null,
        requirements: (row.requirements as BankOffer['requirements']) ?? {},
    };
}

export interface OfferIssue {
    offer: string;
    severity: 'error' | 'warning';
    message: string;
}

/**
 * Parses rows and separates the usable ones from those that fail the sanity rules.
 * Errors exclude the row from audits; warnings (stale, expired, no source) are reported only.
 */
export function validateOffers(rows: Record<string, unknown>[], today = new Date()): {
    valid: BankOffer[];
    issues: OfferIssue[];
} {
    const valid: BankOffer[] = [];
    const issues: OfferIssue[] = [];
    const todayIso = today.toISOString().slice(0, 10);
    const staleBefore = new Date(today.getTime() - OFFER_STALE_AFTER_DAYS * 86_400_000).toISOString().slice(0, 10);

    for (const row of rows) {
        const offer = parseOfferRow(row);
        const label = `${offer.bank_name} — ${offer.offer_name}`;
        const check = bankOfferRowSchema.safeParse(offer);
        if (!check.success) {
            const fields = check.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
            issues.push({ offer: label, severity: 'error', message: `invalid values (${fields})` });
            continue;
        }
        valid.push(offer);
        if (!offer.is_active) continue;
        if (offer.valid_until && offer.valid_until < todayIso) {
            issues.push({ offer: label, severity: 'warning', message: `expired on ${offer.valid_until} (excluded from audits)` });
        }
        if (!offer.verified_at) {
            issues.push({ offer: label, severity: 'warning', message: 'no verified_at date' });
        } else if (offer.verified_at < staleBefore) {
            issues.push({ offer: label, severity: 'warning', message: `last verified ${offer.verified_at} (older than ${OFFER_STALE_AFTER_DAYS} days)` });
        }
        if (!offer.source_url) {
            issues.push({ offer: label, severity: 'warning', message: 'no source_url' });
        }
    }
    return { valid, issues };
}
