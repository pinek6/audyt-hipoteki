'use server';

import { getSupabaseAdmin } from '@/lib/supabaseServer';
import { runRefinanceAudit, type AuditOptions, type AuditResult, type ReferenceIndex } from '@/lib/refinanceEngine';
import { validateOffers } from '@/lib/offers';
import { AuditView, toAuditView } from '@/lib/auditView';
import {
    userLoanInputSchema,
    unlockRequestSchema,
    partnerLeadSchema,
    rateMonitorSchema,
    offerFeedbackSchema,
} from '@/lib/validation';
import {
    RATE_LIMITS,
    accessTokenMatches,
    consumeRateLimit,
    generateAccessToken,
    isValidPromoCode,
} from '@/lib/security';
import { CONSENT_VERSION, MONITOR_CONSENT_VERSION, pl } from '@/i18n/pl';
import { LEADS_ENABLED } from '@/lib/legal';
import { isExampleLoan } from '@/components/audit/loanFormValues';

export type ActionErrorCode =
    | 'INVALID_INPUT'
    | 'RATE_LIMITED'
    | 'OFFERS_UNAVAILABLE'
    | 'SAVE_FAILED'
    | 'NOT_FOUND'
    | 'INVALID_PROMO_CODE'
    | 'UNLOCK_FAILED'
    | 'CONSENT_REQUIRED';

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionErrorCode };

const MARKET_ASSUMPTION_POST_FIXED_RATE = 'post_fixed_rate';
/** market_assumptions keys holding current reference index values. */
const INDEX_KEYS: Record<string, ReferenceIndex> = {
    wibor_1m: 'WIBOR_1M',
    wibor_3m: 'WIBOR_3M',
    wibor_6m: 'WIBOR_6M',
    polstr_1m: 'POLSTR_1M',
};

async function loadMarketAssumptions(): Promise<AuditOptions> {
    const { data, error } = await getSupabaseAdmin().from('market_assumptions').select('key, value');
    if (error || !data) {
        console.error('Market assumptions unavailable, using defaults.', error?.message);
        return {};
    }
    const options: AuditOptions = { referenceRates: {} };
    for (const row of data) {
        const value = Number(row.value);
        if (!Number.isFinite(value)) continue;
        if (row.key === MARKET_ASSUMPTION_POST_FIXED_RATE) options.postFixedRate = value;
        const index = INDEX_KEYS[row.key as string];
        if (index) options.referenceRates![index] = value;
    }
    return options;
}

/** Loads an audit and verifies that the caller holds the access token issued when it was created. */
async function loadOwnedAudit(auditId: string, accessToken: string) {
    const { data, error } = await getSupabaseAdmin()
        .from('refinance_audits')
        .select('id, access_token_hash, is_paid_unlocked, full_simulation_result')
        .eq('id', auditId)
        .maybeSingle();
    if (error || !data || !accessTokenMatches(accessToken, data.access_token_hash)) {
        return null;
    }
    return data;
}

export async function executeRefinanceAudit(
    rawInput: unknown
): Promise<ActionResult<{ auditId: string; accessToken: string; audit: AuditView }>> {
    const parsed = userLoanInputSchema.safeParse(rawInput);
    if (!parsed.success) return { ok: false, error: 'INVALID_INPUT' };
    const input = parsed.data;

    if (!(await consumeRateLimit(RATE_LIMITS.audit))) return { ok: false, error: 'RATE_LIMITED' };

    const [{ data: offers, error: offersError }, marketOptions] = await Promise.all([
        getSupabaseAdmin().from('bank_offers').select('*').eq('is_active', true),
        loadMarketAssumptions(),
    ]);

    if (offersError || !offers) {
        console.error('Failed to load bank offers:', offersError?.message);
        return { ok: false, error: 'OFFERS_UNAVAILABLE' };
    }

    // Rows that fail the sanity rules (e.g. a typo like 5.57 instead of 0.0557) never reach users.
    const { valid, issues } = validateOffers(offers);
    for (const issue of issues.filter((i) => i.severity === 'error')) {
        console.error(`Skipping bank offer ${issue.offer}: ${issue.message}`);
    }

    const result = runRefinanceAudit(input, valid, marketOptions);
    const { token, hash } = generateAccessToken();

    const { data: savedAudit, error: insertError } = await getSupabaseAdmin()
        .from('refinance_audits')
        .insert({
            access_token_hash: hash,
            current_bank: input.currentBank,
            remaining_principal: input.remainingPrincipal,
            remaining_months: input.remainingMonths,
            current_interest_rate: input.currentInterestRate,
            current_rate_type: input.currentRateType,
            fixed_rate_end_date: input.fixedRateEndDate ?? null,
            current_margin: input.currentMargin ?? null,
            current_reference_index: input.currentReferenceIndex ?? null,
            has_government_subsidies: Boolean(input.hasGovernmentSubsidies),
            oldest_borrower_age: input.oldestBorrowerAge ?? null,
            installment_type: input.installmentType,
            current_early_repayment_fee_pct: input.currentEarlyRepaymentFeePct,
            current_monthly_insurance: input.currentMonthlyInsurance,
            property_value: input.propertyValue,
            property_type: input.propertyType,
            is_eco_home: input.isEcoHome,
            income_source: input.incomeSource,
            monthly_net_income: input.monthlyNetIncome,
            verdict: result.verdict,
            audit_score: result.auditScore,
            best_net_savings_5y: result.bestOffer?.netSavings5Y ?? 0,
            best_monthly_saving: result.bestOffer?.monthlySavingFirstMonth ?? 0,
            break_even_months: result.bestOffer?.breakEvenMonths ?? null,
            full_simulation_result: result,
            is_example: isExampleLoan(input),
        })
        .select('id')
        .single();

    if (insertError || !savedAudit) {
        console.error('Failed to save audit:', insertError?.message);
        return { ok: false, error: 'SAVE_FAILED' };
    }

    return {
        ok: true,
        data: { auditId: savedAudit.id, accessToken: token, audit: toAuditView(result, false) },
    };
}

export async function unlockAuditWithPromoCode(rawRequest: unknown): Promise<ActionResult<AuditView>> {
    const parsed = unlockRequestSchema.safeParse(rawRequest);
    if (!parsed.success) return { ok: false, error: 'INVALID_INPUT' };
    const { auditId, accessToken, code } = parsed.data;

    if (!(await consumeRateLimit(RATE_LIMITS.unlock))) return { ok: false, error: 'RATE_LIMITED' };

    const audit = await loadOwnedAudit(auditId, accessToken);
    if (!audit) return { ok: false, error: 'NOT_FOUND' };

    if (!audit.is_paid_unlocked) {
        if (!isValidPromoCode(code)) return { ok: false, error: 'INVALID_PROMO_CODE' };

        const { error } = await getSupabaseAdmin()
            .from('refinance_audits')
            .update({ is_paid_unlocked: true, unlocked_at: new Date().toISOString() })
            .eq('id', auditId);
        if (error) {
            console.error('Failed to unlock audit:', error.message);
            return { ok: false, error: 'UNLOCK_FAILED' };
        }
    }

    return { ok: true, data: toAuditView(audit.full_simulation_result as AuditResult, true) };
}

export async function submitPartnerLead(rawRequest: unknown): Promise<ActionResult<null>> {
    const parsed = partnerLeadSchema.safeParse(rawRequest);
    if (!parsed.success) {
        const consentMissing = parsed.error.issues.some(
            (issue) => issue.path[0] === 'consentGiven' || issue.path[0] === 'phoneConsentGiven'
        );
        return { ok: false, error: consentMissing ? 'CONSENT_REQUIRED' : 'INVALID_INPUT' };
    }
    const lead = parsed.data;
    if (!LEADS_ENABLED) return { ok: false, error: 'INVALID_INPUT' };

    if (!(await consumeRateLimit(RATE_LIMITS.lead))) return { ok: false, error: 'RATE_LIMITED' };

    const audit = await loadOwnedAudit(lead.auditId, lead.accessToken);
    if (!audit) return { ok: false, error: 'NOT_FOUND' };

    const { error } = await getSupabaseAdmin().from('partner_leads').insert({
        audit_id: lead.auditId,
        user_name: lead.userName,
        user_phone: lead.userPhone,
        user_email: lead.userEmail ?? null,
        preferred_contact_time: lead.preferredContactTime ?? null,
        // Evidence of consent: the exact wording shown to the user, its version and the timestamp.
        rodo_consent_timestamp: new Date().toISOString(),
        consent_text: [pl.leadModal.consentText, pl.leadModal.phoneConsentText].join('\n'),
        consent_version: CONSENT_VERSION,
    });

    if (error) {
        console.error('Failed to save partner lead:', error.message);
        return { ok: false, error: 'SAVE_FAILED' };
    }

    return { ok: true, data: null };
}

/** Break-even ceiling for monitoring alerts; matches the "worth considering" verdict threshold. */
const MONITOR_MAX_BREAK_EVEN_MONTHS = 24;

/**
 * "Strażnik Stóp" sign-up: stores the e-mail and alert threshold for an audit the caller owns.
 * Re-submitting for the same audit and e-mail updates the threshold.
 */
export async function subscribeRateMonitor(rawRequest: unknown): Promise<ActionResult<null>> {
    const parsed = rateMonitorSchema.safeParse(rawRequest);
    if (!parsed.success) {
        const consentMissing = parsed.error.issues.some((issue) => issue.path[0] === 'consentGiven');
        return { ok: false, error: consentMissing ? 'CONSENT_REQUIRED' : 'INVALID_INPUT' };
    }
    const request = parsed.data;

    if (!(await consumeRateLimit(RATE_LIMITS.monitor))) return { ok: false, error: 'RATE_LIMITED' };

    const audit = await loadOwnedAudit(request.auditId, request.accessToken);
    if (!audit) return { ok: false, error: 'NOT_FOUND' };

    const now = new Date().toISOString();
    const { error } = await getSupabaseAdmin()
        .from('rate_monitors')
        .upsert(
            {
                audit_id: request.auditId,
                email: request.email,
                target_min_net_savings_5y: request.minNetSavings5y,
                target_max_break_even_months: MONITOR_MAX_BREAK_EVEN_MONTHS,
                is_active: true,
                consent_text: pl.monitoring.consentText,
                consent_version: MONITOR_CONSENT_VERSION,
                consent_at: now,
                updated_at: now,
            },
            { onConflict: 'audit_id,email' }
        );

    if (error) {
        console.error('Failed to save rate monitor:', error.message);
        return { ok: false, error: 'SAVE_FAILED' };
    }

    return { ok: true, data: null };
}

/** "Jaką ofertę dostałeś?" — real offers reported by users, used to calibrate bank_offers. */
export async function submitOfferFeedback(rawRequest: unknown): Promise<ActionResult<null>> {
    const parsed = offerFeedbackSchema.safeParse(rawRequest);
    if (!parsed.success) return { ok: false, error: 'INVALID_INPUT' };
    const feedback = parsed.data;

    if (!(await consumeRateLimit(RATE_LIMITS.feedback))) return { ok: false, error: 'RATE_LIMITED' };

    const audit = await loadOwnedAudit(feedback.auditId, feedback.accessToken);
    if (!audit) return { ok: false, error: 'NOT_FOUND' };

    const { error } = await getSupabaseAdmin().from('offer_feedback').insert({
        audit_id: feedback.auditId,
        bank_name: feedback.bankName,
        offered_rate: feedback.offeredRatePct / 100,
        fixed_period_years: feedback.fixedPeriodYears,
        margin: feedback.marginPct !== undefined ? feedback.marginPct / 100 : null,
        commission_pct: feedback.commissionPct !== undefined ? feedback.commissionPct / 100 : null,
        comment: feedback.comment ?? null,
    });

    if (error) {
        console.error('Failed to save offer feedback:', error.message);
        return { ok: false, error: 'SAVE_FAILED' };
    }
    return { ok: true, data: null };
}
