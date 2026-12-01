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
    max_borrower_age_at_end?: number; // domyślnie 70 lub 75 lat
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
    fixedRateEndDate?: string; // opcjonalna data YYYY-MM-DD końca stałej stopy
    hasGovernmentSubsidies?: boolean; // np. Bezpieczny Kredyt 2% / MdM
    oldestBorrowerAge?: number; // wiek najstarszego kredytobiorcy
    installmentType: 'EQUAL' | 'DECREASING';
    currentEarlyRepaymentFeePct: number; // np. 0.00 lub 0.03
    currentMonthlyInsurance: number; // PLN/mies.
    propertyValue: number;
    propertyType: 'APARTMENT' | 'HOUSE';
    isEcoHome: boolean;
    incomeSource: 'UOP' | 'JDG';
    monthlyNetIncome: number;
    referenceDate?: string; // opcjonalna data bazowa do testów (domyślnie dziś)
}

export interface OfferSimulation {
    offerId: string;
    bankName: string;
    offerName: string;
    rateType: BankOffer['rate_type'];
    nominalRate: number;
    referenceIndexAfter: string;
    marginAfterFixed: number | null;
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
    breakEvenMonths: number | null; // 0 = zysk od 1. dnia, null = brak zwrotu w 60 mies.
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
    monthsUntilFixedEnds: number | null;
    verdict: 'STRONGLY_RECOMMENDED' | 'WORTH_CONSIDERING' | 'NOT_WORTH_IT' | 'SUBSIDY_BLOCKED';
    verdictTitle: string;
    verdictExplanation: string;
    auditScore: number; // 1.0 - 10.0
    bestOffer: OfferSimulation | null;
    rankedOffers: OfferSimulation[];
    rejectedReasons: string[];
}

const COURT_AND_PCC_FEE_PLN = 319; // 200 zł wpis + 100 zł wykreślenie + 19 zł PCC-3
// Szacunkowa stopa rynkowa po wygaśnięciu obecnej stałej stopy (WIBOR 6M ~3.98% + średnia marża ~1.90%)
const FALLBACK_POST_FIXED_RATE = 0.0588;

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
    installmentType: 'EQUAL' | 'DECREASING';
    monthlyFixedInsurance?: number;
    lifeInsFirstYearPct?: number;
    lifeInsMonthlyPct?: number;
    lifeInsRequiredMonths?: number;
    propertyInsMonthlyPct?: number;
    accountMonthlyFee?: number;
}) {
    const horizon = Math.min(60, params.months);
    let balance = params.principal;
    let activeRate = params.annualRate;
    let fixedEqualPmt =
        params.installmentType === 'EQUAL'
            ? calcEqualInstallment(params.principal, activeRate, params.months)
            : 0;
    const fixedPrincipalPart =
        params.installmentType === 'DECREASING' ? params.principal / params.months : 0;

    // Jeśli składka za 1. rok została zapłacona z góry, składka miesięczna startuje od 13. miesiąca
    const startMonthlyLifeInsFromMonth =
        params.lifeInsFirstYearPct && params.lifeInsFirstYearPct > 0 ? 13 : 1;

    let totalInterest = 0;
    let totalInsuranceAndFees = 0;
    let firstMonthInstallment = 0;
    let firstMonthFees = 0;
    const monthlyOutflows: number[] = [];

    for (let m = 1; m <= horizon; m++) {
        // Zmiana oprocentowania po wygaśnięciu obecnego okresu stałego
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

        const totalOutflowThisMonth = installment + monthlyFees;
        monthlyOutflows.push(totalOutflowThisMonth);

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
        monthlyOutflows,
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

export function runRefinanceAudit(input: UserLoanInput, offers: BankOffer[]): AuditResult {
    const ltv = input.propertyValue > 0 ? input.remainingPrincipal / input.propertyValue : 1;
    const rejectedReasons: string[] = [];
    const monthsUntilFixedEnds =
        input.currentRateType === 'FIXED'
            ? calcMonthsBetween(input.referenceDate, input.fixedRateEndDate)
            : null;

    // 1. Symulacja obecnego kredytu (z uwzględnieniem daty końca obecnej stałej stopy!)
    const currentSim = simulate5YearSchedule({
        principal: input.remainingPrincipal,
        months: input.remainingMonths,
        annualRate: input.currentInterestRate,
        rateChangeAfterMonth:
            monthsUntilFixedEnds !== null && monthsUntilFixedEnds < 60 ? monthsUntilFixedEnds : null,
        postChangeAnnualRate: FALLBACK_POST_FIXED_RATE,
        installmentType: input.installmentType,
        monthlyFixedInsurance: input.currentMonthlyInsurance,
    });

    const currentFirstMonthTotalOutflow =
        currentSim.firstMonthInstallment + currentSim.firstMonthFees;

    // Guardrail 0: Kredyt z dopłatami rządowymi (Bezpieczny Kredyt 2% / MdM)
    if (input.hasGovernmentSubsidies) {
        return {
            ltv,
            currentFirstMonthInstallment: currentSim.firstMonthInstallment,
            currentFirstMonthTotalOutflow,
            currentTotalInterestAndFees5Y: currentSim.totalInterestAndFees5Y,
            monthsUntilFixedEnds,
            verdict: 'SUBSIDY_BLOCKED',
            verdictTitle: 'STOP — KREDYT Z DOPŁATAMI RZĄDOWYMI (NP. BK 2%)',
            verdictExplanation:
                'Przeniesienie kredytu objętego dopłatami rządowymi (Bezpieczny Kredyt 2% / MdM) do innego banku oznacza bezpowrotną utratę dopłat do rat. W 99% przypadków refinansowanie takiego kredytu jest skrajnie nieopłacalne — zamiast tego rozważ jego nadpłacanie (zgodnie z limitami z umowy).',
            auditScore: 1.0,
            bestOffer: null,
            rankedOffers: [],
            rejectedReasons: ['Zablokowano ze względu na aktywne dopłaty rządowe do rat.'],
        };
    }

    // 2. Filtrowanie ofert (Reguły KNF + LTV + Wiek + Kwalifikacja)
    const ageAtLoanEnd =
        input.oldestBorrowerAge !== undefined
            ? input.oldestBorrowerAge + Math.ceil(input.remainingMonths / 12)
            : null;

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

        const maxAgeLimit = offer.max_borrower_age_at_end ?? 75;
        if (ageAtLoanEnd !== null && ageAtLoanEnd > maxAgeLimit) {
            rejectedReasons.push(
                `${offer.bank_name} (${offer.offer_name}): wiek na koniec okresu spłaty (${ageAtLoanEnd} lat) przekracza limit banku (${maxAgeLimit} lat) — wymagane skrócenie okresu.`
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
                `${offer.bank_name} (${offer.offer_name}): wymaga nieruchomości energooszczędnej (EKO).`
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

            // Bez Math.max(0, ...) — nadwyżka premii cashback obniża koszt wejścia poniżej 0
            const switchingCostTotal =
                valuationFee +
                COURT_AND_PCC_FEE_PLN +
                newBankCommission +
                oldBankExitFee +
                firstYearLifeInsUpfront -
                cashbackBonus;

            const firstMonthTotalOutflow = newSim.firstMonthInstallment + newSim.firstMonthFees;
            const monthlySavingFirstMonth = currentFirstMonthTotalOutflow - firstMonthTotalOutflow;

            const grossSavings5Y = currentSim.totalInterestAndFees5Y - newSim.totalInterestAndFees5Y;
            const netSavings5Y = grossSavings5Y - switchingCostTotal;

            // Iteracyjne wyznaczenie progu zwrotu (breakEvenMonths) ze skumulowanych przepływów
            let breakEvenMonths: number | null = null;
            if (switchingCostTotal <= 0 && monthlySavingFirstMonth >= 0) {
                breakEvenMonths = 0; // Zysk od 1. dnia dzięki premii bankowej!
            } else {
                let cumulativeCashflow = -switchingCostTotal;
                const len = Math.min(currentSim.monthlyOutflows.length, newSim.monthlyOutflows.length);
                for (let m = 0; m < len; m++) {
                    cumulativeCashflow += currentSim.monthlyOutflows[m] - newSim.monthlyOutflows[m];
                    if (cumulativeCashflow >= 0) {
                        breakEvenMonths = m + 1;
                        break;
                    }
                }
            }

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
                    'To oferta Twojego obecnego banku — refinansowanie wymaga przeniesienia do innego banku lub negocjacji aneksu.'
                );
            }

            return {
                offerId: offer.id,
                bankName: offer.bank_name,
                offerName: offer.offer_name,
                rateType: offer.rate_type,
                nominalRate: offer.nominal_rate,
                referenceIndexAfter: offer.reference_index_after ?? 'POLSTR_1M',
                marginAfterFixed: offer.margin_after_fixed,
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
        .sort((a, b) => b.netSavings5Y - a.netSavings5Y);

    const bestOffer = rankedOffers[0] ?? null;

    // 4. Werdykt i ocena 1-10
    let verdict: AuditResult['verdict'] = 'NOT_WORTH_IT';
    let verdictTitle = 'NIE OPŁACA SIĘ REFINANSOWAĆ';
    let verdictExplanation =
        'Obecne warunki Twojego kredytu są na tyle dobre (lub pozostały kapitał jest na tyle niski), że koszty przeniesienia nie zwrócą się w rozsądnym czasie.';
    let auditScore = 2.5;

    if (bestOffer) {
        const endOfFixedNote =
            monthsUntilFixedEnds !== null && monthsUntilFixedEnds <= 6
                ? ` Uwaga: obecna stała stopa kończy Ci się za ${monthsUntilFixedEnds} mies. — symulacja uwzględnia przejście na stawkę rynkową po tym terminie.`
                : '';

        if (bestOffer.netSavings5Y >= 15000 && (bestOffer.breakEvenMonths ?? 99) <= 12) {
            verdict = 'STRONGLY_RECOMMENDED';
            verdictTitle = 'ZDECYDOWANIE OPŁACA SIĘ REFINANSOWAĆ';
            const breakEvenText =
                bestOffer.breakEvenMonths === 0
                    ? 'już od 1. dnia (premia bankowa pokrywa koszty startu)'
                    : `już po ${bestOffer.breakEvenMonths} mies.`;
            verdictExplanation = `Przeniesienie kredytu zwróci się ${breakEvenText}, a w ciągu 5 lat zostawi w Twojej kieszeni ok. ${Math.round(bestOffer.netSavings5Y).toLocaleString('pl-PL')} zł czystego zysku po odjęciu wszystkich kosztów.${endOfFixedNote}`;
            auditScore = Math.min(9.9, Number((7.5 + bestOffer.netSavings5Y / 20000).toFixed(1)));
        } else if (bestOffer.netSavings5Y >= 4000 && (bestOffer.breakEvenMonths ?? 99) <= 24) {
            verdict = 'WORTH_CONSIDERING';
            verdictTitle = 'WARTO ROZWAŻYĆ REFINANSOWANIE';
            verdictExplanation = `Zmiana przyniesie ok. ${Math.round(bestOffer.netSavings5Y).toLocaleString('pl-PL')} zł zysku netto w 5 lat (zwrot kosztów wejścia po ${bestOffer.breakEvenMonths} mies.). Dobry punkt wyjścia także do negocjacji z obecnym bankiem.${endOfFixedNote}`;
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
        monthsUntilFixedEnds,
        verdict,
        verdictTitle,
        verdictExplanation,
        auditScore,
        bestOffer,
        rankedOffers,
        rejectedReasons,
    };
}