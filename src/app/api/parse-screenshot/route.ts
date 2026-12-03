import { NextRequest, NextResponse } from 'next/server';
import { ApiError, GoogleGenAI, Type } from '@google/genai';
import { RATE_LIMITS, consumeRateLimit } from '@/lib/security';
import { parseScreenshotExtraction } from '@/lib/validation';
import { SUPPORTED_BANKS } from '@/lib/banks';
import {
    MAX_UPLOAD_BYTES,
    analyzeSchedule,
    analyzeScheduleExcerpt,
    classifyUpload,
    decodeText,
    isImplausibleFixedRateEnd,
    parseScheduleText,
    type ScheduleFacts,
} from '@/lib/loanDocument';
import { scheduleRowsSchema } from '@/lib/validation';

// Vercel function time limit for this route (seconds).
export const maxDuration = 30;

/** Total time budget for all Gemini attempts (stays below maxDuration). */
const GEMINI_TOTAL_TIMEOUT_MS = 24_000;
/** Time given to a non-final attempt before moving on (a hanging model should not eat the budget). */
const GEMINI_ATTEMPT_TIMEOUT_MS = 9_000;
// gemini-3.8-flash was too slow for documents (timeouts at 9 s per attempt, 2026-12-02); 3.5-flash answers in 1-4 s.
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.5-flash';
/** Optional second model used when the primary one stays overloaded. */
const GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL;
const RETRY_DELAY_MS = 1_000;

const RESPONSE_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        currentBank: { type: Type.STRING, nullable: true },
        remainingPrincipal: { type: Type.NUMBER, nullable: true },
        remainingMonths: { type: Type.INTEGER, nullable: true },
        currentInterestRatePct: { type: Type.NUMBER, nullable: true },
        currentRateType: { type: Type.STRING, enum: ['FIXED', 'VARIABLE'], nullable: true },
        fixedRateEndDate: { type: Type.STRING, nullable: true },
        currentMonthlyInsurance: { type: Type.NUMBER, nullable: true },
        hasGovernmentSubsidies: { type: Type.BOOLEAN, nullable: true },
        currentMarginPct: { type: Type.NUMBER, nullable: true },
        currentReferenceIndex: { type: Type.STRING, enum: ['WIBOR_1M', 'WIBOR_3M', 'WIBOR_6M', 'POLSTR_1M'], nullable: true },
        installmentType: { type: Type.STRING, enum: ['EQUAL', 'DECREASING'], nullable: true },
        finalInstallmentDate: { type: Type.STRING, nullable: true, description: 'Date of the last installment, YYYY-MM-DD' },
        scheduleRowsNearToday: {
            type: Type.ARRAY,
            nullable: true,
            description: 'Only for repayment schedules: the 3 installment rows before today and the 3 after, transcribed exactly',
            items: {
                type: Type.OBJECT,
                properties: {
                    date: { type: Type.STRING, description: 'YYYY-MM-DD' },
                    installment: { type: Type.NUMBER, nullable: true },
                    principal: { type: Type.NUMBER, nullable: true },
                    interest: { type: Type.NUMBER, nullable: true },
                    balance: { type: Type.NUMBER, nullable: true },
                },
                required: ['date'],
            },
        },
        confidenceNote: {
            type: Type.STRING,
            description: 'Short summary in Polish of what was read from the document',
        },
    },
    required: ['confidenceNote'],
};

export type ScreenshotErrorCode =
    | 'MISSING_API_KEY'
    | 'NO_FILE'
    | 'UNSUPPORTED_FILE_TYPE'
    | 'FILE_TOO_LARGE'
    | 'RATE_LIMITED'
    | 'TIMEOUT'
    | 'MODEL_BUSY'
    | 'ANALYSIS_FAILED';

function errorResponse(error: ScreenshotErrorCode, status: number) {
    return NextResponse.json({ success: false, error }, { status });
}

/** "Lite" models return 400 INVALID_ARGUMENT for thinkingBudget: 0 (verified against the API). */
function supportsZeroThinkingBudget(model: string): boolean {
    return !model.includes('lite');
}

/** 429 (quota spike) and 5xx (model overloaded) from Gemini are worth retrying. */
function isTransientGeminiError(err: unknown): boolean {
    return err instanceof ApiError && (err.status === 429 || err.status >= 500);
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal.aborted) return reject(signal.reason);
        const timer = setTimeout(resolve, ms);
        signal.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(signal.reason);
        }, { once: true });
    });
}

function buildPrompt(today: Date): string {
    const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    const todayIso = today.toISOString().slice(0, 10);
    return `
You are an expert at reading Polish mortgage documents: screenshots from banking apps (PKO BP / iPKO, Bank Millennium, mBank, ING, Pekao SA, Santander/Erste, VeloBank, BNP Paribas, Alior), bank letters, loan agreements and repayment schedules ("harmonogram spłat") as PDF or text/CSV exports.

Today is ${todayIso}. Extract the parameters of the user's current mortgage from the attached document.
If it is a repayment schedule (a table of installments with dates, principal, interest and balance):
- copy the 3 installment rows dated just before today and the 3 just after into "scheduleRowsNearToday", exactly as written (date as YYYY-MM-DD, amounts as plain numbers; "balance" = outstanding balance after that installment);
- "finalInstallmentDate" = the date of the very last installment in the schedule (YYYY-MM-DD);
- the remaining principal, number of installments and installment type are computed from these, so copy the numbers exactly rather than calculating;
- "currentInterestRatePct" = the interest rate of the upcoming installment.
Critical rules:
1. "remainingPrincipal": remaining principal to repay in PLN (plain number, e.g. 426101.50).
2. "currentInterestRatePct": current nominal interest rate in percent (e.g. for "8,03%" return 8.03).
3. "remainingMonths": number of remaining installments/months. If only the date of the last installment is shown, count the months from ${currentMonth} to that date.
4. "currentBank": match only to one of: ${SUPPORTED_BANKS.map((b) => `"${b}"`).join(', ')}, otherwise null. Santander Bank Polska was renamed to "Erste Bank Polska" in 2026 — map Santander to it.
5. "currentRateType": "FIXED" for a fixed / periodically fixed rate, "VARIABLE" for a variable rate (WIBOR / POLSTR).
6. "fixedRateEndDate": end date of the fixed-rate period ("okres stałej stopy / oprocentowania do") as "YYYY-MM-DD", or null. Never use the loan end date or the date of the last installment here — if only those are shown, return null.
7. "currentMonthlyInsurance": monthly insurance cost in PLN, or null.
8. "hasGovernmentSubsidies": true if the image mentions "Bezpieczny Kredyt 2%", "BK2%", "dopłaty rządowe" or "RKM".
9. "currentMarginPct": the bank margin in percent if shown (e.g. "marża 1,99%" -> 1.99), otherwise null. "currentReferenceIndex": "WIBOR_1M", "WIBOR_3M", "WIBOR_6M" or "POLSTR_1M" if the reference rate is shown, otherwise null.
10. "installmentType": "EQUAL" (raty równe) or "DECREASING" (raty malejące) if it can be determined, otherwise null.
11. Ignore personal data (names, account numbers, addresses, PESEL). Never guess missing values — return null.
12. "confidenceNote": one or two sentences IN POLISH telling the user what was read from the document and what they should still verify.
`;
}

export async function POST(req: NextRequest) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return errorResponse('MISSING_API_KEY', 500);

    if (!(await consumeRateLimit(RATE_LIMITS.screenshot))) return errorResponse('RATE_LIMITED', 429);

    let file: File | null;
    try {
        const formData = await req.formData();
        const entry = formData.get('image');
        file = entry instanceof File ? entry : null;
    } catch {
        return errorResponse('NO_FILE', 400);
    }

    if (!file) return errorResponse('NO_FILE', 400);
    const kind = classifyUpload(file.name, file.type);
    if (!kind) return errorResponse('UNSUPPORTED_FILE_TYPE', 400);
    if (file.size > MAX_UPLOAD_BYTES) return errorResponse('FILE_TOO_LARGE', 400);

    // The file is processed in memory only and never persisted (GDPR).
    const bytes = new Uint8Array(await file.arrayBuffer());
    const todayIso = new Date().toISOString().slice(0, 10);
    const text = kind === 'text' ? decodeText(bytes) : '';
    const localRows = kind === 'text' ? parseScheduleText(text) : null;
    const localFacts: ScheduleFacts | null = localRows ? analyzeSchedule(localRows, todayIso) : null;
    // With a locally parsed schedule the model only needs the header area (bank, rate, margin).
    const textForModel = localFacts ? text.split(/\r?\n/).slice(0, 40).join('\n') : text;
    const documentPart =
        kind === 'text'
            ? `Document text (${file.name})${localFacts ? ' — first lines only' : ''}:\n"""\n${textForModel}\n"""`
            : {
                  inlineData: {
                      data: Buffer.from(bytes).toString('base64'),
                      mimeType: kind === 'pdf' ? 'application/pdf' : file.type,
                  },
              };

    const deadline = new AbortController();
    const deadlineId = setTimeout(() => deadline.abort(), GEMINI_TOTAL_TIMEOUT_MS);
    const startedAt = Date.now();

    try {
        const ai = new GoogleGenAI({ apiKey });
        const contents = [buildPrompt(new Date()), documentPart];

        // Overload (503), quota spikes (429) and hanging requests are usually transient. With a fallback
        // model configured: primary once (short timeout), then the fallback with the remaining time.
        // Without one: the primary model twice.
        const attempts = GEMINI_FALLBACK_MODEL ? [GEMINI_MODEL, GEMINI_FALLBACK_MODEL] : [GEMINI_MODEL, GEMINI_MODEL];
        let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;

        for (const [i, model] of attempts.entries()) {
            const isLastAttempt = i === attempts.length - 1;
            const remainingMs = GEMINI_TOTAL_TIMEOUT_MS - (Date.now() - startedAt);
            const attemptTimeoutMs = isLastAttempt ? remainingMs : Math.min(GEMINI_ATTEMPT_TIMEOUT_MS, remainingMs);
            const attemptSignal = AbortSignal.any([deadline.signal, AbortSignal.timeout(attemptTimeoutMs)]);

            try {
                response = await ai.models.generateContent({
                    model,
                    contents,
                    config: {
                        temperature: 0.1,
                        // Disables long "thinking" (~1.5 s instead of 12+ s). Lite models reject this setting.
                        ...(supportsZeroThinkingBudget(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
                        abortSignal: attemptSignal,
                        responseMimeType: 'application/json',
                        responseSchema: RESPONSE_SCHEMA,
                    },
                });
                break;
            } catch (err) {
                const attemptTimedOut = attemptSignal.aborted && !deadline.signal.aborted;
                if (isLastAttempt || !(isTransientGeminiError(err) || attemptTimedOut)) throw err;
                console.warn(
                    `Gemini ${model} unavailable (attempt ${i + 1}/${attempts.length}), retrying:`,
                    attemptTimedOut ? `no response within ${attemptTimeoutMs} ms` : (err as Error).message
                );
                await sleep(RETRY_DELAY_MS, deadline.signal);
            }
        }
        if (!response) return errorResponse('ANALYSIS_FAILED', 500);

        let raw: unknown;
        try {
            raw = JSON.parse(response.text || '{}');
        } catch {
            console.error('Screenshot analysis returned non-JSON output:', response.text?.slice(0, 500));
            return errorResponse('ANALYSIS_FAILED', 502);
        }

        const { data, droppedFields } = parseScreenshotExtraction(raw);

        // Schedules: counting and arithmetic are done in code (models miscount long tables) — from the
        // locally parsed text export, or from the rows around today that the model copied from a PDF.
        const rawObj = (raw ?? {}) as { scheduleRowsNearToday?: unknown; finalInstallmentDate?: unknown };
        const nearRows = scheduleRowsSchema.safeParse(rawObj.scheduleRowsNearToday ?? []);
        const finalDate = typeof rawObj.finalInstallmentDate === 'string' ? rawObj.finalInstallmentDate : null;
        const facts =
            localFacts ?? (nearRows.success ? analyzeScheduleExcerpt(nearRows.data, finalDate, todayIso) : null);
        if (facts) {
            data.remainingMonths = facts.remainingMonths;
            if (facts.remainingPrincipal !== null) data.remainingPrincipal = facts.remainingPrincipal;
            if (facts.installmentType) data.installmentType = facts.installmentType;
        }
        if (droppedFields.length > 0) {
            console.warn('Screenshot extraction dropped invalid fields:', droppedFields.join(', '));
        }
        if (data.currentBank && !SUPPORTED_BANKS.includes(data.currentBank)) data.currentBank = null;
        // The loan end date is often mistaken for the end of the fixed period; leave it for the user instead.
        if (data.fixedRateEndDate && isImplausibleFixedRateEnd(data.fixedRateEndDate, data.remainingMonths, todayIso)) {
            console.warn('Dropped implausible fixedRateEndDate:', data.fixedRateEndDate);
            data.fixedRateEndDate = null;
        }

        return NextResponse.json({ success: true, data });
    } catch (err: unknown) {
        const isTimeout = err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');
        console.error('Screenshot analysis failed:', isTimeout ? 'timeout' : err instanceof Error ? err.message : err);
        if (isTimeout) return errorResponse('TIMEOUT', 504);
        if (isTransientGeminiError(err)) return errorResponse('MODEL_BUSY', 503);
        return errorResponse('ANALYSIS_FAILED', 500);
    } finally {
        clearTimeout(deadlineId);
    }
}
