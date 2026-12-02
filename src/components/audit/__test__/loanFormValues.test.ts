import { describe, expect, it } from 'vitest';
import { applyScreenshotExtraction, DEFAULT_LOAN_FORM_VALUES, extractedFields } from '../loanFormValues';
import type { ScreenshotExtraction } from '@/lib/validation';

describe('extractedFields', () => {
    it('lists exactly the fields the document provided', () => {
        const d = {
            remainingPrincipal: 287779.27,
            remainingMonths: 325,
            installmentType: 'EQUAL',
            hasGovernmentSubsidies: false,
            currentMonthlyInsurance: 0,
            currentBank: null,
        } as ScreenshotExtraction;
        expect([...extractedFields(d)].sort()).toEqual(
            ['currentMonthlyInsurance', 'hasGovernmentSubsidies', 'installmentType', 'remainingMonths', 'remainingPrincipal'].sort()
        );
    });

    it('marks only fields that applyScreenshotExtraction also fills', () => {
        const d = { currentInterestRatePct: 7.1, currentMarginPct: 2.05 } as ScreenshotExtraction;
        const next = applyScreenshotExtraction(DEFAULT_LOAN_FORM_VALUES, d);
        for (const k of extractedFields(d)) expect(next[k]).not.toEqual(DEFAULT_LOAN_FORM_VALUES[k]);
    });
});
