import { NextRequest, NextResponse } from 'next/server';
import { ApiError, GoogleGenAI, Type } from '@google/genai';
import { RATE_LIMITS, consumeRateLimit } from '@/lib/security';
import { parseScreenshotExtraction } from '@/lib/validation';
import { SUPPORTED_BANKS } from '@/lib/banks';

// Vercel function time limit for this route (seconds).
export const maxDuration = 30;

/** Total time budget for all Gemini attempts (stays below maxDuration). */
const GEMINI_TOTAL_TIMEOUT_MS = 24_000;
/** Time given to a non-final attempt before moving on (a hanging model should not eat the budget). */
const GEMINI_ATTEMPT_TIMEOUT_MS = 9_000;
const MAX_FILE_BYTES = 6 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif']);
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';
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
        confidenceNote: {
            type: Type.STRING,
            description: 'Short summary in Polish of what was read from the screenshot',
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
    return `
You are an expert at reading screenshots from Polish mobile/online banking apps (PKO BP / iPKO, Bank Millennium, mBank, ING, Pekao SA, Santander, VeloBank, BNP Paribas, Alior) and bank letters about mortgages.

Extract the parameters of the user's current mortgage from the attached image.
Critical rules:
1. "remainingPrincipal": remaining principal to repay in PLN (plain number, e.g. 426101.50).
2. "currentInterestRatePct": current nominal interest rate in percent (e.g. for "8,03%" return 8.03).
3. "remainingMonths": number of remaining installments/months. If only the date of the last installment is shown, count the months from ${currentMonth} to that date.
4. "currentBank": match only to one of: ${SUPPORTED_BANKS.map((b) => `"${b}"`).join(', ')}, otherwise null. Santander Bank Polska was renamed to "Erste Bank Polska" in 2026 — map Santander to it.
5. "currentRateType": "FIXED" for a fixed / periodically fixed rate, "VARIABLE" for a variable rate (WIBOR / POLSTR).
6. "fixedRateEndDate": end date of the fixed-rate period as "YYYY-MM-DD", or null.
7. "currentMonthlyInsurance": monthly insurance cost in PLN, or null.
8. "hasGovernmentSubsidies": true if the image mentions "Bezpieczny Kredyt 2%", "BK2%", "dopłaty rządowe" or "RKM".
9. "currentMarginPct": the bank margin in percent if shown (e.g. "marża 1,99%" -> 1.99), otherwise null. "currentReferenceIndex": "WIBOR_1M", "WIBOR_3M", "WIBOR_6M" or "POLSTR_1M" if the reference rate is shown, otherwise null.
10. Ignore personal data (names, account numbers, addresses, PESEL). Never guess missing values — return null.
11. "confidenceNote": one or two sentences IN POLISH telling the user what was read from the screenshot and what they should still verify.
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
    if (!ALLOWED_MIME_TYPES.has(file.type)) return errorResponse('UNSUPPORTED_FILE_TYPE', 400);
    if (file.size > MAX_FILE_BYTES) return errorResponse('FILE_TOO_LARGE', 400);

    // The image is processed in memory only and never persisted (GDPR).
    const base64Image = Buffer.from(await file.arrayBuffer()).toString('base64');

    const deadline = new AbortController();
    const deadlineId = setTimeout(() => deadline.abort(), GEMINI_TOTAL_TIMEOUT_MS);
    const startedAt = Date.now();

    try {
        const ai = new GoogleGenAI({ apiKey });
        const contents = [buildPrompt(new Date()), { inlineData: { data: base64Image, mimeType: file.type } }];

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
        if (droppedFields.length > 0) {
            console.warn('Screenshot extraction dropped invalid fields:', droppedFields.join(', '));
        }
        if (data.currentBank && !SUPPORTED_BANKS.includes(data.currentBank)) data.currentBank = null;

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
