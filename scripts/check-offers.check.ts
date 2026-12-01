/**
 * `npm run check:offers` — reads bank_offers from Supabase (read-only) and reports rows that would be
 * skipped (invalid values) or need attention (expired, stale, missing source). Fails on errors only.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { validateOffers, OFFER_STALE_AFTER_DAYS } from '../src/lib/offers';

function loadEnv(): Record<string, string> {
    const env: Record<string, string> = { ...(process.env as Record<string, string>) };
    try {
        for (const line of readFileSync(join(process.cwd(), '.env.local'), 'utf8').split(/\r?\n/)) {
            const m = /^([A-Z_]+)=(.*)$/.exec(line);
            if (m && !env[m[1]]) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
        }
    } catch {
        // .env.local is optional when variables come from the environment.
    }
    return env;
}

it('bank_offers pass data-quality checks', async () => {
    const env = loadEnv();
    const base = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/rest\/v1\/?$/, '');
    const key = env.SUPABASE_SECRET_KEY;
    expect(base && key, 'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required').toBeTruthy();

    const res = await fetch(`${base}/rest/v1/bank_offers?select=*&is_active=eq.true&order=bank_name`, {
        headers: { apikey: key!, Authorization: `Bearer ${key}` },
    });
    expect(res.ok, `Supabase responded ${res.status}`).toBe(true);
    const rows = (await res.json()) as Record<string, unknown>[];

    const { valid, issues } = validateOffers(rows);
    const byConfidence = valid.reduce<Record<string, number>>((acc, o) => {
        const k = o.data_confidence ?? 'unknown';
        acc[k] = (acc[k] ?? 0) + 1;
        return acc;
    }, {});

    console.log(`\nActive offers: ${rows.length} (usable: ${valid.length}) • by confidence: ${JSON.stringify(byConfidence)}`);
    console.log(`Stale threshold: ${OFFER_STALE_AFTER_DAYS} days\n`);
    for (const issue of issues) console.log(`${issue.severity === 'error' ? 'ERROR  ' : 'warning'}  ${issue.offer}: ${issue.message}`);
    if (issues.length === 0) console.log('No issues found.');

    expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
}, 30_000);
