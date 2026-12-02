import { z } from 'zod';
import { MONITOR_SAVINGS_THRESHOLDS } from './monitoring';

const REFERENCE_INDICES = ['WIBOR_1M', 'WIBOR_3M', 'WIBOR_6M', 'POLSTR_1M'] as const;

const isoDate = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => !Number.isNaN(new Date(value).getTime()));

export const userLoanInputSchema = z
    .object({
        currentBank: z.string().trim().min(1).max(80),
        remainingPrincipal: z.number().finite().min(1_000).max(20_000_000),
        remainingMonths: z.number().int().min(1).max(480),
        currentInterestRate: z.number().finite().min(0).max(0.3),
        currentRateType: z.enum(['FIXED', 'VARIABLE']),
        fixedRateEndDate: isoDate.optional(),
        currentMargin: z.number().finite().min(0).max(0.06).optional(),
        currentReferenceIndex: z.enum(REFERENCE_INDICES).optional(),
        hasGovernmentSubsidies: z.boolean().optional(),
        oldestBorrowerAge: z.number().int().min(18).max(100).optional(),
        installmentType: z.enum(['EQUAL', 'DECREASING']),
        // Fixed-rate loans may charge compensation up to the bank's actual cost (art. 40), so allow up to 5%.
        currentEarlyRepaymentFeePct: z.number().finite().min(0).max(0.05),
        currentMonthlyInsurance: z.number().finite().min(0).max(10_000),
        // Up to 0.5% of the balance per month (typical bank life insurance: 0.03-0.1%).
        currentInsurancePctMonthly: z.number().finite().positive().max(0.005).optional(),
        currentInsuranceRecalcMonth: z.number().int().min(1).max(12).optional(),
        monthlyOverpayment: z.number().finite().min(0).max(1_000_000).optional(),
        propertyValue: z.number().finite().min(10_000).max(100_000_000),
        propertyType: z.enum(['APARTMENT', 'HOUSE']),
        isEcoHome: z.boolean(),
        incomeSource: z.enum(['UOP', 'JDG']),
        monthlyNetIncome: z.number().finite().min(0).max(10_000_000),
    })
    .strict();

const uuid = z.uuid();
const accessToken = z.string().min(20).max(200);

export const reportRequestSchema = z.object({ auditId: uuid, accessToken });

export const unlockRequestSchema = z.object({
    auditId: uuid,
    accessToken,
    code: z.string().trim().min(1).max(40),
});

export const partnerLeadSchema = z.object({
    auditId: uuid,
    accessToken,
    userName: z.string().trim().min(2).max(80),
    userPhone: z
        .string()
        .trim()
        .transform((value) => value.replace(/[\s-]/g, ''))
        .pipe(z.string().regex(/^(\+?\d{9,15})$/)),
    userEmail: z.email().max(200).optional(),
    preferredContactTime: z.string().trim().max(40).optional(),
    consentGiven: z.literal(true),
    /** Separate consent for phone contact (Prawo komunikacji elektronicznej, art. 398). */
    phoneConsentGiven: z.literal(true),
});

export const offerFeedbackSchema = z.object({
    auditId: uuid,
    accessToken,
    bankName: z.string().trim().min(2).max(80),
    offeredRatePct: z.number().min(0.5).max(20),
    fixedPeriodYears: z.union([z.literal(0), z.literal(5), z.literal(7), z.literal(10)]),
    marginPct: z.number().min(0).max(6).optional(),
    commissionPct: z.number().min(0).max(10).optional(),
    comment: z.string().trim().max(500).optional(),
});

export const rateMonitorSchema = z.object({
    auditId: uuid,
    accessToken,
    email: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email().max(200)),
    minNetSavings5y: z.union(MONITOR_SAVINGS_THRESHOLDS.map((v) => z.literal(v))),
    consentGiven: z.literal(true),
});

/** Shape of the data the vision model extracts from a bank screenshot. */
export const screenshotExtractionSchema = z.object({
    currentBank: z.string().max(80).nullish(),
    remainingPrincipal: z.number().positive().max(20_000_000).nullish(),
    remainingMonths: z.number().int().positive().max(480).nullish(),
    currentInterestRatePct: z.number().positive().max(30).nullish(),
    currentRateType: z.enum(['FIXED', 'VARIABLE']).nullish(),
    fixedRateEndDate: isoDate.nullish(),
    currentMonthlyInsurance: z.number().min(0).max(10_000).nullish(),
    hasGovernmentSubsidies: z.boolean().nullish(),
    currentMarginPct: z.number().min(0).max(6).nullish(),
    currentReferenceIndex: z.enum(REFERENCE_INDICES).nullish(),
    installmentType: z.enum(['EQUAL', 'DECREASING']).nullish(),
    confidenceNote: z.string().max(1_000).nullish(),
});

export type ScreenshotExtraction = z.infer<typeof screenshotExtractionSchema>;

/**
 * Lenient parse of the vision model output: each field is validated on its own, so one odd value
 * (e.g. an empty date string) is dropped instead of discarding the whole extraction.
 */
export function parseScreenshotExtraction(raw: unknown): {
    data: ScreenshotExtraction;
    droppedFields: string[];
} {
    const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const data: Record<string, unknown> = {};
    const droppedFields: string[] = [];

    for (const [key, fieldSchema] of Object.entries(screenshotExtractionSchema.shape)) {
        const value = source[key];
        if (value === undefined || value === null || value === '') continue;
        const parsed = fieldSchema.safeParse(value);
        if (parsed.success) {
            data[key] = parsed.data;
        } else {
            droppedFields.push(`${key}=${JSON.stringify(value)}`);
        }
    }

    return { data: data as ScreenshotExtraction, droppedFields };
}

/**
 * Sanity rules for a bank offer row. Rows that fail are skipped by the engine and reported by
 * `npm run check:offers`, so a typo in the database (e.g. 5.57 instead of 0.0557) never reaches users.
 */
export const bankOfferRowSchema = z.object({
    id: z.string().min(1),
    bank_name: z.string().min(2),
    offer_name: z.string().min(2),
    rate_type: z.enum(['FIXED_5Y', 'FIXED_7Y', 'FIXED_10Y', 'VARIABLE']),
    nominal_rate: z.number().min(0.02).max(0.12),
    margin_after_fixed: z.number().min(0.003).max(0.05).nullable(),
    commission_pct: z.number().min(0).max(0.05),
    cashback_bonus_pln: z.number().min(0).max(20_000),
    min_ltv: z.number().min(0).max(1),
    max_ltv: z.number().min(0.3).max(1),
    life_ins_first_year_pct: z.number().min(0).max(0.02),
    life_ins_monthly_pct: z.number().min(0).max(0.002),
    life_ins_required_months: z.number().int().min(0).max(480),
    valuation_fee_flat: z.number().min(0).max(5_000),
    valuation_fee_house: z.number().min(0).max(5_000),
    valid_until: isoDate.nullable().optional(),
    verified_at: isoDate.nullable().optional(),
});

/** Rows of a repayment schedule as transcribed by the vision model (lenient: bad rows are dropped). */
export const scheduleRowsSchema = z
    .array(z.unknown())
    .max(600)
    .transform((rows) =>
        rows.flatMap((row) => {
            const parsed = z
                .object({
                    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
                    installment: z.number().nonnegative().nullish(),
                    principal: z.number().nonnegative().nullish(),
                    interest: z.number().nonnegative().nullish(),
                    balance: z.number().nonnegative().nullish(),
                })
                .safeParse(row);
            return parsed.success ? [parsed.data] : [];
        })
    );
