export type OfferRateType = 'FIXED_5Y' | 'FIXED_7Y' | 'FIXED_10Y' | 'VARIABLE';
export type InstallmentType = 'EQUAL' | 'DECREASING';
export type IncomeSource = 'UOP' | 'JDG';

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
    min_ltv: number;
    max_ltv: number;
    min_loan_amount: number;
    max_loan_amount: number;
    valuation_fee_flat: number;
    valuation_fee_house: number;
    life_ins_first_year_pct: number;
    life_ins_monthly_pct: number;
    life_ins_required_months: number;
    property_ins_monthly_pct: number;
    account_monthly_fee: number;
    max_borrower_age_at_end?: number | null; // bank-specific, usually 70 or 75
    requirements: {
        requires_eco_home?: boolean;
        requires_salary_transfer?: boolean;
        min_monthly_inflow?: number;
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
    hasGovernmentSubsidies?: boolean; // e.g. "Bezpieczny Kredyt 2%" / "MdM"
    oldestBorrowerAge?: number;
    installmentType: InstallmentType;
    currentEarlyRepaymentFeePct: number; // e.g. 0.00 or 0.03
    currentMonthlyInsurance: number; // PLN per month
    propertyValue: number;
    propertyType: 'APARTMENT' | 'HOUSE';
    isEcoHome: boolean;
    incomeSource: IncomeSource;
    monthlyNetIncome: number;
    referenceDate?: string; // optional base date for tests (defaults to today)
}

export interface AuditOptions {
    /** Market rate assumed for the current loan once its fixed-rate period ends. */
    postFixedRate?: number;
}

export type RejectionReason =
    | { code: 'FIXED_TO_VARIABLE_NOT_ALLOWED' }
    | { code: 'LTV_OUT_OF_RANGE'; ltv: number; maxLtv: number }
    | { code: 'BORROWER_AGE_LIMIT'; maxAge: number }
    | { code: 'LOAN_AMOUNT_OUT_OF_RANGE'; minAmount: number; maxAmount: number }
    | { code: 'REQUIRES_ECO_HOME' }
    | { code: 'MIN_MONTHLY_INFLOW'; minInflow: number };

export interface OfferRejection {
    bankName: string;
    offerName: string;
    reason: RejectionReason;
}

export type OfferWarning =
    | { code: 'REQUIRES_EXISTING_ACCOUNT'; months: number }
    | { code: 'SAME_BANK_AS_CURRENT' }
    | { code: 'TERM_SHORTENED_FOR_AGE'; termMonths: number; maxAge: number };

export type AuditAssumption =
    | { code: 'CREDITWORTHINESS_NOT_VERIFIED' }
    | { code: 'CURRENT_VARIABLE_RATE_HELD_CONSTANT' }
    | { code: 'FIXED_END_DATE_UNKNOWN' }
    | { code: 'CURRENT_RATE_RESETS'; monthsUntilReset: number; postFixedRate: number }
    | { code: 'VARIABLE_OFFERS_HELD_CONSTANT' };

export type Verdict = 'STRONGLY_RECOMMENDED' | 'WORTH_CONSIDERING' | 'NOT_WORTH_IT' | 'SUBSIDY_BLOCKED';

export interface OfferSimulation {
    offerId: string;
    bankName: string;
    offerName: string;
    rateType: OfferRateType;
    nominalRate: number;
    referenceIndexAfter: string;
    marginAfterFixed: number | null;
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
    totalInterestAndFees5Y: number;
    goldenMiddleMonthsSaved: number;
    goldenMiddleTotalInterestSaved: number;
    notesForUser: string | null;
    warnings: OfferWarning[];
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
    /** Month 0 = nothing spent yet; months 1-60 the current loan's simulated schedule. */
    currentSchedule: MonthlyPoint[];
    monthsUntilFixedEnds: number | null;
    verdict: Verdict;
    auditScore: number; // 1.0 - 10.0
    bestOffer: OfferSimulation | null;
    rankedOffers: OfferSimulation[];
    rejections: OfferRejection[];
    assumptions: AuditAssumption[];
}

/** 200 PLN new mortgage entry + 100 PLN old mortgage removal + 19 PLN PCC-3 tax. */
export const COURT_AND_PCC_FEE_PLN = 319;
/** Fallback when no market assumption is configured: WIBOR 6M ~3.98% + average margin ~1.90%. */
export const DEFAULT_POST_FIXED_RATE = 0.0588;
export const DEFAULT_MAX_BORROWER_AGE_AT_END = 75;
/** Shortest repayment term we still consider a realistic refinancing. */
export const MIN_REFINANCE_TERM_MONTHS = 12;
const SIMULATION_HORIZON_MONTHS = 60;
/** "Ending soon" threshold used by the UI to highlight the fixed-rate reset. */
export const FIXED_RATE_ENDING_SOON_MONTHS = 6;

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

function simulate5YearSchedule(params: {
    principal: number;
    months: number;
    annualRate: number;
    rateChangeAfterMonth?: number | null;
    postChangeAnnualRate?: number;
    installmentType: InstallmentType;
    monthlyFixedInsurance?: number;
    lifeInsFirstYearPct?: number;
    lifeInsMonthlyPct?: number;
    lifeInsRequiredMonths?: number;
    propertyInsMonthlyPct?: number;
    accountMonthlyFee?: number;
}) {
    const horizon = Math.min(SIMULATION_HORIZON_MONTHS, params.months);
    let balance = params.principal;
    let activeRate = params.annualRate;
    let fixedEqualPmt =
        params.installmentType === 'EQUAL'
            ? calcEqualInstallment(params.principal, activeRate, params.months)
            : 0;
    const fixedPrincipalPart =
        params.installmentType === 'DECREASING' ? params.principal / params.months : 0;

    // When the first-year life insurance premium is paid upfront, the monthly premium starts in month 13.
    const startMonthlyLifeInsFromMonth =
        params.lifeInsFirstYearPct && params.lifeInsFirstYearPct > 0 ? 13 : 1;

    let totalInterest = 0;
    let totalInsuranceAndFees = 0;
    let firstMonthInstallment = 0;
    let firstMonthFees = 0;
    /** Interest + insurance + fees per month: money that is lost, unlike principal repayment. */
    const monthlyCosts: number[] = [];
    const schedule: MonthlyPoint[] = [];

    for (let m = 1; m <= horizon; m++) {
        // Rate reset once the current fixed-rate period ends.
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

        let monthlyFees = params.monthlyFixedInsurance ?? 0;
        if (
            params.lifeInsMonthlyPct &&
            m >= startMonthlyLifeInsFromMonth &&
            (!params.lifeInsRequiredMonths || m <= params.lifeInsRequiredMonths)
        ) {
            monthlyFees += balance * params.lifeInsMonthlyPct;
        }
        if (params.propertyInsMonthlyPct) {
            monthlyFees += balance * params.propertyInsMonthlyPct;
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
        balance = Math.max(0, balance - principalPart);
    }

    return {
        firstMonthInstallment,
        firstMonthFees,
        totalInterestAndFees5Y: totalInterest + totalInsuranceAndFees,
        monthlyCosts,
        schedule,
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

function checkEligibility(offer: BankOffer, input: UserLoanInput, ltv: number): EligibilityCheck {
    // KNF Recommendation S: a fixed-rate loan can only be refinanced into another fixed-rate loan.
    if (input.currentRateType === 'FIXED' && offer.rate_type === 'VARIABLE') {
        return { eligible: false, reason: { code: 'FIXED_TO_VARIABLE_NOT_ALLOWED' } };
    }

    if (ltv > offer.max_ltv + 0.0001 || ltv < offer.min_ltv) {
        return { eligible: false, reason: { code: 'LTV_OUT_OF_RANGE', ltv, maxLtv: offer.max_ltv } };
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
    if (offer.bank_name.trim().toLowerCase() === input.currentBank.trim().toLowerCase()) {
        warnings.push({ code: 'SAME_BANK_AS_CURRENT' });
    }

    return { eligible: true, termMonths, warnings };
}

function scoreVerdict(bestOffer: OfferSimulation | null): { verdict: Verdict; auditScore: number } {
    if (!bestOffer) return { verdict: 'NOT_WORTH_IT', auditScore: 2.5 };

    const breakEven = bestOffer.breakEvenMonths ?? 99;
    if (bestOffer.netSavings5Y >= 15000 && breakEven <= 12) {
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

export function runRefinanceAudit(
    input: UserLoanInput,
    offers: BankOffer[],
    options: AuditOptions = {}
): AuditResult {
    const postFixedRate = options.postFixedRate ?? DEFAULT_POST_FIXED_RATE;
    const ltv = input.propertyValue > 0 ? input.remainingPrincipal / input.propertyValue : 1;
    const monthsUntilFixedEnds =
        input.currentRateType === 'FIXED'
            ? calcMonthsBetween(input.referenceDate, input.fixedRateEndDate)
            : null;
    const rateResetsWithinHorizon =
        monthsUntilFixedEnds !== null && monthsUntilFixedEnds < SIMULATION_HORIZON_MONTHS;

    const assumptions: AuditAssumption[] = [{ code: 'CREDITWORTHINESS_NOT_VERIFIED' }];
    if (input.currentRateType === 'VARIABLE') {
        assumptions.push({ code: 'CURRENT_VARIABLE_RATE_HELD_CONSTANT' });
    } else if (monthsUntilFixedEnds === null) {
        assumptions.push({ code: 'FIXED_END_DATE_UNKNOWN' });
    } else if (rateResetsWithinHorizon) {
        assumptions.push({
            code: 'CURRENT_RATE_RESETS',
            monthsUntilReset: monthsUntilFixedEnds,
            postFixedRate,
        });
    }

    // 1. Current loan, including the rate reset when the current fixed period ends within 5 years.
    const currentSim = simulate5YearSchedule({
        principal: input.remainingPrincipal,
        months: input.remainingMonths,
        annualRate: input.currentInterestRate,
        rateChangeAfterMonth: rateResetsWithinHorizon ? monthsUntilFixedEnds : null,
        postChangeAnnualRate: postFixedRate,
        installmentType: input.installmentType,
        monthlyFixedInsurance: input.currentMonthlyInsurance,
    });

    const baseResult = {
        ltv,
        currentFirstMonthInstallment: currentSim.firstMonthInstallment,
        currentFirstMonthTotalOutflow: currentSim.firstMonthInstallment + currentSim.firstMonthFees,
        currentTotalInterestAndFees5Y: currentSim.totalInterestAndFees5Y,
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
            rejections: [],
            assumptions,
        };
    }

    // 2. Eligibility filtering (KNF rule, LTV, amount, eco home, income, borrower age).
    const rejections: OfferRejection[] = [];
    const eligible: { offer: BankOffer; termMonths: number; warnings: OfferWarning[] }[] = [];
    for (const offer of offers) {
        if (!offer.is_active) continue;
        const check = checkEligibility(offer, input, ltv);
        if (check.eligible) {
            eligible.push({ offer, termMonths: check.termMonths, warnings: check.warnings });
        } else {
            rejections.push({ bankName: offer.bank_name, offerName: offer.offer_name, reason: check.reason });
        }
    }

    // 3. Simulate every eligible offer.
    const rankedOffers: OfferSimulation[] = eligible
        .map(({ offer, termMonths, warnings }) => {
            const newSim = simulate5YearSchedule({
                principal: input.remainingPrincipal,
                months: termMonths,
                annualRate: offer.nominal_rate,
                installmentType: input.installmentType,
                lifeInsFirstYearPct: offer.life_ins_first_year_pct,
                lifeInsMonthlyPct: offer.life_ins_monthly_pct,
                lifeInsRequiredMonths: offer.life_ins_required_months,
                propertyInsMonthlyPct: offer.property_ins_monthly_pct,
                accountMonthlyFee: offer.account_monthly_fee,
            });

            const valuationFee =
                input.propertyType === 'HOUSE' ? offer.valuation_fee_house : offer.valuation_fee_flat;
            const newBankCommission = input.remainingPrincipal * offer.commission_pct;
            const oldBankExitFee = input.remainingPrincipal * input.currentEarlyRepaymentFeePct;
            const firstYearLifeInsUpfront = input.remainingPrincipal * offer.life_ins_first_year_pct;
            const cashbackBonus = offer.cashback_bonus_pln;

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

            const grossSavings5Y = currentSim.totalInterestAndFees5Y - newSim.totalInterestAndFees5Y;
            const netSavings5Y = grossSavings5Y - switchingCostTotal;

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
                referenceIndexAfter: offer.reference_index_after ?? 'POLSTR_1M',
                marginAfterFixed: offer.margin_after_fixed,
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
                totalInterestAndFees5Y: newSim.totalInterestAndFees5Y,
                goldenMiddleMonthsSaved: golden.monthsSaved,
                goldenMiddleTotalInterestSaved: golden.totalInterestSaved,
                notesForUser: offer.notes_for_user,
                warnings,
                schedule,
            };
        })
        .sort((a, b) => b.netSavings5Y - a.netSavings5Y);

    if (rankedOffers.some((o) => o.rateType === 'VARIABLE')) {
        assumptions.push({ code: 'VARIABLE_OFFERS_HELD_CONSTANT' });
    }

    const bestOffer = rankedOffers[0] ?? null;

    // 4. Verdict and 1-10 score.
    const { verdict, auditScore } = scoreVerdict(bestOffer);

    return {
        ...baseResult,
        verdict,
        auditScore,
        bestOffer,
        rankedOffers,
        rejections,
        assumptions,
    };
}
