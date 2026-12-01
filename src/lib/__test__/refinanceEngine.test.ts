import { describe, it, expect } from 'vitest';
import { runRefinanceAudit, BankOffer, UserLoanInput } from '../refinanceEngine';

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
        notes_for_user: null,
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
        requirements: {},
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

const BASE_INPUT: UserLoanInput = {
    currentBank: 'PKO BP',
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

describe('refinanceEngine V1.1 - przypadki z grup FB i reguły domenowe', () => {
    it('Przypadek #1: PKO BP 8.03% (426 tys.) -> Zdecydowanie opłaca się, zwrot od 1. dnia i brak oferty zmiennej (KNF)', () => {
        const res = runRefinanceAudit(BASE_INPUT, MOCK_OFFERS);
        expect(res.verdict).toBe('STRONGLY_RECOMMENDED');
        expect(res.bestOffer?.bankName).toBe('ING Bank Śląski');
        // Koszty: 560 + 319 - 1200 = -321 zł (ujemny koszt wejścia!)
        expect(res.bestOffer?.switchingCostTotal).toBe(-321);
        expect(res.bestOffer?.breakEvenMonths).toBe(0);
        expect(res.bestOffer?.netSavings5Y).toBeGreaterThan(44000);
        // Reguła KNF: obecna stała -> oferta zmienna odrzucona
        expect(res.rankedOffers.some((o) => o.rateType === 'VARIABLE')).toBe(false);
    });

    it('Przypadek #2: PKO BP 6.20% na niskim kapitale (68 203 zł) -> Nie opłaca się', () => {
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
        expect(res.bestOffer).toBeNull(); // min_loan_amount = 100 000 zł
    });

    it('Przypadek #3: Millennium 6.28% + 173.16 zł ubezpieczenia spłaty -> Opłaca się dzięki pozbyciu się drogiego ubezpieczenia', () => {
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

    it('Przypadek #4: Kredyt z dopłatami (Bezpieczny Kredyt 2%) -> Natychmiastowa blokada', () => {
        const res = runRefinanceAudit(
            {
                ...BASE_INPUT,
                hasGovernmentSubsidies: true,
            },
            MOCK_OFFERS
        );
        expect(res.verdict).toBe('SUBSIDY_BLOCKED');
        expect(res.rankedOffers).toHaveLength(0);
    });

    it('Przypadek #5: Brak podwójnego naliczania ubezpieczenia na życie w 1. roku (0.42% z góry -> miesięczna od 13. mies.)', () => {
        const res = runRefinanceAudit(
            {
                ...BASE_INPUT,
                remainingPrincipal: 327000,
                remainingMonths: 360,
                propertyValue: 500000,
            },
            [MOCK_OFFERS[1]] // tylko PKO BP z 0.42% z góry
        );
        const offer = res.bestOffer!;
        expect(offer.switchingCostBreakdown.firstYearLifeInsUpfront).toBeCloseTo(327000 * 0.0042, 2);
        // W 1. miesiącu opłaty miesięczne obejmują wyłącznie ubezpieczenie nieruchomości (0.008%), bez podwójnego życia!
        expect(offer.firstMonthInsuranceAndFees).toBeCloseTo(327000 * 0.00008, 2);
    });
});