export type OfferRateType = 'FIXED_5Y' | 'FIXED_7Y' | 'FIXED_10Y' | 'VARIABLE';
export type InstallmentType = 'EQUAL' | 'DECREASING';
export type IncomeSource = 'UOP' | 'JDG';
export type ReferenceIndex = 'WIBOR_1M' | 'WIBOR_3M' | 'WIBOR_6M' | 'POLSTR_1M';
export type DataConfidence = 'official' | 'aggregator' | 'estimate';

export interface BankOffer {
    id: string;
    bank_name: string;
    offer_name: string;
    is_active: boolean;
    rate_type: OfferRateType;
    nominal_rate: number;
    reference_index_after: string | null;
    margin_after_fixed: number | null;
    commission_pct: number;
    cashback_bonus_pln: number;
    /** Bonus that scales with the loan, e.g. 500 PLN per full 100 000 PLN (capped by cashback_cap_pln). */
    cashback_per_100k_pln?: number | null;
    cashback_cap_pln?: number | null;
    min_ltv: number;
    max_ltv: number;
    min_loan_amount: number;
    max_loan_amount: number;
    valuation_fee_flat: number;
    valuation_fee_house: number;
    life_ins_first_year_pct: number;
    life_ins_monthly_pct: number;
    /** Months the monthly life-insurance premium is charged; 0 = no monthly premium. */
    life_ins_required_months: number;
    /** Kept for reference only: property insurance is excluded from both sides of the comparison. */
    property_ins_monthly_pct: number;
    account_monthly_fee: number;
    max_borrower_age_at_end?: number | null; // bank-specific, usually 70 or 75
    /** Refinancing offers are usually for clients of other banks only. */
    new_clients_only?: boolean | null;
    valid_until?: string | null;
    verified_at?: string | null;
    source_name?: string | null;
    source_url?: string | null;
    data_confidence?: DataConfidence | null;
    requirements: {
        requires_eco_home?: boolean;
        requires_salary_transfer?: boolean;
        min_monthly_inflow?: number;
        accepts_jdg?: boolean;
        accepts_jdg_months?: number;
        requires_existing_ror_months?: number;
    };
    notes_for_user: string | null;
}

export interface UserLoanInput {
    currentBank: string;
    remainingPrincipal: number;
    remainingMonths: number;
    currentInterestRate: number; // e.g. 0.0803 for 8.03%
    currentRateType: 'FIXED' | 'VARIABLE';
    fixedRateEndDate?: string; // optional YYYY-MM-DD end of the current fixed-rate period
    /** Margin from the current contract, applied after the fixed period ends (e.g. 0.0199). */
    currentMargin?: number;
    /** Reference index from the current contract (defaults to WIBOR 6M for older loans). */
    currentReferenceIndex?: ReferenceIndex;
    hasGovernmentSubsidies?: boolean; // e.g. "Bezpieczny Kredyt 2%" / "MdM"
    oldestBorrowerAge?: number;
    installmentType: InstallmentType;
    currentEarlyRepaymentFeePct: number; // e.g. 0.00 or 0.03
    /** Life / repayment insurance required by the current bank (PLN per month), without property insurance. */
    currentMonthlyInsurance: number;
    /**
     * Premium charged as a share of the balance per month (e.g. 0.000725 = 0.0725%). When set, the current
     * insurance follows the falling balance instead of staying at currentMonthlyInsurance.
     */
    currentInsurancePctMonthly?: number;
    /**
     * Calendar month (1-12) in which the bank recalculates the premium from the balance (once a year).
     * Until then currentMonthlyInsurance is charged. Absent = recalculated every month.
     */
    currentInsuranceRecalcMonth?: number;
    /**
     * Planned voluntary overpayment per month (PLN), applied to the current loan and to every offer.
     * The installment is recalculated after each overpayment (lower installment, same end date).
     */
    monthlyOverpayment?: number;
    propertyValue: number;
    propertyType: 'APARTMENT' | 'HOUSE';
    isEcoHome: boolean;
    incomeSource: IncomeSource;
    monthlyNetIncome: number;
    referenceDate?: string; // optional base date for tests (defaults to today)
}

export interface AuditOptions {
    /** Fallback rate for the current loan after its fixed period when the contract margin is unknown. */
    postFixedRate?: number;
    /** Current values of reference indices (e.g. { POLSTR_1M: 0.0348, WIBOR_6M: 0.0397 }). */
    referenceRates?: Partial<Record<ReferenceIndex, number>>;
}

export type RejectionReason =
    | { code: 'FIXED_TO_VARIABLE_NOT_ALLOWED' }
    | { code: 'LTV_OUT_OF_RANGE'; ltv: number; minLtv: number; maxLtv: number }
    | { code: 'BORROWER_AGE_LIMIT'; maxAge: number }
    | { code: 'LOAN_AMOUNT_OUT_OF_RANGE'; minAmount: number; maxAmount: number }
    | { code: 'REQUIRES_ECO_HOME' }
    | { code: 'MIN_MONTHLY_INFLOW'; minInflow: number }
    | { code: 'OFFER_EXPIRED'; validUntil: string }
    | { code: 'SAME_BANK_NOT_ELIGIBLE' }
    | { code: 'JDG_NOT_ACCEPTED' };

export interface OfferRejection {
    bankName: string;
    offerName: string;
    reason: RejectionReason;
}

export type OfferWarning =
    | { code: 'REQUIRES_EXISTING_ACCOUNT'; months: number }
    | { code: 'SAME_BANK_AS_CURRENT' }
    | { code: 'TERM_SHORTENED_FOR_AGE'; termMonths: number; maxAge: number }
    | { code: 'JDG_MIN_MONTHS'; months: number }
    | { code: 'PARTLY_ESTIMATED_DATA' }
    /** Most of the 5-year gain comes from cheaper insurance/fees, not from the interest rate. */
    | { code: 'SAVINGS_MAINLY_FROM_INSURANCE'; insuranceSavings: number; interestSavings: number }
    /** Planned overpayments on a fixed-rate offer: the bank may charge compensation during the fixed period. */
    | { code: 'OVERPAYMENT_FEE_RISK' }
    /** Gains over 5 years but costs more over the whole remaining term (e.g. the current margin is lower). */
    | { code: 'LIFETIME_LOSS'; lifetimeLoss: number };

export type AuditAssumption =
    | { code: 'CREDITWORTHINESS_NOT_VERIFIED' }
    | { code: 'CURRENT_VARIABLE_RATE_HELD_CONSTANT' }
    | { code: 'FIXED_END_DATE_UNKNOWN' }
    | {
          code: 'CURRENT_RATE_RESETS';
          monthsUntilReset: number;
          postFixedRate: number;
          basis: 'CONTRACT_MARGIN' | 'MARKET_ESTIMATE';
      }
    | { code: 'VARIABLE_OFFERS_HELD_CONSTANT' }
    | { code: 'PROPERTY_INSURANCE_EXCLUDED' }
    | { code: 'BRIDGE_INSURANCE_EXCLUDED' }
    | { code: 'LIFETIME_INDEX_HELD_CONSTANT'; polstr: number }
    | { code: 'CURRENT_INSURANCE_BALANCE_BASED'; monthlyPct: number; recalcMonth: number | null }
    | { code: 'MONTHLY_OVERPAYMENT'; amount: number; payoffMonths: number | null };

export type Verdict = 'STRONGLY_RECOMMENDED' | 'WORTH_CONSIDERING' | 'NOT_WORTH_IT' | 'SUBSIDY_BLOCKED';

export interface OfferSimulation {
    offerId: string;
    bankName: string;
    offerName: string;
    rateType: OfferRateType;
    nominalRate: number;
    referenceIndexAfter: string;
    marginAfterFixed: number | null;
    /** Rate assumed after the fixed period: today's index + the offer's margin. */
    rateAfterFixed: number;
    termMonths: number;
    firstMonthInstallment: number;
    firstMonthInsuranceAndFees: number;
    firstMonthTotalOutflow: number;
    monthlySavingFirstMonth: number;
    switchingCostTotal: number;
    switchingCostBreakdown: {
        valuationFee: number;
        courtAndTaxFee: number;
        newBankCommission: number;
        oldBankExitFee: number;
        firstYearLifeInsUpfront: number;
        cashbackBonus: number;
    };
    breakEvenMonths: number | null; // 0 = profitable from day one, null = no payback within 60 months
    netSavings5Y: number;
    /** Part of the 5-year gain from interest (current interest − offer interest). */
    interestSavings5Y: number;
    /** Part of the 5-year gain from insurance and fees (current − offer, switching cost excluded). */
    insuranceSavings5Y: number;
    totalInterestAndFees5Y: number;
    /** Interest + insurance + fees until the loan is repaid, minus the current loan's, minus switching cost. */
    netSavingsLifetime: number;
    totalInterestAndFeesLifetime: number;
    goldenMiddleMonthsSaved: number;
    goldenMiddleTotalInterestSaved: number;
    notesForUser: string | null;
    warnings: OfferWarning[];
    verifiedAt: string | null;
    sourceName: string | null;
    sourceUrl: string | null;
    dataConfidence: DataConfidence;
    /** Month 0 holds the switching cost; months 1-60 the simulated schedule. */
    schedule: MonthlyPoint[];
}

export interface MonthlyPoint {
    month: number;
    /** Installment + insurance + fees paid in that month. */
    payment: number;
    /** Interest + insurance + fees (+ switching cost for an offer) accumulated up to that month. */
    cumulativeCost: number;
}

export interface AuditResult {
    ltv: number;
    currentFirstMonthInstallment: number;
    currentFirstMonthTotalOutflow: number;
    currentTotalInterestAndFees5Y: number;
    currentTotalInterestAndFeesLifetime: number;
    /** Month 0 = nothing spent yet; months 1-60 the current loan's simulated schedule. */
    currentSchedule: MonthlyPoint[];
    monthsUntilFixedEnds: number | null;
    verdict: Verdict;
    auditScore: number; // 1.0 - 10.0
    bestOffer: OfferSimulation | null;
    rankedOffers: OfferSimulation[];
    /** Set when another offer is clearly cheaper over the whole remaining term than the 5-year winner. */
    longTermAlternative: { offerId: string; extraLifetimeSavings: number } | null;
    rejections: OfferRejection[];
    assumptions: AuditAssumption[];
}

/** 200 PLN new mortgage entry + 100 PLN old mortgage removal + 19 PLN PCC-3 tax. */
export const COURT_AND_PCC_FEE_PLN = 319;
/** Fallback when no market assumption is configured: WIBOR 6M ~3.97% + average margin ~1.90%. */
export const DEFAULT_POST_FIXED_RATE = 0.0588;
/** Fallback index values (late November 2026) when market_assumptions has none. */
export const DEFAULT_REFERENCE_RATES: Record<ReferenceIndex, number> = {
    WIBOR_1M: 0.0382,
    WIBOR_3M: 0.039,
    WIBOR_6M: 0.0397,
    POLSTR_1M: 0.0348,
};
export const DEFAULT_MAX_BORROWER_AGE_AT_END = 75;
/** Shortest repayment term we still consider a realistic refinancing. */
export const MIN_REFINANCE_TERM_MONTHS = 12;
const SIMULATION_HORIZON_MONTHS = 60;
/** "Ending soon" threshold used by the UI to highlight the fixed-rate reset. */
export const FIXED_RATE_ENDING_SOON_MONTHS = 6;
/** Offers this close on 5-year savings are ranked by their whole-term cost instead. */
export const LIFETIME_TIE_BREAK_PLN = 2000;
/** A longer-term alternative is only worth pointing out above this extra saving. */
export const LONG_TERM_ALTERNATIVE_MIN_PLN = 5000;
/** A lifetime loss above this flags the offer and keeps it from the top verdict. */
export const LIFETIME_LOSS_MIN_PLN = 5000;

const FIXED_PERIOD_MONTHS: Record<OfferRateType, number> = {
    FIXED_5Y: 60,
    FIXED_7Y: 84,
    FIXED_10Y: 120,
    VARIABLE: 0,
};

function roundToCents(value: number): number {
    return Math.round(value * 100) / 100;
}

function calcEqualInstallment(principal: number, annualRate: number, months: number): number {
    if (months <= 0 || principal <= 0) return 0;
    const r = annualRate / 12;
    if (r === 0) return principal / months;
    return (principal * (r * Math.pow(1 + r, months))) / (Math.pow(1 + r, months) - 1);
}

function calcMonthsBetween(fromDateStr: string | undefined, toDateStr: string | undefined): number | null {
    if (!toDateStr) return null;
    const start = fromDateStr ? new Date(fromDateStr) : new Date();
    const end = new Date(toDateStr);
    if (Number.isNaN(end.getTime())) return null;
    const diffMonths =
        (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
    return Math.max(0, diffMonths);
}

/**
 * Current insurance: a fixed amount, or a share of the balance. With a yearly recalculation the current
 * premium is charged until the first installment in the recalculation month.
 */
function currentInsuranceParams(input: UserLoanInput, today: string): Pick<ScheduleParams, 'monthlyFixedInsurance' | 'balanceInsurance'> {
    const pctMonthly = input.currentInsurancePctMonthly;
    if (!pctMonthly) return { monthlyFixedInsurance: input.currentMonthlyInsurance };
    const recalcMonth = input.currentInsuranceRecalcMonth;
    const initialPremium = input.currentMonthlyInsurance > 0 ? input.currentMonthlyInsurance : input.remainingPrincipal * pctMonthly;
    if (!recalcMonth) {
        return { balanceInsurance: { monthlyPct: pctMonthly, initialPremium, recalcEvery: 1, firstRecalcMonth: 1 } };
    }
    // Installment m falls roughly in calendar month (current month + m).
    const currentMonth = new Date(today).getUTCMonth() + 1;
    const firstRecalcMonth = (recalcMonth - currentMonth + 12) % 12 || 12;
    return { balanceInsurance: { monthlyPct: pctMonthly, initialPremium, recalcEvery: 12, firstRecalcMonth } };
}

function isoDay(dateStr?: string): string {
    return (dateStr ? new Date(dateStr) : new Date()).toISOString().slice(0, 10);
}

interface ScheduleParams {
    principal: number;
    months: number;
    annualRate: number;
    rateChangeAfterMonth?: number | null;
    postChangeAnnualRate?: number;
    installmentType: InstallmentType;
    monthlyFixedInsurance?: number;
    /** Premium as a share of the balance, recalculated every recalcEvery months starting at firstRecalcMonth. */
    balanceInsurance?: { monthlyPct: number; initialPremium: number; recalcEvery: 1 | 12; firstRecalcMonth: number };
    lifeInsFirstYearPct?: number;
    lifeInsMonthlyPct?: number;
    lifeInsRequiredMonths?: number;
    accountMonthlyFee?: number;
    /** Last month in which insurance premiums are charged (unknown durations are capped in the whole-term view). */
    insuranceLastMonth?: number;
    /** Voluntary overpayment per month; the installment is recalculated on the remaining term. */
    monthlyOverpayment?: number;
    /** Months to simulate; defaults to the 5-year horizon. */
    horizonMonths?: number;
}

function simulateSchedule(params: ScheduleParams) {
    const horizon = Math.min(params.horizonMonths ?? SIMULATION_HORIZON_MONTHS, params.months);
    let balance = params.principal;
    let activeRate = params.annualRate;
    let fixedEqualPmt =
        params.installmentType === 'EQUAL'
            ? calcEqualInstallment(params.principal, activeRate, params.months)
            : 0;
    let fixedPrincipalPart =
        params.installmentType === 'DECREASING' ? params.principal / params.months : 0;

    // When the first-year life insurance premium is paid upfront, the monthly premium starts in month 13.
    const startMonthlyLifeInsFromMonth =
        params.lifeInsFirstYearPct && params.lifeInsFirstYearPct > 0 ? 13 : 1;
    const lifeInsLastMonth = params.lifeInsRequiredMonths ?? 0;

    let balancePremium = params.balanceInsurance?.initialPremium ?? 0;
    let totalInterest = 0;
    let totalInsuranceAndFees = 0;
    let firstMonthInstallment = 0;
    let firstMonthFees = 0;
    /** Interest + insurance + fees per month: money that is lost, unlike principal repayment. */
    const monthlyCosts: number[] = [];
    const schedule: MonthlyPoint[] = [];

    let payoffMonth: number | null = null;
    for (let m = 1; m <= horizon; m++) {
        // Repaid early (overpayments): nothing more is paid, insurance included.
        if (balance <= 0.005) {
            monthlyCosts.push(0);
            schedule.push({ month: m, payment: 0, cumulativeCost: roundToCents(totalInterest + totalInsuranceAndFees) });
            continue;
        }
        // Rate reset once the fixed-rate period ends.
        if (
            params.rateChangeAfterMonth !== null &&
            params.rateChangeAfterMonth !== undefined &&
            m === params.rateChangeAfterMonth + 1 &&
            params.postChangeAnnualRate !== undefined
        ) {
            activeRate = params.postChangeAnnualRate;
            const remainingTerm = params.months - m + 1;
            if (params.installmentType === 'EQUAL') {
                fixedEqualPmt = calcEqualInstallment(balance, activeRate, remainingTerm);
            }
        }

        const r = activeRate / 12;
        const interest = balance * r;
        const principalPart =
            params.installmentType === 'EQUAL'
                ? Math.min(balance, fixedEqualPmt - interest)
                : Math.min(balance, fixedPrincipalPart);
        const installment = interest + principalPart;

        const insuranceActive = params.insuranceLastMonth === undefined || m <= params.insuranceLastMonth;
        let monthlyFees = insuranceActive ? (params.monthlyFixedInsurance ?? 0) : 0;
        const bi = params.balanceInsurance;
        if (bi) {
            const recalcNow =
                bi.recalcEvery === 1 || (m >= bi.firstRecalcMonth && (m - bi.firstRecalcMonth) % 12 === 0);
            if (recalcNow) balancePremium = balance * bi.monthlyPct;
            if (insuranceActive) monthlyFees += balancePremium;
        }
        if (insuranceActive && params.lifeInsMonthlyPct && m >= startMonthlyLifeInsFromMonth && m <= lifeInsLastMonth) {
            monthlyFees += balance * params.lifeInsMonthlyPct;
        }
        if (params.accountMonthlyFee) {
            monthlyFees += params.accountMonthlyFee;
        }

        if (m === 1) {
            firstMonthInstallment = installment;
            firstMonthFees = monthlyFees;
        }

        totalInterest += interest;
        totalInsuranceAndFees += monthlyFees;
        monthlyCosts.push(interest + monthlyFees);
        schedule.push({
            month: m,
            payment: roundToCents(installment + monthlyFees),
            cumulativeCost: roundToCents(totalInterest + totalInsuranceAndFees),
        });
        const overpayment = params.monthlyOverpayment
            ? Math.min(params.monthlyOverpayment, Math.max(0, balance - principalPart))
            : 0;
        balance = Math.max(0, balance - principalPart - overpayment);
        if (balance <= 0.005 && payoffMonth === null) payoffMonth = m;
        // Banks recalculate the installment after an overpayment (same end date, lower installment).
        const termLeft = params.months - m;
        if (overpayment > 0 && balance > 0.005 && termLeft > 0) {
            if (params.installmentType === 'EQUAL') fixedEqualPmt = calcEqualInstallment(balance, activeRate, termLeft);
            else fixedPrincipalPart = balance / termLeft;
        }
    }

    return {
        firstMonthInstallment,
        firstMonthFees,
        totalInterest,
        totalInsuranceAndFees,
        totalInterestAndFees: totalInterest + totalInsuranceAndFees,
        monthlyCosts,
        schedule,
        payoffMonth,
    };
}

/**
 * "Golden middle" strategy: take the lower installment of the new loan but keep paying the old
 * amount, overpaying the difference. Returns how much sooner the loan is repaid.
 */
function simulateGoldenMiddle(params: {
    principal: number;
    months: number;
    newAnnualRate: number;
    targetMonthlyPayment: number;
}) {
    const r = params.newAnnualRate / 12;
    const standardPmt = calcEqualInstallment(params.principal, params.newAnnualRate, params.months);
    if (params.targetMonthlyPayment <= standardPmt + 10) {
        return { monthsSaved: 0, totalInterestSaved: 0 };
    }

    let balStd = params.principal;
    let interestStd = 0;
    for (let m = 1; m <= params.months && balStd > 0.01; m++) {
        const intr = balStd * r;
        const prin = Math.min(balStd, standardPmt - intr);
        interestStd += intr;
        balStd -= prin;
    }

    let balFast = params.principal;
    let interestFast = 0;
    let actualMonths = 0;
    for (let m = 1; m <= params.months && balFast > 0.01; m++) {
        actualMonths = m;
        const intr = balFast * r;
        const prin = Math.min(balFast, params.targetMonthlyPayment - intr);
        if (prin <= 0) break;
        interestFast += intr;
        balFast -= prin;
    }

    return {
        monthsSaved: Math.max(0, params.months - actualMonths),
        totalInterestSaved: Math.max(0, interestStd - interestFast),
    };
}

type EligibilityCheck =
    | { eligible: true; termMonths: number; warnings: OfferWarning[] }
    | { eligible: false; reason: RejectionReason };

function sameBank(a: string, b: string): boolean {
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s*\(.*\)\s*/g, '');
    return norm(a) === norm(b);
}

function checkEligibility(offer: BankOffer, input: UserLoanInput, ltv: number, today: string): EligibilityCheck {
    if (offer.valid_until && offer.valid_until < today) {
        return { eligible: false, reason: { code: 'OFFER_EXPIRED', validUntil: offer.valid_until } };
    }

    const isCurrentBank = sameBank(offer.bank_name, input.currentBank);
    if (isCurrentBank && offer.new_clients_only !== false) {
        return { eligible: false, reason: { code: 'SAME_BANK_NOT_ELIGIBLE' } };
    }

    // KNF Recommendation S: a fixed-rate loan can only be refinanced into another fixed-rate loan.
    if (input.currentRateType === 'FIXED' && offer.rate_type === 'VARIABLE') {
        return { eligible: false, reason: { code: 'FIXED_TO_VARIABLE_NOT_ALLOWED' } };
    }

    if (ltv > offer.max_ltv + 0.0001 || ltv < offer.min_ltv) {
        return {
            eligible: false,
            reason: { code: 'LTV_OUT_OF_RANGE', ltv, minLtv: offer.min_ltv, maxLtv: offer.max_ltv },
        };
    }

    if (
        input.remainingPrincipal < offer.min_loan_amount ||
        input.remainingPrincipal > offer.max_loan_amount
    ) {
        return {
            eligible: false,
            reason: {
                code: 'LOAN_AMOUNT_OUT_OF_RANGE',
                minAmount: offer.min_loan_amount,
                maxAmount: offer.max_loan_amount,
            },
        };
    }

    if (offer.requirements?.requires_eco_home && !input.isEcoHome) {
        return { eligible: false, reason: { code: 'REQUIRES_ECO_HOME' } };
    }

    const minInflow = offer.requirements?.min_monthly_inflow;
    if (minInflow && input.monthlyNetIncome < minInflow) {
        return { eligible: false, reason: { code: 'MIN_MONTHLY_INFLOW', minInflow } };
    }

    if (input.incomeSource === 'JDG' && offer.requirements?.accepts_jdg === false) {
        return { eligible: false, reason: { code: 'JDG_NOT_ACCEPTED' } };
    }

    const warnings: OfferWarning[] = [];
    let termMonths = input.remainingMonths;

    // Banks cap the oldest borrower's age at the last installment. Instead of rejecting the offer,
    // simulate it with the repayment term shortened to fit the limit.
    if (input.oldestBorrowerAge !== undefined) {
        const maxAge = offer.max_borrower_age_at_end ?? DEFAULT_MAX_BORROWER_AGE_AT_END;
        const maxTermMonths = (maxAge - input.oldestBorrowerAge) * 12;
        if (maxTermMonths < MIN_REFINANCE_TERM_MONTHS) {
            return { eligible: false, reason: { code: 'BORROWER_AGE_LIMIT', maxAge } };
        }
        if (maxTermMonths < termMonths) {
            termMonths = maxTermMonths;
            warnings.push({ code: 'TERM_SHORTENED_FOR_AGE', termMonths, maxAge });
        }
    }

    const requiredAccountMonths = offer.requirements?.requires_existing_ror_months;
    if (requiredAccountMonths) {
        warnings.push({ code: 'REQUIRES_EXISTING_ACCOUNT', months: requiredAccountMonths });
    }
    if (isCurrentBank) {
        warnings.push({ code: 'SAME_BANK_AS_CURRENT' });
    }
    const jdgMonths = offer.requirements?.accepts_jdg_months;
    if (input.incomeSource === 'JDG' && jdgMonths) {
        warnings.push({ code: 'JDG_MIN_MONTHS', months: jdgMonths });
    }
    if (offer.data_confidence && offer.data_confidence !== 'official') {
        warnings.push({ code: 'PARTLY_ESTIMATED_DATA' });
    }

    return { eligible: true, termMonths, warnings };
}

/** Above this share of the net gain coming from insurance/fees, the gain counts as insurance-driven. */
export const INSURANCE_DRIVEN_SHARE = 0.5;

function scoreVerdict(bestOffer: OfferSimulation | null): { verdict: Verdict; auditScore: number } {
    if (!bestOffer) return { verdict: 'NOT_WORTH_IT', auditScore: 2.5 };

    const breakEven = bestOffer.breakEvenMonths ?? 99;
    // A gain mostly from insurance is real but less certain (the current premium can often be cut without
    // switching), so it never earns the top verdict on its own.
    const insuranceDriven = bestOffer.warnings.some((w) => w.code === 'SAVINGS_MAINLY_FROM_INSURANCE');
    // A 5-year gain that turns into a loss over the whole term is not a clear win either.
    const lifetimeLoss = bestOffer.warnings.some((w) => w.code === 'LIFETIME_LOSS');
    if (bestOffer.netSavings5Y >= 15000 && breakEven <= 12 && !insuranceDriven && !lifetimeLoss) {
        return {
            verdict: 'STRONGLY_RECOMMENDED',
            auditScore: Math.min(9.9, Number((7.5 + bestOffer.netSavings5Y / 20000).toFixed(1))),
        };
    }
    if (bestOffer.netSavings5Y >= 4000 && breakEven <= 24) {
        return {
            verdict: 'WORTH_CONSIDERING',
            auditScore: Math.min(7.4, Number((5.5 + bestOffer.netSavings5Y / 10000).toFixed(1))),
        };
    }
    return {
        verdict: 'NOT_WORTH_IT',
        auditScore: Math.min(5.4, Math.max(1.5, Number((3.5 + bestOffer.netSavings5Y / 5000).toFixed(1)))),
    };
}

/**
 * Ranks by 5-year net savings; among offers within LIFETIME_TIE_BREAK_PLN of the leader, the one
 * that is cheapest over the whole remaining term goes first.
 */
function rankOffers(offers: OfferSimulation[]): OfferSimulation[] {
    const sorted = [...offers].sort((a, b) => b.netSavings5Y - a.netSavings5Y);
    if (sorted.length < 2) return sorted;
    const leader5y = sorted[0].netSavings5Y;
    const contenders = sorted.filter((o) => leader5y - o.netSavings5Y < LIFETIME_TIE_BREAK_PLN);
    const winner = contenders.reduce((best, o) => (o.netSavingsLifetime > best.netSavingsLifetime ? o : best));
    return [winner, ...sorted.filter((o) => o !== winner)];
}

export function runRefinanceAudit(
    input: UserLoanInput,
    offers: BankOffer[],
    options: AuditOptions = {}
): AuditResult {
    const referenceRates = { ...DEFAULT_REFERENCE_RATES, ...options.referenceRates };
    const today = isoDay(input.referenceDate);

    // Current loan after its fixed period: contract margin + its index when known, market estimate otherwise.
    const hasContractMargin = input.currentMargin !== undefined;
    const currentPostFixedRate = hasContractMargin
        ? referenceRates[input.currentReferenceIndex ?? 'WIBOR_6M'] + (input.currentMargin as number)
        : (options.postFixedRate ?? DEFAULT_POST_FIXED_RATE);

    const ltv = input.propertyValue > 0 ? input.remainingPrincipal / input.propertyValue : 1;
    const monthsUntilFixedEnds =
        input.currentRateType === 'FIXED'
            ? calcMonthsBetween(input.referenceDate, input.fixedRateEndDate)
            : null;
    const resetMonth =
        monthsUntilFixedEnds !== null && monthsUntilFixedEnds < input.remainingMonths ? monthsUntilFixedEnds : null;

    const assumptions: AuditAssumption[] = [
        { code: 'CREDITWORTHINESS_NOT_VERIFIED' },
        { code: 'PROPERTY_INSURANCE_EXCLUDED' },
        { code: 'BRIDGE_INSURANCE_EXCLUDED' },
    ];
    if (input.monthlyOverpayment) {
        // Filled in below once the current loan's payoff month is known.
        assumptions.push({ code: 'MONTHLY_OVERPAYMENT', amount: input.monthlyOverpayment, payoffMonths: null });
    }
    if (input.currentInsurancePctMonthly) {
        assumptions.push({
            code: 'CURRENT_INSURANCE_BALANCE_BASED',
            monthlyPct: input.currentInsurancePctMonthly,
            recalcMonth: input.currentInsuranceRecalcMonth ?? null,
        });
    }
    if (input.currentRateType === 'VARIABLE') {
        assumptions.push({ code: 'CURRENT_VARIABLE_RATE_HELD_CONSTANT' });
    } else if (monthsUntilFixedEnds === null) {
        assumptions.push({ code: 'FIXED_END_DATE_UNKNOWN' });
    } else if (monthsUntilFixedEnds < SIMULATION_HORIZON_MONTHS) {
        assumptions.push({
            code: 'CURRENT_RATE_RESETS',
            monthsUntilReset: monthsUntilFixedEnds,
            postFixedRate: currentPostFixedRate,
            basis: hasContractMargin ? 'CONTRACT_MARGIN' : 'MARKET_ESTIMATE',
        });
    }

    const currentParams: ScheduleParams = {
        principal: input.remainingPrincipal,
        months: input.remainingMonths,
        annualRate: input.currentInterestRate,
        rateChangeAfterMonth: resetMonth,
        postChangeAnnualRate: currentPostFixedRate,
        installmentType: input.installmentType,
        ...currentInsuranceParams(input, today),
        monthlyOverpayment: input.monthlyOverpayment,
    };
    // 1. Current loan: 5-year view (chart, verdict) and whole remaining term (long-term comparison).
    const currentSim = simulateSchedule(currentParams);
    // Whole-term view: with an unknown end date, assume the typical 5-year fixed period rather than
    // today's fixed rate for decades (Recommendation S fixes rates for at least 5 years).
    const lifetimeResetMonth =
        resetMonth ??
        (input.currentRateType === 'FIXED' && monthsUntilFixedEnds === null && input.remainingMonths > SIMULATION_HORIZON_MONTHS
            ? SIMULATION_HORIZON_MONTHS
            : null);
    // We do not know how long the current insurance lasts, so in the whole-term view insurance is counted
    // for the first 5 years on both sides (the same window as the 5-year comparison).
    const currentLifetime = simulateSchedule({
        ...currentParams,
        rateChangeAfterMonth: lifetimeResetMonth,
        horizonMonths: input.remainingMonths,
        insuranceLastMonth: SIMULATION_HORIZON_MONTHS,
    });

    const overpaymentAssumption = assumptions.find((a) => a.code === 'MONTHLY_OVERPAYMENT');
    if (overpaymentAssumption && overpaymentAssumption.code === 'MONTHLY_OVERPAYMENT') {
        overpaymentAssumption.payoffMonths = currentLifetime.payoffMonth;
    }

    const baseResult = {
        ltv,
        currentFirstMonthInstallment: currentSim.firstMonthInstallment,
        currentFirstMonthTotalOutflow: currentSim.firstMonthInstallment + currentSim.firstMonthFees,
        currentTotalInterestAndFees5Y: currentSim.totalInterestAndFees,
        currentTotalInterestAndFeesLifetime: currentLifetime.totalInterestAndFees,
        currentSchedule: [{ month: 0, payment: 0, cumulativeCost: 0 }, ...currentSim.schedule],
        monthsUntilFixedEnds,
    };

    // Guardrail: loans with government subsidies lose the subsidy when moved to another bank.
    if (input.hasGovernmentSubsidies) {
        return {
            ...baseResult,
            verdict: 'SUBSIDY_BLOCKED',
            auditScore: 1.0,
            bestOffer: null,
            rankedOffers: [],
            longTermAlternative: null,
            rejections: [],
            assumptions,
        };
    }

    // 2. Eligibility filtering (validity, same bank, KNF rule, LTV, amount, eco home, income, age).
    const rejections: OfferRejection[] = [];
    const eligible: { offer: BankOffer; termMonths: number; warnings: OfferWarning[] }[] = [];
    for (const offer of offers) {
        if (!offer.is_active) continue;
        const check = checkEligibility(offer, input, ltv, today);
        if (check.eligible) {
            eligible.push({ offer, termMonths: check.termMonths, warnings: check.warnings });
        } else {
            rejections.push({ bankName: offer.bank_name, offerName: offer.offer_name, reason: check.reason });
        }
    }

    // 3. Simulate every eligible offer.
    const simulated: OfferSimulation[] = eligible.map(({ offer, termMonths, warnings }) => {
        const fixedMonths = FIXED_PERIOD_MONTHS[offer.rate_type];
        const indexAfter = (offer.reference_index_after ?? 'POLSTR_1M') as ReferenceIndex;
        const rateAfterFixed =
            offer.rate_type === 'VARIABLE' || offer.margin_after_fixed === null
                ? offer.nominal_rate
                : (referenceRates[indexAfter] ?? referenceRates.POLSTR_1M) + offer.margin_after_fixed;

        const offerParams: ScheduleParams = {
            principal: input.remainingPrincipal,
            months: termMonths,
            annualRate: offer.nominal_rate,
            rateChangeAfterMonth: fixedMonths > 0 && fixedMonths < termMonths ? fixedMonths : null,
            postChangeAnnualRate: rateAfterFixed,
            installmentType: input.installmentType,
            lifeInsFirstYearPct: offer.life_ins_first_year_pct,
            lifeInsMonthlyPct: offer.life_ins_monthly_pct,
            lifeInsRequiredMonths: offer.life_ins_required_months,
            accountMonthlyFee: offer.account_monthly_fee,
            monthlyOverpayment: input.monthlyOverpayment,
        };
        const newSim = simulateSchedule(offerParams);
        const newLifetime = simulateSchedule({
            ...offerParams,
            horizonMonths: termMonths,
            insuranceLastMonth: SIMULATION_HORIZON_MONTHS,
        });

        const valuationFee =
            input.propertyType === 'HOUSE' ? offer.valuation_fee_house : offer.valuation_fee_flat;
        const newBankCommission = input.remainingPrincipal * offer.commission_pct;
        const oldBankExitFee = input.remainingPrincipal * input.currentEarlyRepaymentFeePct;
        const firstYearLifeInsUpfront = input.remainingPrincipal * offer.life_ins_first_year_pct;
        const scaledBonus = offer.cashback_per_100k_pln
            ? Math.floor(input.remainingPrincipal / 100_000) * offer.cashback_per_100k_pln
            : 0;
        const cashbackBonus =
            offer.cashback_bonus_pln +
            (offer.cashback_cap_pln ? Math.min(offer.cashback_cap_pln, scaledBonus) : scaledBonus);

        // No Math.max(0, ...): a cashback bonus larger than the costs makes switching cost negative.
        const switchingCostTotal =
            valuationFee +
            COURT_AND_PCC_FEE_PLN +
            newBankCommission +
            oldBankExitFee +
            firstYearLifeInsUpfront -
            cashbackBonus;

        const firstMonthTotalOutflow = newSim.firstMonthInstallment + newSim.firstMonthFees;
        const monthlySavingFirstMonth = baseResult.currentFirstMonthTotalOutflow - firstMonthTotalOutflow;

        const netSavings5Y = currentSim.totalInterestAndFees - newSim.totalInterestAndFees - switchingCostTotal;
        const interestSavings5Y = currentSim.totalInterest - newSim.totalInterest;
        const insuranceSavings5Y = currentSim.totalInsuranceAndFees - newSim.totalInsuranceAndFees;
        // Insurance savings are less certain than a contractual rate: the current premium may be
        // recalculated, cancelled or renegotiated without switching banks.
        const offerWarnings: OfferWarning[] =
            netSavings5Y > 0 && insuranceSavings5Y > netSavings5Y * INSURANCE_DRIVEN_SHARE
                ? [...warnings, { code: 'SAVINGS_MAINLY_FROM_INSURANCE', insuranceSavings: insuranceSavings5Y, interestSavings: interestSavings5Y }]
                : [...warnings];
        if (input.monthlyOverpayment && offer.rate_type !== 'VARIABLE') {
            offerWarnings.push({ code: 'OVERPAYMENT_FEE_RISK' });
        }
        const netSavingsLifetime =
            currentLifetime.totalInterestAndFees - newLifetime.totalInterestAndFees - switchingCostTotal;
        if (netSavings5Y > 0 && netSavingsLifetime <= -LIFETIME_LOSS_MIN_PLN) {
            offerWarnings.push({ code: 'LIFETIME_LOSS', lifetimeLoss: -netSavingsLifetime });
        }

        // Break-even: first month in which cumulative cost savings (interest + insurance + fees, i.e. the
        // same basis as netSavings5Y) cover the switching cost. Principal repayment is not a cost, so a
        // shorter term with a higher installment is not penalised.
        const len = Math.min(currentSim.monthlyCosts.length, newSim.monthlyCosts.length);
        let breakEvenMonths: number | null = null;
        if (switchingCostTotal <= 0 && len > 0 && currentSim.monthlyCosts[0] >= newSim.monthlyCosts[0]) {
            breakEvenMonths = 0;
        } else {
            let cumulativeSaving = -switchingCostTotal;
            for (let m = 0; m < len; m++) {
                cumulativeSaving += currentSim.monthlyCosts[m] - newSim.monthlyCosts[m];
                if (cumulativeSaving >= 0) {
                    breakEvenMonths = m + 1;
                    break;
                }
            }
        }

        const schedule: MonthlyPoint[] = [
            { month: 0, payment: 0, cumulativeCost: roundToCents(switchingCostTotal) },
            ...newSim.schedule.map((p) => ({
                ...p,
                cumulativeCost: roundToCents(p.cumulativeCost + switchingCostTotal),
            })),
        ];

        const golden =
            input.installmentType === 'EQUAL'
                ? simulateGoldenMiddle({
                      principal: input.remainingPrincipal,
                      months: termMonths,
                      newAnnualRate: offer.nominal_rate,
                      targetMonthlyPayment: currentSim.firstMonthInstallment,
                  })
                : { monthsSaved: 0, totalInterestSaved: 0 };

        return {
            offerId: offer.id,
            bankName: offer.bank_name,
            offerName: offer.offer_name,
            rateType: offer.rate_type,
            nominalRate: offer.nominal_rate,
            referenceIndexAfter: indexAfter,
            marginAfterFixed: offer.margin_after_fixed,
            rateAfterFixed,
            termMonths,
            firstMonthInstallment: newSim.firstMonthInstallment,
            firstMonthInsuranceAndFees: newSim.firstMonthFees,
            firstMonthTotalOutflow,
            monthlySavingFirstMonth,
            switchingCostTotal,
            switchingCostBreakdown: {
                valuationFee,
                courtAndTaxFee: COURT_AND_PCC_FEE_PLN,
                newBankCommission,
                oldBankExitFee,
                firstYearLifeInsUpfront,
                cashbackBonus,
            },
            breakEvenMonths,
            netSavings5Y,
            interestSavings5Y,
            insuranceSavings5Y,
            totalInterestAndFees5Y: newSim.totalInterestAndFees,
            netSavingsLifetime,
            totalInterestAndFeesLifetime: newLifetime.totalInterestAndFees,
            goldenMiddleMonthsSaved: golden.monthsSaved,
            goldenMiddleTotalInterestSaved: golden.totalInterestSaved,
            notesForUser: offer.notes_for_user,
            warnings: offerWarnings,
            verifiedAt: offer.verified_at ?? null,
            sourceName: offer.source_name ?? null,
            sourceUrl: offer.source_url ?? null,
            dataConfidence: offer.data_confidence ?? 'estimate',
            schedule,
        };
    });

    const rankedOffers = rankOffers(simulated);

    if (rankedOffers.some((o) => o.rateType === 'VARIABLE')) {
        assumptions.push({ code: 'VARIABLE_OFFERS_HELD_CONSTANT' });
    }
    if (rankedOffers.length > 0) {
        assumptions.push({ code: 'LIFETIME_INDEX_HELD_CONSTANT', polstr: referenceRates.POLSTR_1M });
    }

    const bestOffer = rankedOffers[0] ?? null;

    let longTermAlternative: AuditResult['longTermAlternative'] = null;
    if (bestOffer) {
        const cheapestLongTerm = rankedOffers.reduce((a, o) => (o.netSavingsLifetime > a.netSavingsLifetime ? o : a));
        const extra = cheapestLongTerm.netSavingsLifetime - bestOffer.netSavingsLifetime;
        if (cheapestLongTerm !== bestOffer && extra >= LONG_TERM_ALTERNATIVE_MIN_PLN) {
            longTermAlternative = { offerId: cheapestLongTerm.offerId, extraLifetimeSavings: extra };
        }
    }

    // 4. Verdict and 1-10 score.
    const { verdict, auditScore } = scoreVerdict(bestOffer);

    return {
        ...baseResult,
        verdict,
        auditScore,
        bestOffer,
        rankedOffers,
        longTermAlternative,
        rejections,
        assumptions,
    };
}
