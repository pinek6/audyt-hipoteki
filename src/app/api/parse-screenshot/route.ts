import { NextRequest, NextResponse } from 'next/server';
import { ApiError, GoogleGenAI, Type } from '@google/genai';
import { RATE_LIMITS, consumeRateLimit } from '@/lib/security';
import { parseScreenshotExtraction } from '@/lib/validation';
import { SUPPORTED_BANKS } from '@/lib/banks';

// Vercel function time limit for this route (seconds).
export const maxDuration = 30;

const GEMINI_TIMEOUT_MS = 18_000;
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
4. "currentBank": match only to one of: ${SUPPORTED_BANKS.map((b) => `"${b}"`).join(', ')}, otherwise null.
5. "currentRateType": "FIXED" for a fixed / periodically fixed rate, "VARIABLE" for a variable rate (WIBOR / POLSTR).
6. "fixedRateEndDate": end date of the fixed-rate period as "YYYY-MM-DD", or null.
7. "currentMonthlyInsurance": monthly insurance cost in PLN, or null.
8. "hasGovernmentSubsidies": true if the image mentions "Bezpieczny Kredyt 2%", "BK2%", "dopłaty rządowe" or "RKM".
9. Ignore personal data (names, account numbers, addresses, PESEL). Never guess missing values — return null.
10. "confidenceNote": one or two sentences IN POLISH telling the user what was read from the screenshot and what they should still verify.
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

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    try {
        const ai = new GoogleGenAI({ apiKey });
        const request = {
            contents: [buildPrompt(new Date()), { inlineData: { data: base64Image, mimeType: file.type } }],
            config: {
                temperature: 0.1,
                // Disables long "thinking": ~1.5 s response instead of 12+ s.
                thinkingConfig: { thinkingBudget: 0 },
                abortSignal: controller.signal,
                responseMimeType: 'application/json',
                responseSchema: RESPONSE_SCHEMA,
            },
        };

        // Model overload (503) and quota spikes (429) are usually transient: retry the primary model
        // once, then fall back to GEMINI_FALLBACK_MODEL if configured.
        const attempts = [GEMINI_MODEL, GEMINI_MODEL, GEMINI_FALLBACK_MODEL].filter(
            (model): model is string => Boolean(model)
        );
        let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
        for (const [i, model] of attempts.entries()) {
            try {
                response = await ai.models.generateContent({ model, ...request });
                break;
            } catch (err) {
                const isLastAttempt = i === attempts.length - 1;
                if (!isTransientGeminiError(err) || isLastAttempt) throw err;
                console.warn(`Gemini ${model} unavailable (attempt ${i + 1}), retrying:`, (err as Error).message);
                await sleep(RETRY_DELAY_MS * (i + 1), controller.signal);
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
        if (err instanceof Error && err.name === 'AbortError') return errorResponse('TIMEOUT', 504);
        console.error('Screenshot analysis failed:', err instanceof Error ? err.message : err);
        if (isTransientGeminiError(err)) return errorResponse('MODEL_BUSY', 503);
        return errorResponse('ANALYSIS_FAILED', 500);
    } finally {
        clearTimeout(timeoutId);
    }
}
