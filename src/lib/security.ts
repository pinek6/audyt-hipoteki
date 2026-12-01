import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { headers } from 'next/headers';
import { getSupabaseAdmin } from './supabaseServer';

export function sha256Hex(value: string): string {
    return createHash('sha256').update(value).digest('hex');
}

/** Random secret handed to the browser that created an audit; only its hash is stored. */
export function generateAccessToken(): { token: string; hash: string } {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: sha256Hex(token) };
}

export function accessTokenMatches(token: string, storedHash: string | null): boolean {
    if (!storedHash) return false;
    const a = Buffer.from(sha256Hex(token), 'hex');
    const b = Buffer.from(storedHash, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
}

/** Promo codes come from the PROMO_CODES env var (comma-separated), never from source code. */
export function isValidPromoCode(code: string): boolean {
    const allowed = (process.env.PROMO_CODES ?? '')
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);
    return allowed.includes(code.trim().toUpperCase());
}

async function getClientIpHash(): Promise<string> {
    const headerList = await headers();
    const ip =
        headerList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        headerList.get('x-real-ip')?.trim() ||
        'unknown';
    // Only a hash of the IP is stored (GDPR data minimisation).
    return sha256Hex(`${process.env.RATE_LIMIT_SALT ?? 'audyt-hipoteki'}:${ip}`);
}

export interface RateLimitRule {
    name: string;
    max: number;
    windowSeconds: number;
    /** Allow the request when the limiter itself is unavailable (e.g. migration not applied). */
    failOpen: boolean;
}

export const RATE_LIMITS = {
    screenshot: { name: 'screenshot', max: 10, windowSeconds: 3600, failOpen: false },
    audit: { name: 'audit', max: 30, windowSeconds: 3600, failOpen: true },
    unlock: { name: 'unlock', max: 10, windowSeconds: 3600, failOpen: false },
    lead: { name: 'lead', max: 5, windowSeconds: 3600, failOpen: true },
    report: { name: 'report', max: 20, windowSeconds: 3600, failOpen: true },
    feedback: { name: 'feedback', max: 10, windowSeconds: 3600, failOpen: true },
    monitor: { name: 'monitor', max: 5, windowSeconds: 3600, failOpen: true },
} satisfies Record<string, RateLimitRule>;

/** Returns true when the request is allowed. Backed by the consume_rate_limit() Postgres function. */
export async function consumeRateLimit(rule: RateLimitRule): Promise<boolean> {
    const ipHash = await getClientIpHash();
    try {
        const { data, error } = await getSupabaseAdmin().rpc('consume_rate_limit', {
            p_key: `${rule.name}:${ipHash}`,
            p_max: rule.max,
            p_window_seconds: rule.windowSeconds,
        });
        if (error) throw new Error(error.message);
        return data === true;
    } catch (err) {
        console.error(`Rate limiter unavailable (${rule.name}):`, err instanceof Error ? err.message : err);
        return rule.failOpen;
    }
}
