export interface BankOffer {
    id: string;
    bank_name: string;
    offer_name: string;
    is_active: boolean;
    rate_type: 'FIXED_5Y' | 'FIXED_7Y' | 'FIXED_10Y' | 'VARIABLE';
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
    currentInterestRate: number; // np. 0.0803 dla 8.03%
    currentRateType: 'FIXED' | 'VARIABLE';
    installmentType: 'EQUAL' | 'DECREASING';
    currentEarlyRepaymentFeePct: number; // np. 0.00 lub 0.03
    currentMonthlyInsurance: number; // PLN/mies.
    propertyValue: number;
    propertyType: 'APARTMENT' | 'HOUSE';
    isEcoHome: boolean;
    incomeSource: 'UOP' | 'JDG';
    monthlyNetIncome: number;
}

export interface OfferSimulation {
    offerId: string;
    bankName: string;
    offerName: string;
    rateType: BankOffer['rate_type'];
    nominalRate: number;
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
    breakEvenMonths: number | null;
    netSavings5Y: number;
    totalInterestAndFees5Y: number;
    goldenMiddleMonthsSaved: number;
    goldenMiddleTotalInterestSaved: number;
    notesForUser: string | null;
    warnings: string[];
}

export interface AuditResult {
    ltv: number;
    currentFirstMonthInstallment: number;
    currentFirstMonthTotalOutflow: number;
    currentTotalInterestAndFees5Y: number;
    verdict: 'STRONGLY_RECOMMENDED' | 'WORTH_CONSIDERING' | 'NOT_WORTH_IT';
    verdictTitle: string;
    verdictExplanation: string;
    auditScore: number; // 1.0 - 10.0
    bestOffer: OfferSimulation | null;
    rankedOffers: OfferSimulation[];
    rejectedReasons: string[];
}

const COURT_AND_PCC_FEE_PLN = 319; // 200 zł wpis + 100 zł wykreślenie + 19 zł PCC-3

function calcEqualInstallment(principal: number, annualRate: number, months: number): number {
    if (months <= 0 || principal <= 0) return 0;
    const r = annualRate / 12;
    if (r === 0) return principal / months;
    return (principal * (r * Math.pow(1 + r, months))) / (Math.pow(1 + r, months) - 1);
}

function simulate5YearSchedule(params: {
    principal: number;
    months: number;
    annualRate: number;
    installmentType: 'EQUAL' | 'DECREASING';
    monthlyFixedInsurance?: number;
    lifeInsMonthlyPct?: number;
    lifeInsRequiredMonths?: number;
    propertyInsMonthlyPct?: number;
    accountMonthlyFee?: number;
}) {
    const horizon = Math.min(60, params.months);
    const r = params.annualRate / 12;
    let balance = params.principal;
    const fixedEqualPmt =
        params.installmentType === 'EQUAL'
            ? calcEqualInstallment(params.principal, params.annualRate, params.months)
            : 0;
    const fixedPrincipalPart =
        params.installmentType === 'DECREASING' ? params.principal / params.months : 0;

    let totalInterest = 0;
    let totalInsuranceAndFees = 0;
    let firstMonthInstallment = 0;
    let firstMonthFees = 0;

    for (let m = 1; m <= horizon; m++) {
        const interest = balance * r;
        const principalPart =
            params.installmentType === 'EQUAL'
                ? Math.min(balance, fixedEqualPmt - interest)
                : Math.min(balance, fixedPrincipalPart);
        const installment = interest + principalPart;

        let monthlyFees = params.monthlyFixedInsurance ?? 0;
        if (params.lifeInsMonthlyPct && (!params.lifeInsRequiredMonths || m <= params.lifeInsRequiredMonths)) {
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
        balance = Math.max(0, balance - principalPart);
    }

    return {
        firstMonthInstallment,
        firstMonthFees,
        totalInterestAndFees5Y: totalInterest + totalInsuranceAndFees,
    };
}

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

    // Standardowy koszt odsetek do końca okresu
    let balStd = params.principal;
    let interestStd = 0;
    for (let m = 1; m <= params.months && balStd > 0.01; m++) {
        const intr = balStd * r;
        const prin = Math.min(balStd, standardPmt - intr);
        interestStd += intr;
        balStd -= prin;
    }

    // Harmonogram z nadpłatą różnicą do poziomu starej raty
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

export function runRefinanceAudit(input: UserLoanInput, offers: BankOffer[]): AuditResult {
    const ltv = input.propertyValue > 0 ? input.remainingPrincipal / input.propertyValue : 1;
    const rejectedReasons: string[] = [];

    // 1. Symulacja obecnego kredytu (baza odniesienia na 60 mies.)
    const currentSim = simulate5YearSchedule({
        principal: input.remainingPrincipal,
        months: input.remainingMonths,
        annualRate: input.currentInterestRate,
        installmentType: input.installmentType,
        monthlyFixedInsurance: input.currentMonthlyInsurance,
    });

    const currentFirstMonthTotalOutflow =
        currentSim.firstMonthInstallment + currentSim.firstMonthFees;

    // 2. Filtrowanie ofert (Reguły KNF + LTV + Kwalifikacja)
    const eligibleOffers = offers.filter((offer) => {
        if (!offer.is_active) return false;

        // Reguła KNF (Rekomendacja S): Stałe -> tylko Stałe
        if (input.currentRateType === 'FIXED' && offer.rate_type === 'VARIABLE') {
            rejectedReasons.push(
                `${offer.bank_name} (${offer.offer_name}): odrzucono przez regułę KNF (brak możliwości przejścia ze stałej stopy na zmienną).`
            );
            return false;
        }

        if (ltv > offer.max_ltv + 0.0001 || ltv < offer.min_ltv) {
            rejectedReasons.push(
                `${offer.bank_name} (${offer.offer_name}): LTV ${(ltv * 100).toFixed(1)}% poza zakresem oferty (max ${(offer.max_ltv * 100).toFixed(0)}%).`
            );
            return false;
        }

        if (
            input.remainingPrincipal < offer.min_loan_amount ||
            input.remainingPrincipal > offer.max_loan_amount
        ) {
            rejectedReasons.push(
                `${offer.bank_name} (${offer.offer_name}): kwota kredytu poza zakresem oferty.`
            );
            return false;
        }

        if (offer.requirements?.requires_eco_home && !input.isEcoHome) {
            rejectedReasons.push(
                `${offer.bank_name} (${offer.offer_name}): wymaga domu/mieszkania energooszczędnego (EKO).`
            );
            return false;
        }

        if (
            offer.requirements?.min_monthly_inflow &&
            input.monthlyNetIncome < offer.requirements.min_monthly_inflow
        ) {
            rejectedReasons.push(
                `${offer.bank_name} (${offer.offer_name}): wymaga min. ${offer.requirements.min_monthly_inflow} zł wpływu miesięcznego.`
            );
            return false;
        }

        return true;
    });

    // 3. Symulacja każdej kwalifikującej się oferty
    const rankedOffers: OfferSimulation[] = eligibleOffers
        .map((offer) => {
            const newSim = simulate5YearSchedule({
                principal: input.remainingPrincipal,
                months: input.remainingMonths,
                annualRate: offer.nominal_rate,
                installmentType: input.installmentType,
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

            const switchingCostTotal = Math.max(
                0,
                valuationFee +
                COURT_AND_PCC_FEE_PLN +
                newBankCommission +
                oldBankExitFee +
                firstYearLifeInsUpfront -
                cashbackBonus
            );

            const firstMonthTotalOutflow = newSim.firstMonthInstallment + newSim.firstMonthFees;
            const monthlySavingFirstMonth = currentFirstMonthTotalOutflow - firstMonthTotalOutflow;

            const grossSavings5Y = currentSim.totalInterestAndFees5Y - newSim.totalInterestAndFees5Y;
            const netSavings5Y = grossSavings5Y - switchingCostTotal;

            const breakEvenMonths =
                monthlySavingFirstMonth > 0
                    ? Math.max(1, Math.ceil(switchingCostTotal / monthlySavingFirstMonth))
                    : null;

            const golden = simulateGoldenMiddle({
                principal: input.remainingPrincipal,
                months: input.remainingMonths,
                newAnnualRate: offer.nominal_rate,
                targetMonthlyPayment: currentSim.firstMonthInstallment,
            });

            const warnings: string[] = [];
            if (offer.requirements?.requires_existing_ror_months) {
                warnings.push(
                    `Wymaga posiadania ROR w ${offer.bank_name} od min. ${offer.requirements.requires_existing_ror_months} mies.`
                );
            }
            if (offer.bank_name.toLowerCase() === input.currentBank.trim().toLowerCase()) {
                warnings.push(
                    'To oferta Twojego obecnego banku — standardowo refinansowanie wymaga przeniesienia do innego banku lub negocjacji aneksu.'
                );
            }

            return {
                offerId: offer.id,
                bankName: offer.bank_name,
                offerName: offer.offer_name,
                rateType: offer.rate_type,
                nominalRate: offer.nominal_rate,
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
            };
        })
        // Sortowanie po najwyższym ZYSKU NETTO W 5 LAT (a nie samej stopie nominalnej!)
        .sort((a, b) => b.netSavings5Y - a.netSavings5Y);

    const bestOffer = rankedOffers[0] ?? null;

    // 4. Werdykt i ocena 1-10
    let verdict: AuditResult['verdict'] = 'NOT_WORTH_IT';
    let verdictTitle = 'NIE OPŁACA SIĘ REFINANSOWAĆ';
    let verdictExplanation =
        'Obecne warunki Twojego kredytu są na tyle dobre (lub pozostały kapitał jest na tyle niski), że koszty przeniesienia nie zwrócą się w rozsądnym czasie.';
    let auditScore = 2.5;

    if (bestOffer) {
        if (bestOffer.netSavings5Y >= 15000 && (bestOffer.breakEvenMonths ?? 99) <= 12) {
            verdict = 'STRONGLY_RECOMMENDED';
            verdictTitle = 'ZDECYDOWANIE OPŁACA SIĘ REFINANSOWAĆ';
            verdictExplanation = `Przeniesienie kredytu zwróci się już po ${bestOffer.breakEvenMonths} mies., a w ciągu 5 lat zostawi w Twojej kieszeni ok. ${Math.round(bestOffer.netSavings5Y).toLocaleString('pl-PL')} zł czystego zysku po odjęciu wszystkich kosztów.`;
            auditScore = Math.min(9.9, Number((7.5 + bestOffer.netSavings5Y / 20000).toFixed(1)));
        } else if (bestOffer.netSavings5Y >= 4000 && (bestOffer.breakEvenMonths ?? 99) <= 24) {
            verdict = 'WORTH_CONSIDERING';
            verdictTitle = 'WARTO ROZWAŻYĆ REFINANSOWANIE';
            verdictExplanation = `Zmiana przyniesie ok. ${Math.round(bestOffer.netSavings5Y).toLocaleString('pl-PL')} zł zysku netto w 5 lat (zwrot kosztów wejścia po ${bestOffer.breakEvenMonths} mies.). Dobry punkt wyjścia także do negocjacji z obecnym bankiem.`;
            auditScore = Number((5.5 + bestOffer.netSavings5Y / 10000).toFixed(1));
        } else {
            auditScore = Math.max(1.5, Number((3.5 + bestOffer.netSavings5Y / 5000).toFixed(1)));
        }
    }

    return {
        ltv,
        currentFirstMonthInstallment: currentSim.firstMonthInstallment,
        currentFirstMonthTotalOutflow,
        currentTotalInterestAndFees5Y: currentSim.totalInterestAndFees5Y,
        verdict,
        verdictTitle,
        verdictExplanation,
        auditScore,
        bestOffer,
        rankedOffers,
        rejectedReasons,
    };
}