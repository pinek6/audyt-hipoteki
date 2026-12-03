/**
 * Files the user can upload to pre-fill the form: a banking-app screenshot, or a loan document /
 * repayment schedule (harmonogram) as PDF or plain text (TXT/CSV exported from online banking).
 */
export type UploadKind = 'image' | 'pdf' | 'text';

/** Vercel rejects request bodies above 4.5 MB, so stay safely below it. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
/** Long schedules (30 years = 360 rows) fit easily; anything beyond this is noise for the model. */
export const MAX_TEXT_CHARS = 200_000;

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif']);
const TEXT_TYPES = new Set(['text/plain', 'text/csv', 'text/tab-separated-values']);
const TEXT_EXTENSIONS = ['.txt', '.csv', '.tsv'];

/** Accept attribute for the file picker. */
export const UPLOAD_ACCEPT = [...IMAGE_TYPES, 'application/pdf', '.pdf', ...TEXT_TYPES, ...TEXT_EXTENSIONS].join(',');

export function classifyUpload(fileName: string, mimeType: string): UploadKind | null {
    const name = fileName.toLowerCase();
    if (IMAGE_TYPES.has(mimeType)) return 'image';
    if (mimeType === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
    // Windows often reports CSV files as application/vnd.ms-excel, so trust the extension for text.
    if (TEXT_TYPES.has(mimeType) || TEXT_EXTENSIONS.some((ext) => name.endsWith(ext))) return 'text';
    return null;
}

/**
 * Decodes a text export. Polish banks often export CSV in Windows-1250, which shows up as
 * replacement characters when read as UTF-8 — fall back to it in that case.
 */
export function decodeText(bytes: Uint8Array): string {
    const utf8 = new TextDecoder('utf-8').decode(bytes);
    const text = utf8.includes('�') ? new TextDecoder('windows-1250').decode(bytes) : utf8;
    return text.replace(/^﻿/, '').slice(0, MAX_TEXT_CHARS);
}

export interface ScheduleRow {
    /** Installment date, YYYY-MM-DD. */
    date: string;
    installment?: number | null;
    principal?: number | null;
    interest?: number | null;
    /** Outstanding balance after this installment. */
    balance?: number | null;
}

export interface ScheduleFacts {
    remainingPrincipal: number | null;
    remainingMonths: number;
    installmentType: 'EQUAL' | 'DECREASING' | null;
}

/** Fewer rows than this is not a schedule we trust for counting. */
export const MIN_SCHEDULE_ROWS = 6;
const SAME_AMOUNT_TOLERANCE = 0.02;

function nearlyConstant(values: number[]): boolean {
    if (values.length < 3) return false;
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    if (avg <= 0) return false;
    return (Math.max(...values) - Math.min(...values)) / avg <= SAME_AMOUNT_TOLERANCE;
}

/**
 * Derives the loan state from a transcribed repayment schedule. The model only copies the rows;
 * counting and arithmetic happen here, because models miscount long tables.
 */
export function analyzeSchedule(rows: ScheduleRow[], todayIso: string): ScheduleFacts | null {
    const valid = rows
        .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date))
        .sort((a, b) => a.date.localeCompare(b.date));
    if (valid.length < MIN_SCHEDULE_ROWS) return null;

    const paid = valid.filter((r) => r.date <= todayIso);
    const future = valid.filter((r) => r.date > todayIso);
    if (future.length === 0) return null;

    let remainingPrincipal: number | null = null;
    const lastPaid = paid.at(-1);
    if (lastPaid?.balance != null) {
        remainingPrincipal = lastPaid.balance;
    } else if (!lastPaid && future[0].balance != null && future[0].principal != null) {
        remainingPrincipal = future[0].balance + future[0].principal;
    } else if (future.every((r) => r.principal != null)) {
        remainingPrincipal = future.reduce((sum, r) => sum + (r.principal as number), 0);
    }
    if (remainingPrincipal !== null) remainingPrincipal = Math.round(remainingPrincipal * 100) / 100;

    // Ignore the last installment, which is usually an adjusted remainder.
    const body = future.length > 3 ? future.slice(0, -1) : future;
    const installments = body.map((r) => r.installment).filter((v): v is number => typeof v === 'number');
    const principals = body.map((r) => r.principal).filter((v): v is number => typeof v === 'number');
    const installmentType = nearlyConstant(installments) ? 'EQUAL' : nearlyConstant(principals) ? 'DECREASING' : null;

    return { remainingPrincipal, remainingMonths: future.length, installmentType };
}

function monthIndex(iso: string): number {
    return Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
}

/**
 * Same facts from an excerpt of a schedule (a few rows around today + the final installment date),
 * which is what we ask the model for on PDFs — transcribing 360 rows is too slow.
 */
export function analyzeScheduleExcerpt(rows: ScheduleRow[], finalInstallmentDate: string | null, todayIso: string): ScheduleFacts | null {
    const valid = rows.filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date)).sort((a, b) => a.date.localeCompare(b.date));
    const future = valid.filter((r) => r.date > todayIso);
    const lastPaid = valid.filter((r) => r.date <= todayIso).at(-1);
    if (!future.length || !finalInstallmentDate || !/^\d{4}-\d{2}-\d{2}$/.test(finalInstallmentDate)) return null;
    if (finalInstallmentDate < future[0].date) return null;

    let remainingPrincipal: number | null = null;
    if (lastPaid?.balance != null) remainingPrincipal = lastPaid.balance;
    else if (future[0].balance != null && future[0].principal != null) remainingPrincipal = future[0].balance + future[0].principal;
    if (remainingPrincipal !== null) remainingPrincipal = Math.round(remainingPrincipal * 100) / 100;

    const installments = valid.map((r) => r.installment).filter((v): v is number => typeof v === 'number');
    const principals = valid.map((r) => r.principal).filter((v): v is number => typeof v === 'number');
    const installmentType = nearlyConstant(installments) ? 'EQUAL' : nearlyConstant(principals) ? 'DECREASING' : null;

    return {
        remainingPrincipal,
        remainingMonths: monthIndex(finalInstallmentDate) - monthIndex(future[0].date) + 1,
        installmentType,
    };
}

const DATE_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
    [/\b(\d{4})-(\d{2})-(\d{2})\b/, (m) => `${m[1]}-${m[2]}-${m[3]}`],
    [/\b(\d{2})[.\-/](\d{2})[.\-/](\d{4})\b/, (m) => `${m[3]}-${m[2]}-${m[1]}`],
];

function findDate(cell: string): string | null {
    for (const [re, toIso] of DATE_PATTERNS) {
        const m = cell.match(re);
        if (m) return toIso(m);
    }
    return null;
}

function parseAmount(cell: string, decimalComma: boolean): number | null {
    let s = cell.replace(/[\s ]|zł|PLN/gi, '');
    if (decimalComma) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    return Number(s);
}

type Column = 'date' | 'installment' | 'principal' | 'interest' | 'balance';

function classifyHeader(cell: string): Column | null {
    const h = cell.toLowerCase();
    if (/saldo|pozosta|zadłużeni|do spłaty|po spłacie/.test(h)) return 'balance';
    if (/odsetk/.test(h)) return 'interest';
    if (/kapita/.test(h)) return 'principal';
    if (/data|termin/.test(h)) return 'date';
    if (/^(nr|lp|numer)|nr raty|numer raty/.test(h)) return null;
    if (/rata|płatno|kwota/.test(h)) return 'installment';
    return null;
}

/**
 * Parses a repayment schedule exported as CSV/TXT (header row + one row per installment).
 * Returns null when no recognisable header/date column is found — the model is used instead.
 */
export function parseScheduleText(text: string): ScheduleRow[] | null {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const datedLines = lines.filter((l) => findDate(l));
    if (datedLines.length < MIN_SCHEDULE_ROWS) return null;

    const delimiter = [';', '\t', ','].find((d) => datedLines.slice(0, 10).every((l) => l.split(d).length >= 3));
    if (!delimiter) return null;
    const decimalComma = delimiter !== ',';

    const headerIdx = lines.findIndex((l) => !findDate(l) && l.split(delimiter).filter((c) => classifyHeader(c)).length >= 2);
    if (headerIdx < 0) return null;
    const columns = lines[headerIdx].split(delimiter).map(classifyHeader);
    if (!columns.includes('date')) return null;

    const rows: ScheduleRow[] = [];
    for (const line of lines.slice(headerIdx + 1)) {
        const cells = line.split(delimiter);
        const row: Partial<Record<Column, string | number | null>> = {};
        columns.forEach((col, i) => {
            if (!col || cells[i] === undefined) return;
            row[col] = col === 'date' ? findDate(cells[i]) : parseAmount(cells[i], decimalComma);
        });
        if (typeof row.date === 'string') rows.push(row as ScheduleRow);
    }
    return rows.length >= MIN_SCHEDULE_ROWS ? rows : null;
}

/** Polish fixed-rate periods last at most 10 years; allow a little slack for the first installment date. */
const MAX_FIXED_PERIOD_MONTHS = 10 * 12 + 3;

/**
 * True when an extracted fixed-rate end date is implausible — typically the date of the last installment
 * read as the end of the fixed period: it falls within 6 months of the loan's end (or after it), or more
 * than 10 years ahead.
 */
export function isImplausibleFixedRateEnd(fixedRateEndDate: string, remainingMonths: number | null | undefined, todayIso: string): boolean {
    const [fy, fm] = fixedRateEndDate.split('-').map(Number);
    const [ty, tm] = todayIso.split('-').map(Number);
    if (!fy || !fm || !ty || !tm) return false;
    const monthsAhead = (fy - ty) * 12 + (fm - tm);
    if (monthsAhead > MAX_FIXED_PERIOD_MONTHS) return true;
    return Boolean(remainingMonths && monthsAhead >= remainingMonths - 6);
}
