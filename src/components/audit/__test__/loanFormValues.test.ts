import { describe, expect, it } from 'vitest';
import { applyScreenshotExtraction, DEFAULT_LOAN_FORM_VALUES, exampleFields, extractedFields, isExampleLoan, toUserLoanInput } from '../loanFormValues';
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

describe('isExampleLoan', () => {
    it('flags an audit run on the pre-filled example', () => {
        expect(isExampleLoan(toUserLoanInput({ ...DEFAULT_LOAN_FORM_VALUES, remainingPrincipal: 426101 }))).toBe(true);
    });

    it('does not flag a loan with the user’s own numbers', () => {
        expect(isExampleLoan(toUserLoanInput({ ...DEFAULT_LOAN_FORM_VALUES, remainingPrincipal: 183777 }))).toBe(false);
        expect(isExampleLoan(toUserLoanInput({ ...DEFAULT_LOAN_FORM_VALUES, remainingPrincipal: 426101, currentInterestRatePct: 8.04 }))).toBe(false);
    });
});

describe('exampleFields', () => {
    it('lists the numeric fields still holding the example', () => {
        expect(exampleFields(DEFAULT_LOAN_FORM_VALUES)).toEqual(new Set(['remainingMonths', 'currentInterestRatePct', 'propertyValue']));
        expect(exampleFields({ ...DEFAULT_LOAN_FORM_VALUES, remainingPrincipal: 300000, propertyValue: 830000 })).toEqual(new Set(['remainingMonths', 'currentInterestRatePct']));
    });
});
