import { z } from 'zod';
import { MONITOR_SAVINGS_THRESHOLDS } from './monitoring';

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
        hasGovernmentSubsidies: z.boolean().optional(),
        oldestBorrowerAge: z.number().int().min(18).max(100).optional(),
        installmentType: z.enum(['EQUAL', 'DECREASING']),
        currentEarlyRepaymentFeePct: z.number().finite().min(0).max(0.03),
        currentMonthlyInsurance: z.number().finite().min(0).max(10_000),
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
