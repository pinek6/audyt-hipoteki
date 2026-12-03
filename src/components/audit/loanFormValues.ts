import type { IncomeSource, InstallmentType, ReferenceIndex, UserLoanInput } from '@/lib/refinanceEngine';
import type { ScreenshotExtraction } from '@/lib/validation';

export interface LoanFormValues {
    currentBank: string;
    remainingPrincipal: number;
    remainingMonths: number;
    currentInterestRatePct: number;
    currentRateType: 'FIXED' | 'VARIABLE';
    fixedRateEndDate: string;
    /** Contract margin in percent as typed (empty = unknown). */
    currentMarginPct: string;
    currentReferenceIndex: ReferenceIndex | '';
    hasGovernmentSubsidies: boolean;
    oldestBorrowerAge: number;
    installmentType: InstallmentType;
    currentEarlyRepaymentFeePct: number;
    currentMonthlyInsurance: number;
    /** How the current life insurance is charged: fixed amount or % of the balance. */
    insuranceMode: 'AMOUNT' | 'BALANCE_PCT';
    /** Monthly premium in % of the balance as typed, e.g. "0,0725". */
    insurancePct: string;
    /** Calendar month of the yearly recalculation (1-12); 0 = every month. */
    insuranceRecalcMonth: number;
    /** Planned voluntary overpayment per month (PLN). */
    monthlyOverpayment: number;
    propertyValue: number;
    propertyType: 'APARTMENT' | 'HOUSE';
    isEcoHome: boolean;
    incomeSource: IncomeSource;
    monthlyNetIncome: number;
}

export const DEFAULT_LOAN_FORM_VALUES: LoanFormValues = {
    currentBank: 'PKO BP',
    // Left empty (0 = not entered): visitors kept the example amount and audited a loan that wasn't theirs.
    remainingPrincipal: 0,
    remainingMonths: 278,
    currentInterestRatePct: 8.03,
    currentRateType: 'FIXED',
    fixedRateEndDate: '',
    currentMarginPct: '',
    currentReferenceIndex: '',
    hasGovernmentSubsidies: false,
    oldestBorrowerAge: 38,
    installmentType: 'EQUAL',
    currentEarlyRepaymentFeePct: 0,
    currentMonthlyInsurance: 0,
    insuranceMode: 'AMOUNT',
    insurancePct: '',
    insuranceRecalcMonth: 0,
    monthlyOverpayment: 0,
    propertyValue: 650000,
    propertyType: 'APARTMENT',
    isEcoHome: false,
    incomeSource: 'UOP',
    monthlyNetIncome: 8000,
};

/** Numeric fields pre-filled with the example loan; a match by coincidence is very unlikely. */
/** The example loan amount, shown as a placeholder only. */
export const EXAMPLE_PRINCIPAL = 426101;
const EXAMPLE_FIELDS = ['remainingMonths', 'currentInterestRatePct', 'propertyValue'] as const;
export type ExampleField = (typeof EXAMPLE_FIELDS)[number];

/** Fields that still hold the example value (not typed in or imported by the user). */
export function exampleFields(values: LoanFormValues): Set<ExampleField> {
    return new Set(EXAMPLE_FIELDS.filter((k) => values[k] === DEFAULT_LOAN_FORM_VALUES[k]));
}

/**
 * True when the audit was run on the pre-filled example loan (the visitor clicked "Oblicz" without
 * entering their own numbers). Stored with the audit so statistics can tell examples from real loans.
 */
export function isExampleLoan(input: Pick<UserLoanInput, 'currentBank' | 'remainingPrincipal' | 'remainingMonths' | 'currentInterestRate'>): boolean {
    const d = DEFAULT_LOAN_FORM_VALUES;
    return (
        input.currentBank === d.currentBank &&
        input.remainingPrincipal === EXAMPLE_PRINCIPAL &&
        input.remainingMonths === d.remainingMonths &&
        Math.abs(input.currentInterestRate - d.currentInterestRatePct / 100) < 1e-9
    );
}

export function toUserLoanInput(values: LoanFormValues): UserLoanInput {
    const margin = Number(values.currentMarginPct.replace(',', '.'));
    const hasMargin = values.currentMarginPct.trim() !== '' && Number.isFinite(margin);
    const insurancePct = Number(values.insurancePct.replace(',', '.'));
    const balanceInsurance = values.insuranceMode === 'BALANCE_PCT' && Number.isFinite(insurancePct) && insurancePct > 0;
    return {
        currentBank: values.currentBank,
        remainingPrincipal: Number(values.remainingPrincipal),
        remainingMonths: Number(values.remainingMonths),
        currentInterestRate: Number(values.currentInterestRatePct) / 100,
        currentRateType: values.currentRateType,
        fixedRateEndDate:
            values.currentRateType === 'FIXED' && values.fixedRateEndDate ? values.fixedRateEndDate : undefined,
        currentMargin: hasMargin ? margin / 100 : undefined,
        currentReferenceIndex: hasMargin && values.currentReferenceIndex ? values.currentReferenceIndex : undefined,
        hasGovernmentSubsidies: values.hasGovernmentSubsidies,
        oldestBorrowerAge: Number(values.oldestBorrowerAge) || undefined,
        installmentType: values.installmentType,
        currentEarlyRepaymentFeePct: Number(values.currentEarlyRepaymentFeePct) / 100,
        currentMonthlyInsurance: Number(values.currentMonthlyInsurance),
        currentInsurancePctMonthly: balanceInsurance ? insurancePct / 100 : undefined,
        currentInsuranceRecalcMonth:
            balanceInsurance && values.insuranceRecalcMonth > 0 ? values.insuranceRecalcMonth : undefined,
        monthlyOverpayment: Number(values.monthlyOverpayment) > 0 ? Number(values.monthlyOverpayment) : undefined,
        propertyValue: Number(values.propertyValue),
        propertyType: values.propertyType,
        isEcoHome: values.isEcoHome,
        incomeSource: values.incomeSource,
        monthlyNetIncome: Number(values.monthlyNetIncome),
    };
}

export type LoanFormField = keyof LoanFormValues;

/** Fields whose values came from the uploaded document (highlighted in the form until the user edits them). */
export function extractedFields(d: ScreenshotExtraction): Set<LoanFormField> {
    const fields = new Set<LoanFormField>();
    if (d.currentBank) fields.add('currentBank');
    if (d.remainingPrincipal) fields.add('remainingPrincipal');
    if (d.remainingMonths) fields.add('remainingMonths');
    if (d.currentInterestRatePct) fields.add('currentInterestRatePct');
    if (d.currentRateType) fields.add('currentRateType');
    if (d.fixedRateEndDate) fields.add('fixedRateEndDate');
    if (typeof d.currentMonthlyInsurance === 'number') fields.add('currentMonthlyInsurance');
    if (typeof d.hasGovernmentSubsidies === 'boolean') fields.add('hasGovernmentSubsidies');
    if (typeof d.currentMarginPct === 'number') fields.add('currentMarginPct');
    if (d.currentReferenceIndex) fields.add('currentReferenceIndex');
    if (d.installmentType) fields.add('installmentType');
    return fields;
}

/** Merges values read from a bank screenshot into the form, ignoring anything missing or implausible. */
export function applyScreenshotExtraction(values: LoanFormValues, d: ScreenshotExtraction): LoanFormValues {
    const next = { ...values };
    if (d.currentBank) next.currentBank = d.currentBank;
    if (d.remainingPrincipal) next.remainingPrincipal = Math.round(d.remainingPrincipal);
    if (d.remainingMonths) next.remainingMonths = d.remainingMonths;
    if (d.currentInterestRatePct) next.currentInterestRatePct = d.currentInterestRatePct;
    if (d.currentRateType) next.currentRateType = d.currentRateType;
    if (d.fixedRateEndDate) next.fixedRateEndDate = d.fixedRateEndDate;
    if (typeof d.currentMonthlyInsurance === 'number') next.currentMonthlyInsurance = d.currentMonthlyInsurance;
    if (typeof d.hasGovernmentSubsidies === 'boolean') next.hasGovernmentSubsidies = d.hasGovernmentSubsidies;
    if (typeof d.currentMarginPct === 'number') next.currentMarginPct = String(d.currentMarginPct).replace('.', ',');
    if (d.currentReferenceIndex) next.currentReferenceIndex = d.currentReferenceIndex;
    if (d.installmentType) next.installmentType = d.installmentType;
    return next;
}
