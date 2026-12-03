import { describe, it, expect } from 'vitest';
import {
    analyzeSchedule,
    analyzeScheduleExcerpt,
    classifyUpload,
    decodeText,
    isImplausibleFixedRateEnd,
    MAX_TEXT_CHARS,
    parseScheduleText,
    type ScheduleRow,
} from '../loanDocument';
import { parseScreenshotExtraction } from '../validation';

describe('loanDocument - upload classification', () => {
    it.each([
        ['zrzut.png', 'image/png', 'image'],
        ['IMG_1234.HEIC', 'image/heic', 'image'],
        ['harmonogram.pdf', 'application/pdf', 'pdf'],
        ['harmonogram.PDF', '', 'pdf'],
        ['harmonogram.csv', 'text/csv', 'text'],
        // Windows reports CSV as an Excel type; the extension decides.
        ['harmonogram.csv', 'application/vnd.ms-excel', 'text'],
        ['umowa.txt', 'text/plain', 'text'],
    ])('%s (%s) -> %s', (name, mime, expected) => {
        expect(classifyUpload(name, mime)).toBe(expected);
    });

    it.each([
        ['harmonogram.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        ['logo.svg', 'image/svg+xml'],
        ['program.exe', 'application/octet-stream'],
    ])('rejects %s', (name, mime) => {
        expect(classifyUpload(name, mime)).toBeNull();
    });
});

describe('loanDocument - text decoding', () => {
    it('reads UTF-8 and strips the BOM', () => {
        const bytes = new TextEncoder().encode('﻿Kapitał pozostały do spłaty;426 101,50');
        expect(decodeText(bytes)).toBe('Kapitał pozostały do spłaty;426 101,50');
    });

    it('falls back to Windows-1250 for Polish bank CSV exports', () => {
        // "Kapitał;Odsetki" in Windows-1250: "ł" is 0xB3.
        const bytes = new Uint8Array([0x4b, 0x61, 0x70, 0x69, 0x74, 0x61, 0xb3, 0x3b, 0x4f, 0x64, 0x73, 0x65, 0x74, 0x6b, 0x69]);
        expect(decodeText(bytes)).toBe('Kapitał;Odsetki');
    });

    it('caps very long text', () => {
        const bytes = new TextEncoder().encode('x'.repeat(MAX_TEXT_CHARS + 500));
        expect(decodeText(bytes)).toHaveLength(MAX_TEXT_CHARS);
    });
});

describe('loanDocument - schedule extraction fields', () => {
    it('accepts the installment type read from a schedule', () => {
        const { data, droppedFields } = parseScreenshotExtraction({ installmentType: 'DECREASING', remainingMonths: 278 });
        expect(data.installmentType).toBe('DECREASING');
        expect(droppedFields).toEqual([]);
    });
});

describe('loanDocument - schedule analysis', () => {
    const pmt = (p: number, r: number, n: number) => (p * r * (1 + r) ** n) / ((1 + r) ** n - 1);
    function equalSchedule(): ScheduleRow[] {
        const P = 300000, r = 0.056 / 12, n = 360, m = pmt(P, r, n);
        let bal = P;
        return Array.from({ length: n }, (_, i) => {
            const interest = bal * r, principal = m - interest;
            bal -= principal;
            return { date: new Date(Date.UTC(2024, i, 10)).toISOString().slice(0, 10), installment: m, principal, interest, balance: Math.max(0, bal) };
        });
    }

    it('reads balance, remaining installments and equal installments', () => {
        const facts = analyzeSchedule(equalSchedule(), '2026-12-01')!;
        expect(facts.remainingMonths).toBe(325);
        expect(facts.remainingPrincipal).toBeCloseTo(287779.27, 1);
        expect(facts.installmentType).toBe('EQUAL');
    });

    it('detects decreasing installments', () => {
        const rows: ScheduleRow[] = Array.from({ length: 24 }, (_, i) => {
            const balanceBefore = 120000 - i * 5000;
            return { date: `2027-${String((i % 12) + 1).padStart(2, '0')}-10`.replace('2027', String(2027 + Math.floor(i / 12))), principal: 5000, interest: balanceBefore * 0.005, installment: 5000 + balanceBefore * 0.005, balance: balanceBefore - 5000 };
        });
        expect(analyzeSchedule(rows, '2026-12-01')?.installmentType).toBe('DECREASING');
    });

    it('sums future principal when there is no balance column', () => {
        const rows = equalSchedule().map((r) => ({ ...r, balance: null }));
        expect(analyzeSchedule(rows, '2026-12-01')?.remainingPrincipal).toBeCloseTo(287779.27, 0);
    });

    it('returns null for too few rows or a fully repaid schedule', () => {
        expect(analyzeSchedule(equalSchedule().slice(0, 3), '2026-12-01')).toBeNull();
        expect(analyzeSchedule(equalSchedule(), '2060-01-01')).toBeNull();
    });
});

describe('loanDocument - local CSV/TXT schedule parsing', () => {
    function csv(delimiter: string, dateFmt: (iso: string) => string, decimalComma: boolean): string {
        const P = 300000, r = 0.056 / 12, n = 360;
        const m = (P * r * (1 + r) ** n) / ((1 + r) ** n - 1);
        let bal = P;
        const num = (v: number) => (decimalComma ? v.toFixed(2).replace('.', ',') : v.toFixed(2));
        const lines = ['Harmonogram spłat kredytu hipotecznego', ['Nr raty', 'Data spłaty', 'Rata', 'Kapitał', 'Odsetki', 'Saldo po spłacie'].join(delimiter)];
        for (let i = 1; i <= n; i++) {
            const iso = new Date(Date.UTC(2024, i - 1, 10)).toISOString().slice(0, 10);
            const interest = bal * r, principal = m - interest;
            bal -= principal;
            lines.push([String(i), dateFmt(iso), num(m), num(principal), num(interest), num(Math.max(0, bal))].join(delimiter));
        }
        return lines.join('\r\n');
    }
    const polishDate = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

    it.each([
        ['semicolon, Polish dates, decimal comma', ';', polishDate, true],
        ['tab, ISO dates, decimal comma', '\t', (iso: string) => iso, true],
        ['comma, ISO dates, decimal point', ',', (iso: string) => iso, false],
    ])('parses %s', (_label, delimiter, dateFmt, decimalComma) => {
        const rows = parseScheduleText(csv(delimiter as string, dateFmt as (iso: string) => string, decimalComma as boolean))!;
        expect(rows).toHaveLength(360);
        const facts = analyzeSchedule(rows, '2026-12-01')!;
        expect(facts.remainingMonths).toBe(325);
        expect(facts.remainingPrincipal).toBeCloseTo(287779.27, 1);
        expect(facts.installmentType).toBe('EQUAL');
    });

    it('returns null for text that is not a schedule', () => {
        expect(parseScheduleText('Umowa kredytu hipotecznego\nOprocentowanie: 5,60%\nMarża: 1,90%')).toBeNull();
    });
});

describe('loanDocument - schedule excerpt (PDF path)', () => {
    const rows: ScheduleRow[] = [
        { date: '2026-10-10', installment: 1722.25, principal: 378.1, interest: 1344.15, balance: 288158.86 },
        { date: '2026-11-10', installment: 1722.25, principal: 379.59, interest: 1342.66, balance: 287779.27 },
        { date: '2026-12-10', installment: 1722.25, principal: 381.36, interest: 1340.89, balance: 287397.91 },
        { date: '2027-01-10', installment: 1722.25, principal: 383.14, interest: 1339.11, balance: 287014.77 },
    ];

    it('counts months to the final installment and reads the balance before today', () => {
        const facts = analyzeScheduleExcerpt(rows, '2053-12-10', '2026-12-01')!;
        expect(facts.remainingMonths).toBe(325);
        expect(facts.remainingPrincipal).toBe(287779.27);
        expect(facts.installmentType).toBe('EQUAL');
    });

    it('needs a final date after the next installment', () => {
        expect(analyzeScheduleExcerpt(rows, null, '2026-12-01')).toBeNull();
        expect(analyzeScheduleExcerpt(rows, '2020-01-01', '2026-12-01')).toBeNull();
    });
});

describe('isImplausibleFixedRateEnd', () => {
    it('rejects the loan end date read as the end of the fixed period', () => {
        expect(isImplausibleFixedRateEnd('2040-09-03', 165, '2026-12-03')).toBe(true);
    });
    it('rejects dates more than 10 years ahead', () => {
        expect(isImplausibleFixedRateEnd('2038-01-01', null, '2026-12-03')).toBe(true);
    });
    it('accepts a normal fixed period', () => {
        expect(isImplausibleFixedRateEnd('2031-12-02', 420, '2026-12-03')).toBe(false);
        expect(isImplausibleFixedRateEnd('2027-04-20', 318, '2026-12-03')).toBe(false);
    });
});
