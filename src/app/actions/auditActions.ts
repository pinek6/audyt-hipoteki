'use server';

import { supabaseAdmin } from '@/lib/supabaseServer';
import {
    BankOffer,
    UserLoanInput,
    runRefinanceAudit,
    AuditResult,
} from '@/lib/refinanceEngine';

export async function executeRefinanceAudit(
    input: UserLoanInput
): Promise<{ auditId: string; result: AuditResult }> {
    const { data: offers, error: offersError } = await supabaseAdmin
        .from('bank_offers')
        .select('*')
        .eq('is_active', true);

    if (offersError || !offers) {
        throw new Error(`Błąd pobierania ofert bankowych: ${offersError?.message}`);
    }

    const parsedOffers: BankOffer[] = offers.map((row) => ({
        ...row,
        nominal_rate: Number(row.nominal_rate),
        margin_after_fixed: row.margin_after_fixed ? Number(row.margin_after_fixed) : null,
        commission_pct: Number(row.commission_pct),
        cashback_bonus_pln: Number(row.cashback_bonus_pln),
        min_ltv: Number(row.min_ltv),
        max_ltv: Number(row.max_ltv),
        min_loan_amount: Number(row.min_loan_amount),
        max_loan_amount: Number(row.max_loan_amount),
        valuation_fee_flat: Number(row.valuation_fee_flat),
        valuation_fee_house: Number(row.valuation_fee_house),
        life_ins_first_year_pct: Number(row.life_ins_first_year_pct),
        life_ins_monthly_pct: Number(row.life_ins_monthly_pct),
        property_ins_monthly_pct: Number(row.property_ins_monthly_pct),
        account_monthly_fee: Number(row.account_monthly_fee),
    }));

    const result = runRefinanceAudit(input, parsedOffers);

    const { data: savedAudit, error: insertError } = await supabaseAdmin
        .from('refinance_audits')
        .insert({
            current_bank: input.currentBank,
            remaining_principal: input.remainingPrincipal,
            remaining_months: input.remainingMonths,
            current_interest_rate: input.currentInterestRate,
            current_rate_type: input.currentRateType,
            fixed_rate_end_date: input.fixedRateEndDate || null,
            has_government_subsidies: Boolean(input.hasGovernmentSubsidies),
            oldest_borrower_age: input.oldestBorrowerAge ?? null,
            installment_type: input.installmentType,
            current_early_repayment_fee_pct: input.currentEarlyRepaymentFeePct,
            current_monthly_insurance: input.currentMonthlyInsurance,
            property_value: input.propertyValue,
            property_type: input.propertyType,
            is_eco_home: input.isEcoHome,
            income_source: input.incomeSource,
            verdict: result.verdict,
            audit_score: result.auditScore,
            best_net_savings_5y: result.bestOffer?.netSavings5Y ?? 0,
            best_monthly_saving: result.bestOffer?.monthlySavingFirstMonth ?? 0,
            break_even_months: result.bestOffer?.breakEvenMonths ?? null,
            full_simulation_result: result,
        })
        .select('id')
        .single();

    if (insertError || !savedAudit) {
        throw new Error(`Błąd zapisu audytu: ${insertError?.message}`);
    }

    return { auditId: savedAudit.id, result };
}

export async function unlockAuditWithPromoCode(
    auditId: string,
    code: string
): Promise<{ success: boolean; message: string }> {
    const normalized = code.trim().toUpperCase();
    if (normalized !== 'START' && normalized !== 'BETA100') {
        return { success: false, message: 'Nieprawidłowy kod promocyjny.' };
    }

    const { error } = await supabaseAdmin
        .from('refinance_audits')
        .update({ is_paid_unlocked: true })
        .eq('id', auditId);

    if (error) {
        return { success: false, message: 'Nie udało się odblokować raportu.' };
    }

    return { success: true, message: 'Raport odblokowany!' };
}

export async function submitPartnerLead(params: {
    auditId: string;
    userName: string;
    userPhone: string;
    userEmail?: string;
    preferredContactTime?: string;
}): Promise<{ success: boolean; message: string }> {
    if (!params.userName.trim() || params.userPhone.trim().length < 9) {
        return { success: false, message: 'Podaj poprawne imię oraz numer telefonu.' };
    }

    const { error } = await supabaseAdmin.from('partner_leads').insert({
        audit_id: params.auditId,
        user_name: params.userName.trim(),
        user_phone: params.userPhone.trim(),
        user_email: params.userEmail?.trim() || null,
        preferred_contact_time: params.preferredContactTime || 'Dowolna pora',
        rodo_consent_timestamp: new Date().toISOString(),
    });

    if (error) {
        return { success: false, message: 'Błąd zapisu zgłoszenia. Spróbuj ponownie.' };
    }

    return {
        success: true,
        message:
            'Twoje wyliczenia zostały przekazane do zweryfikowanego eksperta. Skontaktuje się z Tobą w wybranym czasie.',
    };
}